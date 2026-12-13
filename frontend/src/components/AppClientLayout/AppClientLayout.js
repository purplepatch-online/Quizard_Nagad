"use client";
import { logout } from "@/lib/auth";
import React, { useContext, useEffect, useState, lazy, Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Navbar from "../Navbar/Navbar";
import { dataContext } from "../../context/DataContext";
import OpeningLoader from "../OpeningLoader/OpeningLoader";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent, { setGAUserData } from "../../helper/gaEvent";
import { trackGAdsEvent } from "../../helper/gadsEvent";
import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from "../../context/DataContext";
import { handlePushNotification, isNotificationShown } from "../../helper/notificationHandler";
import { isPlayerHasMidWeekWinnerPlayData } from "../../services/notification-popup/fetchMidWeekWinnerPlayData";
import { isPlayerHasLastWeekWinnerPlayData } from "../../services/notification-popup/fetchLastWeekWinnerPlayData";
import { isPlayerHasTournamentPlayData } from "../../services/notification-popup/fetchTournamenetPlayData";
// import DevToolsProtector from "../../DevToolsChecker/DevToolsProtector"; // DISABLED for development

import PageLoader from "../Common/PageLoader";

// Keep the small navigation shell in the critical layout bundle. Lazy-mounting
// it on the first click made the drawer visibly wait for a network chunk.
import Sidebar from "../Sidebar/Sidebar";
import RefundModal from "../Modal/RefundModal/RefundModal";
const LoginModal = lazy(() => import("../LoginModal/LoginModal"));
const LoadingModal = lazy(() => import("../Modal/LoadingModal/LoadingModal"));
const FeedbackModal = lazy(() => import("../Modal/FeedbackModal/FeedbackModal"));
const TCModalTournament = lazy(() => import("../Modal/TCModalTournament/TCModalTournament"));
const ReferModal = lazy(() => import("../Modal/ReferModal/ReferModal"));
const RedeemModal = lazy(() => import("../Modal/RedeemModal/RedeemModal"));
const TournamentInfoModal = lazy(() => import("../Modal/TournamentInfoModal/TournamentInfoModal"));

const SubscriptionModal = lazy(() => import("../Modal/SubscriptionModal/SubscriptonModal"));
const NewyearSuccessModal = lazy(() => import("../Modal/NewyearSuccessModal/NewyearSuccessModal"));
const ErrorSubscriptionModal = lazy(() => import("../Modal/ErrorSubscriptionModal/ErrorSubscriptionModal"));
const UnSubscriptionModal = lazy(() => import("../Modal/UnSubscriptionModal/UnSubscriptionModal"));
const ShobDekho = lazy(() => import("../Modal/ShobDekho/ShobDekho"));
const NewLeaderboardModal = lazy(() => import("../Modal/NewLeaderboardModal/NewLeaderboardModal"));
const CharnedUserModal = lazy(() => import("../Modal/CharnedUserModal/CharnedUserModal"));
const QuizDetailsModal = lazy(() => import("../Modal/QuizDetailsModal/QuizDetailsModal"));
const ReferralPolicyModal = lazy(() => import("../Modal/ReferralPolicyModal/ReferralPolicyModal"));
const ContactModal = lazy(() => import("../Modal/ContactModal/ContactModal"));
const TCModal = lazy(() => import("../Modal/TCModal/TCModal"));
const RewardsModal = lazy(() => import("../Modal/RewardsModal/RewardsModal"));
const QuizSelectModal = lazy(() => import("../Modal/QuizSelectModal/QuizSelectModal"));

export default function AppClientLayout({ children }) {
  return (
    <Suspense
      fallback={
        <div data-app-shell className="fixed inset-0 z-0 mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[#f5f5f5] font-[family-name:var(--font-noto-bengali),sans-serif]">
          <div className="absolute left-0 top-0 z-[1000] w-full bg-white pt-[env(safe-area-inset-top,0px)]">
            <Navbar />
          </div>
          <main id="app-scrollable-content" className="absolute bottom-0 left-0 top-[calc(62px+env(safe-area-inset-top,0px))] min-h-0 w-full overflow-y-auto overscroll-y-contain pb-[calc(env(safe-area-inset-bottom,0px)+24px)] [scroll-behavior:auto] [-webkit-overflow-scrolling:touch]">
            <PageLoader />
          </main>
        </div>
      }
    >
      <AppClientLayoutContent>{children}</AppClientLayoutContent>
    </Suspense>
  );
}

function AppClientLayoutContent({ children }) {
  const pathname = usePathname();
  const isQuizRoute = pathname === '/quiz' || pathname?.startsWith('/quiz/');
  const router = useRouter();
  const readonlySearchParams = useSearchParams();
  const searchParams = new URLSearchParams(readonlySearchParams.toString());

  const setSearchParams = (params) => {
    const queryString = params.toString();
    router.replace(`${pathname}${queryString ? `?${queryString}` : ""}`, { scroll: false });
  };
  
  const {
    token,
    setToken,
    playerData,
    setPlayerData,
    setGlobalUserRating,
    sessionReady,
    setProfileCheckedToken,

    activeBottom,
    setActiveBottom,
    showLoginModal,
    setShowLoginModal,
    showLoadingModal,
    setShowLoadingModal,
    showNewLeaderboardModal,
    setShowNewLeaderboardModal,
    showShobDekho,
    setShowShobDekho,
    showFeedbackModal,
    setShowFeedbackModal,
    showTCModal,
    setShowTCModal,
    showReferralPolicyModal,
    setShowReferralPolicyModal,
    showRefundModal,
    setShowRefundModal,
    showContactModal,
    setShowContactModal,
    showTCModalTournament,
    setShowTCModalTournament,
    showReferModal,
    setShowReferModal,
    showRedeemModal,
    setShowRedeemModal,
    showSubscriptionModal,
    setShowSubscriptionModal,
    showNewyearSuccessModal,
    setShowNewyearSuccessModal,
    showErrorSubscriptionModal,
    setShowErrorSubscriptionModal,
    showUnSubscriptionModal,
    setShowUnSubscriptionModal,
    showCharnedUserModal,
    setShowCharnedUserModal,
    showQuizDetailsModal,
    setShowQuizDetailsModal,
    activeQuizBannerId,
    setActiveQuizBannerId,
    showRewardsModal,
    setShowRewardsModal,
    toggleToUpdate,
    setToggleToUpdate,
    quizClickHandlerInLogin,
    showTournamentInfoModal,
    setShowTournamentInfoModal,
    activeInfoService,
    setActiveInfoService,
    showQuizSelectModal,
    setShowQuizSelectModal,
  } = useContext(dataContext);

  useEffect(() => {
    const handleInvalidAuth = () => {
      logout().catch((err) => console.error("Failed to clear invalid session:", err));
      localStorage.removeItem("AuthToken");
      localStorage.removeItem("user_msisdn");
      setPlayerData({});
      setToken(null);
    };

    window.addEventListener("quizard:auth-invalid", handleInvalidAuth);
    return () => window.removeEventListener("quizard:auth-invalid", handleInvalidAuth);
  }, [setPlayerData, setToken]);

  const [showSidebar, setShowSidebar] = useState(false);

  useEffect(() => {
    // The authenticated profile already carries the current rating. Loading an
    // entire year's history here duplicates the profile trajectory request.
    setGlobalUserRating(token ? Number(playerData?.user_rating ?? playerData?.rating ?? 0) : 0);
  }, [token, playerData?.user_rating, playerData?.rating, setGlobalUserRating]);

  const getImgSrc = (img) => {
    if (typeof img === 'object') return img.src || img.default || img;
    return img;
  };

  function directBannerClick(activeUrlName, cleanPlayerData) {
    let activeBannerFromUrl = null;
    if (activeUrlName === 'quiz_weekly') activeBannerFromUrl = 34;
    if (activeUrlName === 'sports_weekly') activeBannerFromUrl = 75;
    if (activeUrlName === 'bcs_weekly') activeBannerFromUrl = 149;
    if (activeUrlName === 'tournament_weekly') activeBannerFromUrl = 150;
    if (activeBannerFromUrl) {
      quizClickHandlerInLogin(activeBannerFromUrl, cleanPlayerData);
    }
  }

  // Authentication and Data Fetching logic (from HomePageV3)
  useEffect(() => {
    if (token) {
      const controller = new AbortController();
      const config = { signal: controller.signal, headers: { Authorization: `Token ${token}` } };
      let checkSuccessfulSubscription = false;
      let reference = "";
      let subscriptionRequestId = "";
      let serviceType = "";
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        checkSuccessfulSubscription = urlParams.get("status") === "SUCCEEDED";
        reference = urlParams.get("reference") || "";
        subscriptionRequestId = urlParams.get("subscription_request_id") || "";
        serviceType = urlParams.get("service_type") || "";
      }

      const callbackParams = new URLSearchParams({ status: "SUCCEEDED" });
      if (reference) callbackParams.set("reference", reference);
      if (subscriptionRequestId) callbackParams.set("subscription_request_id", subscriptionRequestId);
      if (serviceType) callbackParams.set("service_type", serviceType);

      clientFetch.get(`${baseUrl}/api/clients/participant_profile_only/?portal=${portal}${checkSuccessfulSubscription
        ? `&${callbackParams.toString()}`
        : ""
      }`, config)
        .then((response) => {
          if (controller.signal.aborted) return;
          let data = response.data[0];
          setPlayerData(data);
          setProfileCheckedToken(token);
          setGAUserData(data);

          // Notification Logic
          if (!(data?.isSubscribe || data?.isSubscribeTournament || data?.isSubscribeSports || data?.isSubscribeBcs)) {
            handlePushNotification('doSubscriptionNotification', 'কেন এখনো সাবস্ক্রাইব করেননি?', 'সাবস্ক্রিপশন করলে আপনিও হতে পারেন বিজয়ী', 'সাবস্ক্রাইব করুন', 'https://quizard.live/?page=subscription', false);
          }
          if (!isNotificationShown('progressReminderNotification')) {
            isPlayerHasMidWeekWinnerPlayData(data.msisdn,token).then((hasPlayData) => {
              if (hasPlayData) {
                handlePushNotification('progressReminderNotification', `আপনার স্কোর এখন ${hasPlayData.score}`, 'এখনই খেলুন, সাপ্তাহিক বিজয়ী হবার সুযোগ আপনার হাতে!', 'খেলুন', `https://quizard.live/${hasPlayData.redirectPath}`, false);
              }
            }).catch(() => {});
          }
          if (!isNotificationShown('congratsNotification')) {
            isPlayerHasLastWeekWinnerPlayData(data.msisdn,token).then((hasPlayData) => {
              if (hasPlayData) {
                handlePushNotification('congratsNotification', 'অভিনন্দন 🎉 আপনি ছিলেন গত সপ্তাহের বিজয়ী!', 'এই সপ্তাহেও জেতার সুযোগ মিস করবেন না', 'খেলুন', `https://quizard.live/${hasPlayData}`, false);
              }
            }).catch(() => {});
          }
          if (!isNotificationShown('crossPromotionNotification')) {
            isPlayerHasTournamentPlayData(data.msisdn,token).then((hasPlayData) => {
              if (hasPlayData) {
                handlePushNotification('crossPromotionNotification', 'আপনি দারুণ খেলছেন!', 'এবার খেলুন Quiz Tournament-এ আর জিতুন মেগা প্রাইজ', 'খেলুন', 'https://quizard.live/?active=tournament_weekly', false);
              }
            }).catch(() => {});
          }

          if (sessionStorage.getItem("login_event_id")) {
            quizClickHandlerInLogin(
              parseInt(sessionStorage.getItem("login_event_id")),
              data
            );
            sessionStorage.removeItem("login_event_id");
            return;
          }
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setProfileCheckedToken(token);
          if (error?.response?.status !== 401 && error?.status !== 401) return;
          logout().catch((err) => console.error("Failed to clear expired session:", err));
          if (typeof window !== "undefined") {
            localStorage.setItem("AuthToken", "");
            localStorage.setItem("user_msisdn", "");
          }
          setPlayerData({});
          setToken(null);
        });
      return () => controller.abort();
    }
  }, [token, toggleToUpdate]);

  // Sync activeBottom state with current pathname
  useEffect(() => {
    const path = pathname.split('/')[1] || 'home';
    let mappedActive = path;
    if (path === '/') mappedActive = 'home';
    if (path === 'leaderboard') mappedActive = 'leader';
    if (path === 'terms') mappedActive = 'tc';
    if (path === 'trial') mappedActive = 'trialPage';
    if (path === 'tournaments') mappedActive = 'tournaments';
    if (path === 'winner') mappedActive = 'winner';
    if (path === 'profile') mappedActive = 'profile';
    if (path === 'referral') mappedActive = 'referral';
    if (path === 'subscription') mappedActive = 'subscription';
    if (path === 'rewards') mappedActive = 'rewards';
    if (path === 'help') mappedActive = 'help';
    if (path === 'other-services') mappedActive = 'category';
    
    if (activeBottom !== mappedActive) {
      setActiveBottom(mappedActive);
    }
  }, [pathname]);

  // Subscription Status Handling from URL
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      let checkFailedSubscription =
        urlParams.get("status") === "CANCELLED" ||
        urlParams.get("status") === "FAILED";

      if (["SUCCEEDED", "PENDING"].includes(urlParams.get("status"))) {
        setShowSubscriptionModal(true);
      }
      if (checkFailedSubscription) {
        setShowErrorSubscriptionModal(true);
        analyticEvent("nagad-subscription", "nagad-subscription-failed");
        trackGAdsEvent("subscribe_failed", { event_category: "nagad-subscription", event_label: "failed" });
        activityLogSubmission("subscription_failed", localStorage.getItem("user_msisdn"));
      }
      if (urlParams.get("checkout_status") === "success") {
        setShowNewyearSuccessModal(true);
        analyticEvent("tournament-onetime-subscription", "tournament-onetime-subscription-success");
        trackGAdsEvent("subscribe", { event_category: "tournament-onetime-subscription", event_label: "success" });
        activityLogSubmission("tournament-onetime-subscription-success", localStorage.getItem("user_msisdn"));
      }
      if (urlParams.get("refer_code")) {
        sessionStorage.setItem("refer_code", urlParams.get("refer_code"));
      }
      if (urlParams.get("reference")) {
        sessionStorage.setItem('transactionId', urlParams.get("reference"));
      }
      if (urlParams.get("qcid")) {
        sessionStorage.setItem("cid", urlParams.get("qcid"));
      }
      if (urlParams.get("devMode")) {
        localStorage.setItem("devMode", urlParams.get("devMode"));
      }
    }
  }, []);


  // Referral rewards are applied only during account creation by the login API.
  useEffect(() => {
    if (playerData?.id) {
      let activeParam = null;
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        activeParam = urlParams.get("active");
      }
      if (activeParam) {
        directBannerClick(activeParam, playerData);
      }
    }
  }, [playerData]);

  return (
    // <DevToolsProtector> {/* DISABLED for development */}
      <div data-app-shell className="fixed inset-0 z-0 mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[#f5f5f5] font-[family-name:var(--font-noto-bengali),sans-serif]">
      <Sidebar
        props={{
          showSidebar,
          setShowSidebar,
        }}
      />

      <div className="absolute left-0 top-0 z-[1000] w-full bg-white pt-[env(safe-area-inset-top,0px)]">
      <Navbar showSidebar={showSidebar} setShowSidebar={setShowSidebar} />
      </div>
      
      <main id="app-scrollable-content" className="absolute bottom-0 left-0 top-[calc(62px+env(safe-area-inset-top,0px))] min-h-0 w-full overflow-y-auto overscroll-y-contain pb-[calc(env(safe-area-inset-bottom,0px)+24px)] [scroll-behavior:auto] [-webkit-overflow-scrolling:touch]">
        {children}
      </main>

      {isQuizRoute && !sessionReady && <OpeningLoader />}

      <Suspense fallback={null}>
        {showLoginModal && (
          <LoginModal
            showLoginModal={showLoginModal}
            setShowLoginModal={setShowLoginModal}
            activeBottom={activeBottom}
            setActiveBottom={setActiveBottom}
            setShowTCModalTournament={setShowTCModalTournament}
            setShowLoadingModal={setShowLoadingModal}
          />
        )}
        {showLoadingModal && (
          <LoadingModal
            showLoadingModal={showLoadingModal}
            setShowLoadingModal={setShowLoadingModal}
          />
        )}
        {showFeedbackModal && (
          <FeedbackModal
            showFeedbackModal={showFeedbackModal}
            setShowFeedbackModal={setShowFeedbackModal}
          />
        )}
        {showTCModalTournament && (
          <TCModalTournament
            showTCModalTournament={showTCModalTournament}
            setShowTCModalTournament={setShowTCModalTournament}
          />
        )}
        {showReferModal && (
          <ReferModal
            showReferModal={showReferModal}
            setShowReferModal={setShowReferModal}
          />
        )}
        {showRedeemModal && (
          <RedeemModal
            showRedeemModal={showRedeemModal}
            setShowRedeemModal={setShowRedeemModal}
            setShowLoadingModal={setShowLoadingModal}
          />
        )}
        {showSubscriptionModal && (
          <SubscriptionModal
            showSubscriptionModal={showSubscriptionModal}
            setShowSubscriptionModal={setShowSubscriptionModal}
            searchParams={searchParams}
            setSearchParams={setSearchParams}
          />
        )}
        {showTournamentInfoModal && (
          <TournamentInfoModal
            showTournamentInfoModal={showTournamentInfoModal}
            setShowTournamentInfoModal={setShowTournamentInfoModal}
            activeInfoService={activeInfoService}
          />
        )}
        {showNewyearSuccessModal && (
          <NewyearSuccessModal
            showNewyearSuccessModal={showNewyearSuccessModal}
            setShowNewyearSuccessModal={setShowNewyearSuccessModal}
          />
        )}
        {showErrorSubscriptionModal && (
          <ErrorSubscriptionModal
            showErrorSubscriptionModal={showErrorSubscriptionModal}
            setShowErrorSubscriptionModal={setShowErrorSubscriptionModal}
            searchParams={searchParams}
            setSearchParams={setSearchParams}
          />
        )}
        {showUnSubscriptionModal && (
          <UnSubscriptionModal
            showUnSubscriptionModal={showUnSubscriptionModal}
            setShowUnSubscriptionModal={setShowUnSubscriptionModal}
            searchParams={searchParams}
            setSearchParams={setSearchParams}
          />
        )}
        {showShobDekho && (
          <ShobDekho
            showShobDekho={showShobDekho}
            setShowShobDekho={setShowShobDekho}
            quizClickHandler={quizClickHandlerInLogin}
            getImgSrc={getImgSrc}
          />
        )}
        {showNewLeaderboardModal && (
          <NewLeaderboardModal
            showNewLeaderboardModal={showNewLeaderboardModal}
            setShowNewLeaderboardModal={setShowNewLeaderboardModal}
          />
        )}
        {showCharnedUserModal && (
          <CharnedUserModal
            showCharnedUserModal={showCharnedUserModal}
            setShowCharnedUserModal={setShowCharnedUserModal}
          />
        )}
        {showQuizDetailsModal && (
          <QuizDetailsModal
            showQuizDetailsModal={showQuizDetailsModal}
            setShowQuizDetailsModal={setShowQuizDetailsModal}
            activeQuizBannerId={activeQuizBannerId}
          />
        )}
        {showReferralPolicyModal && (
          <ReferralPolicyModal
            showReferralPolicyModal={showReferralPolicyModal}
            setShowReferralPolicyModal={setShowReferralPolicyModal}
          />
        )}
        {showRefundModal && (
          <RefundModal />
        )}
        {showContactModal && pathname !== '/help' && (
          <ContactModal
            showContactModal={showContactModal}
            setShowContactModal={setShowContactModal}
          />
        )}
        {showTCModal && pathname !== '/terms' && (
          <TCModal
            showTCModal={showTCModal}
            setShowTCModal={setShowTCModal}
          />
        )}
        {showRewardsModal && pathname !== '/rewards' && (
          <RewardsModal
            showRewardsModal={showRewardsModal}
            setShowRewardsModal={setShowRewardsModal}
          />
        )}
        {showQuizSelectModal && (
          <QuizSelectModal
            setShowQuizSelectModal={setShowQuizSelectModal}
          />
        )}
      </Suspense>
    </div>
    // </DevToolsProtector> {/* DISABLED for development */}
  );
}
