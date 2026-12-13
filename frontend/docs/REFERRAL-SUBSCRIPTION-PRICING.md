# Referral prices in subscriptions

The subscription cards fetch the authenticated price quote for every paid CMS event. Quotes show the first-payment discount and the regular renewal price. Requests are cancelled when the session or event list changes. The backend recalculates eligibility at checkout and stores the agreed price; browser amounts do not authorize a charge.

Referral code redemption uses `/api/referral/code`; the backend also supports the old redeem URL. The terms explain the 50% first-payment discount and 50% base-price commission, awarded once per billing service after a successful payment. Checkout tracking uses `firstPaymentAmount` or `finalPrice` before the regular recurring amount.

Admin player details distinguish the player's own sharing code from the code they applied and show the referrer user ID. A player having their own code does not establish discount eligibility.

Backend architecture and historical payment limitations are documented in `Quizard-Backend-Node/docs/REFERRAL_SUBSCRIPTION_PRICING.md`. Verification includes the backend referral flow suite and a frontend production build.
