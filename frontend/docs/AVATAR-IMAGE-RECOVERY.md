# Avatar image recovery

`AvatarImage.jsx` displays remote uploads through the same-origin `/api/avatar` route with Next.js optimization disabled for that route. Local bundled avatars use Next.js Image normally; blob/data upload previews remain unoptimized. The component strips `placeholder` and `blurDataURL` props, including consumer overrides, to keep small avatars free of blur warnings.

## Remote image contract

`GET /api/avatar?src=<encoded-upload-url>&fallback=<bundled-avatar-path>` fetches only HTTPS uploads under `dotnet.quizard.live/images/`, `dotnet.quizard.live/media/`, or `s3.quizard.live/quizard-images/avatars/`. URLs with credentials or custom ports are rejected. Upstream redirects are never followed, and no user cookies or authentication credentials are forwarded.

A successful raster image returns HTTP 200 with its image content type. Missing uploads, invalid content types, network failures, timeouts, empty images, or oversized bodies redirect to the supplied bundled avatar. Fallback paths are restricted to `/avatar1.png` and imported `avatar1` through `avatar10` assets under `/_next/static/media/`; arbitrary fallback URLs are rejected. Navbar, sidebar, profile, profile editor, leaderboards and admin analytics provide the selected built-in avatar when available.

Missing historical uploads therefore do not reach Next.js's image optimizer or produce its upstream 404 errors. The browser follows the fallback redirect and displays the bundled image. This does not restore missing files or modify database avatar records.

## Cache and resource limits

The server shares concurrent fetches for the same source and caches successful images and failures for five minutes, including across client reloads while that server process remains alive. The in-memory cache is limited to 128 entries and 16 MiB total image data, with a 2 MiB limit per image and a five-second upstream timeout. Each server process maintains its own cache. Responses use `private, max-age=300` browser caching. Restored uploads are retried after expiry; a newly uploaded URL has a separate cache entry.

The component retains a bounded five-minute failure cache for failures of the same-origin route itself. A mounted failed image keeps its fallback until the source changes or it is remounted. Fallback failures do not cause a retry loop.

## Verification

`node --experimental-vm-modules --test tests/avatar-image.test.mjs tests/user-analytics.test.mjs` covers component fallback behavior, removal of blur props, shared upstream requests, missing-file recovery after expiry, selected fallback redirects, URL restrictions, redirect rejection, oversized/nonimage responses and network errors, alongside admin analytics interactions. Verify production compilation with `npm run build`.
