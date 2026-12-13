# Participant Profile & Playing History

## 1. Overview

The profile system aggregates a player's tournament entitlements, multi-event rating progression, personalized avatar configuration, and historical quiz attempts.

---

## 2. Participant Profile (`getProfile`)

- **Endpoint:** `GET /api/participantProfile/?portal=15`
- Returns an array containing the player's profile object matching legacy frontend expectations:
  - Account info: `id`, `user_id`, `username`, `name`, `name_is_custom`
  - Avatar configuration: `avatar_id` (predefined avatar icon) or `avatar_img` (MinIO custom image)
  - Competitive rating: `user_rating`, `user_rating_band`
  - Subscription entitlements:
    - `isSubscribe`: General Daily Quiz
    - `isSubscribeSports`: Sports Quiz
    - `isSubscribeBcs`: BCS Mind Masters
    - `isSubscribeTournament`: Mega Tournament

### Profile Update (`updateProfile`)
- **Endpoint:** `POST /api/participantProfileEdit/?portal=15`
- Allows participants to customize their display name and avatar.
- Setting a custom nickname marks `name_is_custom = true`.
- Custom avatar image uploads must match approved MinIO avatar paths (`avatars/<key>.<ext>`).

---

## 3. Today's Tournament Scoreboard (`getUserLeaderboard`)

- **Endpoint:** `GET /api/participantProfile/user_leaderboard?portal=15`
- Computes today's standing for the authenticated player across all active events:
  ```json
  {
    "leaderboard": [
      { "event_id": 34, "score": 48, "time_taken": 120, "user_rank": 1 },
      { "event_id": 75, "score": 35, "time_taken": 140, "user_rank": 4 },
      { "event_id": 149, "score": 38, "time_taken": 130, "user_rank": 2 },
      { "event_id": 150, "score": 50, "time_taken": 115, "user_rank": 1 }
    ],
    "todayBest": 50,
    "User_Rank": 1
  }
  ```
- Uses the unified [dailyLeaderboardScoring.ts](file:///home/fedora/projects/Quizard-Backend-Node/src/lib/dailyLeaderboardScoring.ts) engine to ensure profile ranks match the public leaderboard.

---

## 4. Multi-Event Rating History (`getAllEventRatings`)

- **Endpoint:** `GET /api/ParticipantProfile/rating_history/all?portalId=15&year=2026`
- Returns current and peak ratings for each event category, along with user's overall latest active rating and all-time peak rating:
  ```json
  {
    "ratings": {
      "34": { "eventId": 34, "currentRating": 35, "highestRating": 40 },
      "75": { "eventId": 75, "currentRating": 28, "highestRating": 32 }
    },
    "latestRating": 40,
    "peakRating": 60,
    "latestBand": "Expert"
  }
  ```
- **Active User Rating:** The player's active rating shown in their profile header and badge is `latestRating` (the score resulting from the most recently played round across all events), rather than a historical maximum. Career high is preserved under `peakRating`.
- Cached in Redis (`quizard:rating-history:...`) with a 30-second TTL to reduce database load during peak traffic.

---

## 5. Playing History & Attempt Review

- **Endpoint:** `GET /api/profile/playing-history?portal=15&event_id=34`
- Lists past valid quiz sessions with score, questions count, and time taken.
- **Review Endpoint:** `GET /api/profile/playing-history/:attemptId/review`
  - Reconstructs the exact question-by-question review snapshot for that attempt.

---

## 6. Payment History (`getPaymentHistory`)

- **Endpoints:** `GET /paymentHistoryApi?portal=15` and `GET /paymentHistotyApi?portal=15`
- Displays the authenticated player's complete payment and subscription ledger.
- **Webhook Ledger Enrichment:** Successful payment records are fetched directly from `subscription_webhook_events` (matching `SUCCEEDED_PAYMENT`), displaying the exact payment timestamp (`payment_date`), transaction ID (`payment_id`), and charged amount.
- **Resilience against Renewal Failures:** A subsequent failed weekly auto-renewal updates the subscription row's latest status, but **does not erase or hide** prior successful payments from the user's payment history list.
- Unpaid subscriptions or registration-only mandates (`status = 'SUCCEEDED'` with `payment_status = 'FAILED_PAYMENT'`) remain visible with their current status, giving users clear visibility into pending/failed billing.

---

## 7. Admin User Analytics API

Provides CMS administrators with deep intelligence into player engagement, competitive ratings, streaks, and subscription statuses.

### Endpoints:
1. **`GET /api/admin/analytics/users`**:
   - Query Parameters: `page`, `limit`, `search` (phone, name, nickname, user ID), `band` (rating band filter), `subscription` (`all`, `subscribed`, `unsubscribed`), `sort_by` (`rating`, `streak`, `xp`, `joined`), `sort_order` (`asc`, `desc`).
   - Returns overview KPIs (`totalUsers`, `avgRating`, `activeStreaks`, `subscribedUsers`), paginated user summaries, and active subscription services.
2. **`GET /api/admin/analytics/users/:id`**:
   - Detailed per-user report including:
     - Profile demographics, verification status, referral code.
     - Streak continuity and XP balance.
     - Historical subscription ledger with active statuses and providers.
     - Elo rating trajectory timeline for interactive trajectory graphs.
     - Cumulative playing statistics (total games, best score, average accuracy, average response time).
     - Recent round attempts and XP transaction audits.

