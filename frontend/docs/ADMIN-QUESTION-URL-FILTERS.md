# Server-loaded question audit

The admin layout already renders its shell and session on the server. `/admin/questions` now awaits Next.js `searchParams`, normalizes them, and fetches its question list on the server. The interactive studio receives resolved rows, total, coverage, errors and the applied query. It no longer imports or calls `getAdminQuestions` in the browser.

Supported URL parameters: `search`, `status`, `eventId`, `categoryId`, `level`, `page`, `pageSize`. Example: `/admin/questions?eventId=75&level=3&page=2&pageSize=50`. Defaults are page 1 and 20 rows; selectable sizes are 20, 50 and 100. Invalid URL values fall back to valid defaults. Arrays use their first value. Out-of-range pages redirect to the last available page while preserving filters, including after deletion.

Apply resets page to 1 and writes filters to the URL; Clear removes filters. Pagination retains applied filters; changing page size resets page to 1. URL navigation triggers server rendering, supports refresh and browser Back/Forward, and reinitializes draft controls from the query. Mutation actions retain their existing server-side authentication and refresh or navigate the current query afterward. Fetch errors appear as errors rather than being silently interpreted as an empty successful response.

L1–L6 filtering and bulk moderation use backend-normalized difficulty, matching gameplay (rounded average for valid legacy arrays; malformed values fall back to L2). This changes the question audit's data flow; other admin sections retain their existing behavior.

Interactive modals and mutation controls remain client components. No data-fetching credentials or backend list calls move into the browser.

`tests/admin-question-query.test.mjs` verifies URL normalization, filter preservation, the server loader, out-of-range redirects, error propagation and query navigation. Run with `node --experimental-vm-modules --test tests/admin-question-query.test.mjs`. Production compilation uses `npm run build`.
