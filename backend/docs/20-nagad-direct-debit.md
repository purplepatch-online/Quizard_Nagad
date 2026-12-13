# Nagad Direct Debit (replaces bKash subscriptions)

## Flow
1. `POST /subscription/create` → ledger row (`subscription_subscriptions`, PENDING) + `nagad_subscriptions` row →
   Nagad Initialize (`DIRECT_DEBIT_TOKEN_GEN`) + Place Order with amount 0 → player goes to Nagad's consent page.
2. Nagad redirects the browser to `GET /nagad/callback`. The payment must be ours, the customer id must match and the
   token must decrypt (AES-CBC, our symmetric key). The token is stored encrypted (`nagad_tokens`, AES-256-GCM).
3. The first period is charged at once (`DIRECT_DEBIT_TOKEN_TXN`, token in `X-KM-Payment-Token`).
4. The browser lands on the frontend `/status?status=SUCCEEDED|PENDING|CANCELLED|FAILED`, which re-checks with
   `/subscription/verify` before showing the success popup.
5. Every 15 minutes: `nagad-renewal-reminders` (SMS the day before, from 10:00 Dhaka) and `nagad-renewals`
   (settle unknown charges first, then charge what is due). Failures retry after 6 h, 24 h, 48 h, then Expired.

Every Nagad event is also written to the old ledger (`recordLedgerEvent` in `src/lib/paymentLedger.ts`) in bKash's
shape, so entitlement, winners, referrals, campaign postbacks and reports keep working.

## Tables (migration `20261213_nagad_direct_debit.sql`)
`nagad_subscriptions` (status 1 PendingAuthorization, 2 Active, 3 PastDue, 4 Cancelled, 5 Expired, 6 Failed),
`nagad_payments` (kind 1 Authorization, 2 Charge; unique `order_id`; at most one pending charge per subscription),
`nagad_tokens`, `auth_otp_codes` (HMAC of the code only), `sms_logs` (number, purpose, status, time; never text).

## Settings (environment / git-ignored `.env` only)
`NAGAD_BASE_URL`, `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_PRIVATE_KEY`, `NAGAD_GATEWAY_PUBLIC_KEY`, `NAGAD_SYMMETRIC_KEY`,
`NAGAD_SYMMETRIC_IV`, `NAGAD_CALLBACK_URL`, `NAGAD_TOKEN_ENCRYPTION_KEY` (must never change once tokens exist),
`ENABLE_NAGAD_RENEWALS`, `RENEWAL_RETRY_AFTER_HOURS`, `REMINDER_TIME_OF_DAY`, `RENEWAL_*_TEMPLATE`,
`REVE_SMS_*` (`REVE_SMS_LOG_ONLY=true` sends nothing), `OTP_*`, `OTP_HASH_SECRET`, `WHITELISTED_SUBSCRIBERS` (empty).

Run renewals in ONE copy only (local or server) for the same Nagad tokens.

## Checks
- `bun --env-file=.env run scripts/nagadSandboxCheck.ts`: handshake with Nagad, no charge.
- `TEST_DATABASE_URL=<copy of the DB> NODE_ENV=test bun test tests/nagadCrypto.test.ts tests/nagadFlow.test.ts`.
