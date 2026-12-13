# Quizard Backend Documentation

Welcome to the comprehensive technical documentation for **Quizard-Backend-Node**, the high-performance competitive quiz engine powering Quizard.

---

## Technical Guides Index

| Chapter | Guide | Description |
| :---: | :--- | :--- |
| **01** | [Architecture & Engineering Standards](01-architecture-and-standards.md) | Bun + Hono stack, PostgreSQL 16, Redis 7 session store, strict Bangladesh Standard Time (BST) rules. |
| **02** | [Authentication & User Management](02-authentication-and-users.md) | MSISDN phone normalization, curated 100-name random nickname generator, unique `auth_user.first_name` constraint, participant provisioning. |
| **03** | [Quiz Gameplay, Sessions & Anti-Cheat](03-quiz-gameplay-and-sessions.md) | Redis session lifecycle, server-side answer keys, double-click prevention, monotonic clock, rating engine (Brainy to Grandmaster). |
| **04** | [Leaderboards & Winner Algorithms](04-leaderboards-and-winner-algorithms.md) | Daily ranking CTEs, Best-3 Daily Rounds weekly winner algorithm, frozen archives, and category-based prize selection. |
| **05** | [Automated Jobs & Background Schedulers](05-automated-jobs-and-schedulers.md) | VPS cron winner settlements, Thursday–Wednesday weekly prizes, content publication cron, and distributed leases. |
| **06** | [Subscriptions & bKash Integration](06-subscriptions-and-bkash-payments.md) | Tokenized checkout, asynchronous webhook processing, subscription entitlements, complete payment history API. |
| **07** | [Referrals, XP & Streaks](07-referrals-xp-and-streaks.md) | Referral codes, commission tracking, gameplay streaks, 15-day milestone awards, streak repair mechanisms, XP ledger. |
| **08** | [Participant Profile & Playing History](08-profile-and-playing-history.md) | Multi-event rating summaries, today's tournament scoreboard, MinIO avatars, question-by-question attempt review. |
| **09** | [CMS Tournament Rules & Questions](09-cms-tournament-rules-and-questions.md) | Admin rule parameters, Markdown prize descriptions, question scheduling, 7-day unseen tournament question allocation. |
| **10** | [AI Story Studio & Content Publishing](10-ai-story-studio-and-content.md) | Google Gemini integration, Poppler + Tesseract.js OCR, PostgreSQL PDF text cache, length enforcement, automated publishing. |
| **11** | [Marketing Campaigns & Attribution](11-campaigns-and-marketing.md) | QCID tracking, landing page visitor attribution, safe media validation, acquisition reporting. |
| **12** | [Database Sync & Deployment](12-database-sync-and-deployment.md) | Live MySQL-to-PostgreSQL delta sync engine, systemd service setup, cutover procedures, verification queries. |
| **13** | [Admin User Analytics](13-admin-user-analytics.md) | Legacy user analytics endpoints, MSISDN search, rating bands, streak tracking. |
| **14** | [Unified Analytics & Reporting Engine](14-unified-analytics-and-reporting.md) | Portal 15 multi-domain analytics engine, financial facts, round accuracy, DAU/WAU retention, winner payouts, and shadcn/ui studio. |

---

## Core API Endpoints Quick Reference

### Authentication & Profile
- `POST /api/login/` — Authenticate or register by MSISDN
- `GET /api/user/` — Get authenticated user details
- `GET /api/participantProfile/?portal=15` — Get participant profile with tournament entitlements
- `POST /api/participantProfileEdit/?portal=15` — Update nickname or avatar
- `GET /api/participantProfile/user_leaderboard?portal=15` — Get today's score and rank across all active tournaments

### Quiz Gameplay
- `POST /api/quiz-session/start` — Start Redis-monitored quiz round
- `POST /api/quiz-session/click` — Submit single question answer
- `POST /api/quizSubmitAnswer/` — Submit final quiz round and compute rating progression
- `GET /api/profile/playing-history` — Retrieve past quiz round attempts
- `GET /api/profile/playing-history/:attemptId/review` — Retrieve question-by-question snapshot review

### Leaderboards & Winners
- `GET /api/leaderboard?portal=15&event_id=34` — Real-time today's leaderboard
- `GET /money/dailyAllWinnerDataAPIView?portal=15&event_id=34` — Frozen daily winners archive
- `GET /money/weeklyWinner?portal=15&event_id=34` — Frozen weekly winners archive

### Subscriptions & Payments
- `GET /paymentHistotyApi?portal=15` — Retrieve complete payment and cancellation history
- `POST /api/v1/webhook` — Asynchronous bKash payment notifications

### Gamification & Community
- `GET /api/participantProfile/xp_summary?portal=15` — Retrieve streak, XP balance, and ledger
- `GET /weeklyRefRecord?portal=15` — Retrieve referral summary and commissions

## Implementation Plans

- [Unified analytics and structured quiz rules](QUIZARD_UNIFIED_ANALYTICS_AND_STRUCTURED_RULES_IMPLEMENTATION_PLAN.md) — Quizard-only scope (portal 15), VPS legacy analytics findings, separate report URLs, query-parameter filters, financial facts, numeric prize policies, charts, exports, migration, and delivery phases. Proposed design; not implemented behavior.
