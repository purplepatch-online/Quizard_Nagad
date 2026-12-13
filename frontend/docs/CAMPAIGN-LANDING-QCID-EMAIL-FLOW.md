# Quizard Landing Pages, QCID, Campaigns, and Email Flow

This is a brief code-path overview of the checked-in branch snapshots inspected:

- Frontend: `origin/live/next16` (`344e85f`)
- Django backend: `origin/develop_m` (`fe91a245`)

The local Django `develop_m` branch is two commits behind its remote at the time of inspection. Its uncommitted working-tree changes were not used as the source for this overview.

## 1. Landing pages are frontend routes

The frontend has separate campaign routes, each loading a specific page component, artwork, and signup/subscription behavior. The routes are not generated dynamically from Django campaign records.

- `/campaign` loads the generic `Campaign` view.
- `/campaign2` loads `Campaign2`.
- `/campaign3` uses the shared `Campaign3` view for Tournament.
- `/campaign4`, `/campaign6`, `/campaign7`, and `/campaign8` also reuse `Campaign3`, with different service types, banner assets, and login placement.
- `/campaign5`, `/campaign9`, `/campaign10`, and `/campaign11` use their own campaign views/behavior. For example, campaign10 is a video-led flow and campaign11 is a banner-led flow.
- The root route has a special case that redirects `/?qcid=46` to `/campaign3?qcid=46`.

Each route provides the creative and presentation. The common parts include capturing attribution, logging visits, showing login/OTP or automatic login, and continuing to a subscription or tournament flow. Some campaign IDs have special handling in frontend helpers (for example, qcid 281 stores a CPAlead click ID).

**Relevant frontend paths:** `src/app/campaign*/page.js`, `src/views/Campaign/`, `src/views/Campaign2/`, `src/views/campaign3/`, `src/views/campaign10/`, `src/views/campaign11/`, and `src/helper/campaignAutoSubscribe.js`.

## 2. What QCID means and how it travels

In this integration, `qcid` is the ID of a Django `Campaign` database row. It identifies the acquisition campaign for attribution; it does not select or create the frontend page template.

Typical flow:

1. A visitor opens a campaign URL such as `https://quizard.live/campaign?qcid=123`.
2. The frontend reads the query parameter and saves it as `sessionStorage.cid`, so it is available after the user moves to login or a follow-on screen.
3. Campaign visit activity is posted with the page name, source URL, browser user agent, company/portal, and the qcid. Login requests also include qcid.
4. When the user starts a subscription, the frontend posts `qcid`, portal, service type, and available attribution parameters to `/subscription/create/`.
5. Django resolves qcid against `Campaign.id`. If it matches, the campaign/vendor configuration determines which click-ID request field is read. The subscription record is created with the campaign reference and click attribution. If it does not match a campaign, the backend clears the invalid campaign/click ID and continues without that attribution.
6. On qualifying provider callbacks, the subscription/campaign path can send a vendor passback and increment the campaign conversion count.

**Relevant frontend paths:** `src/views/Campaign*/`, `src/helper/activitylog.js`, `src/components/LoginDivOnly/`, `src/services/fetchSubscriptionUrl.js`, and `src/helper/campaignAutoSubscribe.js`.

**Relevant backend paths:** `apps/campaign/models.py`, `apps/subscription/views.py` (`subscription/create`), and the subscription verification/callback logic in `apps/subscription/`.

### Attribution note

The frontend only writes `sessionStorage.cid` when a URL has a qcid. That means an existing value can remain in the same browser session if a later campaign route is opened without a qcid. Treat the stored value as attribution state and verify it is cleared or replaced when starting a fresh, untagged campaign journey.

## 3. How campaigns are created and links are formed

The Django CMS campaign area is an admin CRUD tool:

- `/campaign_list/` lists campaigns.
- `/campaign_create/`, `/campaign_update/<id>/`, and `/campaign_delete/<id>/` create, edit, and delete campaign rows.
- `/api/v1/campaign/` exposes the campaign viewset API.
- A campaign stores its name, selected service/portal, vendor/ad network, campaign type, active/inactive status, payout, URL field, and conversion count. The model also derives `payoutBDT` from `payout`.
- The campaign list formats an outbound landing URL using the campaign row ID as `qcid`, with the domain chosen from the service (Quizard, Wordly, Arcade, etc.).

So “campaign generation” here means an admin creates a tracking/configuration row and the CMS presents a corresponding URL. The visual landing-page implementation and its artwork still need to exist in the frontend. Creating a new Campaign row alone does not generate a new landing page or creative.

**Relevant backend paths:** `apps/campaign/models.py`, `apps/campaign/forms.py`, `apps/campaign/views.py`, `apps/campaign/urls.py`, `apps/campaign/serializers.py`, and `templates/campaign/campaign_list.html`.

## 4. Email handling found in these branches

The mail code inspected is primarily for internal operational/reporting emails, separate from the visitor landing-page and acquisition-campaign flow. I did not find a user mailing-list or campaign-newsletter delivery pipeline in these code paths.

### Campaign performance reports

- `/mails/camapignMailApiQuizard/` fetches yesterday's postback report data, renders `templates/mails/campaignReportMail.html`, and sends an HTML plus plain-text campaign report to the configured production recipient list.
- `/mails/camapignMailApiWordly/` does the same for portal 18 using `templates/mails/campaignReportMailWordly.html`.
- Both currently calculate “yesterday” using `datetime.today()` and call the live CMS postback endpoint. The actual recipient addresses are configuration data and are intentionally not reproduced here.

### Revenue report emails

- `/mails/weeklyRevenueGrowth/` reads recent weekly revenue rows for a requested portal.
- `/mails/weeklyRevenueGrowthMail/` requests that data for portals 15 and 18, renders `templates/mails/revenueGrowth.html`, and sends the report to the configured test recipient list in the inspected code.
- Additional operational report views under `apps/report/views.py` use Django `send_mail` for revenue, churn, and postback reports.

### Email transport

Django's email backend and account settings are read from environment-backed settings. The repository also contains `external/send_email.py`, a Microsoft Graph `sendMail` helper, but no caller of that helper was found in the inspected branch. The report endpoints above use Django's mail API directly.

**Relevant backend paths:** `apps/mails/urls.py`, `apps/mails/views.py`, `apps/report/views.py`, `external/send_email.py`, `quiz_project/settings.py`, and `templates/mails/` / `templates/report/`.

## End-to-end summary

```text
Django CMS creates Campaign row
        │
        ├── row ID becomes qcid in generated service-specific URL
        ▼
Frontend landing route renders its fixed design and captures qcid
        │
        ├── visit/login analytics include campaign attribution
        └── login or auto-login passes qcid into subscription creation
                    │
                    ▼
Django resolves qcid → campaign/vendor/click ID → subscription record
                    │
                    └── provider confirmation can trigger vendor passback/conversion count

Separate reporting flow:
postback/revenue data → Django report view → HTML template → configured email recipients
```

## Practical takeaway

For a new promotion, create/configure the campaign row in Django to get its qcid link, and use an existing frontend landing route or implement a new one for the desired creative and subscription type. Confirm the link carries qcid through login and subscription creation, then verify activity attribution, campaign association, click ID, and provider conversion reporting. Operational report emails are a separate reporting concern.
