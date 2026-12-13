# Latest Django campaign/QCID sync

Compared the fetched frontend `origin/live/next16` (`344e85f`) and Django `origin/develop_m` (`9a17d562`) with the Node campaign catalog. The frontend branch had no commits newer than the previously reviewed ref. Django added campaign URL handling in its list and newer acquisition campaigns are stored in its database rather than source files.

On 8 October 2026, the Django database contained these Quizard campaign records beyond the Node catalog's former maximum QCID 284:

| QCID | Vendor | Status | Landing URL | Node mapping |
| --- | --- | --- | --- | --- |
| 288 | CPA Lead | Active | Default campaign URL | Tournament event |
| 289 | Reddit | Active | Default campaign URL | Tournament event |
| 291 | AdMaven | Active | `/campaign/tournament?qcid=291` | Tournament event; preserves the existing QCID query |
| 294 | DFG | Active | `/campaign` | Daily event |
| 295 | DFG | Active | `/tournament/BCS` | BCS event |

QCID 281 was marked inactive in Django while Node still showed it active. The setup sync now updates its status, vendor, payout and historical conversion count. QCID 282 is included in the snapshot for source comparison and is refreshed without replacing its published landing revision.

The imported snapshot in `scripts/data/django-quizard-campaigns-2026-10-08.json` excludes passback URLs and credentials. New vendor callback delivery remains disabled pending explicit callback configuration. IDs 285, 286, and 292 are Arcade campaigns; 296 belongs to Wordly. They are outside this Quizard frontend import. Missing numeric IDs are left unused.

Run `bun scripts/setup-campaigns.ts` to apply the additive schema and repeat the data sync. It preserves existing campaign IDs and published revisions; future Node-created QCIDs start above 1,000,000 so they do not collide with Django's continuing numeric sequence. Campaign mail schedules remain disabled.

Custom campaign URLs are used by the CMS copy-link action, with the campaign QCID set or replaced as a query parameter. `/campaign/tournament?qcid=291` and `/tournament/BCS?qcid=295` render through the shared campaign landing and visit attribution flow.
