# Quizard Platform: Automated UAT Plan

## Goal

Build a repeatable end-to-end acceptance suite for the Quizard player experience and CMS. The suite should verify complete user-visible workflows across the Next.js frontend, Node/Hono API, PostgreSQL, Redis, and MinIO, including the XP and reward rules that affect account balances.

This is a rollout plan, not a test implementation. Run full-stack UAT only against a dedicated staging environment; never use production accounts or production payment/storage resources.

## Current foundation

- Frontend: Next.js 16, served locally on port `8080` (`npm run dev`). Existing checks are scattered under `tests/`, mostly Node test files; Playwright is not currently configured.
- Backend: Bun + Hono, served locally on port `5001` (`bun run dev`). Existing backend tests run with `bun test`.
- Data and integrations: PostgreSQL, Redis, MinIO, subscription/payment providers, and scheduled jobs.
- Business calendar: use Bangladesh time (`Asia/Dhaka`) for business dates, streak boundaries, scheduled quiz availability, and displayed database timestamps.

## Recommended approach

Use Playwright for browser-based UAT, with Chromium as the required CI browser and Firefox/WebKit as scheduled compatibility runs. Keep the existing frontend Node tests and backend Bun tests as faster lower-level checks; UAT complements those tests and should exercise the real browser-to-API flow.

Organize the suite into three complementary layers:

1. **UI workflow tests**: interact as a player or CMS admin, assert visible behavior, and confirm the resulting persisted state through the UI or read-only API checks.
2. **API/database assertions**: verify durable effects such as XP ledger entries, profile fields, statuses, and schedule values. Prefer API reads over direct database access; allow read-only database assertions only in isolated staging.
3. **Integration checks**: exercise MinIO uploads, Redis-backed quiz sessions, and payment sandbox callbacks using dedicated test resources and deterministic fixtures.

## UAT environment and test data

Create a staging environment that mirrors production configuration without sharing production data or secrets.

- Separate PostgreSQL database, Redis namespace, and MinIO bucket/prefix for UAT.
- Payment/referral integrations must use provider sandbox credentials or a controlled fake callback endpoint.
- Seed stable accounts: an unregistered visitor, a player with no history, a player with existing XP/streak/ledger entries, a referrer and referee pair, and a CMS admin.
- Seed predictable quiz events and question sets with known round count, duration, XP per round, campaign dates, and prizes.
- Give every created record and uploaded object a unique UAT run identifier so cleanup can delete only that run's data.
- Provide a reset/seed command or API that is safe to run repeatedly. Do not rely on production-like historical data for assertions.
- Use a controllable clock/test fixture for date-boundary cases where possible. Do not change host timezone to simulate a Bangladesh business day.

## Priority workflows

### P0: release-blocking player flows

- **Entry and authentication**: open home, view tournaments, log in, log out, preserve/clear the expected session, and handle expired or invalid credentials gracefully.
- **Tournament discovery and access**: load the event list on a first visit and after refresh; check active/upcoming/ended labels, event details, campaign dates, eligibility, subscription gates, and unavailable-event behavior.
- **Quiz completion and XP**: start an eligible quiz, answer and submit rounds, view results, and confirm exactly the configured event `round_xp` is credited according to the configured completion rules. Verify the XP ledger and total balance agree; retrying or replaying a completion request must not double-credit XP.
- **Quiz failure paths**: timeout, refresh/reopen during an attempt, duplicate submission, invalid answer payload, and API/network failure must not create duplicate attempts or XP.
- **Profile and avatar**: load profile data, select a built-in avatar, upload a supported image, reload and verify the saved MinIO-backed avatar, replace/remove it, and reject invalid file types/sizes without corrupting the profile.
- **Bangladesh-time behavior**: verify streak/day boundaries, event availability, ledger display, and date formatting around midnight in Asia/Dhaka; timestamps must not shift based on the browser's local timezone.

### P1: rewards, account, and CMS operations

- **Daily activity and streaks**: check in once per Dhaka business day, prevent duplicate check-ins, maintain consecutive days, break a streak, and recover a missed day using the supported redemption rule. At 15 completed days, verify the 500 XP milestone is credited once and appears in the XP ledger and badge/milestone UI.
- **Redeem and purchase flows**: validate eligible and ineligible redemption, insufficient balance, successful extra-round/streak-day purchase, duplicate payment callback, pending/failure states, and balance/ledger updates. Use sandbox payments only.
- **Badges and achievements**: earn a badge using its defined condition; confirm it appears in profile and remains after refresh. Verify unearned badges do not show as earned.
- **Referral policy**: exercise valid and invalid referral enrollment, duplicate referrals, eligibility requirements, subscription/payment qualification, and one-time reward credit. Verify no reward is issued before the current policy's qualifying event.
- **CMS rules**: as admin, create/edit/activate/deactivate a tournament; update round count, round duration, XP per round, dates, leaderboard duration, prizes, and Markdown terms; confirm saved values render in player event details and affect quiz XP as configured.
- **CMS question operations**: create/edit/approve/reject/archive questions, filter and bulk actions, import valid JSON, reject malformed/oversized input atomically, and confirm published questions appear in the intended event only.
- **Terms and Markdown**: check lists, headings, Bengali copy, dynamic placeholders (campaign period, question count, rounds/day, duration, XP and subscription values), and rendering consistency across terms page, tournament details, and information modals.
- **Content publishing**: schedule a content item in Dhaka time, verify it is hidden before release and visible after the scheduled time, and verify edits/cancellation update its public state.

