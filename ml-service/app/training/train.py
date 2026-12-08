import hashlib
import json
import platform
from collections import Counter
from importlib.metadata import version

import joblib
import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold, train_test_split
from sklearn.pipeline import Pipeline

from app.text import LABELS, normalize
from app.training.data import DATA, ROOT, leakage_groups, load_data

SEED = 13013


def train():
    rows = load_data()
    groups = leakage_groups(rows)
    group_labels = {g: r["categoryCode"] for g, r in zip(groups, rows)}
    keys = sorted(group_labels)
    train_groups, test_groups = train_test_split(keys, test_size=0.25, random_state=SEED, stratify=[group_labels[g] for g in keys])
    train_ids = [i for i, g in enumerate(groups) if g in train_groups]
    test_ids = [i for i, g in enumerate(groups) if g in test_groups]
    x = np.array([r["description"] for r in rows])
    y = np.array([r["categoryCode"] for r in rows])
    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(preprocessor=normalize, lowercase=False, ngram_range=(1, 2), sublinear_tf=True)),
        ("classifier", LogisticRegression(max_iter=1000, random_state=SEED)),
    ])
    # Two predeclared regularization choices; model selection never sees held-out groups.
    search = GridSearchCV(pipeline, {"classifier__C": [1.0, 4.0]}, scoring="f1_macro", cv=StratifiedGroupKFold(3, shuffle=True, random_state=SEED), n_jobs=1)
    search.fit(x[train_ids], y[train_ids], groups=np.array(groups)[train_ids])
    model = search.best_estimator_
    predicted = model.predict(x[test_ids])
    report = classification_report(y[test_ids], predicted, labels=list(LABELS), output_dict=True, zero_division=0)
    baseline = DummyClassifier(strategy="most_frequent").fit(x[train_ids], y[train_ids])
    digest = hashlib.sha256(DATA.read_text(encoding="utf-8").encode("utf-8")).hexdigest()
    metadata = {
        "modelVersion": "ff13-v1-" + digest[:12], "datasetSha256": digest, "synthetic": True,
        "seed": SEED, "labels": list(LABELS), "python": platform.python_version(),
        "dependencies": {name: version(name) for name in ["scikit-learn", "numpy", "scipy", "joblib"]},
        "classDistribution": dict(Counter(y)), "trainCount": len(train_ids), "testCount": len(test_ids),
        "trainIds": [rows[i]["id"] for i in train_ids], "testIds": [rows[i]["id"] for i in test_ids],
        "testDistribution": dict(Counter(y[test_ids])), "cvBestMacroF1": search.best_score_,
        "parameters": search.best_params_, "accuracy": accuracy_score(y[test_ids], predicted),
        "baselineAccuracy": accuracy_score(y[test_ids], baseline.predict(x[test_ids])),
        "classificationReport": report, "confusionMatrix": confusion_matrix(y[test_ids], predicted, labels=list(LABELS)).tolist(),
        "errors": [{"id": rows[i]["id"], "expected": y[i], "predicted": p} for i, p in zip(test_ids, predicted) if y[i] != p],
    }
    return model, metadata


def main():
    model, metadata = train()
    artifact = ROOT / "artifacts" / "category.joblib"
    artifact.parent.mkdir(exist_ok=True)
    joblib.dump({"pipeline": model, "modelVersion": metadata["modelVersion"], "labels": list(LABELS)}, artifact)
    metadata["artifactSha256"] = hashlib.sha256(artifact.read_bytes()).hexdigest()
    (ROOT / "artifacts" / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    (ROOT / "evaluation" / "results.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: metadata[k] for k in ["modelVersion", "trainCount", "testCount", "accuracy", "baselineAccuracy", "classificationReport", "confusionMatrix"]}, indent=2))


if __name__ == "__main__":
    main()
