# CMS Tournament Rules & Question Engine

## 1. Overview

Admins manage competitive tournament rules, scoring parameters, prize structures, and dynamic question banks through the CMS admin APIs.

---

## 2. Tournament Rule Parameters (`adminRuleControllers.ts`)

Rules are stored in `cms_rules` and configure runtime tournament constraints:
- `event_id`: Tournament identifier (e.g. `34` for Daily Islamic, `75` for Sports, `149` for BCS, `150` for Mega)
- `company_id`: Portal ID (default `15`)
- `question_set`: Number of questions per round (default 60; 1–1000)
- `allocated_time`: Round time limit in seconds (default 180s)
- `round_xp`: XP awarded per completed valid round (default 10)
- `service_type`: Billing plan cadence (`Daily`, `Weekly`, `Monthly`)
- `price`: Subscription base price in BDT

### Prize Structure & Markdown Terms
Rule metadata supports formatted Markdown for in-app modals:
- `prize1`: Daily prize description (e.g. "১ম পুরস্কার: ৫০০ টাকা রিচার্জ")
- `prize2`: Weekly prize description (e.g. "১ম পুরস্কার: ১০,০০০ টাকা")
- `prize3`: Mega prize description
- `termsConditions`: Full tournament rules formatted in GitHub-flavored Markdown

---

## 3. Question Scheduling & Publication

Administrators can stage question sets in advance with future publishing dates:
- **Migration:** `migrations/20261011_cms_question_scheduling.sql`
- **Fields:** `scheduled_at` (a Bangladesh-local timestamp), `status` (`pending`, `approved`, `rejected`).
- Only `approved` questions with no schedule or a schedule at/before `(now() at time zone 'Asia/Dhaka')` are eligible. Future scheduled questions never enter a round.
- Complexity uses the existing CMS `weightage` levels 1–6. Create, edit, and bulk endpoints reject values outside that range and non-integer levels. Existing scalar values and arrays remain supported. Arrays use the rounded average of their levels; malformed historical values fall back to level 2. This labels selection difficulty; gameplay still awards one point per correct answer.

---

## 4. Tournament Question Allocation Algorithm

`GET /api/questions` and `GET /api/questions/questions-map` share `src/lib/questionSelector.ts`. Difficulty and rating are determined on the server; client parameters cannot override the player's rating.

The selector reads the latest three ratings for the authenticated user, selected portal, and selected event. Other event ratings, global profile ratings, and historical peaks do not affect allocation. A player with no history starts at a neutral selection rating of 30. With one or two valid rating entries, the latest rating is blended toward 30 using confidence `min(history count / 3, 1)`. At three entries, the latest event rating is used directly. This does not rewrite any player ratings or change the rating update formula.

The adaptive mix is:

| Effective event rating | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 | Level 6 |
| --- | --- | --- | --- | --- | --- | --- |
| 0–19 | 60% | 25% | 10% | 4% | 1% | 0% |
| 20–29 | 30% | 40% | 20% | 8% | 2% | 0% |
| 30–39 | 10% | 20% | 40% | 20% | 8% | 2% |
| 40–49 | 5% | 10% | 20% | 40% | 20% | 5% |
| 50–59 | 2% | 5% | 10% | 23% | 40% | 20% |
| 60 | 1% | 2% | 7% | 15% | 25% | 50% |

Largest-remainder rounding keeps the total equal to the configured round size. Within each difficulty, category rows are interleaved so a large category cannot crowd out smaller eligible categories. If some categories or levels lack questions, allocation fills from available eligible questions rather than failing the round.

### Freshness and repetition

Eligible questions are sampled without replacement with freshness weight `1 + 3 × 0.5^(age in days / 30)`. A newly released question has weight 4; a much older question approaches weight 1. Release time means `scheduled_at` when present, otherwise `created_at`. Editing `updated_at` does not make an old question new again. Selection remains random, so new questions are favored rather than returned in a fixed newest-first order.

