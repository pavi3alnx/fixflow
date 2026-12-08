# FF-12 technician and administrator interfaces

The React frontend replaces the protected operations placeholders using the real Spring Boot contracts. Existing authentication, reporter routes and CI workflows are retained. Backend authorization remains authoritative.

## Routes and workflow

| Role       | Routes                                                               | Behavior                                                                                                                                                                         |
| ---------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TECHNICIAN | `/technician`                                                        | Bounded request totals, recent assignments, pending acceptance and status/priority workload buckets; notifications.                                                              |
| TECHNICIAN | `/technician/requests`, `/technician/assigned`, `/technician/active` | Server-side search, official priority/status/building/category filters, sorting and pagination. Only current assignments are returned.                                           |
| TECHNICIAN | `/technician/requests/:id`                                           | Current assignment, chronological public timeline, protected photos, shared comments and contextual work controls.                                                               |
| TECHNICIAN | `/technician/history`                                                | Paginated own ended assignment episodes, private own work notes, public resolution summary and selected evidence IDs.                                                            |
| ADMIN      | `/admin`                                                             | Bounded per-status totals, attention queues, recent requests and the first three enabled technicians' workloads. No fake trends, SLA scores or institution-wide live monitoring. |
| ADMIN      | `/admin/requests`, `/admin/verification`, `/admin/assignments`       | Persisted request search/filter/sort/pagination; OPEN verification and VERIFIED assignment queues.                                                                               |
| ADMIN      | `/admin/requests/:id`                                                | Public tracking, protected attachments/comments, current assignment, privileged audit and assignment history, workflow dialogs.                                                  |
| ADMIN      | `/admin/technicians`, `/admin/technicians/:id`                       | Search, create, onboarding state, profile updates, enablement/suspension and workload.                                                                                           |
| ADMIN      | `/admin/users`, `/admin/users/:id`                                   | Safe account directory; reporter profile/enablement/suspension updates. Technician edits link to technician management; administrator accounts are read-only.                    |
| ADMIN      | `/admin/locations`, `/admin/categories`                              | Paginated building/room/category search, create, complete updates and deactivation; immutable room parent and category code on edit.                                             |
| Both       | `/{role}/notifications`, `/profile`                                  | Existing shared notification/read controls and account profile; request links follow the current role and backend `requestAccessible` decision.                                  |

Technician actions call the six dedicated PATCH endpoints under `/api/technician/maintenance-requests/{id}`: `accept`, `start`, `hold`, `resume`, `progress`, `resolve`. Start requires acceptance; hold/resume/progress require a started assignment; resolution requires IN_PROGRESS. Hold/progress require meaningful private notes. Accept/start are distinct operations.

Administrator controls use PATCH `/api/admin/maintenance-requests/{id}/verification`, `/priority`, `/status`, `/assignment`, and POST `/assignments`. OPEN verification/rejection and VERIFIED assignment stay separate. Reassignment excludes the current technician and requires a reason. Selection includes only loaded enabled, verified, unsuspended technicians; more pages and selected technician workload are available. Backend eligibility checks resolve races. Supported status actions are RESOLVED to REOPENED, REOPENED to VERIFIED, and CONFIRMED to CLOSED. No administrator resolution/confirmation override is offered.

## API integration and additions

Shared request list/detail/history/comments/attachments and authenticated attachment download endpoints are reused. Audit and assignment episode pages use ADMIN-only history endpoints. Accounts use existing `/api/admin/technicians` CRUD/workload routes. Reference data uses `/api/buildings`, `/api/rooms`, `/api/categories`; no physical delete is introduced.

Small backend additions, with no migration:

- GET `/api/technician/work-history?page=0&size=20`: TECHNICIAN-only controller and service guards; actor ID comes from authentication, never a query parameter. Page 0..100000, size 1..100; endedAt/id descending, repeatable-read count/content snapshot. DTO contains assignmentId, requestId, title, assignedAt, endedAt, resolvedAt, endReason, own repairNotes, reporterSummary, selected evidenceAttachmentIds and requestAccessible. Query and evidence lookup remain episode-scoped. No other technician identity/work logs, privileged reassignment reason or storage credentials are returned. A historical row does not grant former request, comment or photo access. Evidence IDs are metadata, not download authorization; only current accessible requests receive an open-task link.
- GET `/api/admin/users` and `/{id}`: ADMIN-only allowlisted safe identity/profile DTO, bounded pagination, literal name/email search, role/enabled filtering and supported sort. Password hashes, token versions, OTPs and secrets are never serialized.
- PUT `/api/admin/users/{id}`: ADMIN-only controller and service; REPORTER targets only. Reuses profile validation and row locking, exact expectedUpdatedAt, email-verification/suspension activation rules, and token-version revocation on disabling/suspending. Role, email, staff ID, credentials and verification status cannot be changed. Technician/admin targets are rejected.
- Workload responses add `pendingAcceptance`, an exact count of current assignments without acceptedAt. Existing totalActive/breakdown fields retain their meaning. The user repository fetches role with paginated profiles to avoid per-row lazy role queries.

