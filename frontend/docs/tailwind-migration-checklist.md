# Tailwind migration checklist

Inventory of `src/` on 10 October 2026. This lists CSS files with a static import; it does not assume every importing component is reachable in the current user flow. The earlier sidebar migration removed the CSS Modules from its five targeted views, but did not convert the whole frontend.

- 64 CSS files total: 51 non-global files with static imports, 12 with no static import, and `src/globals.css`.
- Convert the component that imports each file to Tailwind utilities or existing `src/components/ui` primitives, then remove the import and CSS file. Preserve responsive states, animation, accessibility, and behavior.
- A CSS file can be imported by more than one component. The importer shown below is a starting point; search for all imports before deleting it.
- `src/globals.css` must remain as the Tailwind entry point and for shared base tokens. Audit its legacy global selectors after their consumers migrate; do not delete its `@tailwind` directives.

## Imported CSS to migrate

### Quiz gameplay and results (15)

- [ ] [`src/views/QuizPage/CircularTimer/CircularTimer.css`](../src/views/QuizPage/CircularTimer/CircularTimer.css) — [`src/views/QuizPage/CircularTimer/CircularTimer.js`](../src/views/QuizPage/CircularTimer/CircularTimer.js)
- [ ] [`src/views/QuizPage/ProgressBar/ProgressBar.css`](../src/views/QuizPage/ProgressBar/ProgressBar.css) — [`src/views/QuizPage/ProgressBar/ProgressBar.js`](../src/views/QuizPage/ProgressBar/ProgressBar.js)
- [ ] [`src/views/QuizPage/QuestionBodyBPL/QuestionBody.css`](../src/views/QuizPage/QuestionBodyBPL/QuestionBody.css) — [`src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.js`](../src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.js)
- [ ] [`src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.module.css`](../src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.module.css) — [`src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.js`](../src/views/QuizPage/QuestionBodyBPL/QuestionBodyBPL.js)
- [ ] [`src/views/QuizPage/QuestionBodyBoishakh/QuestionBodyBoishakh.module.css`](../src/views/QuizPage/QuestionBodyBoishakh/QuestionBodyBoishakh.module.css) — [`src/views/QuizPage/QuestionBodyBoishakh/QuestionBodyBoishakh.js`](../src/views/QuizPage/QuestionBodyBoishakh/QuestionBodyBoishakh.js)
- [ ] [`src/views/QuizPage/QuestionBodyEid/QuestionBody.css`](../src/views/QuizPage/QuestionBodyEid/QuestionBody.css) — [`src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.js`](../src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.js)
- [ ] [`src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.module.css`](../src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.module.css) — [`src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.js`](../src/views/QuizPage/QuestionBodyEid/QuestionBodyEid.js)
- [ ] [`src/views/QuizPage/QuestionBodyInd/QuestionBodyInd.module.css`](../src/views/QuizPage/QuestionBodyInd/QuestionBodyInd.module.css) — [`src/views/QuizPage/QuestionBodyInd/QuestionBodyInd.js`](../src/views/QuizPage/QuestionBodyInd/QuestionBodyInd.js)
- [ ] [`src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.css`](../src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.css) — [`src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.js`](../src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.js)
- [ ] [`src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.module.css`](../src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.module.css) — [`src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.js`](../src/views/QuizPage/QuestionBodyRamadan/QuestionBodyRamadan.js)
- [ ] [`src/views/QuizPage/QuestionBodySummer/QuestionBodySummer.module.css`](../src/views/QuizPage/QuestionBodySummer/QuestionBodySummer.module.css) — [`src/views/QuizPage/QuestionBodySummer/QuestionBodySummer.js`](../src/views/QuizPage/QuestionBodySummer/QuestionBodySummer.js)
- [ ] [`src/views/QuizPage/QuestionBodyWeekly/QuestionBodyWeekly.module.css`](../src/views/QuizPage/QuestionBodyWeekly/QuestionBodyWeekly.module.css) — [`src/views/QuizPage/QuestionBodyWeekly/QuestionBodyWeekly.js`](../src/views/QuizPage/QuestionBodyWeekly/QuestionBodyWeekly.js)
- [ ] [`src/views/QuizPage/QuizLoading.module.css`](../src/views/QuizPage/QuizLoading.module.css) — [`src/views/QuizPage/QuizLoading.jsx`](../src/views/QuizPage/QuizLoading.jsx)
- [ ] [`src/views/QuizPage/QuizPage.css`](../src/views/QuizPage/QuizPage.css) — [`src/views/QuizPage/QuizPage.js`](../src/views/QuizPage/QuizPage.js)
- [ ] [`src/views/QuizPage/ResultModal/ResultModal.css`](../src/views/QuizPage/ResultModal/ResultModal.css) — [`src/views/QuizPage/ResultModal/ResultModal.js`](../src/views/QuizPage/ResultModal/ResultModal.js)

