# Database Synchronization & Production Deployment

## 1. Overview

During the transition from the legacy Django/MySQL platform to the modern Bun/Hono/PostgreSQL engine, Quizard uses a production data synchronization engine to mirror delta records and perform live cutovers without data loss.

---

## 2. MySQL-to-PostgreSQL Sync Engine (`sync-mysql-to-postgres.py`)

Located at `/usr/local/bin/sync-mysql-to-postgres.py` on the host server:
- **Source:** MySQL (`pp_quiz_portal`) on `103.174.50.155:3306`
- **Target:** PostgreSQL (`pp_quiz_portal`) on `127.0.0.1:5432`

### Key Sync Tables & Ordering
1. `auth_user`
2. `authtoken_token`
3. `cms_rules`
4. `quizapp_participantdetail`
5. `quizapp_memorymatchparticipant`
6. `subscription_subscriptions`
7. `checkout_bkashpayment`
8. `report_succeededpaymenthistory`
9. `quizapp_quizplaysummery`
10. `quizapp_quizplayrecords`
11. `webhook_webhook`
12. `report_activitylog`

### Conflict Safety & Nickname Preservation
- When syncing `auth_user` and `quizapp_participantdetail`, new records from MySQL with empty names automatically receive a curated random nickname (`"{Nickname} {id}"`).
- On conflict updates, PostgreSQL's existing unique `first_name` and custom user nicknames are preserved:
  ```sql
  ON CONFLICT ("id") DO UPDATE SET "last_login" = EXCLUDED."last_login", ...
  -- first_name is NOT overwritten on conflict
  ```

### Verifying Synchronization
```sh
/usr/local/bin/sync-mysql-to-postgres.py --verify-only
```

---

## 3. Production Service Deployment

The backend runs as a native systemd daemon managed by Bun:

### Systemd Unit (`/etc/systemd/system/QuizardBackend.service`)
```ini
[Unit]
Description=Quizard Backend Node/Hono API Service (dotnet.quizard.live)
After=network.target postgresql.service redis.service

[Service]
Type=simple
User=root
WorkingDirectory=/var/www/QuizardBackend
ExecStart=/usr/local/bin/bun run src/index.ts
Restart=always
RestartSec=3
Environment=NODE_ENV=production
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

### Operational Commands
- Restart backend service:
  ```sh
  systemctl restart QuizardBackend.service
  ```
- View real-time logs:
  ```sh
  journalctl -u QuizardBackend.service -f -n 100
  ```
- Service health check:
  ```sh
  curl -s http://127.0.0.1:5001/api/leaderboard?portal=15&event_id=34 | jq '.[0:2]'
  ```

---

## 4. Test Sandbox Isolation & Production Database Safety Guard

### Hard Connection Protection
To protect production databases from test mutations and fixture scripts:
- **`src/db.ts`:** Automatically detects test runner environments (`bun test`, `NODE_ENV=test`). If the resolved database endpoint resolves to the production server (`103.174.50.155` or `cms.quizard.live`), the runtime immediately throws a fatal exception (`🚨 FATAL PRODUCTION SAFETY ERROR`) before any query or connection pool allocation can occur.
- **`scripts/initTestDb.ts`:** Performs strict server IP validation (`inet_server_addr()`) and aborts immediately if executed against production.
- **Idempotent Fixtures:** Event seeding uses `ON CONFLICT (id) DO NOTHING` to ensure that existing rules and pricing are never overwritten.

### Running Sandbox Tests
- **Sandbox Environment File:** `.env.test` points to the local sandbox database:
  ```env
  DATABASE_URL=postgres://postgres:abcd1234@localhost:5432/quizard_test_sandbox
  TEST_DATABASE_URL=postgres://postgres:abcd1234@localhost:5432/quizard_test_sandbox
  ```
- **Executing Tests:**
  ```sh
  bun test
  ```
  `package.json` configures `"test": "bun test --env-file=.env.test"`. Pre-deployment test runs in `deploy-live.sh` explicitly execute inside this isolated sandbox.

---

## 5. Database Environments & Isolation

To safeguard live customer data, two distinct PostgreSQL databases are maintained on the VPS:

| Environment | Database Name | User Role | Purpose | Host / Port |
|---|---|---|---|---|
| **Live (Production)** | `pp_quiz_portal` | `postgres` | Live service (`QuizardBackendLive.service`, `https://cms.quizard.live`) exclusively | `103.174.50.155:5432` |
| **Staging & Local Dev** | `pp_quiz_portal_stage` | `pp_quiz_portal_stage` | Staging service (`QuizardBackend.service`, `https://dotnet.quizard.live`) and local development | `103.174.50.155:5432` |
| **Test Sandbox** | `quizard_test_sandbox` | `postgres` | Automated unit/integration test runner (`bun test`) | Localhost sandbox |

