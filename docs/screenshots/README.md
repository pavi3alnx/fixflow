# Genuine application screenshots

PNG captures in this directory are taken by `frontend/e2e/delivery.spec.ts` from
the real React application connected to the isolated Spring/PostgreSQL/SMTP/ML
stack. Data is synthetic. They are not generated mockups or API-fixture previews.

| File                           | Screen                                                          |
| ------------------------------ | --------------------------------------------------------------- |
| `login.png`                    | Signed-out login with empty credential fields                   |
| `reporter-dashboard.png`       | Personal analytics and reporter workspace                       |
| `report-request.png`           | Actual building-wide request form                               |
| `reporter-tracking.png`        | Persisted request details and status tracking                   |
| `technician-dashboard.png`     | Technician's current workload/history analytics                 |
| `technician-work-details.png`  | Actual task and assignment controls; no private diagnostic text |
| `admin-dashboard.png`          | Administrator campus overview                                   |
| `admin-request-management.png` | Actual request table/filters                                    |
| `analytics.png`                | Accessible daily events table and chart controls                |
| `ml-category-suggestion.png`   | Real model response, explicit acceptance/manual override        |

The suite captures only safe screens. OTP inboxes, populated passwords, tokens,
private diagnostic notes and raw failure traces must never be committed. Review
the actual files before sharing. A screenshot proves only the captured screen;
workflow outcomes are recorded separately in [verification](../verification.md).
