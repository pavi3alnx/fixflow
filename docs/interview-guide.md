# Explaining FixFlow accurately

## 30 seconds

“FixFlow is a campus maintenance application with reporter, technician and
administrator workspaces. A report moves through verification, assignment,
repair and reporter confirmation, with photos, comments and notifications. I
focused on authorization, reliable state transitions and reproducible testing.
The optional classifier suggests a category; users remain in control.”

## 60 seconds

“React and TypeScript provide role-specific interfaces, while Spring Boot owns
the business rules. PostgreSQL stores requests and separate assignment episodes;
Flyway versions the schema. JWT roles are checked at the HTTP boundary and
ownership is enforced again in services and queries. Exact update timestamps
prevent stale changes. Private technician notes are separated from the public
repair summary. FastAPI serves a small TF-IDF/Logistic Regression model behind
Spring Boot, so service credentials never enter the browser. Tests distinguish
database integration, component fixtures and real three-role browser workflows.”

## Two-minute architecture walkthrough

Start with the browser: React Router protects navigation, TanStack Query handles
server data/cache invalidation, and forms use React Hook Form/Zod. These client
checks improve feedback; they do not replace server validation or authorization.

Follow a request into Spring: controller validation produces DTOs; transactional
services enforce role, ownership and status rules; repositories persist entities.
Reporters own their requests, technicians see current assignments and their own
historical aggregate work, and administrators coordinate campus operations.
Optimistic preconditions use exact microsecond timestamps alongside row locks
for competing workflow writes. Reassignment ends an episode; reopening preserves
completed work and creates another legitimate repair cycle.

Then describe boundaries: photos are validated and stored privately, downloaded
only through authorized APIs. OTP emails use SMTP, independent OTP hashing and
bounded attempts/lifetimes; passwords use BCrypt. JWTs expire and account changes
invalidate them. Shared comments/public summaries are deliberately distinct from
private technician logs and administrator audit reasons.

Finally, discuss inference and evidence: TF-IDF/Logistic Regression is inexpensive
and suitable for a small text baseline, but its synthetic held-out accuracy is
only about 54.76%, and ELECTRICAL recall was zero on six examples. It is advisory,
requires explicit acceptance and fails safely to manual selection. Analytics use
database aggregates, UTC bounds and one read snapshot. Testcontainers verifies
known persisted metrics; Playwright exercises real HTTP/SMTP flows in an isolated
stack. Describe only test outcomes actually recorded in the verification matrix.

## Engineering decisions to discuss

- **PostgreSQL/Flyway:** relationships, constraints, foreign keys, stable category
  IDs and forward-only migrations; no automated baseline of an unknown database.
- **JWT/RBAC:** narrow CORS, memory-only browser tokens, HTTP plus service checks,
  reporter ownership, current technician access and revocation after suspension.
- **Assignment lifecycle:** completed episodes survive reopening; reassignment
  removes former-technician access to request details and attachments.
- **Public/private notes:** legacy combined repair notes cannot safely become a
  public summary. V10 introduced an explicit summary with compatibility tests.
- **Photos:** type/signature/size/dimension validation, private local keys or
  server-side Cloudinary credentials, authorized downloads and Blob URL cleanup.
- **Analytics:** official outstanding urgency, all ten current statuses,
  completed RESOLVED episodes, start-to-resolution elapsed means including holds,
  and creation-to-first-resolution means with distinct sample populations.
- **Testing:** JUnit/MockMvc with disposable PostgreSQL, Vitest mocked API tests,
  FastAPI pytest, real Spring/FastAPI smoke and full browser integration are
  different evidence layers. Passing a fixture test is not a deployed-system test.
- **CI:** preserve independent checks and add isolated browser E2E without
  reusable secrets or raw authentication traces in artifacts.
- **Safe delivery:** random ports, generated credentials, label-checked cleanup,
  a pre-Flyway database ownership guard and OTP-verified demo-only bootstrap.

## Honest next improvements

Collect consented, representative maintenance data before making accuracy claims;
improve weak classes and calibrate confidence. Measure query plans and real load
before adding indexes or caches. Add broader browser/platform coverage,
screen-reader review, operational monitoring, backup/restore exercises and a
reviewed production deployment/administrator provisioning process. Do not claim
live external users, a deployment, WCAG certification or production readiness
without evidence.
