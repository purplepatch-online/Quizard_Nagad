# Leaderboards & Weekly Winner Algorithm

## 1. Daily Leaderboard Ranking Engine (`dailyLeaderboardScoring.ts`)

The daily leaderboard determines today's top players for each tournament and portal.

### Daily Evaluation Rules
1. **1 Day = 1 Daily Round:** Out of all games a user plays on any calendar date (`Asia/Dhaka`), the system selects their **single best attempt**:
   - Highest `right_count` (score up to event maximum, usually 60)
   - Lowest `time_taken` (seconds up to event allocated time, usually 180s)
2. **Dense Ranking:** Tie scores share ranking positions based on speed.
3. **Optimized CTE Architecture:**
   ```sql
   WITH user_daily_best AS (
     SELECT user_id, msisdn, event_id, portal_id,
            max(right_count) AS right_count,
            min(time_taken) FILTER (WHERE right_count = max_sub.max_rc) AS time_taken,
            count(*) AS rounds_played
     FROM quizapp_quizplaysummery
     WHERE portal_id = 15 AND date = '2026-10-11' AND is_valid = true
     GROUP BY user_id, msisdn, event_id, portal_id
   ),
   ranked AS (
     SELECT *,
            dense_rank() OVER (PARTITION BY event_id ORDER BY right_count DESC, time_taken ASC) AS user_rank
     FROM user_daily_best
   )
   ```

---

## 2. Weekly Winner Algorithm (`weeklyWinnerScoring.ts`)

The weekly competition runs from **Thursday to Wednesday** (7 daily rounds total).

### The Competitive Problem
- **Failure of `SUM`:** Summing 7 days cheats mid-week joiners (e.g. someone joining on Sunday scoring 60/60 on 3 days gets 180, losing to an inferior player who scored 35 for 7 days = 245).
- **Failure of `AVERAGE`:** A player joining Wednesday with 1 lucky game (60/60 in 15s) has an average of 60.0 and beats a loyal player who played all 7 days with an average of 59.7.

### The Solution: "Best-3 Daily Rounds Benchmark"
Quizard evaluates every weekly player on their **Best 3 Daily Rounds** (taking up to 3 best days; no minimum 3-day play restriction), adjusted by **Standard Deviation ($\sigma$)** for consistency.

```mermaid
flowchart TD
    A["7 Calendar Days (Thursday - Wednesday)"] --> B["Select 1 Best Game Per Day"]
    B --> E["Pick Top 1 to 3 Daily Rounds (s1..sm) and (t1..tm), m <= 3"]
    E --> F["Calculate Mean & Standard Deviation (σ)"]
    F --> G["Effective Score = Total Evaluated Score - σ_score"]
    F --> H["Effective Time = Total Evaluated Time + σ_time"]
    G --> I["Rank by Effective Score DESC, Effective Time ASC"]
    I --> J["Tie Breaker: More Days Played, then Lower User ID"]
```

### Mathematical Definitions

#### Step 1: Select Best Daily Rounds (Up to 3 Days)
For each player with $m \ge 1$ distinct played days, select up to top 3 scores $(s_1, \dots, s_k)$ and times $(t_1, \dots, t_k)$ where $k = \min(m, 3)$.

#### Step 2: Mean ($\mu$) & Population Standard Deviation ($\sigma$)
$$\mu_{\text{score}} = \frac{\sum_{i=1}^k s_i}{k}, \quad \sigma_{\text{score}} = \sqrt{\frac{1}{k} \sum_{i=1}^k (s_i - \mu_{\text{score}})^2}$$
$$\mu_{\text{time}} = \frac{\sum_{i=1}^k t_i}{k}, \quad \sigma_{\text{time}} = \sqrt{\frac{1}{k} \sum_{i=1}^k (t_i - \mu_{\text{time}})^2}$$
*(Note: If $k = 1$, $\sigma_{\text{score}} = 0$ and $\sigma_{\text{time}} = 0$.)*

#### Step 3: Effective Score & Effective Time
$$\text{Effective Score} = \max\left(0, \; \sum_{i=1}^k s_i - \sigma_{\text{score}}\right)$$
$$\text{Effective Average Score} = \frac{\text{Effective Score}}{k}$$
$$\text{Effective Time} = \sum_{i=1}^k t_i + \sigma_{\text{time}}$$

#### Step 4: Qualification & Passing Score Threshold
- Weekly winner qualification evaluates the population SD adjusted effective average score:
  $$\text{Effective Average Score} \ge \text{cms\_rules.passing\_score}$$
