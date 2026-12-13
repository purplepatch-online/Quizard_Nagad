# bKash offer landing

The bKash offer URL `https://www.quizard.live/?qcid=46` keeps the existing home
redirect to `/campaign3?qcid=46`, preserving the query parameters. That campaign
uses `/banners/campaign/bkash_offer.jpeg` as its full-height offer banner. As in
`live/next16`, tapping the banner or waiting three seconds reveals the bottom
mobile-number login form. Returning authenticated players get a Play button.

Login and checkout use the existing campaign visit, authenticated subscription
creation, server-defined price, and verified payment/Meta tracking. The frontend
does not bypass the backend's campaign availability or attribution checks.
QCID 46 must be published/active in the CMS with its Tournament event (150) and
the campaign3 alias resolving the same event. When the campaign service is
unavailable, the banner still displays and the login panel offers a retry.
Golden Goose campaign ads also use the same banner and three-second login reveal
for `/campaign3?qcid=177`, `/campaign3?qcid=288`, and `/campaign?qcid=281`.
For these three QCIDs the phone form is always shown, including for an already
logged-in visitor, and the backend resolves them to Tournament event 150. The
price and checkout amount come from event 150's configured 40 BDT subscription
price. QCID 46 keeps its own CMS event mapping. The campaign route and QCID
pairing is exact; other routes and IDs retain their CMS-configured layout and
media. Admin previews retain the normal preview behavior.

Deploy the frontend with the supplied `public/banners/campaign/bkash_offer.jpeg`
asset. No production database changes were made. Live campaign availability
requires checking the deployed CMS service.
