# Marketing Campaigns & Attribution

## 1. Overview

The Campaigns workspace manages a campaign from landing design through publication, public URL, visits, attribution and reporting. A campaign combines one Quizard event/rule, a reusable landing design, an optional ad vendor and a unique slug. The slug is reserved across drafts and archived records so a link never silently changes owners.

## 2. Create, preview and publish

1. In **Landings**, select an existing design or create one. Save it to `campaign_landings`; use **Preview selected design** to render it in the same `CampaignLanding` component used by public campaigns. Preview actions do not record visits or start checkout.
2. In **Campaigns**, select an event/rule and landing design. The slug is suggested from the campaign name; staff may edit it. Saving without a slug generates one on the server. A transaction-scoped PostgreSQL advisory lock allocates a free slug and appends a number on collision. The database unique index remains the final guard. The static `/campaign/tournament` route is reserved.
3. **Preview saved draft** loads the current campaign and assigned landing without publishing it.
4. **Publish** validates the campaign and landing media, saves an immutable `campaign_revisions.data` snapshot, and sets `published_revision_id` and lifecycle to `published`.
5. The public URL format is configured via `url_mode`:
   - `design` (default): Uses the landing design route or canonical slug (e.g. `/campaign/galaxy-m56-5g` or `/campaign1?qcid={id}`).
   - `subscription-service`: Routes to `/tournaments/{service}?qcid={id}` (e.g. `/tournaments/Gaza?qcid=302` or `/tournaments/BCS?qcid=295`), using the selected quiz rule's `subscription_service_type`. Also supports `/tournament/{service}?qcid={id}` for backward compatibility. The service path segment is validated against path-traversal characters.

The canonical route resolves the slug against the published revision. Paused, archived, draft, upcoming and ended campaigns are not available for normal visits. A campaign preview is staff-only and uses the public renderer in preview mode.

## 3. QCID Attribution Lifecycle (`campaigns.ts`)

1. **Visit Logging:** A visitor opens a canonical `/campaign/{slug}` route or a retained legacy path with numeric `?qcid={id}`. The frontend calls `POST /api/campaigns/visits`; the backend resolves the published revision and stores campaign, revision, event, session, request ID and allowlisted source parameters.
2. **Account Linking:** After a visitor logs in, `POST /api/campaigns/visits/{visitId}/login` associates that visit with the authenticated player.
3. **Checkout Attribution:** The verified visit is passed with the selected event to subscription checkout. `checkoutAttribution` verifies campaign, event, freshness and current lifecycle before attaching attribution.
4. **Conversion Tracking:** Provider-confirmed successful payments are recorded once by provider key and may enqueue a configured vendor callback. A landing visit alone is not counted as a conversion.

---

## 4. Campaign Validation & Security (`campaignValidation.ts`)

Campaign assets and schedules are validated against strict business rules:
- **Bangladesh Instants:** Start date and exclusive end date boundaries must evaluate under Bangladesh time (`Asia/Dhaka`).
- **Media Asset Safety:** Banners and landing assets must resolve to safe image formats (`.webp`, `.jpg`, `.png`); executable URLs or script sources are rejected.
- **Deduplication:** Recipient targets and MSISDN pools are validated and deduplicated before SMS dispatches.
