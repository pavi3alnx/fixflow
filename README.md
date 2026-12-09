# FixFlow

**Intelligent campus maintenance, from the first report to a verified repair.**

FixFlow coordinates maintenance requests across reporters, technicians and
administrators. It replaces disconnected messages with ownership-scoped tracking,
assignment episodes, repair evidence, shared comments and an auditable lifecycle.
It is a portfolio application; no production deployment or external user base is
claimed.

## What it does

| Role          | Capabilities                                                                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reporter      | Register with email OTP, report a building/room issue, upload photos, track owned requests, comment, review public repair summaries/evidence, confirm or reopen repairs, view personal analytics                   |
| Technician    | Verify an administrator-provisioned account, accept/start/hold/resume assigned work, record private progress, upload and select repair evidence, resolve with a separate public summary, view own workload/history |
| Administrator | Verify/reject requests, set official priority, assign/reassign technicians, manage accounts and catalogs, close confirmed repairs, review campus analytics                                                         |

All roles receive persisted in-app notifications. Analytics distinguish current
request states from completed repair episodes and preserve reopened cycles.

Optional category suggestions use the reporter's description through Spring Boot
and a private FastAPI service. A suggestion requires explicit acceptance and can
be overridden. Manual submission works when inference is offline. The model is
TF-IDF plus Logistic Regression trained on a small synthetic dataset: held-out
accuracy was approximately **54.76%**, with zero ELECTRICAL recall on six examples.
This is advisory inference, not a production-validated classifier.

## Architecture and stack

```mermaid
flowchart LR
    Browser[React browser] -->|JWT REST| API[Spring Boot]
    API --> DB[(PostgreSQL)]
    API -->|OTP SMTP| Mail[Mail server or local catcher]
    API --> Photos[Private local storage or Cloudinary]
    API -->|Server-side token| ML[FastAPI inference]
```

- React 19, TypeScript, Vite, Tailwind, React Router, TanStack Query, Axios,
  React Hook Form/Zod and accessible Radix primitives.
- Java 21, Spring Boot 4, Spring Security/JWT, BCrypt, JPA and Flyway V1–V10.
- PostgreSQL 17 for disposable verification; no automatic adoption of existing databases.
- Python 3.13, FastAPI, scikit-learn, TF-IDF/Logistic Regression.
- JUnit/MockMvc/Testcontainers, Vitest/Testing Library, pytest and Playwright/axe.

## Reproducible isolated local setup

Install Git, Java 21, Node 22.12+, npm, Python 3.13 and Docker with Linux
containers. Run these from the repository root (Windows PowerShell):

```powershell
cd frontend
npm ci
npx playwright install chromium
cd ../ml-service
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
cd ../backend
.\mvnw.cmd -B -DskipTests package
cd ..
python scripts/demo.py serve
```

On Linux use `.venv/bin/python`, `./mvnw` (or installed Maven), and
`npx playwright install --with-deps chromium`. Do not retrain the model to start
the demo: the reviewed model and metadata are already committed.

The launcher creates uniquely labeled PostgreSQL and Mailpit containers with
random loopback host ports, a fresh `ff15_...` database and generated credentials.
It starts FastAPI, the packaged backend and Vite as owned local child processes.
It prints the frontend/API/inbox URLs, never passwords, keys or OTPs. It does
not use ports 5432 or 8081, adopt existing containers, or read developer database
credentials. Do not expose this local environment to other machines.

Generated access information is stored only in ignored `.ff15-runtime/state.json`.
Read it locally when demonstrating; never upload it. Logs and private photos are
also ignored. Stop the launcher with Ctrl+C: cleanup checks each container's
exact ownership label and terminates only owned child processes. Never substitute
a broad Docker prune or shared-project teardown. See [demo guide](docs/demo-guide.md)
for startup, account verification, recovery and cleanup details.

### First administrator and OTP

The explicitly gated `ff15-demo` profile verifies the loopback database name,
user, non-5432 port and generated database ownership marker **before Flyway**.
On an empty demo database it creates one pending administrator using normal
registration/password hashing. The account remains disabled until its real OTP
from Mailpit is submitted through `/verify-email`. There is no public bootstrap
endpoint, default password or production registration bypass. Technician accounts
are then provisioned through the existing ADMIN interface and verified normally.

### Individual services and configuration

