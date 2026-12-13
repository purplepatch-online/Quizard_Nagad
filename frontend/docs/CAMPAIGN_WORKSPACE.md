# Campaign workspace: landing preview and public URLs

The CMS campaign editor is at `/admin/campaigns` and uses `CampaignStudio.jsx`.

## Landing design flow

- The Landings tab selects the first available design on entry and visibly marks the selected design. Staff can create, edit, duplicate, save and preview a design.
- **Preview selected design** renders the live `CampaignLanding` component in preview mode. It does not log visits, create attribution, authenticate a player or start checkout.
- A design is reusable configuration. It does not have a public URL until assigned to a campaign and that campaign is published.

## Campaign flow

- A campaign name suggests a URL slug; staff can change it. The backend guarantees uniqueness during save and adds a numeric suffix when needed. Reserved static paths are rejected.
- **Preview saved draft** loads the saved campaign configuration through the staff API and shows it in the same renderer used by the public route.
- Publishing snapshots the campaign and assigned landing. Public links include the campaign QCID and use the assigned landing design route (for example, `Imported campaign 8` produces `/campaign8?qcid=299`). Drafts show the future path but do not enable copying or opening it as a public campaign.
- Published campaigns show **Copy public URL** and **Open public landing** using that design route and QCID. Designs mapped to `/campaign` through `/campaign11` use those routes; other designs use `/campaign/{slug}?qcid={id}`.

The slug conversion and canonical path guard live in `src/lib/campaignSlug.js`; focused tests run with `node --test tests/campaign-slug.test.mjs`.
