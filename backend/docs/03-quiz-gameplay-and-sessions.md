# Quiz Gameplay, Sessions & Anti-Cheat

## 1. Overview

Quizard's quiz engine is engineered for low latency, anti-cheat security, and real-time state tracking. Questions and answer keys are held in Redis during active rounds, preventing client-side inspection of correct options.

---

## 2. Redis-Backed Quiz Sessions (`quizSessionStore.ts`)

When a user begins a game, a server session is created in Redis with a TTL tied to the tournament's `allocated_time` plus a configurable network grace buffer (`REDIS_NETWORK_GRACE_BUFFER_SECONDS`, default 15s).

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as Hono Backend
    participant Redis as Redis Session Store
    participant DB as PostgreSQL

    Client->>API: POST /api/quiz-session/start (eventId, portal)
    API->>DB: Check entitlement & fetch questions
    API->>Redis: Store session: question IDs, correct answers, startTime
    API-->>Client: Return question text & shuffled options (WITHOUT answers)
    
    loop Every Question Click
        Client->>API: POST /api/quiz-session/click (questionId, optionId, elapsedSeconds)
        API->>Redis: Verify session & check against correct answer
        API-->>Client: Return feedback (isCorrect) & advance
    end

    Client->>API: POST /api/quizSubmitAnswer/ (answers summary)
    API->>Redis: Validate against stored server clicks
    API->>DB: Record quizapp_quizplaysummery & quizapp_quizplayrecords
    API->>DB: Update rating & XP ledger with advisory lock
    API-->>Client: Return final score & rating progression
```

### Security & Anti-Cheat Protections
1. **Zero Key Exposure:** Correct answer keys never leave the server; options are rendered without solution markers.
2. **Server-Monitored Monotonic Time:** Elapsed time is tracked by the server clock, rejecting clicks that exceed allocated round time.
3. **Double-Click Protection:** Redis session locks each question after the first click attempt.
4. **Answer Tamper Prevention:** The final submission score is reconciled against Redis clicks before saving to PostgreSQL.

---

## 3. Answer Review & History (`quizAnswerReview.ts`)

Every played game stores structured snapshots in `quizapp_quizplayrecords` allowing participants to review their mistakes:
- Question text and category
- User-selected answer vs. correct answer
- Time taken per question
- Option labels normalized (A, B, C, D) preserving original presentation

Endpoint: `GET /api/profile/playing-history/:attemptId/review`

---

## 4. Competitive Rating System (`quizRating.ts`)

Participants earn competitive skill ratings and rating bands based on performance relative to their prior baseline.

### Rating Bands
| Rating Band | Rating Points | Band ID |
| :--- | :--- | :---: |
| **Brainy** | 0 – 19 | 1 |
| **Thinker** | 20 – 29 | 2 |
| **Specialist** | 30 – 39 | 3 |
| **Expert** | 40 – 49 | 4 |
| **Master** | 50 – 59 | 5 |
| **Grandmaster** | 60+ | 6 |

### Rating Update Formula
Ratings update dynamically using an Elo-style learning curve:
$$\Delta = \text{round}\left(0.6 \times (\text{roundScore} - \text{currentRating})\right)$$
$$\text{newRating} = \max(0, \min(60, \text{currentRating} + \Delta))$$

### Active Profile Rating vs Peak Rating
- **Active Profile Rating (`auth_user.rating`, `quizapp_participantdetail.rating`)**:
  The user's active rating is strictly their **latest rating** achieved in their most recently played quiz round. It reflects their present skill and form rather than a historical maximum.
- **Peak Rating (`hightest`)**:
  Tracks the user's all-time historical high across all played rounds and events.
- **Event Rating**:
  Each event/category also maintains its own rating history trajectory independently in `quizard_participant_rating_history`.

### Concurrency Protection
To prevent concurrent quiz submissions from corrupting global and event ratings, the database acquires a PostgreSQL advisory transaction lock:
```sql
SELECT pg_advisory_xact_lock(hashtext('rating-global:' || user_id || ':' || portal_id));
```



## Atomic round completion

Loading questions or opening the start confirmation creates only a draft summary (`question_count IS NULL`, `is_valid=false`) and question presentation history. It consumes no daily round and earns no score, rating, XP, streak, referral gameplay qualification, or extra-round usage. Drafts remain available for question freshness/audit purposes; daily round counters count only valid finalized summaries with a positive question count.

The start API uses the server's presented-question count and CMS time limit. The completion API requires an intact Redis session and either an accepted answer for every presented question or expiry of the server-owned CMS time limit. A normal timeout completes the round with the accepted server score and the full presented-question denominator; unanswered questions earn no points. An early partial submission is rejected. Closing the page, a failed answer request, or session-cache expiry leaves an unfinished round uncounted. The player can reload and start the same available round. The browser stops the attempt on answer-network failure and does not publish a partial local leaderboard score.

Finalization locks the player/event/portal/Bangladesh-day and verifies the next available round number. Summary, rating, XP, streak, and extra-round consumption share one PostgreSQL transaction; failure rolls these writes back. Database timestamps use Asia/Dhaka. Redis timestamps remain server instants for elapsed time.

A lost final HTTP response cannot undo an already committed transaction. Retrying retrieves the committed result without another round, score, or reward. A missing Redis session is accepted only for recovery of such an existing valid completed result; browser-provided scores cannot create a new result. Redis cleanup failure after commit does not turn a saved result into a reported failure.

This completion rule applies to newly finalized rounds. Existing imported completed history retains its original records.


### Normal timer expiry and interrupted attempts

`isQuizRoundComplete` accepts a partial answer set only after the server deadline. The completion controller derives that deadline from Redis `started_at` plus `allocated_time`; a browser `time_taken` value cannot cause early completion. Duplicate/malformed answers remain invalid. The configured duration replaces the old hardcoded 180-second cap. Orphaned Redis clicks cannot reconstruct an expired session with an invented question count.

The session start response includes `remainingTimeSeconds`. The frontend begins its local countdown after start succeeds, uses that remaining duration without assuming the browser clock matches the server clock, waits for an in-flight answer before finalizing, and blocks further clicks during submission. The score is read from Redis and the database transaction retains its existing idempotency: retries after a lost result response cannot consume another round or issue rewards twice.

The client submits one JSON payload. A `ROUND_INCOMPLETE` response is a business rejection, so it is not retried using another encoding. Transport/storage failures display a retry control; no local result or leaderboard is published until the server confirms the commit. Failed answer requests cancel the attempt and offer restart.

Regression coverage includes natural expiry with partial answers, early forged-time rejection, duplicate answers and exactly-once commit/reward issuance. Database/Redis integration fixtures run only against the local sandbox; no quiz is submitted to live during verification.
