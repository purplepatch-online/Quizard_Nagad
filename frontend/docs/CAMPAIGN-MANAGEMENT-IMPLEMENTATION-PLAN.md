# Campaign Management and Landing Pages: Implementation Plan

## 1. Objective and implementation target

Replace the separate hard-coded campaign pages with database-configured landing pages and add a Campaigns workspace to the existing CMS. Campaign links, designs, assets, publication dates, attribution, report previews, and report schedules should be managed there.

The implementation target is the current `quizard-nextjs-frontend` Next.js application and `Quizard-Backend-Node` Hono/PostgreSQL backend. The previously reviewed `live/next16` frontend and Django `develop_m` are migration references for existing links, QCIDs, assets, and reports. Before migration, inventory the actual production campaign data and identify which backend currently serves each public domain. Do not assume the local branch snapshot represents all production data.

This document is the plan requested before implementation. No application changes, production migration, deployment, or email delivery are part of this planning step.

## 2. Player-facing landing design

Use one reusable landing shell consistent with the main player site:

1. **Header:** hamburger button, Quizard logo, and profile/login control using the existing authenticated user context.
2. **Drawer:** reuse the main site's sidebar and its existing links, profile avatar, login/logout behavior, keyboard navigation, and close behavior. Match the screenshot's navigation instead of maintaining a second menu list.
3. **Campaign content:** configured image or video, Bengali heading and supporting copy, event details, primary action, optional prize highlights, and a rules section. The order and available sections come from a supported layout schema.
4. **Primary action:** configurable text and placement; authenticated eligible users continue to the configured event, subscribers continue to play, and other users go through the existing login and subscription flow. Prices, duration, question count, and XP are read from CMS quiz rules.
5. **Footer:** visible links to Privacy Policy and Terms and Conditions, followed by `© {Dhaka calendar year} Quizard. All rights reserved.` The footer appears on every landing and remains reachable when the keyboard, login dialog, or drawer is open.

Initial layouts will cover an image landing, an image landing with the login/action panel below it, and a video landing with an action panel. Campaign10/11 can be represented through these layouts after reviewing their existing funnel. Add new creatives through the CMS without writing new page components.

Use Tailwind CSS utilities and existing shadcn/ui components for all new or modified UI. Do not create or import raw `.css` files. When refactoring an existing campaign or landing component that currently uses CSS modules or custom stylesheets, migrate its styles to Tailwind/shadcn in the same change. The mobile layout follows the existing player shell; larger screens center the same content without stretching the artwork. Use Next Image with correct sizes and blur placeholders for images. Videos need posters, a loading state, controls, and muted autoplay only when configured. Opening a campaign should preserve an existing player login. Avoid automatically creating random phone-number accounts in the new flow.

Legal links resolve to the shared legal pages. Campaign-specific rules use the existing central Markdown renderer and dynamic rule values. Store editable legal content in a shared, versioned CMS resource if any remaining legal content is currently hard-coded; published campaigns reference its approved version.

## 3. CMS workspace and navigation

Add **Campaigns** to the existing admin navigation, with these views:

| View | Main controls |
| --- | --- |
| Campaign list | Search; filter by lifecycle, event, vendor and dates; create, duplicate, archive; copy campaign link; open public landing |
| Campaign editor | Name, QCID, slug, event/service, vendor, landing assignment, dates, status, internal notes, tracking configuration |
| Landing editor | Layout, heading/copy, image/video/poster upload, CTA, supported sections, legal content references, metadata |
| Preview | Mobile/desktop landing preview; draft/published comparison; anonymous/subscriber/player display states |
| Vendors | Name, enabled status, expected click-ID field, approved callback destination and payout configuration |
| Performance | Visits, unique visitors, first registrations, returning logins, checkouts, confirmed subscriptions/payments, renewals and cancellations |
| Reports and emails | Report type/scope/date, HTML and text preview, recipient groups, schedule editor, delivery history and failure details |
| History | Who changed each field, prior revisions, publication actions, attribution policy changes and delivery actions |

