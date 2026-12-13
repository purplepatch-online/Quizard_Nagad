# Quizard Backend Node (Hono + Bun)

Quizard's high-performance backend API engine, engineered for real-time competitive trivia, anti-cheat quiz sessions, live leaderboards, gamification, and carrier/bKash digital subscriptions.

Built with **[Bun](https://bun.sh/)**, **[Hono](https://hono.dev/)**, **PostgreSQL 16**, **Redis 7**, and **MinIO**.

---

## 📚 Complete Feature Documentation

Detailed architectural and operational documentation is organized in the [`docs/`](docs/) directory:

- **[01. Architecture & Engineering Standards](docs/01-architecture-and-standards.md)**: Runtime stack, system architecture, database pools, and strict Bangladesh Standard Time (BST) rules.
- **[02. Authentication & User Management](docs/02-authentication-and-users.md)**: Phone number normalization, curated 100-name random nickname generator, unique `auth_user.first_name` constraint, participant provisioning.
- **[03. Quiz Gameplay, Sessions & Anti-Cheat](docs/03-quiz-gameplay-and-sessions.md)**: Redis-backed sessions, hidden server answer keys, double-click protection, monotonic timer, Elo rating bands (Brainy to Grandmaster).
- **[04. Leaderboards & Weekly Winner Algorithm](docs/04-leaderboards-and-winner-algorithms.md)**: Daily ranking CTEs, Best-3 Daily Rounds weekly winner algorithm with Standard Deviation adjustments, frozen winner archives.
- **[05. Automated Jobs & Background Schedulers](docs/05-automated-jobs-and-schedulers.md)**: In-process schedulers for daily winners (04:30 BST), weekly winners (Thursday 05:30 BST), VPS cron article publishing, distributed leases.
- **[06. Subscriptions & bKash Payments](docs/06-subscriptions-and-bkash-payments.md)**: bKash tokenized checkout, asynchronous webhooks with deduplication, user entitlements, complete payment history.
- **[07. Referrals, XP & Streaks](docs/07-referrals-xp-and-streaks.md)**: Referral codes, affiliate commissions, consecutive gameplay streaks, 15-day milestone bonuses, streak repair mechanism, XP ledger.
- **[08. Participant Profile & Playing History](docs/08-profile-and-playing-history.md)**: Multi-event rating breakdown, today's tournament standing, MinIO avatars, question-by-question attempt review.
- **[09. CMS Tournament Rules & Questions](docs/09-cms-tournament-rules-and-questions.md)**: Rule constraints, Markdown prize structures, question scheduling, 7-day unseen question allocation.
- **[10. AI Story Studio & Content Publishing](docs/10-ai-story-studio-and-content.md)**: Google Gemini integration, Poppler + Tesseract.js OCR, PostgreSQL PDF text cache, length enforcement, automated publishing.
- **[11. Marketing Campaigns & Attribution](docs/11-campaigns-and-marketing.md)**: QCID tracking, landing page visitor attribution, safe media validation, acquisition reporting.
- **[12. Database Sync & Deployment](docs/12-database-sync-and-deployment.md)**: Live MySQL-to-PostgreSQL delta sync engine, systemd service setup, cutover procedures, verification queries.

---

## 🚀 Quick Start

### 1. Prerequisites
- [Bun](https://bun.sh/) (v1.1+)
- PostgreSQL 16
- Redis 7
- MinIO (S3-compatible storage)

### 2. Install Dependencies
```sh
bun install
```

### 3. Run Development Server
```sh
bun run dev
```
The server will start at `http://localhost:5000` (or `PORT` configured in `.env`).

### 4. Run Tests
```sh
bun test
```

---

## ⏱️ Bangladesh Standard Time (BST) Requirement

All business timestamps written to PostgreSQL timestamp-without-time-zone columns **MUST** use **Bangladesh Standard Time (`Asia/Dhaka`, UTC+06:00)**:
- Use PostgreSQL `(now() at time zone 'Asia/Dhaka')` for created_at, updated_at, event times, rating history, XP ledger, subscriptions, referrals, and activity logs.
- Use explicit `Asia/Dhaka` calendar dates for daily logic; never use server-local `current_date` or UTC date extraction.
- For full details, see [`AGENTS.md`](AGENTS.md) and [`docs/01-architecture-and-standards.md`](docs/01-architecture-and-standards.md).
