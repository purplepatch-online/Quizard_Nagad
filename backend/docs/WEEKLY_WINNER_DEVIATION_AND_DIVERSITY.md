# Weekly Winner Deviation & Diversity Analytics

## 1. Background & Business Problem

In competitive tournament quiz platforms, player retention depends heavily on the perception of fairness and prize circulation. When the same power users win every week, regular players churn because they perceive the leaderboard as locked.

Management requires clear visibility into **how weekly winners change across time ranges** and the **percentage of deviations** (player turnover vs repeat winner monopoly).

---

## 2. Mathematical Definitions & Formulas

### 2.1. Week-over-Week Winner Deviation (Turnover Rate)
The percentage of unique players in Week $W$ who were **not** winners in Week $W-1$:

$$\text{Winner Deviation \%} = \frac{\text{Unique Winners in Week } W \text{ who did NOT win in Week } W-1}{\text{Total Unique Winners in Week } W} \times 100\%$$

- **High Deviation (> 40%):** Healthy ecosystem with broad prize distribution.
- **Moderate Deviation (15% – 40%):** Balanced mix of competitive retention and new blood.
- **Low Deviation (< 15% / High Monopoly):** Heavy winner lock-in where the same syndicate dominates week after week.

### 2.2. Repeat Winner Rate
The inverse of deviation:

$$\text{Repeat Winner Rate \%} = 100\% - \text{Winner Deviation \%}$$

### 2.3. First-Time Winner Rate
The percentage of winners in Week $W$ who have **never** won any weekly prize in platform history:

$$\text{First-Time Rate \%} = \frac{\text{Winners with 0 prior weekly wins in history}}{\text{Total Unique Winners in Week } W} \times 100\%$$

### 2.4. Winner Diversity Ratio
The deduplicated count of unique winners divided by total prize slots awarded:

$$\text{Diversity Ratio \%} = \frac{\text{Unique Deduplicated Winners}}{\text{Total Prize Slots Awarded}} \times 100\%$$

---

## 3. Architecture & Data Schemas

### 3.1. Backend Service (`src/analytics/services/rewards.ts`)
The `winnersReport('weekly', f, database)` function executes:
1. **Week-over-Week Lag Analysis:** Computes `lag(week_start) over (order by week_start asc)` across all weekly batches in `quizapp_weeklywinnerhistorytemp`.
2. **Turnover Metrics:** For each cycle, calculates:
   - `total_awards`: Total prize slots.
   - `total_unique`: Deduplicated players.
   - `new_vs_prev_week` (`value`): Winners new relative to the immediately preceding cycle.
   - `repeat_prev_week` (`secondary`): Winners who also won in the prior cycle.
   - `first_time_ever`: Winners with no historical weekly records prior to this date.
   - `deviation_pct`: $\frac{\text{new\_vs\_prev\_week}}{\text{total\_unique}} \times 100\%$.
   - `repeat_pct`: $\frac{\text{repeat\_prev\_week}}{\text{total\_unique}} \times 100\%$.
3. **Period Summary (`extra`):**
   - `totalUniqueWinners`: Deduplicated players in date range.
   - `avgDeviationPct`: Average deviation % across filtered cycles.
   - `avgRepeatPct`: Average repeat % across filtered cycles.
   - `diversityRatio`: Unique winners / total awards %.
   - `topRepeaters`: Top 5 players with highest prize counts and weeks won.
   - `weeklyBatches`: Complete array of weekly cycles.

### 3.2. Frontend UI (`WinnersAnalyticsTab.jsx`)
Rendered under `/admin/analytics?section=winners&topic=weekly`:
1. **Executive KPI Cards:**
   - Recorded Awards
   - Unique Winners (with Diversity Ratio)
   - Avg Winner Deviation %
   - Repeat Winner Rate %
2. **Interactive Chart:**
   - Toggle between **Winner Counts** (New vs Repeat) and **Deviation % Trend**.
3. **Weekly Turnover Breakdown Table:**
   - Cycle date range (`Asia/Dhaka` bn-BD).
   - Awards, Uniques, Deviated, Repeat, First-time.
   - Health Status Badges (🟢 Healthy Rotation, 🟡 Moderate, 🔴 High Repeat Lock).
4. **Top Recurring Winners Spotlight:**
   - Highlights power users dominating consecutive weekly tournaments.
5. **Winner Directory & XLSX Export:**
   - Preserves all detailed winner rows, payer numbers, and official workbook export.

---

## 4. Automated Tests

- Test Suite: [`tests/weeklyWinnerDeviation.test.ts`](file:///home/fedora/projects/Quizard-Backend-Node/tests/weeklyWinnerDeviation.test.ts)
- Verifies:
  - Week 1 vs Week 2 turnover calculations.
  - Identification of repeat vs new winners and 50% deviation.
  - First-time ever detection.
  - Top repeaters rankings.
  - Zero-state and empty range safety.
