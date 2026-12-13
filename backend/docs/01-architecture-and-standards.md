# System Architecture & Engineering Standards

## 1. Overview & Technology Stack

The **Quizard Backend Node** service is high-throughput, low-latency API engine built for live competitive trivia, real-time scoring, gamification, and digital subscriptions.

- **Runtime & Engine:** [Bun](https://bun.sh/) (Fast native TypeScript runtime with built-in test runner and bundling)
- **Web Framework:** [Hono](https://hono.dev/) (Ultra-lightweight, high-performance web framework)
- **Database Engine:** PostgreSQL 16 (`pp_quiz_portal`) with [`postgres.js`](https://github.com/porsager/postgres) driver
- **In-Memory Cache & Session Store:** Redis 7 (Quiz sessions, question answer keys, rating cache)
- **Object Storage:** S3-compatible MinIO (User avatars, AI Story source PDFs and assets)
- **Port & Process Management:** Systemd service `QuizardBackend.service` listening on port `5001` (proxied by Nginx)

```mermaid
graph TD
    Client["Clients (Next.js Web / Mobile / Telegram)"] -->|HTTPS / WSS| Nginx["Nginx Reverse Proxy"]
    Nginx -->|HTTP 127.0.0.1:5001| NodeApp["Bun + Hono API (Quizard-Backend-Node)"]
    NodeApp -->|PostgreSQL Wire| Postgres[("PostgreSQL 16 (pp_quiz_portal)")]
    NodeApp -->|Redis Protocol| Redis[("Redis 7 (Quiz Sessions & Keys)")]
    NodeApp -->|S3 Protocol| MinIO[("MinIO Object Storage")]
    NodeApp -->|Outbound HTTPS| bKash["bKash PGW API"]
    NodeApp -->|Outbound HTTPS| Gemini["Google Gemini AI API"]
```

---

## 2. Strict Bangladesh Standard Time (BST) Rules

All business logic, database writes, and date evaluations **MUST** strictly adhere to **Bangladesh Standard Time (`Asia/Dhaka`, UTC+06:00)**:

1. **PostgreSQL Writes:**
   All `created_at`, `updated_at`, ledger times, subscriptions, activity logs, and event records must use:
   ```sql
   (now() at time zone 'Asia/Dhaka')
   ```
2. **Explicit Calendar Dates:**
   Never use `CURRENT_DATE`, `new Date().getFullYear()`, or UTC extractions for business days:
   ```ts
   const today = new Intl.DateTimeFormat("en-CA", {
     timeZone: "Asia/Dhaka",
     year: "numeric",
     month: "2-digit",
     day: "2-digit",
   }).format(new Date())
   ```
3. **Redis Timestamps:**
   Redis quiz session timestamps are server instants used exclusively for monotonic elapsed-time calculations and may remain UTC/epoch milliseconds.
4. **API Responses:**
   Database timestamps must preserve the Bangladesh-local value (`to_char(ts, 'YYYY-MM-DD"T"HH24:MI:SS')`). The frontend parses `timestamp without time zone` as `Asia/Dhaka` and displays with the `bn-BD` locale.

---

## 3. Directory Structure

```
Quizard-Backend-Node/
├── src/
│   ├── index.ts                     # Application entry point, CORS, routing, and background schedulers
│   ├── db.ts                        # PostgreSQL connection pool with timezone configuration
│   ├── controllers/                 # Business logic for all API domains
│   │   ├── authControllers.ts       # Registration, login, participant provisioning
│   │   ├── quizControllers.ts       # Gameplay, answer submission, answer review
│   │   ├── quizSessionControllers.ts# Redis quiz session lifecycle
│   │   ├── leaderboardControllers.ts# Real-time daily/weekly ranks & frozen winners
│   │   ├── profileControllers.ts    # User profiles, streak history, payment logs
│   │   ├── subscriptionControllers.ts # Plans, bKash checkout, cancel
│   │   ├── bkashWebhookControllers.ts # Asynchronous payment webhook handler
│   │   ├── xpControllers.ts         # XP summary, streak repairs, milestones
│   │   ├── referralControllers.ts   # Referral codes, commissions, claims
│   │   ├── contentAuthoringControllers.ts # AI story studio, OCR, drafting
│   │   ├── adminControllers.ts      # CMS administration & winner approval
│   │   └── adminRuleControllers.ts  # Tournament rule management & validation
│   ├── routes/                      # Hono route definitions & middleware wiring
│   ├── jobs/                        # Background cron jobs & schedulers
│   │   ├── dailyWinnerJob.ts        # 04:30 AM automated daily winner evaluation
│   │   ├── weeklyWinnerJob.ts       # Thursday 05:30 AM weekly winner evaluation
│   │   ├── contentPublishScheduler.ts # 15-second article publication poller
│   │   └── campaignWorker.ts        # Campaign attribution & tracking
│   └── lib/                         # Core utility libraries and domain algorithms
│       ├── quizNicknameGenerator.ts # 100-name curated Quizard random nickname catalog
│       ├── dailyLeaderboardScoring.ts # Shared leaderboard ranking CTEs
│       ├── weeklyWinnerScoring.ts   # Best-3 Daily Rounds + Standard Deviation algorithm
│       ├── quizSessionStore.ts      # Redis session management & answer protection
│       ├── quizRating.ts            # Band calculation (Brainy -> Grandmaster)
│       └── subscriptionAccess.ts    # User entitlement verification
├── migrations/                      # Idempotent PostgreSQL DDL migrations
├── tests/                           # Bun test suites for business logic & workflows
└── docs/                            # Detailed architectural & feature documentation
```

---

## 4. Error Handling & Logging

- Standard HTTP error responses return structured JSON:
  ```json
  {
    "error": "Human-readable description of error"
  }
  ```
- All database mutations run within explicit transaction blocks (`await sql.begin(...)`) to prevent partial writes.
- Distributed concurrency locks use PostgreSQL advisory transaction locks (`pg_advisory_xact_lock(...)`) to prevent race conditions during rating updates and winner generation.