- Individual play days are not required to meet `passing_score` separately; qualification is checked after the standard deviation calculation.

### Why This Is 100% Fair
1. **Inclusive of All Active Days:** Players who joined late or played 1, 2, or more days are all evaluated based on their best performance without an arbitrary minimum 3-day gate.
2. **More Played Days Yield Competitive Advantage:** Players with 3 active days naturally accumulate higher total effective scores (up to 180) compared to 1 or 2 days (up to 60 or 120), plus tie-breakers prioritize higher `days_played`.
3. **Full-Week Players Drop Bad Days:** A 7-day regular gets 7 chances to produce their top three scores, with weaker days discarded automatically.
4. **Penalizes Erratic Play:** A volatile player with high score variance receives a $\sigma$ penalty, rewarding consistency.

---

## 3. Frozen Winner Archives

Past winners are permanently recorded in PostgreSQL:
- **`quizapp_dailywinnerhistorytemp`**: Stores daily winners (`status in (2, 3)` or `legacy_published = true`).
- **`quizapp_weeklywinnerhistorytemp`**: Stores weekly winners (`status in (2, 3)` or `legacy_published = true`).

### Frozen prize selection

This fixed cash-prize plan applies only to Kanaan theke Gaza (event 157 by default; deployments with a different CMS event ID can set `KANAAN_FROM_GAZA_EVENT_ID`). Its daily settlement records up to 50 eligible winners per Bangladesh calendar day, each with a BDT 10 cash-award obligation. Its Thursday–Wednesday weekly settlement records disjoint groups of up to ten eligible winners: the top three by the existing Best-3 score, the next three eligible players ranked by score who have no earlier approved, disbursed, or legacy-published weekly win for that event, and four players selected from the remaining eligible pool by a deterministic seeded draw. Each weekly award is BDT 30, for a maximum of BDT 300 per week. If fewer than ten people qualify, only the available eligible players are selected. Other quiz and tournament events retain their existing winner selection and do not receive these fixed cash-award records.

The existing CMS passing score, three distinct played-day minimum, whitelist exclusion, and successful payment requirement remain prerequisites for every weekly group. The payment must cover the Thursday–Wednesday period under the existing subscription eligibility rules. Pending or disqualified history is not treated as a previous win when checking newcomer status. `selection_category` and `selection_rank` are stored on winner history; the settlement freezes the rule snapshot, prize amounts, and random seed. `quiz_winner_awards` records an obligation only. It does not initiate a bKash transfer; actual payments remain separately recorded in the payout ledger.

### Endpoints
- `GET /money/dailyAllWinnerDataAPIView?portal=15&event_id=34`
- `GET /money/weeklyWinner?portal=15&event_id=34`
- `GET /api/leaderboard?portal=15&event_id=34`

## Tournament cumulative top scorers

`GET /money/topWinnerData?event_id=150&portal=15` returns cumulative verified quiz scores for the selected event and portal, including copied MySQL results. It is not restricted to today's date or the previous week.

Completed valid attempts are grouped by normalized Bangladesh phone identity. Linked and older phone-only rows contribute to one player total. Invalid attempts and initialized all-zero placeholders are excluded; a completed zero-score round remains eligible. Ranking uses total correct answers descending, paired accumulated time ascending, earliest completed attempt, account ID, and normalized phone for a stable final tie break.

Only the top ranked rows receive profile enrichment. Linked accounts use their indexed primary key; phone-only accounts use indexed equality lookups for domestic/international username variants. The query no longer regex-scans the complete account table once for every top scorer.

Redis caches each event/portal/limit/Dhaka-date response for 60 seconds. Concurrent HTTP requests share the same in-process query. Redis failure falls back to PostgreSQL. Pagination limits and response field names remain compatible with the existing frontend.

### Daily refresh

The independent tournament-top scheduler refreshes the event-150 board plus currently playable Quizard tournament events at **04:35 Asia/Dhaka** by default. It polls every 30 seconds and catches up after its configured deadline. Redis leases and completion markers prevent duplicate runs across backend instances; a failed query releases its lease and retries on a later poll.

Configuration:

- `ENABLE_TOURNAMENT_TOP_SCORER_SCHEDULER=false` disables this refresh only.
- `TOURNAMENT_TOP_SCORER_RUN_HOUR` defaults to `4`.
- `TOURNAMENT_TOP_SCORER_RUN_MINUTE` defaults to `35`.

