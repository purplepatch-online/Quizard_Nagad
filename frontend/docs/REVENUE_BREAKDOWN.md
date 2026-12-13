# Revenue by quiz or tournament

The revenue analytics tab displays `extra.eventRevenue` from the existing revenue report endpoint above the collections timeline. It covers the entire selected Bangladesh date range and current filters, independently of transaction pagination. The table shows quiz/tournament name, payment count, initial collections, renewal collections, and gross revenue. API money fields are minor-unit strings and use the existing money formatter.

Rows with no resolved event ID display the billing service with “event not identified”. Revenue is never split across events sharing a service. Quizzes without qualifying payments do not produce revenue rows. The separate daily performance report still covers its selected single day. Deploy the backend response change together with this frontend.

## Large ranges and gateway errors

Report requests have a 50-second deadline. `src/lib/analyticsResponse.js` preserves valid JSON errors and handles HTML gateway errors without exposing JSON parser exceptions. Gateway timeouts advise using a shorter date range or retrying. The backend limits each revenue SQL statement to 20 seconds and caches reports spanning more than 31 days for five minutes; normal reports cache for 30 seconds. Cold large-range reports can still take several seconds to reconcile provider records. `tests/analytics-response.test.mjs` covers JSON responses, validation errors, HTML gateway timeouts and malformed responses.

## Provisional users in subscriptions

The subscriptions overview displays the `provisional_users` metric from its existing report endpoint. It counts distinct users with a currently eligible agreement created in the selected Bangladesh date range and no recorded positive successful payment for that agreement by the selected end date. The quiz filter applies. Failed payments and zero charges do not qualify as paying. The active subscriber card includes these users and is labeled “Active Subscribers” rather than “Active Paid Subscribers”. This is a current agreement eligibility check with a registration date filter, not historical state reconstruction.

## Navigation and filtering feedback

Admin routes provide a loading fallback. Analytics wraps its asynchronous report in a query-keyed Suspense boundary, so section and filter navigations can stream loading feedback before SQL finishes. Admin and analytics links display pending text/spinners and disable speculative report prefetching. Filter submission displays “Loading report…” and a status message while pending. Metadata fetches time out after ten seconds; user-list requests after 25 seconds; unified report requests after 50 seconds.

Subscription overview is an aggregate service summary, so its filters expose date range, quiz and comparison. It has no transaction row pagination, sorting or status selector. The subscription changes table retains pagination. Changing unsupported legacy query parameters does not recalculate an identical summary. Normal report caches last 60 seconds and ranges over 31 days last five minutes; source SQL has a 20-second limit per statement. A cold report can still take several seconds. See backend `docs/ANALYTICS_NAVIGATION_PERFORMANCE.md` for the query and cache design.