### Campaign pages and login flows (11)

- [ ] [`src/components/LoginModalCampaign/LoginModalCampaign.css`](../src/components/LoginModalCampaign/LoginModalCampaign.css) — [`src/components/LoginModalCampaign/LoginModalCampaign.js`](../src/components/LoginModalCampaign/LoginModalCampaign.js)
- [ ] [`src/components/LoginModalCampaign2/LoginModalCampaign2.css`](../src/components/LoginModalCampaign2/LoginModalCampaign2.css) — [`src/components/LoginModalCampaign2/LoginModalCampaign2.js`](../src/components/LoginModalCampaign2/LoginModalCampaign2.js)
- [ ] [`src/views/Campaign/Campaign.module.css`](../src/views/Campaign/Campaign.module.css) — [`src/views/Campaign/Campaign.js`](../src/views/Campaign/Campaign.js)
- [ ] [`src/views/Campaign2/Campaign2.module.css`](../src/views/Campaign2/Campaign2.module.css) — [`src/views/Campaign2/Campaign2.js`](../src/views/Campaign2/Campaign2.js)
- [ ] [`src/views/campaign3/Campaign3.module.css`](../src/views/campaign3/Campaign3.module.css) — [`src/views/campaign3/Campaign3.js`](../src/views/campaign3/Campaign3.js)
- [ ] [`src/views/campaign4/Campaign4.module.css`](../src/views/campaign4/Campaign4.module.css) — [`src/views/campaign4/Campaign4.js`](../src/views/campaign4/Campaign4.js)
- [ ] [`src/views/campaign5/Campaign5.module.css`](../src/views/campaign5/Campaign5.module.css) — [`src/views/campaign5/Campaign5.js`](../src/views/campaign5/Campaign5.js)
- [ ] [`src/views/campaign6/Campaign6.module.css`](../src/views/campaign6/Campaign6.module.css) — [`src/views/campaign6/Campaign6.js`](../src/views/campaign6/Campaign6.js)
- [ ] [`src/views/campaign6/QuizDetailsModalCamp/QuizDetailsModalCamp.module.css`](../src/views/campaign6/QuizDetailsModalCamp/QuizDetailsModalCamp.module.css) — [`src/views/campaign6/QuizDetailsModalCamp/QuizRewards.jsx`](../src/views/campaign6/QuizDetailsModalCamp/QuizRewards.jsx) (+1 more importers)
- [ ] [`src/views/campaign6/QuizDetailsModalCamp/QuizWinnerList.module.css`](../src/views/campaign6/QuizDetailsModalCamp/QuizWinnerList.module.css) — [`src/views/campaign6/QuizDetailsModalCamp/QuizWinnerList.jsx`](../src/views/campaign6/QuizDetailsModalCamp/QuizWinnerList.jsx)
- [ ] [`src/views/campaign9/Campaign9.module.css`](../src/views/campaign9/Campaign9.module.css) — [`src/views/campaign9/Campaign9.js`](../src/views/campaign9/Campaign9.js)

### Dialogs and overlays (14)

