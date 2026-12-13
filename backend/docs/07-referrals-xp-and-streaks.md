# Referrals, XP & Streaks

## 1. Overview

The gamification layer drives user retention through daily gameplay streaks, milestone XP rewards, and an affiliate referral program paying cash commissions and bonus XP.

---

## 2. Referral Program (`referralControllers.ts`)

See [Referral subscription pricing and commission](REFERRAL_SUBSCRIPTION_PRICING.md) for the shared pricing rules, checkout snapshots, provider confirmation, duplicate handling, historical limitations, and test coverage.

Every registered participant has a unique referral code stored in `quizapp_participantdetail.code`.

### Referral Lifecycle
1. **Signup Association:** When a newcomer registers with `referCode`, the backend links `quizapp_referdetails`:
   - `referee_id`: The existing inviter
   - `referral_user_id`: The new player
2. **Commission Generation:** When a referred user purchases a subscription or joins a paid event, a commission row is generated in `quizapp_referral_event_rewards`:
   - Calculates commission as 50% of the checkout base price, alongside a 50% buyer discount on the first paid subscription per billing service
   - Verified subscription payment creates a `SUBSCRIPTION_CREDITED` reward and a `PENDING` payable balance; admin payout marks the balance `CONFIRMED`
3. **Referral XP:** Inviting active players awards XP recorded directly in `quizapp_xp_ledger` under `referral_refer_bonus` and `referral_invite_bonus`.

### Referral Summary Endpoint
- **Endpoint:** `GET /weeklyRefRecord?portal=15` or `GET /api/referral/summary`
- **Response:**
  ```json
  {
    "referralCode": "A1B2C3D4E5F6",
    "totalReferredPlayers": 12,
    "totalXpEarnedFromReferrals": 600,
    "totalCommissionEarnedTk": 145.50,
    "isCurrentlySubscribed": true,
    "referrals": [
      {
        "id": 1042,
        "playerName": "Trivia Fox 281140",
        "msisdn": "1712345678",
        "referralAmount": 10.0,
        "paymentStatus": "earned",
        "createdAt": "2026-10-10T14:20:00"
      }
    ]
  }
  ```

---

## 3. Gameplay Streaks (`xpControllers.ts`)

Streaks track consecutive days of verified gameplay (`is_valid = true`).

- **Table:** `quizapp_user_streak`
- **Fields:** `current_streak`, `longest_streak`, `total_xp`, `last_played_date`

### Streak Rules
- **Same Day Play:** Multiple rounds on the same Bangladesh calendar day maintain the current streak without incrementing it again.
- **Next Day Play:** Playing on consecutive days increments `current_streak` by 1 and updates `longest_streak` if exceeded.
- **Missed Day:** Missing a calendar day resets `current_streak` back to 1 unless repaired.

---

## 4. Streak Repairs & 15-Day Milestone

1. **15-Day Milestone Bonus:**
   Reaching a 15-day streak unlocks a special milestone claim (`streak_15_day_milestone`) granting a high-value XP award.
2. **Streak Repair Mechanism:**
   Subscribed users can repair broken streaks within a 365-day historical window. Repairs are audited in `quizapp_user_streak_repair` and restore consecutive streak continuity.

---

## 5. XP Summary API

- **Endpoint:** `GET /api/participantProfile/xp_summary?portal=15`
- Returns:
  - `currentStreak`: Days played consecutively
  - `longestStreak`: Personal record streak
  - `totalXp`: Accumulated XP balance
  - `milestoneClaimed`: Boolean status for 15-day badge
  - `ledger`: Last 50 XP transactions