Editing saves a draft. Publishing makes a complete revision live atomically; subsequent draft edits must not alter the published landing until published again. Previews use the same renderer as public pages and do not create acquisition events, subscriptions, conversions, or mail deliveries.

Archive campaigns with history instead of deleting records referenced by checkouts or reports. Asset deletion must respect published revision references. Use the current admin authentication and backend staff authorization for every administrative endpoint; hiding a menu item does not enforce permissions.

## 4. Proposed database model

Confirm existing PostgreSQL campaign/subscription columns before finalizing names. Preserve legacy numeric QCIDs and use unique mappings rather than allocating conflicting IDs.

| Entity | Purpose and key data |
| --- | --- |
| Campaign | Stable numeric QCID, unique slug, name, portal, event reference, vendor reference, landing reference, lifecycle, start/end dates, payout and attribution policy |
| Landing and revisions | Reusable landing identity; validated layout settings; draft/published revision; headings, copy, CTA, asset references and SEO values |
| Assets | MinIO object key, media type, dimensions, file size, optional blur/poster data and upload owner |
| Legacy route mappings | Existing `/campaign`, `/campaign2`…`/campaign11` aliases, fallback landing revision, and QCID-to-landing compatibility mappings |
| Vendor | Click-ID parameter name, approved callback host/template, payout settings and enabled flag; credentials referenced through secrets |
| Attribution touch | Session/visit identity, verified campaign, landing revision, click ID, allowed source parameters, timestamp, and optional authenticated user association |
| Checkout attribution | Immutable campaign/visit/click snapshot attached to the pending subscription or checkout request |
| Conversion and callback jobs | Verified conversion identity, type, campaign snapshot, provider reference, callback status and deduplication key |
| Report definition and schedule | Supported report adapter, portal/campaign/event scope, layout options, recipient group, enabled state and Dhaka schedule |
| Report run and delivery outbox | Report period, data snapshot, rendered HTML/text, recipients, status, delivery attempts, provider ID and errors |
| Audit entries | Actor, action, entity, old/new values and Bangladesh-local timestamp |

Use foreign keys, uniqueness constraints, appropriate indexes, and schema versioning. Store private credentials in environment/secret storage; the CMS exposes configuration and connection status without returning secrets. Monetary fields use decimal/numeric values, with currency and payout units explicit.

All business timestamps written to PostgreSQL timestamp-without-time-zone columns use `(now() at time zone 'Asia/Dhaka')`. Daily report windows and schedules use explicit Dhaka calendar dates. API responses preserve Bangladesh-local timestamp values, and the UI displays them with `bn-BD` formatting.

## 5. Public routes and landing resolution

Introduce `/campaign/[slug]` as the canonical campaign route. Preserve existing advertised links, including `?qcid=...` links and campaign1–11 paths, through database mappings.

- The backend resolves a validated QCID/slug to the campaign and its published landing revision. Page design and subscription event come from that result.
- Multiple campaigns can share a landing, with attribution kept separate for each campaign.
- A valid legacy QCID resolves to its configured campaign/landing. A conflicting slug and QCID must follow a documented resolution rule: prefer the valid explicit QCID for a compatible alias; reject conflicting canonical campaign identities instead of mixing creative and attribution.
- Draft or paused campaigns are unavailable to public visitors. Scheduled campaigns show an upcoming state; ended campaigns show a clear ended state with a link to current events. Direct quiz/subscription APIs still enforce event eligibility.
- Unknown or invalid identifiers show a useful unavailable state and do not fall back to a previously stored campaign ID.
- Publishing invalidates the affected landing/catalog cache. User-specific eligibility is fetched separately so public cached pages never contain another player's profile.

Use authenticated previews with `noindex` and no acquisition logging. If previews are shareable later, use expiring signed links and treat that as a separate feature.

## 6. Attribution policy, including a second campaign visit

Proposed default: preserve the first valid campaign touch for acquisition analysis, and use the latest valid campaign touch before checkout for conversion attribution. Make the lookback period explicit and configurable; a 30-day period is a proposed initial setting, subject to vendor agreements.

