# QCID 295 legacy BCS guest checkout

Only the Meta ad at `/tournament/BCS?qcid=295` offers the former one-click
temporary-account checkout. Frontend server action `loginMetaCampaignGuest`
requires the HttpOnly campaign visit cookie to match the requested visit and
passes the HttpOnly campaign session ID to `/api/campaigns/meta-guest-login`.

The backend requires a visit for campaign 295/event 149, belonging to that
session and created within 15 minutes, plus an active campaign resolving to BCS
rule 149. It generates a temporary `20`-prefixed account identifier server-side
and associates it with the visit. Retries reuse the guest already on that visit.
Visits attached to a real account cannot be used to obtain that account's token
through guest login. Requests are rate-limited. Normal MSISDN login still rejects
temporary identifiers; the guest flag is an internal server function argument.

The frontend stores the returned auth token in its existing cookie/browser
session, then calls the existing authenticated subscription creation endpoint
with event 149, service BCS, QCID 295 and the verified campaign visit. That
endpoint controls price and attribution. Payment callback/profile verification
enables Play for BCS; first successful payment history drives Meta Purchase
Pixel/CAPI deduplication. Temporary identifiers are not real telephone numbers
and are excluded by ad phone normalization; actual payment payer data can be
used when provided by the payment webhook.

After payment, the authenticated `/api/campaigns/meta-guest-profile` endpoints
prefill the confirmed webhook payer and accept a name and matching real phone.
Pairing requires an owned QCID 295 BCS checkout and a successful payment webhook.
It atomically transfers that subscription and campaign visit to the real account
and saves its profile name before returning its token. Missing payer data causes
a retryable failure, not an unverified transfer. Other campaigns are unaffected.

No schema changes or production writes were performed during implementation.
Deploy backend before frontend. Automated tests inject database/login dependencies;
the live payment flow still requires a configured active campaign 295, CMS price,
bKash gateway and webhook deployment.
