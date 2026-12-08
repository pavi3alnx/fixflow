# FF-11 reporter interface

The reporter workspace uses the existing authenticated Axios client, TanStack
Query, React Hook Form and Zod. No new dependencies or secrets are required.
V10 adds a nullable public resolution summary; Java/Spring authorization remains
authoritative.

## Routes and data sources

| Route                         | Purpose                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `/reporter`                   | Own request counts, recently updated requests and notifications                    |
| `/reporter/requests`          | Search, status/official-priority/location/category filters, sorting and pagination |
| `/reporter/requests/new`      | Report an issue, then upload selected photos                                       |
| `/reporter/requests/:id`      | Details, history, photos, comments and reporter decisions                          |
| `/reporter/requests/:id/edit` | Full editable-field replacement, OPEN only                                         |
| `/reporter/notifications`     | Paginated recipient notifications and read actions                                 |

These routes are nested under the REPORTER guard. Other roles cannot reach
them through direct navigation. Existing authentication, profile, role homes
and logout remain intact. The existing login restore allowlist still returns
the reporter to their dashboard; it does not accept arbitrary return URLs.

Dashboard total and recent requests come from
`GET /api/maintenance-requests?page=0&size=5&sort=updatedAt,desc`.
Each status count uses a separate `status=...&size=1` query's `totalElements`.
All ten supported statuses are shown individually. Records are not downloaded
to calculate counts and no dashboard endpoint is invented. Counts are separate
reads, so concurrent backend transitions can temporarily produce a cross-count
snapshot that differs from the total. Normal refetching reconciles them.

Lists use zero-based pages, size 10 and supported server sorts. Catalog choices
use active-only building/category lists and `/api/rooms?buildingId=...`; users
can load additional catalog pages. Changing a building resets the room. The
backend derives the reporter from authentication; no reporter ID is sent as
a listing filter or writable request property. Missing/inaccessible details
use the same UI message. Child resources are fetched only after details load.

## Creating and editing requests

POST/PUT `/api/maintenance-requests[/{id}]` sends exactly title, description,
buildingId, optional roomId, categoryId and suggestedPriority. Title and
description are trimmed and capped at 200/10000 characters. Priority suggestion
accepts LOW/MEDIUM/HIGH/URGENT and is visibly separate from official priority.
Room omission is an explicit building-wide issue. Inactive building/category
selections require replacements; an inactive room is cleared to building-wide
and can be replaced with an active room. The server revalidates availability.

Only OPEN requests expose editing. PUT replaces the editable fields and never
writes creation timestamps, priority, ownership or workflow fields. A 409
refreshes the request and reports changed state. FF-06 has no concurrency token
for content edits: valid concurrent OPEN edits still follow its last-write-wins
contract. There is no deletion, cancellation or ML category suggestion.

## Photos and partial success

Creation persists the request first and displays its actual numeric ID. The
selected files then upload sequentially as multipart `file` and
`purpose=ISSUE_PHOTO` to `/api/maintenance-requests/{id}/attachments`.
Selection, upload progress, server-confirmed success and failure are distinct.
Saving disables repeat form submissions. A failed photo never recreates the
request; only its upload is retried. Confirmed uploads are never retried.

An interrupted response can leave an upload's outcome unknown because the
backend does not provide an upload idempotency key. The UI explicitly directs
the user to check the request gallery before retrying. Files remain in memory
on the submission confirmation screen and are lost when leaving/reloading;
there is no durable background upload queue or unsupported deletion API.

Leaving the page aborts in-flight browser upload requests and stops the remaining
queue, including after logout/session changes. Cancellation does not roll back
a request or photo already committed by the server. Refreshing request details
also refreshes its history, comments and photo metadata.

The default guidance is JPEG/PNG, 5 MiB per file and 20 files per request.
Optional public build-time `VITE_PHOTO_MAX_BYTES` and `VITE_PHOTO_MAX_FILES`
must be aligned with server PHOTO_MAX_BYTES/PHOTO_MAX_FILES; no public limit
discovery endpoint exists. Server MIME/signature/dimension/pixel/count and
servlet limits remain authoritative. These variables contain no credentials.
Storage accounts and SMTP are backend configuration only.

Gallery metadata is paginated. Image bytes are retrieved using Bearer-authenticated
Axios `responseType: blob` requests, validated as JPEG/PNG, and displayed through
temporary object URLs. Requests are aborted and URLs revoked when views unmount;
selected-file preview URLs are also revoked. Protected endpoints are never used
directly as image sources and provider URLs are never exposed. Repair uploads
are separated by assignmentId, with unknown legacy episodes labeled explicitly.

## History, comments and decisions

History uses the backend's chronological changedAt/ID order and load-more pages.
Each event shows actual previous/new statuses and persisted timestamps. Reopened
cycles remain separate events; future transitions, actors and private reasons
are not fabricated.

