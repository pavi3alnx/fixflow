# FF-13 ML category suggestion integration

## Architecture and boundaries

A REPORTER explicitly requests an advisory category for the description through Spring Boot. Spring validates the input and forwards it to authenticated internal FastAPI. FastAPI loads a trusted local scikit-learn pipeline once at startup, normalizes text and returns a stable category code with a genuine uncalibrated predict_proba estimate and model version. Spring validates that response and resolves the code to the current active catalog entry; React offers explicit application. Request creation remains the existing independent REPORTER endpoint and never calls ML. Descriptions are not sent to external AI providers, persisted in the ML service or logged by the feature.

## Dataset, training and evaluation

The [dataset](../ml-service/data/README.md) is original AI-authored synthetic English text: 175 rows, 168 incident groups, 25 rows for each of seven V4 codes. No university/private records were collected. Labels are ELECTRICAL, PLUMBING, HVAC, FURNITURE, NETWORK, CLEANING and OTHER. Category display names and database IDs are not training labels. OTHER is a broad catch-all and ambiguous/multiple faults limit validity.

Exact normalized duplicates are rejected; authored incident groups and token-Jaccard >=0.70 near-duplicates are unioned before splitting. This lexical safeguard cannot eliminate all semantic similarity in small synthetic data. A seed-13013 stratified group-level 75/25 split reserves 42 incidents (six per class) for final evaluation; 133 rows remain for training. Training-only three-fold StratifiedGroupKFold selects C in [1,4] using macro F1. Each fold fits its own TF-IDF Pipeline; lowercase/Unicode/whitespace normalization preserves technical terms, numbers and negations. The selected C=1 model is refit on the training partition only. There is no final refit on test data, class weighting or probability calibration.

Executed synthetic held-out results: accuracy 54.7619%, macro precision 53.4014%, macro recall 54.7619%, macro F1 52.8837%; weighted metrics are equal because test support is balanced. Majority baseline accuracy is 14.2857%. Training CV best macro F1 is 45.0367%. The [full per-class report, confusion matrix and limitations](../ml-service/evaluation/README.md) retain poor results, notably electrical recall 0/6 and weak OTHER performance. No test-driven data edits or parameter retuning were made. These results do not establish real-campus accuracy.

The small committed category.joblib (~139 KB) was generated locally with Python 3.13.15 and the pinned requirements. Model version `ff13-v1-c0240e819054` identifies protocol v1 plus the canonical dataset hash. Artifact SHA, split IDs, dependency versions, errors and metrics are in metadata.json / evaluation/results.json. Canonical dataset hashing and Git LF rules prevent Windows/Linux line-ending-only version changes. Retraining is explicit (`python -m app.training.train`), not an inference/startup side effect. Joblib is executable serialization: both artifact and manifest must be trusted read-only deployment inputs; the hash is not an authenticity proof. See the [service README](../ml-service/README.md) for installation and startup.

## Spring Boot contract

`POST /api/ml/category-suggestion`, authenticated REPORTER only, enforced in SecurityConfig, controller and service. Input: `{"description":"Water is leaking below the bathroom sink"}`. Description is trimmed, nonblank, 10..10000 characters; bad input returns the existing sanitized 400 ProblemDetail. Existing JWT expiry/revocation behavior is unchanged. TECHNICIAN/ADMIN receive 403; anonymous requests receive 401.

Safe response fields: status, categoryId, categoryCode, categoryName, confidence, modelVersion.

| Status | Apply target | Meaning |
| --- | --- | --- |
| AVAILABLE | Current active ID/code/name | Valid actual prediction with estimate >=0.30. |
| LOW_CONFIDENCE | None | Valid model estimate below 0.30; manual selection requested. |
| NO_SUGGESTION | None | Predicted stable code has no active catalog match. |
| UNAVAILABLE | None | Disabled feature, busy transport, missing credentials, offline/timeout, non-200, malformed/oversized/invalid response. |

Advisory fallback responses are 200 with explicit status; no fake category or automatic OTHER is introduced. A genuine OTHER prediction follows normal validation. Confidence must be numeric, finite and within [0,1]; codes must be one of the seven authoritative labels; modelVersion must match a bounded safe identifier. Response text is limited to 8192 bytes. Catalog names/IDs come from the database, never FastAPI. Administrative renames are respected, inactive/missing entries are not selectable, and request submission revalidates the selected active category under existing locks. No numeric seed IDs are assumed and no category/schema is created.

The 0.30 cutoff is a transparent display heuristic, not calibrated probability of correctness. Initial 0.45 suppressed every training example, so training-side confidence inspection informed the lower display policy. Held-out outcomes were not used to choose it. Explicit acceptance, manual override and visible limitations remain necessary.

## Configuration and safety

| Spring environment | Default | Purpose |
| --- | --- | --- |
| ML_ENABLED | false | Explicitly enable optional advisory calls. |
| ML_SERVICE_URL | http://127.0.0.1:8090 | Trusted server-side internal endpoint base. Never derived from user input. |
| ML_SERVICE_TOKEN | empty | Same securely generated >=32-character service token as FastAPI. |
| ML_CONNECT_MS | 500 | Connection timeout, bounded 100..2000 ms. |
| ML_TIMEOUT_MS | 1500 | Total future/body response deadline, bounded 100..5000 ms. |

