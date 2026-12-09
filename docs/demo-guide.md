# FixFlow local demonstration

## Start safely

Follow the root README prerequisites/install/package commands, then run
`python scripts/demo.py serve` from the repository root. Keep the launcher open.
Use its printed frontend and Mailpit URLs. Read the generated administrator email
and password locally from ignored `.ff15-runtime/state.json`; do not project that
file or the inbox OTP on a public screen. All demo identities use the isolated
allowlisted `demo.fixflow.invalid` domain. No real email is delivered.

The first administrator is pending, not automatically verified. Open the normal
verification page, enter its account email and the code from the Mailpit inbox,
then sign in. Create a technician in Administrator → Technicians, supplying a
new private password. Verify that technician through its received SMTP OTP.
Create a building and optionally a room through the administrator catalog UI.
The seven maintenance categories are seeded by Flyway.

Use separate browser profiles/incognito contexts for the three roles. Tokens are
memory-only, so refreshing a document requires signing in again. The automated
suite performs the same normal registration and verification routes.

## A 5–10 minute walkthrough

1. **0:00–0:45 — Problem and roles.** Explain how a reporter, facilities
   administrator and technician share a request while retaining role boundaries.
2. **0:45–2:00 — Reporter onboarding.** Register a synthetic reporter, read the
   real OTP privately in Mailpit, verify and sign in. Explain duplicate-safe
   responses and why public registration cannot select an administrator role.
3. **2:00–3:00 — Report.** Choose the demo building/room, describe a leaking sink,
   request an optional category suggestion and explicitly apply or override it.
   Add a small PNG/JPEG and submit. Show the numeric request ID, OPEN state,
   history and a shared comment. Do not call the synthetic model production-accurate.
4. **3:00–4:00 — Coordinate.** As administrator, verify the request, set official
   priority and assign the verified technician. Verification and assignment are
   separate persisted operations.
5. **4:00–6:00 — Repair.** As technician, accept, start, record private progress,
   hold with a meaningful reason, resume, upload evidence, select it and resolve.
   Provide a separate reporter-visible summary. Do not project private diagnostic
   work logs in portfolio screenshots.
6. **6:00–7:00 — Verify repair.** As reporter, show the safe technician identity,
   public summary and protected selected evidence. Confirm; as administrator,
   close the CONFIRMED request. A separate rejection example stays terminal.
7. **7:00–8:30 — Follow-up.** Explain or demonstrate reopening a separate RESOLVED
   repair, reassessment to VERIFIED and a new assignment. Old repairs remain
   historical episodes, never silently replaced by the latest episode.
8. **8:30–10:00 — Evidence.** Show notifications and scoped analytics with exact
   chart tables. Explain completed repair episodes versus closed requests,
   duration samples, UTC filters, ownership and the actual automated test evidence.

For a repeatable automated demonstration run `npm run e2e` from `frontend/`.
That launcher creates a separate fresh stack and shuts it down after tests. Its
ML-outage test stops only its own inference process; manual submission must still
return 201. The interactive `serve` mode keeps the model available.

## Recovery and shutdown

- If startup fails, inspect ignored `.ff15-runtime/*log` privately. Do not upload
  these files without reviewing them for credentials or private work information.
- A missing jar requires packaging the backend; a missing virtual environment
  requires the pinned ML install. A non-ready model requires checking the trusted
  artifact/manifest and pinned dependencies, not loading a downloaded pickle.
- Docker must be running with Linux containers. Port allocation is dynamic; if
  another process wins a free-port race, let cleanup finish and rerun. Never stop
  the existing 8081 listener or developer PostgreSQL to make room.
- A stale `active.lock` means a launcher may still be running. First verify that
  launcher has exited and inspect FF-15 container labels. Only then remove that
  specific lock file. Never use a stale PID file to kill a process.
- Ctrl+C triggers owned-process termination and label-checked container cleanup.
  If the launcher is forcibly killed, inspect exact container IDs and their
  `com.fixflow.ff15.owner` labels before manually removing only that run's
  containers. Do not use broad pruning or shared-project volume deletion.
- Generated credentials are ephemeral, not a reusable production account.
  Deleting an isolated run's database is expected; never substitute the developer
  database. Ignored runtime logs/photos can be removed only after verifying their
  resolved paths remain inside this repository's `.ff15-runtime` directory.
