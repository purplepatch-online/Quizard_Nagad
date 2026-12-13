<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project conventions

- Use Tailwind CSS and the existing shadcn/ui components for new UI and layout work.
- Avoid adding page-specific CSS unless a reusable Tailwind utility or component style cannot express the requirement.
- Keep components as Server Components by default. Add `"use client"` only when browser APIs, state, effects, or event handlers require it.
- Prefer asynchronous server-side data fetching and pass resolved data into client components instead of fetching from the browser unnecessarily.
- Keep fixed navigation chrome outside the scroll content and reserve its space so content remains reachable on small screens.
- Use Tailwind CSS utilities and the existing shadcn/ui primitives for all new or modified UI. Never create or import raw `.css` files; when touching a raw-CSS component, migrate its styles to Tailwind/shadcn in the same change.


## Bangladesh time

Database timestamps from Quizard APIs are Bangladesh-local values from timestamp-without-time-zone columns. Parse naive timestamps as Asia/Dhaka and display them with the bn-BD locale. Do not reinterpret them as browser-local time. Use the API’s Bangladesh calendar date for daily and profile activity views.
 
## Feature Development Workflow: Tests & Documentation

After implementing or modifying any feature:
1. **Verification & Tests**:
   - Verify all modified components, pages, and API interactions.
   - Run production build (`npm run build`) and any component/page tests to ensure zero compilation or runtime errors.
2. **Update Documentation**:
   - Update or create documentation detailing new features, components, UX patterns, and API contract expectations.

## Server, Domain & Systemd Service Mappings

The production and staging environments on the VPS (`103.174.50.155`) strictly follow these mappings. **NEVER mix up domains, ports, or service names:**

### Production (Live)
- **Frontend Service:** `QuizardFrontendLive.service` (Port `3004`, directory `/var/www/QuizardFrontendLive`)
  - **Public Domain:** `https://quizard.live/`
  - **Backend API Target:** `https://cms.quizard.live` (`NEXT_PUBLIC_BASE_URL="https://cms.quizard.live"`)
- **Backend Service:** `QuizardBackendLive.service` (Port `5002`, directory `/var/www/QuizardBackendLive`)
  - **Public Domain:** `https://cms.quizard.live`

### Staging
- **Frontend Service:** `QuizardFrontend.service` (Port `3000`, directory `/var/www/QuizardFrontend`)
  - **Public Domain:** `https://bin.quizard.live/`
  - **Backend API Target:** `https://dotnet.quizard.live` (`NEXT_PUBLIC_BASE_URL="https://dotnet.quizard.live"`)
- **Backend Service:** `QuizardBackend.service` (Port `5001`, directory `/var/www/QuizardBackend`)
  - **Public Domain:** `https://dotnet.quizard.live`

### CRITICAL INVARIANTS:
1. **NO RELATION WITH `newbackend.quizard.live`**: Never use or reference `newbackend.quizard.live` anywhere. It routes to a legacy Python Django socket (`/run/quizapp.sock`) that returns 404 for Node endpoints.
2. **NO RELATION WITH `analytics.quizard.live`**: Never touch, configure, modify, or reference `analytics.quizard.live`. It has no relation with this project.
3. **DO NOT PUSH TO `main` WITHOUT EXPLICIT PERMISSION**: Never push to the `main` branch unless the user explicitly gives permission. Always push to `tamaldfg`.
4. **Backend URLs**:
   - Live deploy version **MUST ALWAYS** use `https://cms.quizard.live`.
   - Staging deploy version **MUST ALWAYS** use `https://dotnet.quizard.live`.
5. **CI/CD Service Names**:
   - Staging backend restart **MUST ALWAYS** be `systemctl restart QuizardBackend.service`.
   - Live backend restart **MUST ALWAYS** be `systemctl restart QuizardBackendLive.service`.
   - Staging frontend restart **MUST ALWAYS** be `systemctl restart QuizardFrontend.service`.
   - Live frontend restart **MUST ALWAYS** be `systemctl restart QuizardFrontendLive.service`.
6. **Backend Directories**:
   - Staging backend directory **MUST ALWAYS** be `/var/www/QuizardBackend`.
   - Live backend directory **MUST ALWAYS** be `/var/www/QuizardBackendLive`.