Shared comments load chronologically and post plain text (1–5000 trimmed
characters). Role and timestamp are displayed from the DTO, without invented
author names. CLOSED/REJECTED conversations are read-only. Comments are shared;
there are no internal controls or edit/delete actions.

Only RESOLVED requests expose confirmation/reopening dialogs. PATCH
`/{id}/confirmation` sends the exact untouched updatedAt string as
expectedUpdatedAt. Reopening uses `/{id}/reopening` with the same token and
`notes` (a meaningful 5–2000-character reason). Confirmation notes are optional,
up to 2000 characters. A 409 refreshes current details and blocks retry in the
stale dialog until it is closed and reviewed. Confirmation means CONFIRMED,
never automatic CLOSED. Decisions invalidate request lists/counts/details/history
and notification queries. Backend resolution preconditions remain mandatory.

## Notifications

The notification center uses recipient-scoped list/unread-count/read/read-all
APIs. All/unread filtering and pagination are server-side. Request navigation
is offered only when requestAccessible is true and requestId is present.
Safe backend envelope title/message text is rendered without private previews.
Read actions invalidate notifications and the sidebar badge. Standard Query
focus refetching/staleness applies; there is no WebSocket or real-time claim.

## Authorized assignment and resolution contract

`GET /api/maintenance-requests/{id}/reporter-work?page=0&size=20` is REPORTER-only.
The controller independently checks request ownership, and the service queries
by the authenticated reporter ID before reading any assignment/evidence. Missing
and unowned requests return the same 404. ADMIN/TECHNICIAN cannot use this route;
their existing assignment APIs and policies remain unchanged. A caller-supplied
reporter ID cannot change ownership.

The response is an explicit allowlist:

```json
{
  "currentAssignment": {
    "assignmentId": 18,
    "technician": { "id": 42, "fullName": "Example Technician" },
    "assignedAt": "2026-12-08T09:00:00Z"
  },
  "currentResolutionAssignmentId": null,
  "resolutions": {
    "content": [],
    "page": 0,
    "size": 20,
    "totalElements": 0,
    "totalPages": 0
  }
}
```

currentAssignment is null if no active assignment exists. Completed resolution
items have assignmentId, technician (ID/name only), resolvedAt, nullable summary,
and evidence metadata (id, filename, mediaType, sizeBytes, createdAt). Only durable
assignment_evidence selections are returned, never all uploads. The read also
checks request, uploader, purpose and upload episode consistency before exposing
evidence; legacy null upload episode IDs remain supported through their durable
selection links. Protected download authorization is unchanged.

The resolutions envelope uses zero-based pages (size 1 to 100, default 20; page
0 to 100000), ordered by resolvedAt then assignment ID ascending. A repeatable-read
transaction provides a consistent per-response view without locking workflow
writes. Reads do not change request concurrency tokens or publish notifications.
currentResolutionAssignmentId identifies the latest completed assignment only
when the request is RESOLVED, CONFIRMED or CLOSED. After reopening it is null;
old episodes remain historical, including while another technician is assigned.
Reassigned unfinished episodes are not presented as completed resolutions.

The UI renders returned current identity, resolution timestamps, plain-text public
summaries and selected evidence separately for each completed episode. Each
selected photo uses the existing authenticated Blob component and URL cleanup.
It distinguishes no assignment, no completed resolution, empty evidence, loading,
read failure, concealed access failure and unavailable legacy summaries.

### Confidentiality and migration compatibility

repair_notes remains the existing private cumulative work log. Neither progress,
hold/resume notes, private final repairNotes nor administrative reassignment/audit
reasons are exposed through reporter DTOs. No user emails, credentials, storage
keys or provider URLs are serialized.

The existing technician resolve body gains an optional explicit `reporterSummary`
(trimmed, 5 to 10000 characters when supplied). `repairNotes` keeps its private
meaning and remains required. Example:

```json
{
  "expectedUpdatedAt": "2026-12-08T09:00:00.123456Z",
  "repairNotes": "Private diagnostic and repair details",
  "reporterSummary": "Replaced the faulty light and verified operation.",
  "evidenceAttachmentIds": [91]
}
```

V10 adds assignments.resolution_summary with nullable, length and completed-episode
constraints. Only explicitly supplied reporterSummary is stored there, in the same
resolution transaction. Existing resolve clients that omit it continue to work;
their private notes are never automatically published. No applied V1 through V9 migration
is edited. Existing rows and selected evidence links are preserved, with null
summaries: mixed legacy notes cannot safely be separated and are not parsed or
backfilled. The UI says that no reporter-visible summary was recorded. Future
technician UI work should label reporterSummary as shared with the reporter.

## Verification

Use the commands in the [frontend README](../frontend/README.md#verification).
Automated UI tests mock the API boundary; API contract tests exercise the shared
Axios client's authorization, multipart/Blob and timestamp behavior. Browser
review results are recorded in the README. Mock-based checks do not establish a
live Spring Boot/SMTP/Cloudinary end-to-end result. The developer's PostgreSQL
database must never be used for test migrations or baseline operations.