- [ ] [`src/components/Modal/CharnedUserModal/CharnedUserModal.module.css`](../src/components/Modal/CharnedUserModal/CharnedUserModal.module.css) — [`src/components/Modal/CharnedUserModal/CharnedUserModal.jsx`](../src/components/Modal/CharnedUserModal/CharnedUserModal.jsx)
- [ ] [`src/components/Modal/FeedbackModal/FeedbackModal.module.css`](../src/components/Modal/FeedbackModal/FeedbackModal.module.css) — [`src/components/Modal/FeedbackModal/FeedbackModal.js`](../src/components/Modal/FeedbackModal/FeedbackModal.js)
- [ ] [`src/components/Modal/LoadingModal/LoadingModal.css`](../src/components/Modal/LoadingModal/LoadingModal.css) — [`src/components/Modal/LoadingModal/LoadingModal.js`](../src/components/Modal/LoadingModal/LoadingModal.js)
- [ ] [`src/components/Modal/NewLeaderboardModal/NewLeaderboardContainer.module.css`](../src/components/Modal/NewLeaderboardModal/NewLeaderboardContainer.module.css) — [`src/components/Modal/NewLeaderboardModal/NewLeaderboardContainer.jsx`](../src/components/Modal/NewLeaderboardModal/NewLeaderboardContainer.jsx) (+1 more importers)
- [ ] [`src/components/Modal/NewLeaderboardModal/NewLeaderboardModal.css`](../src/components/Modal/NewLeaderboardModal/NewLeaderboardModal.css) — [`src/components/Modal/NewLeaderboardModal/NewLeaderboardModal.jsx`](../src/components/Modal/NewLeaderboardModal/NewLeaderboardModal.jsx)
- [ ] [`src/components/Modal/NewyearPurchaseModal/NewyearPurchaseModal.module.css`](../src/components/Modal/NewyearPurchaseModal/NewyearPurchaseModal.module.css) — [`src/components/Modal/NewyearPurchaseModal/NewyearPurchaseModal.jsx`](../src/components/Modal/NewyearPurchaseModal/NewyearPurchaseModal.jsx)
- [ ] [`src/components/Modal/NewyearSuccessModal/NewyearSuccessModal.module.css`](../src/components/Modal/NewyearSuccessModal/NewyearSuccessModal.module.css) — [`src/components/Modal/NewyearSuccessModal/NewyearSuccessModal.jsx`](../src/components/Modal/NewyearSuccessModal/NewyearSuccessModal.jsx)
- [ ] [`src/components/Modal/OtpModal/OtpModal.module.css`](../src/components/Modal/OtpModal/OtpModal.module.css) — [`src/components/Modal/OtpModal/OtpModal.js`](../src/components/Modal/OtpModal/OtpModal.js)
- [ ] [`src/components/Modal/QuizDetailsModal/QuizDetailsModal.module.css`](../src/components/Modal/QuizDetailsModal/QuizDetailsModal.module.css) — [`src/components/Modal/QuizDetailsModal/QuizRewards.jsx`](../src/components/Modal/QuizDetailsModal/QuizRewards.jsx)
- [ ] [`src/components/Modal/QuizDetailsModal/QuizWinnerList.module.css`](../src/components/Modal/QuizDetailsModal/QuizWinnerList.module.css) — [`src/components/Modal/QuizDetailsModal/QuizWinnerList.jsx`](../src/components/Modal/QuizDetailsModal/QuizWinnerList.jsx)
- [ ] [`src/components/Modal/QuizFeedback.module.css`](../src/components/Modal/QuizFeedback.module.css) — [`src/views/QuizPage/BlockRound/BlockRound.js`](../src/views/QuizPage/BlockRound/BlockRound.js) (+1 more importers)
- [ ] [`src/components/Modal/QuizSelectModal/QuizSelectModal.module.css`](../src/components/Modal/QuizSelectModal/QuizSelectModal.module.css) — [`src/components/Modal/QuizSelectModal/QuizSelectModal.jsx`](../src/components/Modal/QuizSelectModal/QuizSelectModal.jsx)
- [ ] [`src/components/Modal/RedeemModal/RedeemModal.module.css`](../src/components/Modal/RedeemModal/RedeemModal.module.css) — [`src/components/Modal/RedeemModal/RedeemModal.js`](../src/components/Modal/RedeemModal/RedeemModal.js)
- [ ] [`src/components/Modal/ReferralHistory/ReferralHistory.css`](../src/components/Modal/ReferralHistory/ReferralHistory.css) — [`src/components/Modal/ReferralHistory/ReferralHistory.js`](../src/components/Modal/ReferralHistory/ReferralHistory.js)

### Home and discovery components (4)

- [ ] [`src/components/BannerPart3/PromotionalBanner/PromotionalBanner.module.css`](../src/components/BannerPart3/PromotionalBanner/PromotionalBanner.module.css) — [`src/components/BannerPart3/PromotionalBanner/PromotionalBanner.jsx`](../src/components/BannerPart3/PromotionalBanner/PromotionalBanner.jsx)
- [ ] [`src/components/BannerPart3/QuizChallenges/OtherQuiz.module.css`](../src/components/BannerPart3/QuizChallenges/OtherQuiz.module.css) — [`src/components/BannerPart3/QuizChallenges/OtherQuizesChallanges.jsx`](../src/components/BannerPart3/QuizChallenges/OtherQuizesChallanges.jsx)
- [ ] [`src/components/BannerPart3/RotatingBox.css`](../src/components/BannerPart3/RotatingBox.css) — [`src/components/BannerPart3/RotatingBox.js`](../src/components/BannerPart3/RotatingBox.js)
- [ ] [`src/components/BannerPart3/categoryBox/categoryBox.module.css`](../src/components/BannerPart3/categoryBox/categoryBox.module.css) — [`src/components/BannerPart3/categoryBox/categoryBox.jsx`](../src/components/BannerPart3/categoryBox/categoryBox.jsx)