The existing daily/weekly winner publication schedules are unchanged. The refresh computes leaderboard data and warms its cache; it does not approve winners, create payouts, or replace frozen winner history. Outside the daily refresh, an expired cache is rebuilt on demand, so cumulative scores continue updating during the day.

`tests/tournamentTopScorers.test.ts` uses transaction-local temporary tables to verify copied historical rows, mixed phone formats, linked profiles, portal/event isolation, invalid/placeholder exclusion, and cumulative totals. Run the complete integration suite only against an isolated test PostgreSQL database and isolated Redis instance because its initializer seeds CMS rules and account fixtures.


## Winner eligibility: environment whitelist and paid subscriptions

Daily/weekly publication jobs and public winner-history endpoints use the same eligibility checks. Numbers in `WHITELISTED_SUBSCRIBERS` are excluded after normalizing Bangladesh phone formats (`01…`, `1…`, `8801…`, and separators). There is no hardcoded excluded phone number. Empty configuration excludes no numbers.

A winner must have a matching subscription for the quiz's CMS `subscription_service_type` and portal. Legacy service mappings are used only when that CMS field is blank. A matching subscription must have a successful provider payment or renewal due within seven days before the play date (inclusive). Subscription status and active/expired flags do not affect winner eligibility. Unpaid subscriptions and subscriptions to another service or portal do not qualify. Imported phone-only play history can match the normalized subscription payer. These checks use successful payment status, including for archived public lists.

Daily qualifying attempts must meet `cms_rules.passing_score`; equality qualifies. Weekly publication requires three distinct days with passing attempts. Public weekly history additionally checks those play days. Tournament top-scorer totals include only passing attempts from eligible subscribers within the CMS campaign dates and daily round limit. Whitelisted players cannot appear on that board; its cache includes a whitelist configuration fingerprint. Existing stored admin decisions remain available for audit but public reads apply eligibility checks.

---

## 5. Winner Report APIs with API Key Authentication

To allow internal reporting dashboards and external analytics consumers to access winner and tournament data securely without relying on legacy MySQL stored procedures, Quizard Node provides dedicated, high-performance Winner APIs.

### Authentication (`apiKeyAuth.ts`)
Protected endpoints accept authentication via:
- Header: `X-API-Key: <key>` or `X-Analytics-API-Key: <key>`
- Header: `Authorization: Bearer <key>`
- Query Parameter: `?api_key=<key>` or `?apiKey=<key>`
- Admin session/token: Logged-in staff/superuser accounts also pass authentication.
- Configured via environment variables: `WINNER_API_KEY`, `ANALYTICS_API_KEY`, `API_KEY` (with internal default fallback `quizard-internal-analytics-2026`).

### Endpoints (`winnerReportRoute.ts`)

#### 1. Daily Winners
- **Route:** `GET /api/winners/daily` (or legacy `/api/money/dailyWinnerNData`, `/api/money/dailyWinners`)
- **Query Parameters:**
  - `date`: `YYYY-MM-DD` (defaults to previous calendar day in Dhaka)
  - `sdate` / `startDate`: range start date
  - `edate` / `endDate`: range end date
  - `eventId` / `event_id`: optional integer
  - `portalId` / `portal_id`: optional integer (default all or 15)
  - `status`: optional status filter (1 = pending, 2 = approved, 3 = disbursed)
  - `score` / `minScore`: minimum score filter (enforced $\ge$ `passing_score`)
  - `limit` / `pageSize` / `userLimit`: pagination limit (default 50, max 200)
  - `page`: pagination page
  - `live`: `true` to recalculate directly from `quizapp_quizplaysummery` on demand
- **Business Enforcements:**
  - Excludes normalized phone numbers configured in `WHITELISTED_SUBSCRIBERS`; no phone numbers are hardcoded.
  - Enforces `right_count >= coalesce(r.passing_score, 0)`.
  - Enforces active subscription with `paymentStatus = 'SUCCEEDED_PAYMENT'`.
  - Deduplicates to single best attempt per player per date.
  - Returns both modern and legacy property aliases (`score`, `right_count`, `serial_no`, `user_rank`, `service_type`, `serviceType`, `paymentStatus`, `date`, `msisdn`, `name`, etc.).

#### 2. Weekly Winners
- **Route:** `GET /api/winners/weekly` (or legacy `/api/money/weeklyWinnerNData`, `/api/money/weeklyWinners`)
- **Query Parameters:**
  - `weekStartDate` / `week_start_date` / `sdate`: `YYYY-MM-DD`
  - `weekEndDate` / `week_end_date` / `edate`: `YYYY-MM-DD`
  - `eventId`: event filter
  - `portalId`: portal filter
  - `limit` / `userLimit` / `pageSize`: limit
