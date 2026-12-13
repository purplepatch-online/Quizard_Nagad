# Referral subscription pricing and commission

## Policy

A valid referral relationship gives the buyer 50% off the first successful payment for each billing service. The referrer earns 50% of the agreed base price once that payment succeeds. For a BDT 30 plan, the initial payment is BDT 15 and the commission is BDT 15. Renewal charges remain BDT 30. Multiple tournaments sharing one subscription service share the introductory benefit; a separate service has its own benefit. Referrer subscription membership is recorded for reporting and does not remove this commission.

Calculations use integer paisa. The discount and commission are half the base amount rounded down to the nearest paisa. The first payment is base minus discount, so BDT 30.01 becomes BDT 15.01 paid and BDT 15.00 commission. No new schema migration is required.

## Attribution and checkout

- Codes are attached through the validated signup flow or `PUT /api/referral/code`. The legacy `/api/redeemedCode` and `/api/ReferCode` URLs use the same validation. Self referral and repeated application are rejected. The first successful application grants each player 50 XP once.
- `quizapp_participantdetail.code` is a player's own sharing code. It does not mean the player used somebody else's code. The actual relationship is `quizapp_referdetails.referral_user_id` (buyer) and `referee_id` (inviter). Admin player details now label owned and applied codes separately.
- Profile editing cannot directly change `redeemed_code`; that would bypass validation and fail to create the relationship.
- `subscriptionReferralQuote` is the shared rule for the price API and checkout. It supports any configured CMS service, without the former four-service limit. Price requests ignore client-supplied base amounts. Checkout applies any validated campaign price override before calculating its referral quote.
- `GET /api/referral/events/:eventId/price` returns `basePrice`, `finalPrice`, `discountAmount`, and `isDiscountApplied`. The subscription page loads these quotes and shows the introductory price and regular renewal price.
- `POST /subscription/create` sends the regular `amount` plus a discounted `firstPaymentAmount` to bKash with `WITH_PAYMENT`. The response also exposes `finalPrice` and `isDiscountApplied`.

The subscription's existing `request_data.referral_pricing` JSON stores version, event ID, normalized billing service, referral and referrer IDs, base paisa, first-payment paisa, and commission paisa. The snapshot survives later CMS price edits and provider queries that return the recurring amount. The agreed first amount remains in the subscription row; provider webhook payloads remain the authority for actual payment.

## Successful-payment processing

`creditSubscriptionReferral` requires an explicit successful payment status, a provider payment or transaction identifier, and the expected paid amount. Subscription approval alone, failed payments, unknown amounts, explicit renewals, and arbitrary client transaction identifiers cannot credit commission. The provider's `firstPayment=false` flag alone is not treated as renewal evidence because it can occur on an initial successful charge; amount, paid history, and the stored offer govern eligibility.

A payment-only callback activates the subscription unless the provider explicitly cancels it or the subscription is already cancelled. Credit is executed in the webhook database transaction before the event is marked processed. Duplicate deliveries retry the idempotent credit operation. Unmatched callbacks can be replayed after their local subscription is found; replay handles both JSON text and JSONB storage and atomically updates the subscription, commission, and processing marker.

The referral row is locked during credit. A `SUBSCRIPTION_CREDITED` ledger row is inserted once for the buyer's billing service and the payable referral balance is incremented. Existing credited event IDs and stored service snapshots prevent credits across alternate tournaments in that service. A later credit after an admin payout preserves the prior earned history and opens a new pending payable balance. `PENDING` on the referral balance means earned commission awaits admin payment confirmation.

Successful provider history remains evidence of prior payment after cancellation or a later failed renewal. Imported subscriptions matched by normalized payer number also consume the first-payment benefit. Quotes therefore do not grant the introductory discount again after cancellation. Pending legacy event reward records are excluded from earned commission totals.

The legacy `POST /api/events/:eventId/purchase` route returns `409 PAYMENT_VERIFICATION_REQUIRED`. It cannot fabricate a successful entry or an unpaid commission. The subscription checkout and provider callback complete payment.

## Time and admin records

New subscriptions persist creation and planned agreement dates. Admin history falls back from the legacy `createdAt` column to `created_at`. Business writes use PostgreSQL Asia/Dhaka time; naive provider business dates are interpreted as Bangladesh time and explicit provider instants are converted before writing naive timestamp columns.

## Existing affected records

A displayed subscription amount alone is not proof of the amount charged. Check the referral association, whether it predates checkout, and the successful provider payment payload before correcting historical commission. An owned referral code alone is insufficient. Existing discounted transactions without a snapshot can be credited through the same guarded routine when actual paid amount matches half the current configured base price and no earlier service payment or commission exists. Duplicate callback replay also repairs missed credits idempotently.

A full-price payment made under the old bug is not retroactively discounted by changing a database number. It requires a separate payment review and, if appropriate, an actual refund through the provider. Historical base prices that cannot be established must be reviewed rather than inferred from a later CMS price. This change does not initiate refunds or modify existing recurring provider contracts.

## Verification

`tests/referralSubscriptionFlow.test.ts` covers real API, PostgreSQL, mocked bKash checkout, payment-only callbacks, duplicate delivery, replay, price edits, arbitrary CMS services, service sharing, imported paid history, cancellation, multiple service credits, payout balances, invalid codes, profile bypass prevention, and paisa rounding. Tests use the isolated sandbox and clean their user, referral, subscription, webhook, XP, and rule fixtures. Provider network requests are mocked. Run the full suite with `bun test` and the frontend production build with `npm run build`.