### Shared navigation, accounts, services, and fallback pages (7)

- [ ] [`src/assets/css/modal.css`](../src/assets/css/modal.css) — [`src/app/layout.js`](../src/app/layout.js) (+11 more importers)
- [ ] [`src/components/CircularTimer/CircularTimer.module.css`](../src/components/CircularTimer/CircularTimer.module.css) — [`src/components/CircularTimer/CircularTimer.js`](../src/components/CircularTimer/CircularTimer.js)
- [ ] [`src/components/LeaderWinnerList/LeaderWinnerList.css`](../src/components/LeaderWinnerList/LeaderWinnerList.css) — [`src/components/LeaderWinnerList/LeaderWinnerList.js`](../src/components/LeaderWinnerList/LeaderWinnerList.js)
- [ ] [`src/components/LoginDivOnly/LoginDivOnly.css`](../src/components/LoginDivOnly/LoginDivOnly.css) — [`src/components/LoginDivOnly/LoginDivOnlyWithCamp.js`](../src/components/LoginDivOnly/LoginDivOnlyWithCamp.js) (+3 more importers)
- [ ] [`src/components/LoginModal/LoginModal.module.css`](../src/components/LoginModal/LoginModal.module.css) — [`src/components/LoginModal/LoginModal.js`](../src/components/LoginModal/LoginModal.js)
- [ ] [`src/components/TrialPage/TrialPage.module.css`](../src/components/TrialPage/TrialPage.module.css) — [`src/components/TrialPage/TrialPage.jsx`](../src/components/TrialPage/TrialPage.jsx)
- [ ] [`src/styles/not-found.module.css`](../src/styles/not-found.module.css) — [`src/app/not-found.js`](../src/app/not-found.js)

## CSS files with no static import (12)

Confirm they are not referenced indirectly or by generated code, then delete them if unused. They are cleanup candidates, not Tailwind conversions.

- [ ] [`src/components/BannerPart3/PlayingHistory/PlayingHistory.module.css`](../src/components/BannerPart3/PlayingHistory/PlayingHistory.module.css)
- [ ] [`src/components/BannerPart3/QuizChallenges/QuizChallenges.module.css`](../src/components/BannerPart3/QuizChallenges/QuizChallenges.module.css)
- [ ] [`src/components/Modal/ReferModal/ReferModal.css`](../src/components/Modal/ReferModal/ReferModal.css)
- [ ] [`src/components/Modal/ShobDekho/ShobDekho.module.css`](../src/components/Modal/ShobDekho/ShobDekho.module.css)
- [ ] [`src/components/Modal/TCModalTournament/TCModalTournament.css`](../src/components/Modal/TCModalTournament/TCModalTournament.css)
- [ ] [`src/components/Modal/TournamentInfoModal/TournamentInfoModal.css`](../src/components/Modal/TournamentInfoModal/TournamentInfoModal.css)
- [ ] [`src/components/Navbar/Navbar.module.css`](../src/components/Navbar/Navbar.module.css)
- [ ] [`src/components/Referral/Referral.module.css`](../src/components/Referral/Referral.module.css)
- [ ] [`src/components/Services/Services.module.css`](../src/components/Services/Services.module.css)
- [ ] [`src/components/Subscription/PaymentHistory/PaymentHistory.module.css`](../src/components/Subscription/PaymentHistory/PaymentHistory.module.css)
- [ ] [`src/components/Subscription/SubscriptionStatus/SubscriptionStatus.module.css`](../src/components/Subscription/SubscriptionStatus/SubscriptionStatus.module.css)
- [ ] [`src/views/QuizPage/BlockRound/BlockRound.css`](../src/views/QuizPage/BlockRound/BlockRound.css)

## Global stylesheet audit

- [ ] Keep [`src/globals.css`](../src/globals.css) for `@tailwind` directives, base styles, and shared design tokens.
- [ ] Review its page and component selectors (for example `.clay-*`, `.App`, and `.ppm_quiz_body`) and move any remaining component-specific styling into Tailwind/shadcn as those components migrate.
- [ ] After each batch, run `npm run build` and check the affected routes at mobile and desktop widths.