- **Business Enforcements:**
  - Enforces Best-3 algorithm evaluating up to 3 best daily rounds with effective average score >= passing_score (no min 3-day restriction).
  - Excludes whitelisted test numbers.
  - Enforces active paid subscription.

#### 3. Tournament Top Scorers
- **Route:** `GET /api/winners/tournament` (or legacy `/api/money/topWinnerData`)
- **Query Parameters:**
  - `eventId`: event ID (default 150)
  - `portalId`: portal ID (default 15)
  - `limit`: limit (default 50)
  - `refresh`: `true` to invalidate cache and recalculate

#### 4. Winner Summary / Insights
- **Route:** `GET /api/winners/summary`
- **Query Parameters:** `sdate`, `edate`, `portalId`
- **Returns:** Aggregated counts of total winners, unique winners, approved winners, disbursed winners, total disbursed prize BDT from ledger, and event breakdown.



### Payment-only winner eligibility (updated)

`winnerSubscription()` requires a provider payment or renewal with `paymentStatus=SUCCEEDED_PAYMENT` for the correct portal and quiz service. If a winner history row has a positive `subscription_id`, that exact subscription must have a successful payment; otherwise the helper matches the player, including imported phone-only history. It does not check subscription `status`, `active`, or `expired`. Later cancellation does not hide a previously paid winner. Whitelist and passing-score checks still apply.

The date check follows Django's `GetDailyWinnerForAllEventByDate`: payment `dueDate` must be between `play_date - 7 days` and `play_date`, inclusive. It checks both migrated `webhook_webhook` records and new `subscription_webhook_events`; signup `created_at` and subscription `updated_at` are not payment evidence. A failed renewal or an old successful payment outside this window cannot qualify a daily attempt. Weekly and tournament jobs validate each qualifying play day through this helper. For frozen weekly subscription lookup, the window is week start minus seven days through week end; public Best-3 validation additionally checks qualifying play days.

Django's historical weekly procedure summed each day's best attempt and selected players found in daily winner history. The Node Best-3 weekly scoring remains the project's current scoring policy; only payment eligibility is aligned with Django.


## Winner query performance and live read verification

Subscription candidates use separate indexed lookups for linked subscription ID, user ID, and imported phone identity. Successful payment histories are aggregated into date multiranges once; a 60-second application-memory snapshot is shared by concurrent report requests. Coverage never changes subscription status or writes PostgreSQL. Tournament queries rank and limit daily attempts before applying payment eligibility, since eligibility is shared by that player's play day. Redis tournament results are versioned after query changes.

Live measurements and query-plan checks must run inside `READ ONLY` transactions. PostgreSQL statement timeouts bound diagnostics. Do not execute fixture setup, migrations, index creation, or write tests against live. Payment coverage preparation adds cold-request latency; ordinary requests reuse the snapshot, which can lag new payments by up to 60 seconds.


### Repairing historical subscription links on reads

Earlier jobs could store a paid subscription ID belonging to another quiz service. Public winner reads prefer the stored subscription only when its owner, portal, service and payment coverage match. Otherwise they find a qualifying subscription for the actual player and quiz. A bad stored link does not exclude an otherwise eligible winner. This repair is performed during SELECT; historical rows and admin decisions are not changed.


### Shared daily and weekly checks for every quiz

All daily and weekly winner jobs and report endpoints use `winnerSubscription()` for the same player/portal/CMS service and historical payment coverage. Stored subscription IDs are preferences, not eligibility overrides. Weekly public and report endpoints also use the same `winnerWeeklyEligibility()` check: three distinct play days, each with a valid attempt at or above its CMS passing score and a qualifying payment. This applies equally to Islamic, Sports, Mind Master, Tournament and new CMS quiz events.

### Tournament fixture isolation

The imported-phone tournament regression test uses temporary tables with compact column types. It opens a dedicated sandbox PostgreSQL connection with `prepare:false` so a cached plan from the permanent schema cannot fail with `cached plan must not change result type` after those tables shadow the real names. The test warms the permanent-schema query first to exercise this regression, then checks the original imported-history totals, deduplication and profile identity assertions. The connection inherits the guarded test database configuration and closes after the transaction. Production prepared statements and winner rules are unchanged.