### P2: operational and compatibility coverage

- Responsive layouts at a representative mobile viewport and desktop viewport for home, quiz, profile, terms, and CMS.
- Browser compatibility smoke on Firefox and WebKit.
- Accessibility smoke: keyboard-only navigation for dialogs/forms, visible focus, labels for controls, and basic automated accessibility scan on core routes.
- Resilience checks for API unavailable, slow response, empty content, expired session, and MinIO image failure; users should receive a recoverable state rather than a blank/broken page.
- Scheduled winner jobs and content publishing should be validated with job-level fixtures or a controllable clock, not by waiting for real schedule times.

## Test design rules

- Assert outcomes and persisted effects, not CSS classes or implementation details.
- Prefer accessible names, roles, and stable test IDs only where the UI has no suitable semantic selector.
- Keep each test independent: create or reset its own state and clean it up even after a failure.
- Avoid fixed sleeps. Wait for explicit UI states, network responses, or persisted state.
- Never assert a seeded user's absolute XP if other test activity can change it. Assert the before/after delta and the corresponding unique ledger entry.
- For exactly-once rewards, test sequential duplicate requests and, where feasible, concurrent duplicate requests.
- Use deterministic provider fixtures and avoid real SMS, payment, ad, analytics, or referral payouts.
- Collect Playwright trace, screenshot, console errors, and failed network requests for CI failures. Mask credentials, phone numbers, and tokens in artifacts.

## Suggested structure

```text
e2e/
  fixtures/              # seeded accounts, event data, API helpers
  player/                # discovery, quiz, profile, streak, XP, redeem
  cms/                   # rules, question bank, content publishing
  integrations/          # MinIO and payment sandbox flows
  support/               # auth, clock, cleanup, assertions
playwright.config.ts
```

Keep shared business expectations in fixtures/helpers (for example, XP delta calculation) rather than duplicating magic values across tests. Add test IDs only for controls that cannot be selected robustly by role or label.

## Delivery phases

1. **Prepare staging**: isolate database, Redis, MinIO and provider sandbox; document seed/reset and cleanup procedures; make test accounts and event rules reproducible.
2. **Add browser test foundation**: configure Playwright, base URL, authenticated admin/player storage states, retries for CI only, trace-on-failure, and local headless/headed commands.
3. **Build P0 smoke suite**: implement login, tournament discovery, one complete quiz with exact XP ledger check, avatar persistence, and Dhaka-time display checks.
4. **Expand rewards and admin UAT**: implement streak/milestone, redeem, referral, rules CMS, question management, Markdown, and publish scheduling scenarios.
5. **Harden integrations**: isolate and verify MinIO/payment callbacks and add duplicate/concurrency idempotency cases.
6. **Adopt CI gates**: run existing frontend/backend tests on every pull request; run P0 browser UAT on each pull request against ephemeral or dedicated staging; run P1/P2 nightly and before release.
7. **Review and maintain**: review failures as product regressions or flaky tests, update scenarios when policy changes, and keep a short release UAT report with links to traces/screenshots.

## CI and release gates

- Pull request: frontend existing tests, backend `bun test`, and P0 Playwright smoke against isolated data.
- Nightly: full Chromium suite, selected Firefox/WebKit smoke, integration flows, and scheduled-job fixture coverage.
- Release candidate: all P0 and P1 tests pass; no unexplained console errors or failed requests on critical routes; payment and storage tests use only sandbox resources; traces and UAT report are retained.
- A flaky test is not a pass. Quarantine only with an owner and issue; keep release-blocking coverage for XP correctness, 15-day milestone credit, payment/redeem idempotency, avatar persistence, and Dhaka date logic.

## Definition of done

- A new engineer can provision/reset UAT data and run the P0 suite using documented commands.
- Critical user and admin workflows run in a real browser against the staging API and backing services.
- XP, streak/milestone, referral, and redemption assertions verify both UI feedback and durable ledger/balance effects.
- Tests are isolated, repeatable, timezone-aware, and never depend on production data or real payouts.
- CI clearly reports the failed workflow and provides enough artifacts to reproduce it.