Questions presented in the previous seven Bangladesh-local days are deprioritized. Tournament rounds avoid questions shown in any tournament in the same portal; daily/event rounds avoid their own event's recent questions. All non-trial rounds now write every presented question, including unanswered questions, to the existing `quizapp_tournament_question_history` table. The legacy table name is retained for compatibility.

The allocator first fills exact difficulty quotas from unseen questions, then widens to the nearest available unseen difficulty. Recently seen questions fill only the remaining shortages. IDs cannot repeat within a round. If the whole eligible bank is smaller than the round size, the API returns the available unique questions, matching the existing behavior. Question order is shuffled after allocation.

Trial rounds target 70% level 1 and 30% level 2. They never widen to higher levels and do not create playing history. The existing trial response contract is retained; regular gameplay responses omit answer keys and internal allocation fields. Regular answer keys continue to be warmed in Redis for server scoring.

### CMS controls and rollout

The Rules Studio **Question difficulty** control saves `theme.questionSelectionMode`:

- `adaptive` (default): Player-specific mix, freshness priority, and repeat avoidance.
- `balanced`: Equal level quotas for every player, with freshness priority and repeat avoidance.
- `random`: Equal level quotas without freshness priority, retaining category balance and repeat avoidance.

`QUIZ_QUESTION_SELECTION_MODE` supplies the backend default when a rule has no explicit setting. Invalid historical mode values fall back to `adaptive`; CMS saves reject invalid values. Existing rules automatically use the default, and new tournaments need no code changes.

Raw correct-answer leaderboard scores are unchanged. Adaptive difficulty makes scores across players less comparable; select **balanced** for competitions whose cash prizes are ranked by raw score. Difficulty-adjusted competitive scoring would require a separate scoring policy.

The SQL candidate pool is bounded to twice the requested round size per level before application selection. Optional performance indexes are in `migrations/20261012_adaptive_question_indexes.sql`. No new database columns are required beyond the already existing scheduling and question-history migrations.

### Tests

`tests/questionSelectionPolicy.test.ts` covers rating bands, cold starts, legacy labels, quota rounding, and shortage fallback. `tests/questionSelector.test.ts` covers actual PostgreSQL selection, rating isolation, freshness sampling, category balance, publication boundaries, API answer hiding, history recording, and CMS authoring validation. CI uses isolated PostgreSQL/Redis services and disables background workers. Its bootstrap now includes content quizzes and scheduled question columns so public content-feed integration tests exercise the real schema.

---

## 8. Automated Scheduled Bulk Questions Upload CLI (`~/Documents/Story/Scripts/upload_scheduled_questions.sh`)

An automated CLI script to bulk upload and schedule questions from JSON files (e.g. `004-quiz-bulk.json` through `052-quiz-bulk.json`):

- **Script Path:** `~/Documents/Story/Scripts/upload_scheduled_questions.sh`
- **API target:** Defaults to `https://cms.quizard.live`; use `--local` for port 5001 or `--base-url` for another backend. Keep `upload_common.sh` beside the upload scripts; it checks HTTP status and JSON responses before parsing. JSON request bodies stream through stdin (`--data-binary @-`) to support large bulk files without exceeding OS argument limits.
- **Credential lookup:** Reads `.env` from `/home/fedora/projects/Quizard-Backend-Node` by default. Set `QUIZARD_BACKEND_ROOT` if the checkout is elsewhere.
- **Default Start Part:** Part 4
- **Default Start Date:** `2026-10-24` at `06:00` (Asia/Dhaka)
- **Category ID:** `46` (কানআন থেকে গাজা)
- **Default Status:** `approved` (ensures questions automatically become eligible in `questionSelector` once their scheduled time is reached)
- **Usage:**
  ```bash
  # Dry run preview
  ~/Documents/Story/Scripts/upload_scheduled_questions.sh --dry-run

  # Target local backend
  ~/Documents/Story/Scripts/upload_scheduled_questions.sh --local --dry-run

  # Execute live upload to production
  ~/Documents/Story/Scripts/upload_scheduled_questions.sh -y
  ```
