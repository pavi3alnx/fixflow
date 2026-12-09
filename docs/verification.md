# FF-15 verification evidence

This document distinguishes actual HTTP/database evidence from component fixtures.
Executed local outcomes are recorded below. No local result
constitutes a completed remote GitHub Actions run or production certification.

## Test matrix

| Test / evidence                                           | Roles          | Services / boundary                                                            | Method                                                                                                         | Outcome                                             |
| --------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `AuthIntegrationTests`, `AuthSecurityTests`               | All            | Spring + disposable PostgreSQL, mocked mail                                    | JUnit/MockMvc; JWT/OTP/roles/revocation                                                                        | Passed in 212-test clean verify                     |
| Request/admin/technician/communication integration suites | All            | Spring + PostgreSQL, temporary storage; mocked Cloudinary                      | Real persisted workflow/ownership/concurrency/evidence contracts                                               | Passed in 212-test clean verify                     |
| `AnalyticsIntegrationTests`                               | All            | PostgreSQL exact known records                                                 | Counts, reopened cycles, means, UTC/DST, snapshot consistency and bounded SQL                                  | Passed in 212-test clean verify                     |
| `DatabaseMigrationTests`, context tests                   | Setup          | Fresh disposable PostgreSQL                                                    | V1–V10, constraints/indexes/seed categories and startup                                                        | Passed in 212-test clean verify                     |
| `DemoSafetyTests`, `DemoDatabaseGuardTests`               | Setup          | Target validation; actual disposable PostgreSQL shared comment                 | Reject developer/remote/ambiguous targets and wrong ownership marker before migration                          | Passed (real guard + target validation)             |
| `frontend/src/test/`                                      | All            | React + mocked API boundary                                                    | Vitest validation, workflow, retry, session/cache and chart contracts                                          | Passed: 149 component tests                         |
| `ml-service/tests/test_ml.py`                             | Inference      | FastAPI TestClient + trusted model                                             | pytest model/readiness/auth/validation/reproducibility                                                         | Passed: 25 pytest tests                             |
| `MlLiveSmokeIT`                                           | Reporter       | Actual Spring ↔ FastAPI HTTP + disposable PostgreSQL; mocked SMTP              | Opt-in Java smoke; not included in ordinary Java CI                                                            | Not rerun separately; browser covers real inference |
| `delivery.spec.ts` first test                             | All            | Real Chromium → React → Spring → PostgreSQL + Mailpit + FastAPI + local photos | Real onboarding/OTP, catalog setup, repair/reopen/closure, evidence, notifications, ML failure, analytics      | Passed: real Chromium/HTTP                          |
| `delivery.spec.ts` second test                            | All            | Real HTTP, persisted records                                                   | Ownership, role denial, invalid JWT, stale update, duplicate/reassignment boundaries, invalid files/references | Passed: real Chromium/HTTP                          |
| `delivery.spec.ts` third test                             | All            | Real browser and backend                                                       | Six widths, axe, chart tables, keyboard dialogs/mobile navigation/logout                                       | Passed: real Chromium/HTTP                          |
| `delivery.spec.ts` fourth test                            | Reporter       | Real browser + SMTP + expiring persisted OTP                                   | Expiry and fresh-code verification; 45-second E2E-only OTP lifetime                                            | Passed: real Chromium/HTTP                          |
| Earlier FF-14 visual review                               | Reporter/admin | API fixtures                                                                   | Partial native Chrome review                                                                                   | Historical fixture evidence only                    |
| Cloudinary, external SMTP, production deployment          | Operations     | External accounts/infrastructure                                               | Optional manual review                                                                                         | Not established by local automated E2E              |

## Security and safety review

Inspected HTTP and method-level roles, reporter/current-technician ownership,
JWT expiry/account revocation, BCrypt password hashing, independently hashed OTPs,
bounded verification attempts, narrow CORS, DTO validation, parameterized SQL,
sanitized errors, image validation/private storage, internal ML authentication,
administrator account operations and private/public repair-note separation.
Existing comprehensive JUnit coverage is retained instead of duplicated to inflate
counts. No production authorization bypass or public bootstrap route was added.

The demo-only bootstrap is explicitly gated and checks a generated database
marker before migration. Its first administrator still needs real received OTP
verification. The marker check initially used PostgreSQL's non-shared comment
function; actual startup refused migration, and a database-backed regression test
now checks the shared database comment lookup and mismatched markers.

`python scripts/check-secrets.py` reports paths/line numbers only for credential
patterns and literal sensitive configuration. It does not prove absence of all
secrets, scan history, validate external account rotation or replace professional
security review. Test-only credentials in existing CI/integration fixtures are
disposable, not production defaults. Generated runtime keys/passwords are ignored.

The launcher never consumes a developer datasource. PostgreSQL and Mailpit use
new unique container IDs/labels, loopback random ports and no shared volumes.
Cleanup verifies exact ownership labels and terminates only child process objects.
No developer database, existing 8081 listener or unrelated Docker container is
used for verification. `.vscode/settings.json` must remain byte-for-byte unchanged.

## Artifact policy