### Development & Staging Connection String
```ini
DATABASE_URL="Host=103.174.50.155;Port=5432;Database=pp_quiz_portal_stage;Username=pp_quiz_portal_stage;Password=DFG171026;Include Error Detail=true;"
```

### Syncing Live DB to Staging DB Anytime

A dedicated synchronization script is available at `scripts/sync-live-to-stage-db.sh`:

- **What it does:**
  1. Takes a non-blocking snapshot dump of the live production database (`pp_quiz_portal`) via `pg_dump -Fc`.
  2. Safely terminates active connections to `pp_quiz_portal_stage` and resets the staging database schema.
  3. Restores the snapshot into `pp_quiz_portal_stage` using 4 parallel workers.
  4. Automatically removes temporary dump files.
  5. Restarts the staging backend service (`QuizardBackend.service`) and verifies service & DB health.
- **Execution from Local Machine or VPS:**
  ```sh
  # Interactive confirmation
  ./scripts/sync-live-to-stage-db.sh

  # Or bypass confirmation with --yes
  ./scripts/sync-live-to-stage-db.sh --yes

  # Or via Bun script shortcut
  bun run sync:stage-db
  ```

---

## 6. Staging Testing & CI/CD Strategy

### Full CRUD Testing on Staging Database
With the staging database (`pp_quiz_portal_stage`) completely isolated from production (`pp_quiz_portal`), test suites now run comprehensive **Read, Write, Update, and Delete** operations against the real staging schema and local sandboxes:

- **Quiz Play Lifecycle:** Creates participants, records rounds, tracks Redis sessions, scores answers, updates ratings, and awards XP.
- **Tournaments & CMS Rules:** Admin creation, editing, price changes, event catalog sync, and rule deletion.
- **Questions CRUD:** Admin question authoring, weightage validation, status updates (pending/approved), and deletions.
- **Price Updates & Catalog:** Dynamic price checks, discount calculations for referral participants, and catalog invalidation.
- **Referral Lifecycle:** Applying referral codes, XP bonuses, referrer commission calculations, and admin payment confirmations.
- **Tournament Purchases & Extra Rounds:** Purchasing entries, redeeming extra rounds with 60 XP, and managing round allocations.
- **Day Streaks & Activity History:** Dhaka-calendar day streaks, streak repairs, and activity log tracking.
- **Profile Management:** Fetching, updating display name, avatar, and custom nickname persistence.
- **Winners & Leaderboards:** Querying daily, weekly, tournament, and previous-day winner leaderboards, and running winner processing jobs.

### CI/CD Deployment Invariants
- **Staging Deploy (`tamaldfg` branch):** GitHub Actions runs the complete test suite (`bun test`) against the test staging environment, then deploys to `/var/www/QuizardBackend/` and verifies health.
- **Live Deploy (`main` branch):** Deploys directly to `/var/www/QuizardBackendLive/` and verifies service health without applying tests against the live database (`pp_quiz_portal`), ensuring zero risk to production data.