Java's existing JDK HttpClient is used without a new dependency. Redirects are disabled; a bounded body subscriber prevents oversized responses; pending requests are canceled on deadline; an in-process four-slot semaphore prevents unlimited concurrent inference calls. No database transaction is held open across network inference. Exceptions return safe UNAVAILABLE and are not echoed/logged with descriptions, internal addresses or credentials. Request creation does not share the semaphore or client.

FastAPI defaults to loopback port 8090, requires X-ML-Token for /predict, has no browser CORS or public docs, and disables access logging in the provided launcher. GET /health is minimal liveness; GET /ready returns 503 until credentials and model are valid. Input body <=64 KiB, strict schema string length <=10000, generic validation 422 (without default raw-input echoes), generic inference 503. Uvicorn launcher limits concurrency to 16. Production must restrict ingress to Spring Boot and use private TLS/mTLS/proxy controls, request/body-read timeouts and rate limits. Do not publish unauthenticated ML ingress, enable raw-body debug logging or place service credentials in Vite variables. No external network provider receives inference text.

## Reporter interaction

The existing RequestForm watches description and category selection. Suggestions are requested only by the button after >=10 characters, never every keystroke. Loading disables duplicate suggestion calls while category selection remains usable. AVAILABLE shows the current catalog name and labeled model estimate; Apply suggestion explicitly updates only categoryId. The saved edit-mode category, suggestedPriority, title, location and photos are never implicitly replaced. Manual changes after acceptance are acknowledged.

Changing description aborts pending calls, increments a request generation and hides prior results. Response generation, current text, abort state and session token must still match before showing a result. A newer request or logout cannot apply an older response. Failures, low confidence and inactive categories leave manual selection/submission enabled. Existing authenticated Axios expiry behavior, reporter ownership and photo Blob URL cleanup are reused. React never calls FastAPI directly.

## Verification and CI

Run the service dataset validator, explicit training, then `python -m pytest -q` inside the pinned virtual environment. Python tests exercise actual predictions, seven-class coverage, group/split isolation, duplicate guards, reproducible training, pipeline loading, schema, authentication, readiness, corrupt/missing artifacts and sanitized failure handling.

From frontend: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`. Frontend tests mock only the API boundary and cover explicit acceptance, manual override, low/unavailable states, loading, stale/out-of-order replies, description changes, edit-mode safety, independent submission and session changes; prior authentication/reporter/operations tests remain.

From backend: `.\mvnw.cmd -B clean verify` uses disposable Testcontainers PostgreSQL only. Integration tests cover roles/validation, real active-ID/name mapping, bad codes/confidence/version, deactivation, low confidence, offline/timeouts, confidentiality and manual request creation independent of ML. JDK transport tests use controlled local HTTP, response limits and deadlines.

Opt-in real HTTP smoke: `.\mvnw.cmd -B -Dtest=MlLiveSmokeIT test` after installing/training ml-service. It starts the real local Python service on an ephemeral loopback port with generated disposable credentials, boots Spring on a random port with a new Testcontainers database, calls the authenticated prediction API, stops inference, and verifies manual request creation still succeeds. The test is excluded from Java-only default CI because it needs the Python virtual environment; it cleans up its own process and never touches the developer database. This proves service-to-service HTTP integration, not a browser/SMTP/production deployment E2E.

`FixFlow ML CI` adds an always-reporting `ML checks` job for every main-targeting PR and push to main. It uses Python 3.13, pip caching, pinned dependencies, dataset validation, trusted model generation and pytest/readiness tests without external services. Backend and frontend workflows are unchanged. No path filters can leave a required ML check indefinitely pending. Branch protection changes and remote CI success are not claimed.

No Flyway migration is added or changed; local PostgreSQL, unrelated Docker resources and .vscode remain untouched. Live inference has not been validated on real campus descriptions. Dataset expansion, independent labels and holdout data, calibration, language coverage, multi-fault handling and representative safety review remain necessary before production reliance. No FF-14/FF-15 implementation is included.

## Executed verification results

- Python 3.13.15 isolated install, dataset validation and real training/evaluation completed. All 25 Python tests passed (one upstream Starlette/httpx deprecation warning).
- Backend clean verify: 196 tests, zero failures/errors/skips, BUILD SUCCESS using new Testcontainers PostgreSQL 17 databases. An initial Mockito restubbing error in a new test was fixed; existing suites remained intact.
- Opt-in MlLiveSmokeIT: one additional test passed through actual HTTP Spring/FastAPI with generated credentials. The representative sink-leak description returned PLUMBING with model estimate 0.4028075690; after stopping FastAPI, advisory status was UNAVAILABLE and manual request creation returned 201. This is a smoke example, not an additional untouched evaluation result.
- Frontend npm ci, typecheck, lint, formatting, 118 tests and production build passed. Python CI workflow structure was checked locally; no remote Actions success is claimed.
- Native Chrome fixture-backed review at 390px verified the initial, available, explicitly applied and unavailable states of the real component. Manual selection stayed unchanged until acceptance. Additional browser interaction was interrupted by automatic approval review reaching an account usage limit; loading/low-confidence/race states were verified by automated tests. This review is separate from the real service-to-service smoke. Temporary preview files were removed before commit.
