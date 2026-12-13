# Article page-load read tracking

`ContentReadTracker` mounts on `/content/[slug]` and immediately posts `{visitorId}` to `POST /api/v1/content/:slug/read`. It counts direct article links and feed navigation without waiting for visibility, focus or a timer. Feed impressions and Next.js prefetches do not count because the tracker must mount. This is a page-load metric, not engaged reading.

`quizard-content-reader` in localStorage identifies an anonymous browser. PostgreSQL deduplicates article + reader hash + Bangladesh day. Refreshes, concurrent tabs and retries count once per day. If storage is blocked, an in-memory ID lasts for the page runtime. Clearing storage or changing devices creates another reader identity.

The request uses `keepalive` to permit completion after navigation. Transient failures retry at most twice, two seconds apart, with the same ID; terminal client errors stop retries. Unmounting stops future retries. No read/start request, session token, visibility events or polling interval remains.

The CMS displays `readCount`; historical `clickCount` stays separate. Deploy the backend and frontend together. Existing counts from the former 15-second rule are retained, and the former read/start endpoint returns 410. See backend `docs/CONTENT_READS_AND_VPS_CRON.md` for schema and publishing cron details.

Content pages in the `কানআন থেকে গাজা` category also show a tournament CTA linking to `/tournaments/157`. Category resolution uses the shared content category helper, so it applies to any article assigned to that topic.