The source of truth becomes server-recorded visit/touch data. Browser storage can carry an opaque visit token, but should not decide campaign eligibility or overwrite a checkout's attribution.

1. Visiting campaign A creates a verified touch for A. Visiting campaign B later records a separate touch for B and updates the current eligible touch.
2. Login associates the current touch with the real account. Count first account registration separately from returning login; repeated login must not inflate new-registration counts.
3. Starting checkout stores the eligible touch as an immutable attribution snapshot. Visiting another link after that point does not rewrite that checkout's campaign.
4. A verified provider payment/subscription callback attributes the conversion through the stored checkout snapshot, even if cookies or URL parameters have changed.
5. A user who already subscribes to the selected service can visit/log in through B, but is not counted as a new paid conversion. Record the visit and returning-user activity.
6. A link without QCID creates an organic visit instead of silently inheriting `sessionStorage.cid`. Whether an earlier touch can receive conversion credit depends on the explicit lookback policy; distinguish direct-visit traffic from credited conversion attribution in reports.
7. Store click IDs with the touch that supplied them. Prevent an old CPAlead/vendor click ID from being attached to a different campaign. Reject inactive, wrong-portal or malformed campaign identifiers for checkout attribution.

Legacy subscription attribution remains historical. Imported historical data retains its original meaning; record the attribution policy/version used for new events so reports can explain differences after migration.

Define conversion qualification per vendor. Login and subscription activation are not automatically proof of payment. Deduplicate conversions and vendor callbacks using provider references and database constraints. Validate callback destinations against an approved host list, and run callback delivery through a retryable queue with audit records.

## 7. Reports and email management

Build one report service that produces a dataset, an HTML version, and a readable text version. The CMS preview, downloadable report, and email delivery must use the same dataset and renderer.

Support the actual report families found in the email export:

- Quizard campaign funnel report: campaign/vendor, visitors, registrations, subscriptions, paid conversions, cancellations and callback results.
- Quizard daily revenue/user-performance report: event/service revenue, active players, paid acquisitions by source, renewals, referral growth and churn.
- Payment/base report: payment counts/amounts, renewals, failures and opening/closing subscriber bases.

Use adapters for legacy Django/MySQL stored-procedure reports and new PostgreSQL queries. Version and review each metric definition before enabling a migrated report. If historical data or procedure definitions are unavailable, display the limitation and mark the report unavailable; do not fill missing metrics with zeros or invent equivalent calculations. Cross-product Wordly/Arcade adapters remain disabled until their data sources and permissions are available.

CMS email controls include date/scope selection, HTML/text previews, supported columns, branding/footer, recipient groups, Dhaka schedules, enable/pause, delivery history and retry status. Keep report templates constrained to supported tokens and layouts; do not accept executable HTML or scripts.

Previewing must never send a message. Test delivery and manual delivery are explicit authorized admin actions, with the recipients shown before submission. This planning request does not authorize sending email now. Automatic delivery remains disabled during migration until the data, credentials, recipients and schedules are verified.

Use a database outbox and scheduler worker. A scheduled report has a unique logical key for its schedule, report scope and reporting period, so normal retries cannot enqueue duplicate reports. Lock claimed jobs across worker replicas. Capture the dataset, rendering and recipients used by each run. Track delivery errors with backoff; if the provider result is unknown, reconcile before resending. An intentional resend is a distinct audited action.

Move existing mail credentials to secret configuration and rotate the credential discovered in the legacy source. Report-generation/read APIs require staff access; sending uses authenticated POST actions, with no publicly callable GET mail endpoint. Document the scheduler's owner, timezone, run times, failure alerts and recovery process.

## 8. API and frontend boundaries

Add public endpoints for published landing resolution and validated visit recording. Add admin endpoints for campaigns, revisions, assets, vendors, previews, report definitions, report runs and delivery operations. Preview and report APIs return structured validation errors and always validate portal scope and staff permissions on the backend.

Extend login and subscription creation to accept the verified visit context, persist attribution snapshots, and return actual entitlement state. Reuse existing authentication, MinIO upload validation, quiz rules, profile avatars, Markdown rendering, checkout provider integration and sidebar components.