The isolated launcher configures all endpoints and secrets automatically.
For separately managed environments consult [backend example](backend/.env.example),
[frontend example](frontend/.env.example), [ML example](ml-service/.env.example)
and [architecture/setup](docs/architecture.md). These are templates, not working
credentials; Spring and Python do not automatically import dotenv files.

- Backend: `java -jar backend/target/backend-0.0.1-SNAPSHOT.jar`, with explicit
  datasource, auth, SMTP, CORS, storage and ML environment configuration.
- Frontend: `cd frontend; npm run dev`; set `VITE_API_BASE_URL` to the API origin.
- ML: `cd ml-service; .venv/Scripts/python.exe -m app`; set the server-only
  `ML_SERVICE_TOKEN`, matching the backend. Defaults bind inference to loopback.
- Photos: automated/demo verification uses private local storage, served only
  through authorized downloads. Cloudinary is optional and requires separately
  supplied backend credentials; live Cloudinary behavior is not established by E2E.
- PostgreSQL: Flyway runs at backend startup. Never point a fresh demo or test
  startup at an existing developer database. Existing-database adoption is a
  separate reviewed procedure, not a demo setup step.

## Automated verification

```powershell
cd backend
.\mvnw.cmd -B clean verify
cd ../frontend
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run e2e
cd ../ml-service
.venv/Scripts/python.exe -m pytest -q
```

Backend integration tests use disposable PostgreSQL Testcontainers. Vitest tests
mock API boundaries. Pytest covers FastAPI/model behavior. `npm run e2e` provisions
the isolated real services and runs Chromium against actual React/Spring/SMTP/ML
HTTP flows; no API interception fabricates successful responses. Build the backend
jar before E2E. `npm run e2e:debug` uses headed Chromium. Browser authentication
is memory-only: a full document reload requires signing in again by design.

Playwright raw reports, traces and videos are not published because they can
contain authentication/OTP data. CI exports only credential-free test names and
statuses. [Verification matrix](docs/verification.md) records evidence, actual
outcomes and limitations separately for each testing layer.

## GitHub Actions

Backend CI (Java/PostgreSQL/Maven), Frontend CI (Node/typecheck/lint/format/tests/build)
and ML CI (pinned Python/data/model/tests) remain separate. Browser E2E adds a fourth
workflow with job-owned real services and generated credentials; no repository
secrets are required. All run for PRs targeting main and pushes to main, with no
path filter that could leave required checks pending. Configure required check
names only after observing real workflow runs. Local success is not remote CI proof.

## Screenshots and demonstration

Only genuine captures from the running application belong in `docs/screenshots/`.
See [screenshot inventory](docs/screenshots/README.md), [5–10 minute demonstration](docs/demo-guide.md)
and [technical interview guide](docs/interview-guide.md). All demonstration data
is synthetic; no real identities, passwords, OTPs, tokens or private diagnostic
notes should appear in shared screenshots.

## Documentation

- [Architecture](docs/architecture.md), [database/ER diagram](docs/er-diagram.md),
  [migration safety](docs/database-migrations.md), [REST API index](docs/api-reference.md).
- [Authentication](docs/authentication.md), [reporter](docs/reporter-interface.md),
  [technician](docs/technician-workflow.md), [admin](docs/admin-workflow.md),
  [operations UI](docs/operations-interface.md).
- [Photos/comments/notifications](docs/communication-photos-notifications.md),
  [ML integration/evaluation](docs/ml-category-suggestion.md),
  [analytics definitions](docs/analytics-usability.md).

## Security, limitations and deployment

JWT role checks and service ownership checks remain authoritative. Tokens stay
in browser memory; passwords use BCrypt; OTPs are independently hashed and
bounded by lifetime/attempt limits. Private work logs and administrator audit
reasons are not reporter summaries. Uploaded images are validated and stored
outside public web roots. Never place server credentials in `VITE_*` variables.

This delivery is for isolated local demonstration, not a production-readiness
certification. Production needs HTTPS, private network boundaries, managed
secrets, backups/restores, storage operations, real mail delivery, observability,
abuse monitoring, capacity testing and a separately reviewed administrator
provisioning procedure. The demo profile is disabled by default and must not be
enabled in production. No formal WCAG conformance or model accuracy guarantee
is claimed. No repository-wide application license is declared here; bundled
font licenses are shipped separately under `frontend/public/licenses/`.
