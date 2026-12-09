# FF-14 analytics metric dictionary and contracts

This dictionary defines the implementation before query construction. All values come from persisted PostgreSQL data, with no placeholder statistics.

## Scope and dates

One authenticated GET `/api/analytics/dashboard` returns one repeatable-read, read-only snapshot. Controller and service require REPORTER, TECHNICIAN or ADMIN. Actor identity is derived only from authentication; caller-supplied user IDs cannot widen scope. Reporter request populations are owned requests; administrator populations are campus-wide; technician current populations require an own assignment with ended_at IS NULL. Technician historical repair populations require assignment.technician_id = authenticated actor and never return former-request details, private notes or attachment access.

Optional filters: from/to inclusive ISO dates (both or neither), buildingId and categoryId (positive existing reference IDs, including inactive historical references). Defaults: last 30 UTC dates including today; maximum 90 inclusive days. Reversed, partial or future ranges are rejected. Request cohorts use `[from 00:00 UTC, day after to 00:00 UTC)` on created_at. Repair cohorts independently use the same interval on resolved_at. UTC days are always 24 hours, unaffected by local daylight-saving transitions.

## Metrics

| Metric                                           | Population and calculation                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Total requests                                   | Distinct request IDs created in the period for reporter/admin. Technician: all current own assignments, irrespective of age; date selection never hides old outstanding work. Reference filters apply.                                                                                                                                                          |
| Status distribution                              | Each matching request counted once by its current persisted status; all ten statuses returned, with zeros where absent.                                                                                                                                                                                                                                         |
| Outstanding                                      | Current OPEN, VERIFIED, ASSIGNED, IN_PROGRESS, ON_HOLD or REOPENED within the request population. RESOLVED awaits confirmation and is separate; CONFIRMED, CLOSED and REJECTED are excluded.                                                                                                                                                                    |
| Outstanding urgent                               | Outstanding requests with official priority URGENT; suggestedPriority is never used.                                                                                                                                                                                                                                                                            |
| Awaiting verification / assignment / active work | OPEN / VERIFIED / sum of ASSIGNED, IN_PROGRESS, ON_HOLD in the request population. Action links must include the same creation/reference filters; technician scope remains server-enforced.                                                                                                                                                                     |
| Pending acceptance                               | Current assignments without accepted_at in the matching request population; no exact-list link is implied.                                                                                                                                                                                                                                                      |
| Closed requests                                  | Current CLOSED request count, not a completed repair count.                                                                                                                                                                                                                                                                                                     |
| Completed repairs                                | Durable assignment episodes with end_reason=RESOLVED, nonnull ended_at/resolved_at, resolved_at>=assigned_at, ended_at>=resolved_at; resolved in the selected period. Reporter: own requests; technician: own episodes; admin: all. REASSIGNED/unfinished episodes excluded. Reopened cycles count separately.                                                  |
| Mean repair duration                             | Arithmetic mean seconds from started_at to resolved_at for completed episodes with valid nonnull started_at>=assigned_at and resolved_at>=started_at. Includes held time (elapsed duration, not active labor). Returns null with sample count 0 when insufficient data.                                                                                         |
| Mean first resolution                            | Reporter/admin only: arithmetic mean seconds from request.created_at to its first-ever valid completed episode's resolved_at, if that first resolution falls in the selected period and is >=created_at. Each request contributes once; later reopened repairs never become a new first resolution. Technician: not applicable. Separate sample count returned. |
| Created trend                                    | Requests created per UTC day in the period. Reporter/admin ownership scope; technician only requests currently assigned to that actor (not all historical request submissions).                                                                                                                                                                                 |
| Completed trend                                  | Completed repair episodes grouped by resolved_at UTC day; same episode scope as completed repairs. All dates in the selected period returned, including real zeros.                                                                                                                                                                                             |
| Category/building                                | Current reference labels/codes and stable IDs for the matching request population, retaining inactive/renamed references. No private room details. Large distributions show top 20 groups plus an explicitly aggregated remainder.                                                                                                                              |
| Administrator workload comparison                | Current assignment counts by technician/status across all creation dates, with reference filters; top 20 technicians with active assignments, deterministic ordering, plus total technician count. No email/private work logs. Not returned to other roles.                                                                                                     |

Durations never use updated_at. No interval is invented for missing timestamps. Existing database constraints already prevent many invalid pairs; SQL defensively excludes invalid legacy pairs. First-resolution and repair-duration means intentionally use different populations and are labeled separately. Total requests cannot be inflated by joins to multiple historical assignments.

## Query strategy