On the frontend, create a shared campaign loader, renderer and action panel, plus a Campaigns admin workspace using existing server actions. Keep user/session effects in small client components. Fetch the published landing on the server for reliable first-load rendering and metadata. Update remaining legacy pages to use this common renderer after their configuration is imported.

## 9. Migration and rollout order

1. **Inventory and policy:** export the legacy campaigns/vendors/routes and assets; confirm the serving backend/domain; review stored procedures and metric definitions; finalize attribution and vendor conversion rules.
2. **Schema and import:** add versioned PostgreSQL migrations and repeatable import tooling; preserve QCIDs, route mappings and historical references; validate record counts and ID collisions in staging.
3. **CMS foundation:** build list/editor/vendor controls, MinIO assets, draft revisions, publication workflow and audit history.
4. **Landing design:** implement shared header/drawer/footer, supported landing layouts and real login/subscription actions; preview imported creatives against the current campaign pages.
5. **Attribution integration:** record visits/login association, immutable checkout attribution, verified conversion and queued vendor callbacks.
6. **Reports and email previews:** implement report adapters and metric definitions, CMS previews, downloads, recipient groups, schedules and delivery outbox; keep delivery disabled initially.
7. **Acceptance and cutover:** exercise critical workflows in staging, compare legacy/new report outputs on the same reporting periods, migrate legacy routes, and enable verified campaigns and report schedules gradually.
8. **Cleanup and documentation:** remove obsolete duplicated landing components and QCID-specific conditionals after parity; document administration, metrics, schedules and operational recovery.

Introduce feature flags for public landing resolution and report scheduling. Keep the previous published revision available for immediate rollback. Do not run both old cron sends and new scheduled delivery for the same report period. Back up data before import and make rollback avoid deleting historical attribution or delivery records.

## 10. Acceptance criteria

- An admin can create a campaign, upload a creative, assign an event and landing, preview it, and publish it without editing source code.
- Published pages contain the main site's hamburger drawer, profile/login controls, visible legal links and copyright footer.
- Existing QCID links remain valid and resolve to the correct creative, service and price; first page load contains the landing content.
- Draft changes stay private, publication is atomic, and scheduled/paused/expired states work in Asia/Dhaka.
- Changing campaign A to B records both visits, associates the correct login touch, preserves older subscription attribution, and fixes the checkout campaign at creation.
- Already-subscribed users do not create duplicate paid conversions. Invalid QCIDs and stale click IDs cannot create wrong attribution.
- Actual payment/subscription confirmation drives qualified conversion credit; repeated callbacks create one conversion and one corresponding vendor delivery job.
- CMS preview has no visit, conversion or email side effects. Admin and report operations reject unauthorized access.
- Report UI, HTML mail and readable text mail agree for the same dataset/date. Data-source limitations are visible.
- Scheduled jobs behave correctly at Dhaka boundaries, concurrent workers do not duplicate jobs, and delivery outcomes are auditable.

Use meaningful browser UAT for the CMS-to-public publishing flow, mobile drawer/footer, login and checkout transitions, and report preview. Add targeted backend checks for attribution, callback deduplication, publication boundaries, permission enforcement and scheduler concurrency. Payment/vendor/email verification uses staging resources and controlled recipients. The existing automated UAT plan supplies the wider test environment and CI framework.

## Decisions recorded for the initial implementation

- Runtime: current Next.js + Node/PostgreSQL CMS, with legacy Django imports/adapters.
- Styling: Tailwind CSS utilities and existing shadcn/ui components throughout the player landings and CMS workspace; no new raw CSS files or page-specific stylesheets.
- Layouts: supported reusable image/video designs with database content and assets.
- Login: reuse a real logged-in account and the established phone login; new landing pages do not create throwaway users automatically.
- Attribution: immutable first touch plus latest eligible touch at checkout; proposed default lookback of 30 days.
- Rules/pricing: use event CMS rules as the authoritative values.
- Legal/footer: shared approved content and renderer, with campaign-specific rules supported.
- Email: previews first; production delivery enabled only after verification and explicit configuration.
