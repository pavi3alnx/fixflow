# REST API index

All protected endpoints use `Authorization: Bearer <JWT>`. Public registration
creates REPORTER only. No demo/bootstrap HTTP endpoint exists. Detailed request
and response contracts remain in the feature documents linked below.

| Endpoint family                                                                                               | Scope and contract                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/auth/register`, `/verify-email`, `/resend-otp`, `/login`, `/me`                                         | Public onboarding/login; authenticated authoritative profile. See [authentication](authentication.md).                                                          |
| `/api/buildings`, `/api/rooms`, `/api/categories`                                                             | Authenticated catalog reads; ADMIN writes. Paginated active/historical semantics: [catalogs](location-category-management.md).                                  |
| `/api/maintenance-requests`                                                                                   | REPORTER creates; owned REPORTER, current TECHNICIAN and ADMIN reads. OPEN-only owner edits, filters and exact timestamps: [requests](maintenance-requests.md). |
| `/api/admin/maintenance-requests/{id}/verification`, `/priority`, `/status`                                   | ADMIN guarded transitions and privileged audit: [admin workflow](admin-workflow.md).                                                                            |
| `/api/admin/maintenance-requests/{id}/assignments`, `/assignment`                                             | ADMIN assignment/reassignment, exact preconditions and episode history: [technician workflow](technician-workflow.md).                                          |
| `/api/technician/maintenance-requests/{id}/accept`, `/start`, `/hold`, `/resume`, `/progress`, `/resolve`     | Current owning TECHNICIAN only. Private repair notes and explicit reporterSummary.                                                                              |
| `/api/maintenance-requests/{id}/confirmation`, `/reopening`, `/reporter-work`                                 | Owning REPORTER decisions and safe current/historical resolution contract: [reporter interface](reporter-interface.md).                                         |
| `/api/maintenance-requests/{id}/comments`, `/attachments`, `/attachments/{attachmentId}/download`, `/history` | Participant-authorized comments/photos/status history. Evidence is associated with assignment episodes: [communication](communication-photos-notifications.md). |
| `/api/notifications`, `/unread-count`, `/{id}/read`, `/read-all`                                              | Recipient-scoped notification records, read state and request accessibility.                                                                                    |
| `/api/admin/technicians`, `/api/admin/users`                                                                  | ADMIN account provisioning/management with protected role/credential fields: [operations](operations-interface.md).                                             |
| `/api/technician/workload`, `/work-history`                                                                   | Own current workload and ended episodes; history does not restore request access.                                                                               |
| `/api/analytics/dashboard`                                                                                    | Authenticated role-derived aggregates; inclusive UTC dates, building/category filters: [metric dictionary](analytics-usability.md).                             |
| `/api/ml/category-suggestion`                                                                                 | REPORTER-only advisory inference; category IDs map to active persisted codes: [ML contract](ml-category-suggestion.md).                                         |

Common outcomes: 400 validation/unsupported input, 401 missing/expired/revoked
authentication, 403 forbidden role, 404 inaccessible/missing records, 409 stale
preconditions or invalid workflow state, 413 upload/body limit and sanitized 503
dependency failure. Unknown protected routes are denied rather than exposing a
generic administrative surface. ProblemDetail responses do not serialize secret
values or private exception details. Never use client-visible updatedAt formatting
as a concurrency token: send the exact API value unchanged.
