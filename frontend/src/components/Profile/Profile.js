"use client";
import React, { useContext, useState, useEffect } from "react";
import { dataContext } from '../../context/DataContext.js';
import DeferredSection from '../Common/DeferredSection';
import ProfileEditModal from "../ProfileEditModal/ProfileEditModal";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";
import ProfileUpper from "./ProfileUpper/ProfileUpper";
import EventScore from "./EventScore/EventScore";
import ReferralHistory from "./ReferralHistory/ReferralHistory";
import PlayingHistory from "../BannerPart3/PlayingHistory/PlayingHistory";
import { fetchUserLeaderboard } from "../../services";
import BadgeBanner from "./BadgeBanner/BadgeBanner";
import RatingTrajectory from "./RatingTrajectory/RatingTrajectory";
import XpStreaksBadges from "./XpStreaksBadges/XpStreaksBadges";
import PersonalizationNudges from "./PersonalizationNudges/PersonalizationNudges";

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object' && image.src) return image.src;
  return image;
};

const Profile = ({
  initialProfile,
  initialExtraData,
  initialLeaderboard,
  initialRules,
  initialAllRatings,
  initialReferralHistory,
  initialPlayingHistory,
  initialLiveLeaderboards,
  setShowReferModal,
  setActiveBottom
}) => {
  const {
    token,
    setToken,
    playerData,
    setPlayerData,
    extraData,
    setExtraData,
    events,
    setEvents,
    setShowLoginModal,
    quizClickHandlerInLogin
  } = useContext(dataContext);

  const [sectionsError, setSectionsError] = useState(false);
  const [sectionsRetry, setSectionsRetry] = useState(0);
  const [playingHistory, setPlayingHistory] = useState(initialPlayingHistory);
  const [leaderboardError, setLeaderboardError] = useState(false);
  const [leaderboardRetry, setLeaderboardRetry] = useState(0);
  const [showProfileEditModal, setShowProfileEditModal] = useState(false);
  const [playerLeaderboardData, setplayerLeaderboardData] = useState(
    initialLeaderboard?.leaderboard?.length
      ? initialLeaderboard.leaderboard
      : (initialProfile?.leaderboard || [])
  );
  const [playerNewYearData, setplayerNewYearData] = useState(
    initialLeaderboard?.new_year_score || {
      score: initialLeaderboard?.score ?? 0,
      User_Rank: initialLeaderboard?.User_Rank ?? initialLeaderboard?.userRank ?? 0,
    }
  );
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(
    !initialLeaderboard?.leaderboard?.length
  );

  // Fast pre-rendered server state with instant hydration
  const effectivePlayerData = { ...(initialProfile || {}), ...(playerData || {}) };
  const effectiveExtraData = {
    ...(extraData || {}),
    ...(initialExtraData || {}),
  };
  const effectiveEvents = (initialRules && initialRules.length > 0)
    ? initialRules
    : (events && events.length > 0 ? events : []);

  useEffect(() => {
    if (initialProfile?.id && !playerData?.id && setPlayerData) {
      setPlayerData(initialProfile);
    }
    if (initialProfile?.leaderboard?.length && (!playerLeaderboardData || playerLeaderboardData.length === 0)) {
      setplayerLeaderboardData(initialProfile.leaderboard);
    }
    if (initialExtraData && setExtraData) {
      setExtraData((prev) => ({ ...prev, ...initialExtraData }));
    }
    if (initialRules?.length > 0 && (!events || events.length === 0) && setEvents) {
      setEvents(initialRules);
    }
  }, [initialProfile, initialExtraData, initialRules]);

  useEffect(() => {
    if (effectivePlayerData?.id) {
    } else {
      setShowLoginModal(true);
    }
    let msisdn = effectivePlayerData?.msisdn || null;
    activityLogSubmission("profile", msisdn);
    analyticEvent('profile', 'profile-view');
  }, []);

  useEffect(() => {
    if (initialLeaderboard) { setIsLeaderboardLoading(false); return; }
    const activeToken = token || localStorage.getItem('AuthToken');
    if (!activeToken) { setIsLeaderboardLoading(false); return; }
    const controller = new AbortController();
    setIsLeaderboardLoading(true);
    setLeaderboardError(false);
    fetchUserLeaderboard(activeToken, undefined, controller.signal)
      .then(res => {
        if (controller.signal.aborted) return;
        if (!res) { setLeaderboardError(true); return; }
        setplayerLeaderboardData(Array.isArray(res.leaderboard) ? res.leaderboard : []);
        setplayerNewYearData(res.new_year_score || {score: res.score ?? 0, User_Rank: res.User_Rank ?? res.userRank ?? 0});
      })
      .finally(() => { if (!controller.signal.aborted) setIsLeaderboardLoading(false); });
    return () => controller.abort();
  }, [token, leaderboardRetry, initialLeaderboard]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setSectionsError(false);
    const load = (section, update) => fetch(`/api/profile/sections?section=${section}`, {cache: 'no-store', signal: controller.signal})
      .then(async response => { if (!response.ok) throw new Error('Profile section unavailable'); return response.json(); })
      .then(value => { if (!controller.signal.aborted && value) update(value); })
      .catch(() => { if (!controller.signal.aborted) setSectionsError(true); });
    if (!initialExtraData?.TotalQuizParticipation) load('extras', value => setExtraData(previous => ({...previous, ...value})));
    if (!initialPlayingHistory) load('history', setPlayingHistory);
    return () => controller.abort();
  }, [token, sectionsRetry]);

  return (
    <>
      <div className="w-full pb-24 bg-slate-50 min-h-screen">
        <ProfileUpper
          playerData={effectivePlayerData}
          initialPlayingHistory={playingHistory}
          extraData={effectiveExtraData}
          allRatings={initialAllRatings}
          todayScore={Math.max(0, ...playerLeaderboardData.map(row => Number(row.score ?? row.point ?? 0)))}
          setShowProfileEditModal={setShowProfileEditModal}
        />
        {leaderboardError && <div role="alert" className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">স্কোর লোড করা যায়নি। <button className="font-bold underline" onClick={() => setLeaderboardRetry(value => value + 1)}>আবার চেষ্টা করুন</button></div>}
        {sectionsError && <div role="alert" className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">কিছু তথ্য লোড করা যায়নি। <button className="font-bold underline" onClick={() => setSectionsRetry(value => value + 1)}>আবার চেষ্টা করুন</button></div>}
        <PersonalizationNudges
          playerData={effectivePlayerData}
          initialPlayingHistory={playingHistory}
        />
        <section className="[content-visibility:auto] [contain-intrinsic-size:640px]">
          <EventScore
            events={effectiveEvents}
            playerLeaderboardData={playerLeaderboardData}
            playerNewYearData={playerNewYearData}
            liveLeaderboards={initialLiveLeaderboards}
            isLoading={isLeaderboardLoading}
          />
        </section>
        <DeferredSection minHeight={760} label="রেটিং ইতিহাস">
          <RatingTrajectory playerData={effectivePlayerData} extraData={effectiveExtraData} />
        </DeferredSection>
        <DeferredSection minHeight={900} label="স্ট্রিক ও XP">
          <XpStreaksBadges playerData={effectivePlayerData} />
        </DeferredSection>
        <section className="[content-visibility:auto] [contain-intrinsic-size:240px]">
          <BadgeBanner playerLeaderboardData={playerLeaderboardData} />
        </section>
        <DeferredSection label="রেফারেল ইতিহাস"><ReferralHistory /></DeferredSection>
        <PlayingHistory
          events={effectiveEvents}
          playerData={effectivePlayerData}
          initialPlayingHistory={playingHistory}
          quizClickHandler={quizClickHandlerInLogin}
        />
      </div>
      {showProfileEditModal && (
        <ProfileEditModal
          showProfileEditModal={showProfileEditModal}
          setShowProfileEditModal={setShowProfileEditModal}
        />
      )}
    </>
  );
};

export default Profile;
