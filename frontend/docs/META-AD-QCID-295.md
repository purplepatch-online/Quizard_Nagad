# Meta ad BCS landing

`https://quizard.live/tournament/BCS?qcid=295` displays
`public/banners/campaign/Meta_Ads.jpeg`. Banner click and Subscribe perform the
legacy automatic temporary-account login followed by BCS bKash checkout, without
an upfront mobile-number form. This behavior is limited to this route and QCID;
all other campaigns keep their current login flow, including the separate bKash
QCID 46 offer. Pricing remains server-defined.

The backend creates and verifies guest accounts for valid campaign visits only.
The frontend server action maintains the auth cookie for the payment return;
browser auth storage/context and checkout request ID are updated by the existing
checkout service. The click handler guards against duplicate in-flight requests
and shows a retryable error on failure. Guest login retries reuse the account
associated with that visit. As in the legacy ad helper, this ad's CTA starts a
temporary account session even if another account was previously logged in.

Meta receives ViewContent on the landing, AddToCart on CTA intent, Lead on guest
login, and InitiateCheckout from successful checkout creation. Payment Purchase
requires backend-confirmed first-payment metadata with shared Pixel/CAPI event
ID. After payment, the guest enters their name and confirmed bKash payer number
to pair the purchased subscription to their real account, then proceeds to BCS
Play. CompleteRegistration is sent after pairing. The webhook must contain a
valid real `payer`; missing or delayed payer information is retryable and never
permits transferring a subscription to an unverified number.
No payment or advertising conversion is emitted merely from a callback URL.

Deploy the backend guest-login endpoint before this frontend. QCID 295 must be
active/published and resolve to event 149 (`BCS`). Production availability and
payment acceptance were not checked because the live CMS hostname could not be
resolved in the local environment. No database migration is needed.
