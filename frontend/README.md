# FixFlow frontend (FF-10 / FF-11)

React + strict TypeScript + Vite, Tailwind CSS 4, React Router, TanStack Query,
Axios, React Hook Form and Zod. Shared controls follow shadcn/ui's local-source
composition approach (Radix primitives, Slot, CVA and `cn`); no shadcn CLI or
runtime is necessary. Radix provides dialog, mobile navigation and account-menu
keyboard/focus handling. Sonner provides toast feedback. Lucide provides new UI
icons; approved Figma SVGs are bundled locally. Fontsource packages self-host
Manrope, Inter and IBM Plex Mono under their included open font licenses.
Font licenses are also shipped with the app under `public/licenses/`.

## Run

Use Node 22.12+ (tested with 22.19.0) and npm (tested with 10.9.3).

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. Configure `VITE_API_BASE_URL` with the API origin
(default `http://localhost:8081`, no `/api` suffix). Set the backend's existing
`CORS_ALLOWED_ORIGINS=http://localhost:5173`; cookies are not used. Restart Vite
after changing env values. All `VITE_*` values are public bundle configuration,
never secrets. Production must serve both app/API with HTTPS. Configure the web
host to return `index.html` for frontend routes, while routing `/api` to the API
if using a same-origin deployment. No development proxy bypasses CORS.

Do not start the backend against an unreviewed existing database: Flyway runs
on startup. Follow the repository's database adoption instructions or use a
disposable environment. This change does not start, migrate or baseline the
developer's database. See [backend auth contract](../docs/authentication.md).

## Configuration

- `VITE_UNIVERSITY_EMAIL_DOMAINS`: optional comma-separated exact domains, aligned
  with backend `UNIVERSITY_EMAIL_DOMAINS`. Without it the UI defers domain
  validation to the server. It never assumes `.edu` or grants eligibility.
- `VITE_OTP_RESEND_COOLDOWN_SECONDS`: align with backend `OTP_RESEND_COOLDOWN`
  (default 60). The API does not expose a cooldown/expiry configuration endpoint.
  The UI starts a local cooldown after accepted registration/resend; the backend
  remains authoritative. A reload clears this UI timer; premature resends still
  receive the backend's generic response. A 429 honors numeric `Retry-After`
  when readable, otherwise waits 60 seconds. Current CORS does not expose that
  header to cross-origin JavaScript, so the fallback is necessary.

## Authentication and routes

| Route                         | Purpose                                                           |
| ----------------------------- | ----------------------------------------------------------------- |
| `/`                           | Campus maintenance landing page                                   |
| `/login`                      | Sign in with email and password                                   |
| `/register`                   | Public REPORTER registration                                      |
| `/verify-email`               | Six-digit email verification/resend, also for invited technicians |
| `/reporter`                   | Reporter dashboard, counts and recent activity                    |
| `/reporter/requests`          | My Requests with server search, filters and pagination            |
| `/reporter/requests/new`      | Request submission and photo upload confirmation                  |
| `/reporter/requests/:id`      | Request details, history, photos and shared comments              |
| `/reporter/requests/:id/edit` | Owning reporter OPEN-only editing                                 |
| `/reporter/notifications`     | Recipient notification center                                     |
| `/technician`, `/admin`       | Role-specific operations dashboards and workflows                 |
| `/profile`                    | Read-only current-user details and session information            |
| `/unauthorized`               | Authenticated cross-role denial                                   |
| Other paths                   | Not found                                                         |

Registration posts exactly `fullName`, `email`, `studentStaffId`, `department`,
`password`. Confirmation is client-only. The backend requires 12–72 characters
and no more than 72 UTF-8 bytes. No unsupported uppercase/digit/symbol rule is
invented. Public registration never accepts a role. Duplicate registration and
ineligible resends keep the backend's generic 202 message. Login 401 cannot
distinguish unverified, disabled and incorrect credentials: the UI shows the
generic failure and offers verification without asserting account existence.
OTP invalid/expired/exhausted codes share the backend's generic 400. Successful
verification returns to login; it never authenticates automatically.

`POST /api/auth/login` obtains the access token; `GET /api/auth/me` then supplies
the authoritative account/role. Protected content stays hidden while checking
that request. Authorization failures on ordinary API requests do not confer
roles. Backend authorization remains required on every operation. Restore paths
are restricted to a small allowlist for the authenticated role, preventing
external and cross-role redirects.

### Token strategy

Access tokens live **only in module memory**. No localStorage, sessionStorage,
cookies, token URLs, refresh endpoint or refresh logic is used. Reloading or
closing the tab requires signing in again. This intentionally trades persistence
for reduced token exposure at rest; XSS could still read an active in-memory
token. Do not render untrusted HTML, log credentials or enable request-body/
Authorization logging. Use a restrictive deployment CSP and HTTPS.

