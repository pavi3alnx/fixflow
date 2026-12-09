# FixFlow ML service

Python 3.13 service using pinned scikit-learn TF-IDF + Logistic Regression and FastAPI. It has no database, external AI provider or paid dependency. Read [dataset provenance](data/README.md), [actual evaluation](evaluation/README.md) and [full-stack integration](../docs/ml-category-suggestion.md) before treating any result as useful.

## Install, train and test

```powershell
cd ml-service
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe -m app.training.data
.venv/Scripts/python.exe -m app.training.train
.venv/Scripts/python.exe -m pytest -q
```

On Linux use `.venv/bin/python`. Python 3.13 is the CI target (local verification used 3.13.15). requirements.txt pins direct and resolved transitive dependencies. No global Python package changes are required. A Starlette TestClient deprecation warning for httpx is currently harmless; the requested httpx-based tests remain functional.

The repository includes a small locally trained (~139 KB) trusted `artifacts/category.joblib` plus metadata, so documented startup has a model available. Training regenerates it explicitly, never during requests/startup. Evaluation remains held-out: the delivered model is fitted only on the training partition, not refitted on held-out examples. Model version includes training protocol v1 and canonical dataset hash. Change the protocol version when changing training choices. Hash/version/dependencies/split/evaluation are recorded in metadata.json.

Joblib/pickle can execute code while loading. Load only this locally generated/reviewed artifact and manifest from a trusted read-only deployment location. Never accept an artifact path from a request or download arbitrary models. SHA-256 catches accidental mismatch, not a malicious replacement of both artifact and manifest. Rebuild in the pinned environment when upgrading dependencies; cross-version pickle compatibility is not promised.

## Run internally

Set `ML_SERVICE_TOKEN` to a securely generated random value of at least 32 characters in the server environment; supply the same value to Spring Boot. Never put it in React, source control, URLs or command-line arguments. Then run:

```powershell
.venv/Scripts/python.exe -m app
```

Defaults: `ML_HOST=127.0.0.1`, `ML_PORT=8090`, `ML_MODEL_PATH=artifacts/category.joblib` resolved relative to the service package. The module binds only loopback by default, limits concurrency to 16 and disables request access logs. Explicitly configuring ML_MODEL_PATH requires a trusted local file and sibling metadata.json. Missing/invalid model or missing credentials leaves liveness up, readiness 503 and prediction unavailable; errors expose no file paths.

- GET /health: minimal liveness, 200.
- GET /ready: 200 when model/auth configuration is ready, otherwise 503.
- POST /predict: X-ML-Token header required; JSON description string, normalized minimum 10 characters / raw maximum 10000. Returns categoryCode, actual predict_proba confidence and modelVersion.
- Bad JSON/types/blank/length/extra fields: sanitized 422 without rejected input. Body limit 64 KiB also applies to chunked requests; oversized bodies return 413. Runtime inference failures return generic 503.

Do not publish the port publicly. For separate hosts/containers bind an explicit private interface and restrict network ingress to Spring Boot; use authenticated TLS/mTLS or a private TLS proxy. No CORS policy for browser access is enabled. Apply reverse-proxy body-read/request timeouts, connection limits and rate limits; Uvicorn keep-alive timeout alone is not a slow-upload defense. Descriptions are processed transiently and are not logged or persisted.

## CI

FixFlow ML CI runs for every PR targeting main and every push to main, with no path filter. It installs pinned dependencies, validates data, regenerates the trusted model once, and runs tests including training reproducibility and FastAPI readiness. It requires no database, SMTP, Cloudinary or external inference service. Existing backend/frontend CI are unchanged. If required by branch protection, select `ML checks` after a real workflow run; this change does not configure protection or claim remote success.
