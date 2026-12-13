# Player detail and profile loading

The admin detail API supports `GET /api/admin/analytics/users/:id?tab=rating&page=1&limit=50`.
Tabs: `summary`, `rating`, `subscriptions`, `plays`, `xp`, and legacy `all`.
Pagination is validated (positive integer page; limit 1–100, default 50). Each query requests one extra record and returns `pagination.hasMore` without counting every history row. Arrays for unrequested tabs are empty. Summary identity, streak, current subscription entitlement and play statistics retain their existing definitions.

Rating question counts join the original play by `source_summary_id`; the timestamp fallback reads the player’s plays once and matches only the current page of legacy records. It no longer scans the play table separately for every rating row. Subscription history matches indexed user IDs or exact Bangladesh phone variants; it does not apply regex to every payer. Bangladesh timestamps remain serialized with `to_char` without a browser-local timezone conversion.

The frontend loads private details through an authenticated GET route after opening the dialog. Opening, closing or switching tabs updates the URL without rerunning the users list or global summaries. Requests are cancelled on navigation and error responses never render as player records. Detail data is retained only in the mounted component (20 pages maximum, 30 second expiry); no shared personal-data cache is introduced. The endpoint exposes total execution time through `Server-Timing`.

The rating history endpoint uses explicit Bangladesh calendar bounds instead of extracting year/month from every row. The shared frontend layout reads the current rating from the authenticated profile, eliminating its duplicate full-year history request.

The profile server render waits for identity/entitlements and the event catalog only. Leaderboard scores, extra statistics and the five recent plays load independently after the initial render. Detailed ratings, XP/calendar and referral sections mount when near the viewport, so their requests cannot delay the profile header. Authenticated server fetches and leaderboard fallback requests have 15 second deadlines; an empty successful leaderboard is not retried automatically.

Verification: fixtures and API pagination tests use `.env.test`. All checks against the actual live database must be inside a READ ONLY transaction. Performance indexes should be checked against actual query plans before any migration is applied.
