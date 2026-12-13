# Subscriptions & bKash Payment Integration

## 1. Overview

Quizard monetizes premium trivia events and daily tournaments via carrier billing and **bKash** (Bangladesh's leading mobile financial service).

---

## 2. Subscription Entitlement Architecture (`subscriptionAccess.ts`)

Before allowing gameplay or redeeming extra rounds, the API resolves the latest completed subscription for each service and portal through `getSubscribedServices`. Profiles, quiz access, checkout verification, XP eligibility, and referral membership share this policy.

Legacy Django subscriptions use `status='SUCCEEDED'` as the access authority. MySQL often left `active` and `enabled` false even for paid subscribers. Requiring those flags after import incorrectly denies existing customers. `SUCCEEDED`/`SUCCESS` grant access unless explicitly expired; `REGISTERED`/`ACTIVE` continue to require an active flag. Cancelled, expired, failed, and rejected states deny access. Unfinished checkout rows cannot replace an existing completed subscription. No billing rows are rewritten, and profile reads do not call the payment provider.

### Mandates with Initial Debit Failure (Django Parity)
When a user approves a recurring bKash subscription checkout but their bKash wallet contains insufficient funds, bKash fires a mandate creation webhook with `subscriptionStatus: 'SUCCEEDED'`, followed by an initial debit webhook with `paymentStatus: 'FAILED_PAYMENT'` (error code `ETS28009`).
To maintain exact parity with the Django backend:
1. **Gameplay Entitlement:** Mandates with `status = 'SUCCEEDED'` grant `isSubscribe = true`, permitting the user to play quiz rounds for that service.
2. **Winner Disqualification:** Winner selection and prize disbursement queries strictly require `paymentStatus = 'SUCCEEDED_PAYMENT'` via `loadWinnerPaymentCoverage` and `winnerPaymentCoverageQuery`. Players whose subscription debit failed or who have zero successful payments cannot win prizes or qualify for winner leaderboards.
3. **Admin Reporting:** In Admin Analytics detail breakdown, such subscriptions are explicitly presented with status `FAILED_PAYMENT` and `0` verified payments to ensure administrators have immediate visibility into unpaid mandates.

```ts
export const hasQuizAccess = async (userId: number, msisdn: string, eventId: number, portalId: number) => {
  // 1. Check carrier/admin whitelist
  if (isWhitelistedMsisdn(msisdn)) return true

  const rule = (await getEventCatalog(portalId)).find(rule => rule.id === eventId)
  if (!rule || !playableEvent(rule)) return false
  if (Number(rule.subscription_price || 0) <= 0) return true

  // 2. Use the shared, migration-compatible entitlement resolver.
  const services = await getSubscribedServices(userId, portalId, msisdn)
  return services.has(rule.subscription_service_type.trim().toLowerCase())
}
```

### Whitelist Bypass
Specific test MSISDNs configured in the environment or database bypass charging for automated smoke tests and partner QA.

---

## 3. bKash PGW Integration (`bkash.ts`)

Quizard integrates with the bKash Tokenized Checkout API:
1. **Grant Token:** Refreshes OAuth app token via `/tokenized/checkout/token/grant`.
2. **Create Payment:** Generates `paymentID` and checkout redirect URL.
3. **Execute Payment:** Captures funds upon user PIN/OTP completion.
4. **Subscription Agreement:** Creates recurring billing authorization for auto-renewal.

---

## 4. Webhook Processing & Deduplication (`bkashWebhookControllers.ts`)

External bKash callbacks hit `/api/v1/webhook` and are processed asynchronously with strict idempotency:

```mermaid
sequenceDiagram
    participant bKash as bKash Gateway
    participant API as Hono Webhook Handler
    participant DB as PostgreSQL

    bKash->>API: POST /api/v1/webhook (payload)
    API->>DB: Check if transaction ID already recorded in webhook_webhook
    alt Already Processed
        API-->>bKash: 200 OK (Duplicate ignored)
    else New Transaction
        API->>DB: Insert webhook_webhook audit record
        API->>DB: Upsert subscription_subscriptions
        API->>DB: Insert report_succeededpaymenthistory
        API-->>bKash: 200 OK
    end
```

---

## 5. Payment History API (`getPaymentHistory`)

The payment history endpoint provides transparency to users regarding past charges, active periods, and cancellations.

### Endpoint: `GET /paymentHistotyApi?portal=15`
- Returns both successful payments (`SUCCEEDED_PAYMENT`, `SUCCESS`, `PAID`) and cancellations (`CANCELLED`, `EXPIRED`, `UNREGISTERED`).
- Preserves Bangladesh timestamps (`YYYY-MM-DDTHH:mm:ss`).
- No arbitrary 30-day cutoffs; displays complete user transaction history.