Authenticated Axios requests attach Bearer tokens. A token-lifetime timer and
API 401 responses clear session state and TanStack Query caches; disabling or
revoking technicians is handled by the API's next 401. Late 401s from an older
session cannot invalidate a new login. Logout cancels queries, clears cached
user data and removes the token. The backend has no logout/revocation endpoint;
logout cannot revoke a token copied elsewhere. Network/server failures do not
pretend a successful login. No authentication mocks exist in the running app.

No editable profile, password reset, social login or remember-me functionality
is provided. FF-11 adds the reporter workspace; technician/admin dashboards
remain future work.

## Reporter workspace (FF-11)

See [reporter interface contracts and limitations](../docs/reporter-interface.md)
for routes, dashboard count queries, full request replacement, upload/retry
behavior, chronological history, shared comments, notifications and decisions.
All reporter screens use the existing authenticated API client and backend
ownership filtering. No reporter ID is accepted as an ownership override.

The dashboard uses paginated `totalElements`, with individual size-1 status
queries instead of loading all requests. Creation saves the request before
uploading photos; the confirmation screen retains failed files for explicit
retry without duplicating the request. Protected photos use authenticated Blob
downloads with object URL cleanup. Resolution decisions send the exact server
timestamp and refresh stale state after 409. Notifications use normal query
refetching, without real-time push.

Use the existing API origin/CORS configuration. Optional public
`VITE_PHOTO_MAX_BYTES` and `VITE_PHOTO_MAX_FILES` align client guidance with
backend photo limits (defaults 5242880 bytes / 20 files). The backend validates
actual content, dimensions, file counts and workflow state. No frontend
Cloudinary, SMTP or database credentials are required.

Reporter details now use the ownership-checked `reporter-work` endpoint for safe
technician identity, public resolution summaries and selected final evidence per
completed episode. Existing private work notes stay private. V10 adds a separate
nullable summary populated only by the technician's explicit `reporterSummary`;
legacy or omitted summaries are shown as unavailable, without guessing. See the
linked contract for pagination, historical episodes and migration compatibility.

### FF-11 verification performed

- The clean lockfile install, TypeScript, ESLint, Prettier, automated tests and
  production build were run. The original 36 FF-10 tests remain in the suite;
  auth tests also mock the new dashboard API boundary.
- V2 references inspected: dashboard `4:93`, report form `4:654`, details
  `4:1709`, notifications `4:1147`, My Requests `9:4`, edit `9:32`, success
  `9:64`. Incomplete frames were adapted to the actual API contracts and existing
  design tokens. Figma was not modified; four navigation SVGs were downloaded
  and retain their original 20×20 dimensions.
- Native Chrome review used isolated, temporary API fixtures in 1440px,
  1280px, 768px and 390px iframe viewports. Dashboard, details/timeline,
  notifications, mobile form, mobile filters and drawer navigation were reviewed.
  The preview reported no horizontal overflow or console/unhandled errors at
  these widths. The temporary review harness was removed before committing.
- API tests verify Bearer-protected Blob downloads, multipart ISSUE_PHOTO
  uploads, exact decision timestamps and 401 session expiry. UI tests cover
  partial upload failure/retry, filters/pagination, stale writes, terminal
  conversations, ownership-safe errors and reporter-only routing.
- Live browser-to-backend/SMTP/Cloudinary integration was not executed. The
  resolution API is covered by disposable PostgreSQL/Testcontainers backend
  tests and frontend API/UI tests. CI workflows and dependencies are unchanged;
  the developer's database was not modified. Legacy mixed work logs remain
  private and are not reconstructed as public summaries.

## Design references

Figma file `KaIdLCxuz9H3jTRGFbchrF`, V2 login `4:2`, registration `4:549`,
verification `4:1624`; shell references `4:93`, `4:354`, `4:1303`, `9:4`.
Tokens are centralized in `src/styles/global.css`. Login keeps the 5/7 split,
440px form content, petrol panel, limestone workspace and local architectural
artwork. Registration adds the two required DTO fields and corrects the Figma
password checklist. OTP adds the missing form/resend controls. Mobile collapses
the artwork to a compact brand header. No fabricated metrics or notifications.

## Verification

To reproduce frontend CI locally, use Node.js 22.12+ and npm, then run from the
repository root:

