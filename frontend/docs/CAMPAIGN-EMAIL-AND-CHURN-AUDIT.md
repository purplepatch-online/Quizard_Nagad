# Campaign email layout and cancellation audit — October 29, 2026

The campaign email now follows the requested table layout:

Date | Campaign Name | Vendor Name | Landing page visitor | Click on Registration | Registration | Subscription | Paid Subscriptions | Unsubscribe | Success Rate | Postback | Lookback.

The template uses the Quizard heading, pink banner, alternating rows, clear report date and footer. Existing recipient persistence and the 11:20 Asia/Dhaka previous-day schedule remain unchanged. The example screenshot is Arcade; this implementation reports only Quizard (portal 15).

## Count meanings and corrected evidence

The campaign API and email share `campaignRowsQuery`:

- Visitors: campaign visit records in the Bangladesh date range; registrations are distinct attributed registrants. The existing Click on Registration measure is distinct visit sessions, not separately persisted CTA clicks. This limitation is explicitly printed in the email; no actual-button-click count is fabricated.
- Subscription: eligible first-time customer checkout cohort, deduplicated per user/date/campaign. Returning customer agreements are not a new-customer funnel conversion.
- Paid Subscriptions in the email: new plus previous-cohort paid agreements. Actual positive verified provider receipts must be in the selected Bangladesh reporting dates and match the exact local subscription ID. Same-user or same-campaign/date guesses are removed. A same-user payment on another agreement cannot mark a checkout paid. New-cohort receipts are on that checkout's creation day; all other campaign-attributed paid agreements belong to the previous/returning cohort.
- Both callback tables and reconciled facts use the shared payment source, including wrapped JSON payloads, timezone normalization and provider payment deduplication. Missing amounts never become a default 30 BDT amount. Failed, refund, zero and unverified records are excluded. No October 12 cutoff or lifetime/future-receipt match remains.
- Unsubscribe: agreements whose recorded cancellation occurred on that report day, including older cohorts. A presently cancelled checkout is not attributed to its creation date. Missing dates and cancellation dates before creation day are not invented.
- Success Rate: paid new-customer-cohort checkouts / eligible new-customer-cohort checkouts ×100. It does not divide all historical-cohort payers by today's new checkouts. Postback retains the stored cohort `isPassback` indicator, not an independent vendor-delivery receipt count; Lookback is the campaign attribution window.

Revenue fields in the campaign API/export also now use these verified receipt sums. Grouped campaign payer counts differ from payment-transaction counts in the Revenue ledger. Unattributed/organic rows have an explicit name rather than `Campaign #null`.

## Revenue unsubscribe column and KPI

Revenue screen, Excel and HTML/plain-text emails expose **Unsubscribe Count**, alongside Unsubscribe Rate. The KPI is labeled **Cancelled Agreements** to distinguish it from distinct people. Its `subscribe_churn` value is the sum of the same validated daily service cancellation rows. Thus the KPI, table and email use one observed cancellation definition, including recorded cancellation callback fallback dates. Multiple agreements cancelled by one person count separately.

Live read-only audit at **2026-10-29 14:15:50 Asia/Dhaka** found:

| Service | Cancelled agreements |
| --- | ---: |
| BCS | 3 |
| Daily | 11 |
| Gaza | 1 |
| Sports | 4 |
| Tournament | 16 |
| Total | 35 |

These were 35 distinct provider agreement IDs belonging to **26 distinct users**. All were currently CANCELLED and had cancellation dates on October 29, with no cancellation preceding the agreement's creation calendar day. The screenshot's 24 is not the current audited total. Its exact screenshot time is unknown, so this audit does not claim to reconstruct the count at that earlier instant. Today's count is a live, incomplete-day flow and can increase; tomorrow's scheduled email covers the completed October 29 day.

## Tests and deployment

Sandbox regression fixtures cover exact agreement matching, wrapped JSON, duplicate callbacks, future receipts excluded from earlier dates, missing amounts excluded rather than guessed, previous-cohort payment deduplication, dated cancellation attribution, requested HTML columns, and revenue KPI/table/email cancellation consistency. Test-created fixtures are rolled back. Live audit reads contain no fixture writes or payment mutations.

No schema migration is required for this email/churn correction. Existing schedules and recipient settings are retained; deploying this version does not resend already-claimed scheduled reports.