Database-side grouped/conditional aggregates and EXISTS predicates, no loading full request/history tables. Bounded UTC trend generation is performed over aggregate day rows. No analytics row locks. Existing request reporter/created, status/created, category/location and assignment technician/current/request-time indexes are retained. No speculative V11 migration or materialized view is planned; measure query plans with representative production volume before adding indexes.

## HTTP response contract

`GET /api/analytics/dashboard?from=2026-11-01&to=2026-11-03&buildingId=10`
uses the existing Bearer JWT. There is no caller-selectable role, reporter or
technician scope. Omit both dates for the default period. Building/category IDs
are optional and validated against persisted references; inactive IDs are valid.
Status/priority grouping controls are deliberately not offered: the status
breakdown and official outstanding-urgent count already have defined populations.

| Field                      | Contract                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scope`, `generatedAt`     | Authenticated role and snapshot generation instant                                                                                                                              |
| `from`, `to`, `timezone`   | Inclusive dates and literal `UTC`                                                                                                                                               |
| `buildingId`, `categoryId` | Applied reference ID or null                                                                                                                                                    |
| `summary`                  | Integer `totalRequests`, `outstanding`, `outstandingUrgent`, `pendingAcceptance`, `awaitingVerification`, `awaitingAssignment`, `activeWork`, `resolved`, `confirmed`, `closed` |
| `resolutions`              | Integer `completedRepairs`, decimal/null `repairSeconds`, integer `repairSamples`, decimal/null `firstResolutionSeconds`, integer `firstResolutionSamples`                      |
| `statuses`                 | All ten `{key,count}` entries in enum order                                                                                                                                     |
| `categories`, `buildings`  | Up to 20 `{id,code,name,count}` groups and one combined remainder with null ID and reserved `__REMAINDER__` code; counts still sum to total requests                            |
| `trends`                   | Every UTC date in order as `{date,created,completed}`; 1?90 rows                                                                                                                |
| `workload`                 | ADMIN only, otherwise `[]`: up to 20 `{technicianId,name,assigned,inProgress,onHold,pendingAcceptance,total,totalTechnicians}` rows                                             |

No notes, audit reasons, request descriptions, email addresses, room details,
credentials or attachment identifiers are serialized. Technician historical
aggregates do not authorize formerly assigned request reads. Existing request
and authenticated photo authorization remains independent and unchanged.

Unauthenticated calls return 401; unsupported authorities are denied by HTTP and
method security. Malformed/partial/out-of-bounds dates and nonpositive/malformed
IDs return 400. Unknown reference IDs return a sanitized 404. Other errors use
the existing sanitized ProblemDetail handler. Responses retain existing
Spring Security no-store headers.

## Frontend behavior

All three overview dashboards embed the shared analytics module. Dedicated
`/reporter/analytics`, `/technician/analytics` and `/admin/analytics` routes use
the same role guards; the administrator sidebar includes Analytics. Existing
recent requests, notifications, workflow controls and directory links remain.

TanStack Query uses the authenticated Axios client. Zod validates the complete
response, matching scope, selected filters, unique status entries, distribution
totals, complete date buckets and duration/sample consistency. Invalid responses
show a retryable error; missing values are never filled with invented metrics.
Initial loading shows no counts. Refresh is explicitly announced; a failed
refresh hides old metrics instead of presenting them as fresh. Session expiry
cancels queries and clears sensitive cached data through the existing auth flow.
Reporter and operations mutations invalidate analytics as well as request data.

Filters use real inclusive UTC ranges, 7/30/90-day presets, building/category
selection and reset. Applied values live in URL query parameters (`a_from`,
`a_to`, `a_building`, `a_category`), so browser back/forward restores them.
Catalogs remain paginated; more-options/retry controls work independently of
select labels. A selected historical reference remains visible even when the
active catalog no longer lists it.

Cards link only to exactly representable request populations: date/reference
filters travel with reporter/admin status links; technician current-work links
omit creation dates. Outstanding, pending acceptance and completed-episode cards
are not misleading links to a single-status list. Existing lists now expose
UTC creation bounds, active-filter feedback and loading feedback. Search still
matches title/description on the server, sorting/pagination stay server-driven,
filter changes reset the page, and clear-all removes date constraints too.

Charts use native SVG paired daily bars and semantic table-based horizontal
bars for status/category/building and administrator workload. No chart package
was added. Exact values remain available in visible group rows and a keyboard
expandable daily data table. Legends name both series, dates remain readable
HTML text outside the SVG, native titles expose individual bar values, and
zero-only datasets show honest empty states. Durations include units and sample
counts. The design keeps the existing petrol/copper palette, local fonts,
shared cards, page headings and Figma-sourced navigation assets.

## Database verification fixtures

`AnalyticsIntegrationTests` creates only a disposable Testcontainers PostgreSQL
database and migrates V1?V10 into it. It never uses the developer database.
The principal fixture has ten owned requests, exactly one in each supported
status, and one other reporter's request. Expected reporter/admin totals are
10/11, outstanding 6/7 and official outstanding urgent 1/2. Suggested urgency
cannot inflate the official metric. Category/building sums equal the same
request population, including renamed/deactivated references.

One reopened request has two completed repairs (3,600 and 7,200 elapsed seconds)
and another request has a separate 14,400-second repair. A reassigned episode
is excluded. Reporter/admin completion count is 3, repair mean 8,400 seconds
(3 samples), and first-resolution mean 102,600 seconds (2 requests). The own
technician sees 2 repairs averaging 5,400 seconds and 3 current assignments;
a later reporting period never hides those older current assignments. A
completion-only period distinguishes subsequent repairs from first resolutions.

Other cases verify empty/null means, database timestamp constraints, invalid
lifecycle pairs, inclusive UTC midnight boundaries and both instants in the
November DST repeated hour, zero buckets, date/ID validation, denied access,
private-field omission, a committed concurrent insert between aggregate queries
and bounded SQL calls as request volume grows. Large distributions retain exact
totals through an explicit remainder; administrator workload stays bounded at
20 rows with the true technician-population count.

The endpoint executes a fixed number of aggregate queries (8 reporter, 7
technician, 9 administrator; up to two extra reference-existence queries), not
one query per request or group. This is a bounded-query assertion, not a
production latency benchmark. Measure PostgreSQL plans and real cardinalities
before adding indexes or caching; the first-resolution aggregate necessarily
examines historical completion data to identify the true first episode.

## Reproducing verification

With Docker running, from `backend/`:

```powershell
.\mvnw.cmd -B clean verify
```

From `frontend/` (Node 22 and the committed npm lockfile):

```powershell
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

