"use client";
import React, { createContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { normalizeEvent } from '@/lib/eventCatalog';

export const dataContext = createContext();

export const portal = 15;
export const categoryEventId = [42, 43, 44, 46, 76, 96, 97];
export const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `https://cms.quizard.live`;

function normalizePlayerData(data) {
  if (!data || typeof data !== 'object') return {};

  return {
    ...data,
    // The .NET API serializes these as camelCase, while legacy frontend
    // components use the Django-compatible snake_case names.
    avatar_id: data.avatar_id ?? data.avatarId ?? 1,
    avatar_img: data.avatar_img ?? data.avatarImg ?? '',
  };
}

export function DataProvider({ children, initialEvents = [], initialPlayerData = {}, initialToken = null }) {
  const router = useRouter();
  const [authState, setAuthState] = useState(() => ({ token: initialToken, restored: Boolean(initialToken) }));
  const token = authState.token;
  const setToken = useCallback((nextToken) => {
    setAuthState((previous) => ({
      ...previous,
      token: typeof nextToken === 'function' ? nextToken(previous.token) : nextToken,
    }));
  }, []);
  const [playerData, setPlayerDataState] = useState(() => normalizePlayerData(initialPlayerData));
  const setPlayerData = useCallback((nextData) => {
    setPlayerDataState((previous) => normalizePlayerData(
      typeof nextData === 'function' ? nextData(previous) : nextData
    ));
  }, []);
  const [events, setEventsState] = useState(initialEvents);
  useEffect(() => { setEventsState(initialEvents); }, [initialEvents]);
  const setEvents = useCallback((rules) => setEventsState(previous => (typeof rules === 'function' ? rules(previous) : rules).map(normalizeEvent)), []);
  const [profileCheckedToken, setProfileCheckedToken] = useState(null);
  const sessionReady = authState.restored && (!token || Boolean(playerData?.id) || profileCheckedToken === token);
  const [extraData, setExtraData] = useState([]);
  const [globalUserRating, setGlobalUserRating] = useState(0);
  const [activeLeaderboardName, setActiveLeaderboardName] = useState('leaderboard_daily');
  const [activeBottom, setActiveBottom] = useState('home');

  // UI States for Modals
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginRedirectPath, setLoginRedirectPath] = useState(null);
  const [showLoadingModal, setShowLoadingModal] = useState(false);
  const [showNewLeaderboardModal, setShowNewLeaderboardModal] = useState(false);
  const [showShobDekho, setShowShobDekho] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showTCModal, setShowTCModal] = useState(false);
  const [showReferralPolicyModal, setShowReferralPolicyModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [showTCModalTournament, setShowTCModalTournament] = useState(false);
  const [showReferModal, setShowReferModal] = useState(false);
  const [showRedeemModal, setShowRedeemModal] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showNewyearSuccessModal, setShowNewyearSuccessModal] = useState(false);
  const [showErrorSubscriptionModal, setShowErrorSubscriptionModal] = useState(false);
  const [showUnSubscriptionModal, setShowUnSubscriptionModal] = useState(false);
  const [showCharnedUserModal, setShowCharnedUserModal] = useState(false);
  const [showQuizDetailsModal, setShowQuizDetailsModal] = useState(false);
  const [activeQuizBannerId, setActiveQuizBannerId] = useState(34);
  const [showRewardsModal, setShowRewardsModal] = useState(false);
  const [toggleToUpdate, setToggleToUpdate] = useState(false);

  const [activeInfoService, setActiveInfoService] = useState('Daily');
  const [showTournamentInfoModal, setShowTournamentInfoModal] = useState(false);
  const [showQuizSelectModal, setShowQuizSelectModal] = useState(false);

  const quizClickHandlerInLogin = (eventId, pData) => {
    if (!pData?.id) {
       sessionStorage.setItem("login_event_id", eventId);
       setShowLoginModal(true);
    } else if (categoryEventId.includes(eventId)) {
       router.push(`/quiz/?eventId=${eventId}`, { replace: true });
    } else {
       setActiveQuizBannerId(eventId);
       setShowQuizDetailsModal(true);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const localToken = initialToken || localStorage.getItem("AuthToken") || "";
      // Restore the token and mark restoration complete in one state update so
      // quiz access never sees an intermediate "ready but logged out" render.
      setAuthState((previous) => ({
        token: previous.token || localToken,
        restored: true,
      }));
    }
  }, [initialToken]);

  return (
    <dataContext.Provider
      value={{
        token,
        setToken,
        playerData,
        setPlayerData,
        events,
        setEvents,
        portal,
        sessionReady,
        setProfileCheckedToken,
        openingLoader: !sessionReady,
        extraData,
        setExtraData,
        globalUserRating,
        setGlobalUserRating,
        activeLeaderboardName,
        setActiveLeaderboardName,
        activeBottom,
        setActiveBottom,
        showLoginModal,
        setShowLoginModal,
        loginRedirectPath,
        setLoginRedirectPath,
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
        setActiveInfoService,
        activeInfoService,
        showTournamentInfoModal,
        setShowTournamentInfoModal,
        showQuizSelectModal,
        setShowQuizSelectModal,
      }}
    >
      {children}
    </dataContext.Provider>
  );
}