```powershell
cd frontend
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

### GitHub Actions CI and required checks

- [FixFlow Backend CI](../.github/workflows/backend-ci.yml) independently runs
  Java 21 (Temurin), PostgreSQL 17 and `mvn -B clean verify` in `backend/`, with
  Maven dependency caching. Its existing workflow is unchanged.
- [FixFlow Frontend CI](../.github/workflows/frontend-ci.yml) runs on Ubuntu with
  Node.js 22 and npm caching keyed by `frontend/package-lock.json`. It runs the
  commands above in `frontend/` using the committed lockfile. Each failed command
  fails the job; subsequent checks do not hide failures.
- Both workflows run for pull requests targeting `main` and pushes to `main`.
  They deliberately have no path filters so required checks also report for
  backend-only, frontend-only and documentation-only changes. Workflow-level
  path filters can leave required checks pending indefinitely and block merges.
- Configure main branch protection to require backend `build-and-test` (from
  FixFlow Backend CI) and frontend `Frontend checks` (from FixFlow Frontend CI).
  Select the exact check names shown by GitHub after the first real run. This
  change does not configure repository branch protection or claim a remote run
  has passed.

The repository's `.gitattributes` keeps frontend text and workflow YAML on LF
line endings so Windows checkouts also pass Prettier's formatting check.

Frontend unit tests use jsdom and mock the API boundary. No running backend,
PostgreSQL, SMTP, Docker, Cloudinary, application secrets or `.env.local` file
is required for these CI checks. The frontend workflow grants only
`contents: read` and does not persist checkout credentials.

Deployment/CD is planned for **FF-15**. These workflows only validate changes;
they do not deploy or publish the application.

Tests mock only the API boundary and exercise validation, successful/failed
login, authoritative `/me`, roles, route protection, redirects, initialization,
registration DTOs, OTP paste/verification/resend, throttle states, network and
ProblemDetail errors, session expiry/revocation, logout and sensitive cache
cleanup. They do not claim a live SMTP/PostgreSQL integration test.

For end-to-end API verification use a **disposable** backend environment with
approved university domains, email catcher, independent JWT/OTP secrets and the
configured CORS origin. Register through the UI, read the code from the catcher,
verify, sign in, view profile and sign out. Verify invalid credentials, invalid
and expired codes, token expiry and role restrictions with accounts provisioned
through supported backend mechanisms. Never add public privileged registration.

Responsive review targets: 1440, 1280, 768 and 390px. Check each auth screen,
keyboard/focus behavior, errors, mobile navigation and overflow. These practices
target WCAG 2.2 AA; no formal conformance claim is made.

### FF-10 verification performed

- Frontend typecheck, ESLint, automated tests and production build were run.
- Native Chrome responsive previews reviewed login and registration at 390px,
  registration at 1440px, and verification at 1280px, 768px and 390px. Local SVG
  assets and fonts rendered successfully; the missing favicon was corrected.
- Initial dependency resolution hit an npm 10 internal peer-tree error. A
  temporary `npx npm@11` invocation installed patched Vitest 4.1.12 without
  modifying global npm; the final package lockfile uses the regular npm format.
- Live API/SMTP registration, email delivery, successful login and authenticated
  shell rendering in Chrome were not verified against a running backend. API
  behavior and shell roles were exercised through mocked automated tests.
- Backend files/migrations and the developer's PostgreSQL database were untouched.

## FF-12 operations interfaces

Technician and administrator workspaces now use the real role-scoped request, assignment, workflow, catalog and notification APIs. See [Operations interface](../docs/operations-interface.md) for routes, onboarding, reporter-summary privacy, repair evidence, exact concurrency tokens, user-management boundaries, own work history and verification limits. Both CI workflows remain unchanged; CD remains planned for FF-15.

## FF-13 optional category suggestions

The reporter form can request an advisory category through authenticated Spring Boot, explicitly apply it, or keep choosing manually. Submission remains independent of ML availability. See [ML category suggestions](../docs/ml-category-suggestion.md) for the API, internal service configuration, privacy, actual synthetic evaluation limitations, fallback behavior, CI and verification commands. No ML service token belongs in frontend configuration.

## FF-14 analytics and usability

Reporter, technician and administrator dashboards use the authenticated,
role-scoped PostgreSQL analytics snapshot. Charts cover current statuses,
category/building distributions, created/completed daily trends and authorized
technician workload. UTC date/reference filters persist in the URL, status
cards carry matching list filters, and lists expose date bounds and active
filter feedback. Exact chart tables, explicit refresh/error states and adaptive
grids support keyboard, tablet and mobile use without an added chart dependency.

See [Analytics contracts, metric definitions and verification](../docs/analytics-usability.md)
for role/ownership boundaries, reopened episodes, duration formulas, database
fixtures, responsive review and limitations. Run the frontend CI commands listed
above to reproduce checks. Backend, Frontend and ML CI remain independent;
deployment/CD remains planned for FF-15.

## FF-15 real browser integration

`npm run e2e` invokes the guarded Python launcher and runs Playwright Chromium
against real Spring/PostgreSQL/SMTP/FastAPI services. Package the backend jar and
install the pinned ML virtual environment first; see the [root README](../README.md).
No API interceptors fabricate responses. `npm run e2e:debug` runs headed Chromium;
`npm run demo` keeps the isolated services running for manual review. Unit tests
remain restricted to `src/test/`; browser tests live under `e2e/` and have a separate
TypeScript configuration. Runtime credentials, raw reports and traces stay ignored.
See the [verification matrix](../docs/verification.md) for actual results/limits.
