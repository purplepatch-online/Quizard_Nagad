# Node Backend Time Rules

## Bangladesh Standard Time

All business timestamps written to PostgreSQL timestamp-without-time-zone columns MUST use Bangladesh Standard Time (Asia/Dhaka, UTC+06:00), matching the .NET backend.

- Use PostgreSQL (now() at time zone 'Asia/Dhaka') for created_at, updated_at, event times, rating history, XP ledger, subscriptions, referrals, activity logs, and other database writes.
- Use an explicit Asia/Dhaka calendar date for daily logic; never use server-local current_date, new Date().getFullYear(), or UTC date extraction for business-day rules.
- Redis quiz session timestamps are server instants used for elapsed-time calculations and may remain UTC/epoch-based; they are not business timestamps.
- External provider protocol timestamps (for example bKash) must keep the provider-required format and timezone.
- API responses containing database timestamps must preserve the Bangladesh-local value. Frontend formatting must parse timestamp-without-time-zone values as Asia/Dhaka and display them with the bn-BD locale.

When adding an API, inspect every timestamp read, comparison, and write for this rule. Do not reintroduce bare now(), current_date, or server-local date calculations for business data.

## Feature Development Workflow: Tests & Documentation

After implementing or modifying any feature:
1. **Write Automated Tests**:
   - Write comprehensive unit and integration tests covering the feature's logic, edge cases, validation, database interactions, and API routes.
   - Run tests locally (`bun test`) and verify that all test suites pass with zero failures before committing or concluding work.
2. **Update Documentation**:
   - Update or create documentation in `docs/` detailing the feature's architecture, APIs, data schemas, calculation rules, and interactions.
   - Ensure the documentation is accurate, complete, and stays in sync with actual implementation.

## Server, Domain & Systemd Service Mappings

The production and staging environments on the VPS (`103.174.50.155`) strictly follow these mappings. **NEVER mix up domains, ports, or service names:**

### Production (Live)
- **Frontend Service:** `QuizardFrontendLive.service` (Port `3004`, directory `/var/www/QuizardFrontendLive`)
  - **Public Domain:** `https://quizard.live/`
  - **Backend API Target:** `https://cms.quizard.live` (`NEXT_PUBLIC_BASE_URL="https://cms.quizard.live"`)
- **Backend Service:** `QuizardBackendLive.service` (Port `5002`, directory `/var/www/QuizardBackendLive`)
  - **Public Domain:** `https://cms.quizard.live`
  - **Database:** `pp_quiz_portal` (Dedicated exclusively to live production)

### Staging
- **Frontend Service:** `QuizardFrontend.service` (Port `3000`, directory `/var/www/QuizardFrontend`)
  - **Public Domain:** `https://bin.quizard.live/`
  - **Backend API Target:** `https://dotnet.quizard.live` (`NEXT_PUBLIC_BASE_URL="https://dotnet.quizard.live"`)
- **Backend Service:** `QuizardBackend.service` (Port `5001`, directory `/var/www/QuizardBackend`)
  - **Public Domain:** `https://dotnet.quizard.live`
  - **Database:** `pp_quiz_portal_stage` (Used for staging push and local development)

### CRITICAL INVARIANTS:
1. **NO RELATION WITH `newbackend.quizard.live`**: Never use or reference `newbackend.quizard.live` anywhere. It routes to a legacy Python Django socket (`/run/quizapp.sock`) that returns 404 for Node endpoints.
2. **NO RELATION WITH `analytics.quizard.live`**: Never touch, configure, modify, or reference `analytics.quizard.live`. It has no relation with this project.
3. **DO NOT PUSH TO `main` WITHOUT EXPLICIT PERMISSION**: Never push to the `main` branch unless the user explicitly gives permission. Always push to `tamaldfg`.
4. **Backend URLs**:
   - Live deploy version **MUST ALWAYS** use `https://cms.quizard.live`.
   - Staging deploy version **MUST ALWAYS** use `https://dotnet.quizard.live`.
5. **CI/CD Service Names**:
   - Staging backend restart **MUST ALWAYS** be `systemctl restart QuizardBackend.service`.
   - Live backend restart **MUST ALWAYS** be `systemctl restart QuizardBackendLive.service`.
   - Staging frontend restart **MUST ALWAYS** be `systemctl restart QuizardFrontend.service`.
   - Live frontend restart **MUST ALWAYS** be `systemctl restart QuizardFrontendLive.service`.
6. **Backend Directories**:
   - Staging backend directory **MUST ALWAYS** be `/var/www/QuizardBackend`.
   - Live backend directory **MUST ALWAYS** be `/var/www/QuizardBackendLive`.
7. **Database Isolation**:
   - Live backend (`QuizardBackendLive`) **MUST ALWAYS** connect to `pp_quiz_portal`.
   - Staging backend (`QuizardBackend`) and local development **MUST ALWAYS** connect to `pp_quiz_portal_stage`.
8. **Testing Strategy**:
   - Apply all tests (read, write, update, delete) on the staging database (`pp_quiz_portal_stage`).
   - GitHub Actions CI/CD executes the full test suite on staging deployments.
   - Live deployment does NOT run or apply tests against the live database (`pp_quiz_portal`).
   - Live database `pp_quiz_portal` is reserved exclusively for live deployment and strictly protected from test mutations.

## Database Testing & Staging Execution Policy

- All test suites (including quiz play, tournaments, CMS rules, price updates, referrals, purchases, extra rounds, streaks, profile, and winner reports) execute on the dedicated staging database (`pp_quiz_portal_stage`) and local sandbox.
- Both read, write, update, and delete operations are fully supported and tested on `pp_quiz_portal_stage`.
- Tests clean up their test-created fixtures.
- The live database (`pp_quiz_portal`) is never accessed by automated test suites or fixture scripts. Live deployments do not execute test suites against the live environment.