Applied Flyway V1-V10 are untouched. No developer database operation is required.

## Privacy, evidence and concurrency

`repairNotes` remains the private cumulative technician log. The resolution dialog has a separate optional `reporterSummary`, explicitly labeled for reporter sharing; no private text is copied into it. Omitted public summaries remain absent. ADMIN audit reasons are rendered only in ADMIN components. All API text is escaped as React text.

Uploads reuse the existing multipart endpoint with `purpose=REPAIR_EVIDENCE`. JPEG/PNG, nonempty size limits, previews, progress, failure/retry and uncertain-response warnings are retained. Only server-confirmed metadata matching the current technician and assignment is selectable, at most ten IDs; filenames/URLs are never submitted as evidence IDs. Uploaded attachments and explicitly selected final evidence are distinct. Failed resolution retains confirmed uploads. Protected downloads and local preview/download Blob URL cleanup are reused. Historical episode evidence does not bypass request access.

Request actions send the exact backend Instant string unchanged. Account updates send V1's exact LocalDateTime string unchanged, with no appended timezone. Dialogs prevent duplicate submits and dismissal while saving. Success invalidates request/assignment/history/queues, workloads/accounts, notifications and catalogs. On 403/404/409, current data is refetched and resubmission is blocked until the user closes and reviews the record; no silent mutation retry occurs. Inaccessible request/assignment refetches remove sensitive task children. Logout/session expiry cancels queries and clears caches through the existing provider.

Technician creation reuses the existing registration/OTP service, server-assigned role and disabled-until-verified behavior. The UI collects an initial password with existing password rules; it does not manufacture defaults, email passwords, expose verification bypasses or offer unsupported resets. Administrators must share onboarding information privately through an approved process.

## Design and browser review

Figma file `KaIdLCxuz9H3jTRGFbchrF`: technician frames 4:354, 4:849, 9:92, 9:120, 9:148; administrator 4:1303, 4:930, 9:176, 9:214, 9:252, 9:290, 9:328; shared 4:1147, 4:1709. Retrieved design context/screenshots informed the existing petrol sidebar, limestone workspace, typography, cards and compact queues. Exact navigation SVG assets are local; their root 18px admin / 20px technician geometry is preserved. Names/avatars/data remain dynamic. Preliminary screens were adapted to actual supported fields.

Native Chrome fixture-backed responsive review covered administrator dashboard 1440px, administrator queue 1280px, catalog management 768px and technician task details 390px. No page overflow, reported runtime errors or broken images appeared in these views. Tablet tables were changed to stacked records below 900px after review. Browser zoom was used to fit wide CSS viewports into the physical screen; the iframe retained the requested CSS width (1280 can round to 1279 at zoom). Temporary review files and fixture overrides are removed before commit.

This is not a claim of browser-to-live-backend end-to-end verification. Live SMTP onboarding, Cloudinary uploads/downloads and real multi-user browser transitions were not exercised. Backend contract integration tests use disposable PostgreSQL; frontend tests mock API boundaries.

## Verification

From `frontend/`: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`. No dependency changes/upgrades were made. Unit tests require no running backend or services. The full suite includes all 87 existing tests plus 18 operations cases for a total of 105 tests; final results are recorded in the delivery report. Initial concurrent frontend/backend runs had host-contention timeouts; the isolated frontend run passed. Formatting was rerun after removing temporary review files.

From `backend/`: `.\mvnw.cmd -B clean verify` passed 183 tests, zero failures/errors/skips, using newly created Testcontainers PostgreSQL 17 databases. This includes all 178 existing tests plus history actor/episode isolation, role guards, directory confidentiality/concurrency/revocation and pending-acceptance checks. An initial compilation encountered transient missing output classes; the subsequent clean verify succeeded. No local PostgreSQL connection/migration, unrelated container cleanup or existing migration edit was performed.

Unsupported operations remain explicit: arbitrary role/email/credential changes, administrator account edits, password reset, technician specialization/shift/SLA analytics, former-assignment protected downloads without current access, deployments and FF-13 work. CD remains FF-15. Both CI workflow files are unchanged; remote Actions success must be observed independently after a real run.
