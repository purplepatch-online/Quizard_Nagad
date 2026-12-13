# Server-loaded analytics navigation

## Data flow

`src/app/admin/analytics/page.js` awaits URL search parameters and loads metadata plus only the selected section's report in parallel. Users loads the existing player-list API; an opened player also loads its detail API on the server. All other sections, including Content, use the paginated unified report API. Client components receive resolved database data and do not perform list, detail or daily-report reads through browser Server Actions.

`src/lib/analyticsQuery.js` owns URL normalization and href creation. Section, report topic, all applied filters, page, row count, player ID, player detail tab, daily report date and email-preview state are reproducible URL parameters. Section navigation preserves shared dates and clears incompatible section filters; topic links retain only fields supported by the target report. The page keys interactive controls to URL state so refresh and Back/Forward restore the correct drafts and selection. Pages beyond the last result page redirect to the final page while retaining filters. Backend errors remain visible.

## Controls and sections

All backend report definitions are reachable through section and subsection links: Overview, Revenue, Subscriptions, Gameplay, Content, Users, Retention, Winners, Prizes, Campaigns, Referrals, Rewards, Operations and Exports. Existing specialized overview cards remain on their primary views. Other report topics use the backend's actual metric, chart, column and row definitions; no placeholder financial data is generated. Exports retains its existing backend history contract; this change does not introduce an export-job system.

Report filters stage date range, quiz, search, category, status, provider, campaign/vendor IDs and supported sort/grouping choices until **Apply filters**. Range shortcuts stage the dates rather than triggering requests. Pagination retains applied filters and resets when filters or row counts change. Report metadata determines which controls are meaningful for a selected topic.

Users stages search, rating band, subscription and sorting until Search/Apply filters. Pagination and row-count changes navigate directly. Player drilldowns use `user_id` and `detail_tab`; all existing detail data is loaded on the server. Existing detail API history limits remain unchanged.

Content no longer downloads the top 100 articles and filters them locally. The database applies category, status, search and date filters before totals, page slicing and chart aggregation. The displayed content metrics represent the selected Bangladesh date range, and article/day uniques retain their existing definition rather than claiming unique people across a whole period. Publication schedule uses the same category/status/search controls.

Revenue's separate report date is `daily_date`. The daily report and optional `email_preview=1` HTML share the same backend calculation. The preview uses a sandboxed `srcDoc` iframe rather than a browser request to a backend preview URL. Draft date changes do not send mail or fetch data. The existing explicit send-email action uses the applied report date and selected quiz scope.

## Loading and caching

Each navigation fetches the selected dataset only; hydration does not immediately refetch it. Overview's independent account, gameplay and payment queries run concurrently. Reports retain the backend's 30-second, admin-scoped cache; the namespace is version 2 to prevent stale pre-pagination payloads. Users retains its existing uncached list/detail API behavior, so initial query latency remains dependent on the database. No fixed loading-time guarantee is claimed.

Charts and modals remain interactive client components. The admin shell, authentication checks and report loading execute server-side. Naive database timestamps are formatted as Asia/Dhaka with the bn-BD locale.

## Verification

`tests/analytics-query.test.mjs` verifies every section's server loader, isolated dataset requests, supported URL states, drilldown/date-preview query propagation, out-of-range redirects and staged report filters. `tests/user-analytics.test.mjs` verifies Apply behavior, no browser refetch, URL drilldown navigation, server errors, Bangladesh dates and CMS event labels. Run with `node --experimental-vm-modules --test` and the corresponding filenames. Production compilation uses `npm run build`.