Raw browser traces/video/screenshots-on-failure are disabled to avoid leaking
passwords, OTPs, JWTs or private notes. Raw JSON reports and service logs remain
ignored locally. The CI artifact contains only sanitized test names/statuses.
Intentional portfolio captures are taken only on safe synthetic-data screens and
must be visually inspected before committing. A screenshot is evidence only of
the screen actually captured, not a claim that every workflow passed.

## Limits

The classifier remains a limited synthetic-data baseline. Browser verification
targets Chromium, not every browser/OS or assistive technology. Axe/keyboard checks
are not a WCAG certification. Local private storage does not establish live
Cloudinary integration. SMTP catcher verification does not establish real mail
deliverability. Production hosting, TLS, load/capacity, backup/restore operations,
monitoring and a production administrator-provisioning review remain separate work.

## Demonstrated defects fixed during integration

- A 404 current-assignment refetch retained old TanStack Query data. After a
  resolved request was reopened/reverified, the administrator page rendered the
  ended assignment and hid fresh assignment controls. OperationsDetails now
  treats 404 as absence even when cached data exists; a focused Vitest regression
  reproduces that cache state. Other failures still show their existing errors.
- Short OTP lifetimes were described as zero minutes in SMTP mail. Lifetime text
  now uses exact seconds, with a 45-second regression test.
- The new disposable guard initially queried the ordinary comment catalog rather
  than PostgreSQL's shared database comment catalog. It refused startup; the
  corrected shared-comment lookup has a real PostgreSQL regression test.
- Launcher readiness waits for PostgreSQL's final TCP server, not its temporary
  image-initialization socket server. On Windows, Java's PATH shim can leave a
  detached JVM; the launcher resolves the actual java.home executable and runs a
  private jar copy. These are FF-15 environment fixes, not changes to existing
  developer resources.

## Executed local checks - 9 December 2026

- Java 21: `mvnw.cmd -B clean verify` passed **212 tests**, zero failures,
  errors or skips, including four new FF-15 safety/mail tests. PostgreSQL
  Testcontainers applied fresh V1-V10 schemas; existing test suites were preserved.
- Node 22.19/npm 10.9: `npm ci` passed from the updated lockfile with zero npm
  audit vulnerabilities reported. Typecheck (including browser tests), ESLint,
  Prettier check, **149 Vitest tests** across seven files and production build passed.
  Rollup emitted only existing dependency annotation notices, not build failures.
- Python 3.13.15 pinned ML virtual environment: **25 pytest tests passed**, with
  the existing Starlette/httpx deprecation warning. Dataset validation read 175
  samples, 168 leakage groups and seven classes. The FF-13 dataset, model and
  evaluation artifacts were not changed/retrained for delivery.
- New dependencies are development-only: Playwright **1.65.2** and axe Playwright
  **4.14.1**. Installed Chromium is **159.0.8154.6** (Playwright build 1255).
- The complete real browser three-role workflow passed during integration. Final
  suite outcomes, responsive/axe results and remaining limits are recorded below.
- `MlLiveSmokeIT` was not rerun separately in FF-15; the real browser workflow
  exercises Spring-to-FastAPI inference and actual inference-process failure instead.
- The three pre-existing CI workflows and V1-V10 migrations remain byte-for-byte
  unchanged. The new Browser E2E workflow is locally reviewable but no successful
  remote GitHub Actions run is claimed before one completes.

## Final browser outcomes

The complete suite passed **4 tests, zero failed and zero skipped**, on Chromium
159.0.8154.6. These are real services, not API fixtures. The first test contains ten
named workflow steps covering OTP onboarding, three roles, persisted requests and
photos, two repair episodes, reopening, confirmation/closure, rejection,
notifications, exact analytics and actual inference-process failure/manual fallback.
The second verifies missing/invalid JWT, wrong role/owner/technician, stale updates,
duplicate assignment, reassignment access loss, redacted former-request notification
IDs, invalid purpose/image/oversize uploads, cross-episode evidence and account
suspension/JWT revocation including browser session clearing. Duplicate registration
retains the real generic 202 response.

The third checks all role dashboards, reporter form, administrator request list
and technician details at 1440/1280/1024/768/390/320 pixels, plus chart tables,
keyboard dialog Escape/focus restoration, mobile navigation and logout. Axe found
zero violations for the selected WCAG A/AA tags on the three desktop dashboards.
The fourth waits for the real 45-second E2E OTP to expire, checks its rejection,
retrieves a different received replacement and verifies through the normal UI.

Narrow-screen verification found intrinsic file-input/grid overflow in the reporter
form at 320px. The photo-selection grid now uses a shrinkable column and upload
controls fit available width; the same unchanged no-overflow assertions pass.
Ten genuine PNG portfolio captures use safe synthetic data; screenshots are
reviewed separately from machine assertions. No passwords, OTPs, JWTs or private
work logs are intentionally included.

All three existing CI configurations are preserved. The added Browser E2E workflow
runs on every main-targeting PR/main push and manual dispatch. YAML is parsed by
Prettier and its commands mirror the local launcher; a remote Linux workflow run
has not yet completed and is not claimed. Linux execution, non-Chromium browsers,
full assistive-technology review, external mail delivery, live Cloudinary and
production hosting remain unverified. The local demo is reproducible under the
documented prerequisites; this is not a production-readiness certification.