Frontend tests exercise all role scopes, actual API parameter/response contracts,
filter/preset/reset behavior, precise card/list navigation, empty/loading/error
and retry states, cache invalidation, session expiry, chart alternatives and
keyboard dialog behavior. API-boundary fixtures are test-only; they do not
establish live frontend-to-backend connectivity.

The existing Backend, Frontend and ML CI workflows remain unchanged. New Java
and Vitest tests are discovered by the existing verification commands. No
runtime dependency, schema migration, ML model/dataset change or deployment
step was introduced. CD remains FF-15 work.

## Verification record and limits (9 December 2026)

- Backend `clean verify`: **208 tests passed**, including 12 new PostgreSQL-backed analytics tests, with zero failures/errors/skips. All 196 pre-existing tests remain included. Testcontainers applied V1?V10 only to disposable databases; the developer PostgreSQL database was not accessed or altered.
- Frontend `npm ci`, typecheck, lint (zero warnings), format check, **148 tests** across 7 files and production build all passed. The dependency manifests and lockfile are unchanged.
- Figma references inspected read-only: `9:366`, `4:93`, `4:354`, `4:1303`, `4:930`. Existing visual tokens and local assets were reused; only the exact Figma analytics navigation icon was added.
- Native Chrome review used the actual React App with explicitly labeled API-boundary fixtures, not a running backend. Reporter overview frames were inspected at 1440, 1280, 1024, 768, 390 and 320px, and the administrator overview at 1440px. Frame measurements showed no horizontal document overflow (scrollbar width reduces the CSS content viewport). Desktop chart labels were checked; shrinking SVG dates were replaced with readable HTML labels.
- The user stopped Computer Use with the physical Escape key before the remaining technician/details/forms/gallery/notification and manual error/retry review. Those browser interactions and the full screen-by-width matrix remain unverified. Fixture review does not prove live API integration. Temporary browser harness files were removed.
- Automated semantic/keyboard checks cover labeled controls, chart tables, dialog Escape/focus restoration and role routing. No WCAG certification, screen-reader audit or production performance benchmark is claimed.

There is no export, SLA, comparison percentage, cross-role drill-down or
historical attachment access in this scope. Duration is elapsed time including
holds, not measured active labor. Current request cohorts and repair event
cohorts intentionally differ. Workload comparison is explicitly capped at the
20 busiest technicians; distribution remainders preserve complete request totals.
Future tuning should use measured PostgreSQL plans and observed request volume;
no speculative cache, rollup table or new index was introduced.
