import hashlib
import json
import secrets
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.inference import Predictor
from app.main import DEFAULT_MODEL, create_app
from app.text import LABELS, normalize
from app.training.data import DATA, ROOT, leakage_groups, load_data
from app.training.train import train

TOKEN = secrets.token_urlsafe(32)


@pytest.fixture(scope="module")
def predictor():
    return Predictor(DEFAULT_MODEL)


@pytest.fixture
def client():
    with TestClient(create_app(token=TOKEN)) as value:
        yield value


def test_dataset_integrity_and_heldout_isolation():
    rows = load_data()
    assert len(rows) == 175
    assert set(r["categoryCode"] for r in rows) == set(LABELS)
    metadata = json.loads((ROOT / "evaluation/results.json").read_text())
    assert metadata["datasetSha256"] == hashlib.sha256(DATA.read_text(encoding="utf-8").encode("utf-8")).hexdigest()
    train_ids, test_ids = set(metadata["trainIds"]), set(metadata["testIds"])
    assert not train_ids & test_ids
    assert train_ids | test_ids == {r["id"] for r in rows}
    groups = leakage_groups(rows)
    assert not {g for g, r in zip(groups, rows) if r["id"] in train_ids} & {g for g, r in zip(groups, rows) if r["id"] in test_ids}
    assert set(metadata["testDistribution"]) == set(LABELS)


def test_near_duplicate_and_authored_groups_are_unioned():
    rows = load_data()
    first = rows[0]
    rows.append({**first, "id": "near", "incidentGroup": "different", "description": first["description"] + " urgently"})
    groups = leakage_groups(rows)
    assert groups[0] == groups[-1]
    assert groups[0] == groups[168]


def test_duplicate_and_contradictory_data_is_rejected(tmp_path):
    rows = load_data()
    path = tmp_path / "data.jsonl"
    path.write_text(DATA.read_text() + json.dumps({**rows[0], "id": "duplicate"}) + "\n")
    with pytest.raises(ValueError, match="duplicate"):
        load_data(path)
    rows[1]["incidentGroup"] = rows[0]["incidentGroup"]
    rows[1]["categoryCode"] = "OTHER"
    with pytest.raises(ValueError, match="contradictory"):
        leakage_groups(rows)


def test_preprocessing_preserves_negation_numbers_and_technical_terms():
    assert normalize("  RJ45  port 204 is NOT working\n") == "rj45 port 204 is not working"


def test_training_is_reproducible_and_does_not_fit_on_test_text():
    a, one = train()
    b, two = train()
    assert one == two
    np.testing.assert_allclose(a.named_steps["classifier"].coef_, b.named_steps["classifier"].coef_)
    rows = load_data()
    test_only_words = set(" ".join(r["description"] for r in rows if r["id"] in one["testIds"]).lower().split()) - set(" ".join(r["description"] for r in rows if r["id"] in one["trainIds"]).lower().split())
    assert any(word.isalpha() and word not in a.named_steps["tfidf"].vocabulary_ for word in test_only_words)


@pytest.mark.parametrize("code,text", [
    ("ELECTRICAL", "The electrical outlet sparks and the circuit breaker trips."),
    ("PLUMBING", "A bathroom tap leaks water and the sink drain is blocked."),
    ("HVAC", "The air conditioning compressor runs without cooling the room."),
    ("FURNITURE", "A desk chair has a broken seat and a loose leg."),
    ("NETWORK", "The wireless network has no internet and ethernet cannot connect."),
    ("CLEANING", "Please clean the sticky floor and empty overflowing rubbish bins."),
    ("OTHER", "The window latch and glass pane are broken."),
])
def test_actual_representative_predictions(predictor, code, text):
    result = predictor.predict(text)
    assert result["categoryCode"] == code
    assert 0 <= result["confidence"] <= 1
    assert result["modelVersion"].startswith("ff13-v1-")


def test_prediction_api_and_readiness(client):
    assert client.get("/health").json() == {"status": "alive"}
    assert client.get("/ready").status_code == 200
    result = client.post("/predict", json={"description": "Water leaks from the sink pipe"}, headers={"X-ML-Token": TOKEN})
    assert result.status_code == 200
    assert set(result.json()) == {"categoryCode", "confidence", "modelVersion"}
    assert result.json()["categoryCode"] in LABELS


@pytest.mark.parametrize("body", [{}, {"description": " " * 20}, {"description": "short"}, {"description": "x" * 10001}, {"description": 42}, {"description": ["secret"]}, {"description": None}, {"description": "A leaking water pipe", "extra": "secret"}])
def test_invalid_input_is_sanitized(client, body):
    response = client.post("/predict", json=body, headers={"X-ML-Token": TOKEN})
    assert response.status_code == 422
    assert response.json() == {"detail": "Invalid prediction input"}


def test_invalid_json_oversize_and_authentication(client):
    assert client.post("/predict", content="{", headers={"X-ML-Token": TOKEN, "Content-Type": "application/json"}).status_code == 422
    assert client.post("/predict", content="x" * 65537).status_code == 413
    assert client.post("/predict", json={"description": "A leaking water pipe"}).status_code == 401
    assert client.post("/predict", json={"description": "A leaking water pipe"}, headers={"X-ML-Token": "wrong"}).status_code == 401


def test_missing_or_corrupt_artifact_fails_readiness_without_path_leakage(tmp_path):
    for path in [tmp_path / "missing.joblib", tmp_path / "corrupt.joblib"]:
        if path.name == "corrupt.joblib":
            path.write_bytes(b"not a pickle")
            path.with_name("metadata.json").write_text(json.dumps({"artifactSha256": hashlib.sha256(path.read_bytes()).hexdigest()}))
        with TestClient(create_app(model_path=path, token=TOKEN)) as client:
            assert client.get("/health").status_code == 200
            assert client.get("/ready").status_code == 503
            result = client.post("/predict", json={"description": "A leaking water pipe"}, headers={"X-ML-Token": TOKEN})
            assert result.status_code == 503
            assert str(path) not in result.text


def test_unconfigured_authentication_never_exposes_inference():
    with TestClient(create_app(token="")) as client:
        assert client.get("/ready").status_code == 503
        assert client.post("/predict", json={"description": "A leaking water pipe"}).status_code == 401


def test_inference_failure_is_clean(client, monkeypatch, caplog):
    def failure(text):
        raise RuntimeError("private text and model path")
    monkeypatch.setattr(client.app.state.predictor, "predict", failure)
    response = client.post("/predict", json={"description": "Sensitive issue text"}, headers={"X-ML-Token": TOKEN})
    assert response.status_code == 503
    assert "Sensitive issue text" not in caplog.text
    assert "private text" not in response.text
