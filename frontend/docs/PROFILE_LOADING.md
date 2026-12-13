# Progressive profile and player analytics loading

The profile server render fetches only profile identity/current entitlement and the cached event catalog. Extra statistics and the five recent plays are private GET requests to `/api/profile/sections?section=extras|history` after render. Today’s leaderboard uses the existing authenticated client endpoint independently. It has a 15-second timeout, cancellation on unmount and an explicit retry on failure. Empty successful leaderboards do not trigger another request.

The shared app layout derives the current rating from the authenticated profile instead of fetching a full year of rating history.

Detailed rating trajectories, XP activity and referral history mount once near the viewport through `DeferredSection`; scrolling mounts these components and starts their existing API requests. CSS `content-visibility` alone does not defer mounting or requests.

Admin player dialogs fetch `/api/admin/player-detail?user_id=ID&tab=rating&page=1&limit=50`. The frontend route uses the admin session; backend authorization remains authoritative. Opening/closing and tab changes update the address without reloading the users table or overall summaries. The backend loads only the selected history, returns at most 50 records per page and exposes `pagination.hasMore`. A bounded component-local cache with a 30 second expiry avoids repeated requests when revisiting a page; refresh/retry clears it. Error objects are checked before accessing user/avatar fields. Requests are aborted when the selection changes.

Authenticated backend reads stay `no-store`, have a 15-second fetch deadline, and retain Asia/Dhaka timestamp parsing. No personalized response is placed in a public or shared frontend cache.

Validation: production frontend build; backend API pagination/error tests in `.env.test`; live PostgreSQL query-plan checks strictly inside READ ONLY transactions. No frontend test workflow is introduced.

## API targets and extras endpoint

Local `.env.local` currently targets the production Node API (`https://cms.quizard.live`), while staging targets `https://dotnet.quizard.live`. To test a locally running Node backend, explicitly set `NEXT_PUBLIC_BASE_URL=http://localhost:5001` and restart Next.js; changing only which backend process is running does not change the frontend target.

The extras server fetch must use `GET /api/profileSummeryOneApi/?portal=15`. `/api/participantProfile/extra_data/` is not a Node route. The old frontend silently ignored that failed fetch; progressive loading surfaces it as an extras failure. The client summary service already used the supported endpoint.
