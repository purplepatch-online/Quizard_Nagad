"use client";
import useEventCatalog from '@/hooks/useEventCatalog';
import clientFetch from '@/lib/clientFetch';
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { baseUrl, dataContext } from "../../context/DataContext";
import handleImageError from "../../helper/defaultImage";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";
import {
  fetchCombinedLeaderboard,
  fetchLeaderboardByLeaderboarName,
} from "../../services";
import LeaderboardTabs from "./LeaderboardTabs";
import UserLeaderboardRow from "./UserLeaderboardRow";
import CurrentUserCard from "./CurrentUserCard";
import { Spinner } from "@/components/ui/spinner";
import { formatLocalMsisdn, normalizeMsisdn, getUserAvatarSrc } from "../../utils";

const CATEGORY_MAP = {
  islamic: "leaderboard_daily",
  sports: "leaderboard_weekly",
  bcs: "leaderboard_bcs",
  tournament: "leaderboard_tournament",
};

const CATEGORY_TABS = {
  islamic: ["leaderboard_daily", "winner_y_daily"],
  sports: ["leaderboard_weekly", "leaderboard_w_weekly", "winner_y_weekly", "winner_weekly"],
  bcs: ["leaderboard_bcs", "leaderboard_w_bcs", "winner_y_bcs", "winner_bcs"],
  tournament: [
    "leaderboard_tournament",
    "leaderboard_w_tournament",
    "winner_y_tournament",
    "winner_tournament",
    "winner_t_tournament",
  ],
};

export default function Leaderboard({ initialCategory = "islamic", initialLeaderboard = [] }) {
  const { playerData, token } = useContext(dataContext);
  const router = useRouter();
  const {activeEvents}=useEventCatalog();
  const categoryMap={...CATEGORY_MAP,...Object.fromEntries(activeEvents.filter(event=>!CATEGORY_MAP[event.key]).map(event=>[event.key,`leaderboard_event-${event.id}`]))};

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [activeLeaderboardName, setActiveLeaderboardName] = useState(categoryMap[initialCategory] || "leaderboard_daily");
  const [leaderBoardData, setLeaderBoardData] = useState(Array.isArray(initialLeaderboard) ? initialLeaderboard : []);
  const [currentUserData, setCurrentUserData] = useState({});
  const [isLoading, setIsLoading] = useState(!Array.isArray(initialLeaderboard) || initialLeaderboard.length === 0);
  const [isUpdating, setIsUpdating] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const initialRequestSkipped = useRef(false);

  const isLeaderboardContainer = [
    "leaderboard_daily",
    "leaderboard_weekly",
    "leaderboard_tournament",
    "leaderboard_bcs",
  ].includes(activeLeaderboardName) || /^leaderboard_event-\d+$/.test(activeLeaderboardName);

  function getBadge(score) {
    if (score >= 48) return 1;
    if (score >= 42) return 2;
    if (score >= 36) return 3;
    return null;
  }

  const getAvatarSrc = (avatar_img, avatar_id) => {
    return getUserAvatarSrc(avatar_img, avatar_id, baseUrl);
  };

  useEffect(() => {
    if (!initialRequestSkipped.current && !token && leaderBoardData.length > 0 && reloadKey === 0) {
      initialRequestSkipped.current = true;
      return;
    }
    initialRequestSkipped.current = true;
    const controller = new AbortController();
    setCurrentUserData({});
    if (leaderBoardData.length === 0) setIsLoading(true);
    else setIsUpdating(true);
    setLoadError(false);

    const dynamic=activeLeaderboardName.match(/^leaderboard_event-(\d+)(_weekly)?$/);
    const dynamicRequest=()=>clientFetch.get(`${baseUrl}${dynamic[2]?'/money/getWeeklyLeaderboardData':'/api/leaderboard'}`, {params:{event_id:Number(dynamic[1]),portal:15},signal:controller.signal}).then(({data})=>({leaderboard:data,current_user:(data || []).find(row=>normalizeMsisdn(row.msisdn)===normalizeMsisdn(playerData?.msisdn)) || null}));
    const request = dynamic ? dynamicRequest() : isLeaderboardContainer
      ? fetchCombinedLeaderboard(activeLeaderboardName, token, controller.signal)
      : fetchLeaderboardByLeaderboarName(activeLeaderboardName, controller.signal).then((leaderboard) => ({ leaderboard, current_user: null }));

    request
      .then((res) => {
        if (controller.signal.aborted) return;
        let totalData = res?.leaderboard || [];
        // Winner eligibility is enforced centrally by the backend.
        // Live scoreboards additionally omit empty attempts.
        if (isLeaderboardContainer) {
          totalData = totalData.filter(
            (item) => !(Number(item.score) === 0 && Number(item.time_taken) === 0)
          );
        }
        totalData = Array.from(
          totalData.reduce((uniquePlayers, item) => {
            const identity = normalizeMsisdn(item.msisdn);
            if (identity && !uniquePlayers.has(identity)) {
              uniquePlayers.set(identity, { ...item, msisdn: formatLocalMsisdn(item.msisdn) });
            }
            return uniquePlayers;
          }, new Map()).values()
        );
        setLeaderBoardData(totalData);
        setCurrentUserData(res?.current_user || {});
        setIsLoading(false);
        setIsUpdating(false);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.code === "ERR_CANCELED" || err?.name === "CanceledError") {
          return;
        }
        console.error("Failed to fetch leaderboard data:", err);
        setIsLoading(false);
        setIsUpdating(false);
        setLoadError(true);
      });
    return () => controller.abort();
  }, [activeLeaderboardName, token, playerData?.msisdn, reloadKey]);

  // Warm the other tabs during idle time. The service-level cache makes this
  // safe and prevents repeated requests while the user switches tabs.
  useEffect(() => {
    if (isLoading) return undefined;
    const tabKeys = CATEGORY_TABS[activeCategory] || [];
    const schedule = window.requestIdleCallback
      ? (callback) => window.requestIdleCallback(callback, { timeout: 800 })
      : (callback) => window.setTimeout(callback, 250);
    const cancel = window.cancelIdleCallback
      ? (id) => window.cancelIdleCallback(id)
      : (id) => window.clearTimeout(id);
    const taskId = schedule(() => {
      tabKeys
        .filter((key) => key !== activeLeaderboardName)
        .forEach((key) => {
          const isScoreTab = key.startsWith("leaderboard_");
          const request = isScoreTab
            ? fetchCombinedLeaderboard(key, token)
            : fetchLeaderboardByLeaderboarName(key);
          request.catch(() => undefined);
        });
    });
    return () => cancel(taskId);
  }, [activeCategory, activeLeaderboardName, token, isLoading]);

  const retryLoad = useCallback(() => setReloadKey((value) => value + 1), []);
  const selectCategory = useCallback((category) => {
    const nextLeaderboardName = categoryMap[category];
    if (!nextLeaderboardName) return;
    if (category === activeCategory && nextLeaderboardName === activeLeaderboardName) return;

    setActiveCategory(category);
    setLeaderBoardData([]);
    setCurrentUserData({});
    setIsLoading(true);
    setActiveLeaderboardName(nextLeaderboardName);
    router.replace(`/leaderboard?category=${encodeURIComponent(category)}`, { scroll: false });
  }, [router, activeEvents, activeCategory, activeLeaderboardName]);

  useEffect(() => {
    activityLogSubmission("LeaderboardView");
    analyticEvent("LeaderboardView", "LeaderboardView-view");
  }, []);

  const currentUserIdentity = normalizeMsisdn(
    playerData?.msisdn ?? currentUserData?.msisdn
  );
  // The current player is already shown in CurrentUserCard. Keep the ranked
  // list focused on other players so the same result is not repeated.
  // Live scoreboards show the current player in CurrentUserCard, so avoid
  // repeating them there. Previous-day winner lists are official public
  // results and must include every approved winner, including the current user.
  const visibleLeaderboardData = isLeaderboardContainer && (currentUserData?.user_rank || currentUserData?.User_Rank)
    ? leaderBoardData.filter(
        (player) => !currentUserIdentity || normalizeMsisdn(player.msisdn) !== currentUserIdentity
      )
    : leaderBoardData;

  const categoryDetails = {
    islamic: {
      title: "ইসলামিক কুইজ",
      text: activeLeaderboardName === "winner_y_daily"
        ? "এখানে আগের দিনের সেরা খেলোয়াড়দের ফলাফল দেখানো হয়।"
        : "এখানে আজকের স্কোর, সঠিক উত্তর এবং সময় অনুযায়ী র‍্যাঙ্ক দেখানো হয়।",
    },
    sports: {
      title: "স্পোর্টস কুইজ",
      text: activeLeaderboardName === "winner_weekly"
        ? "এখানে গত সপ্তাহের স্পোর্টস কুইজের বিজয়ীদের ফলাফল দেখানো হয়।"
        : activeLeaderboardName === "leaderboard_w_weekly"
        ? "সাপ্তাহিক স্কোরে এই সপ্তাহের সেরা পারফরম্যান্স দেখা যায়।"
        : activeLeaderboardName === "winner_y_weekly"
          ? "এখানে আগের দিনের স্পোর্টস কুইজের বিজয়ীদের ফলাফল দেখানো হয়।"
          : "এখানে আজকের স্পোর্টস কুইজের স্কোর ও র‍্যাঙ্ক দেখানো হয়।",
    },
    bcs: {
      title: "মাইন্ড মাস্টার্স",
      text: activeLeaderboardName === "winner_bcs"
        ? "এখানে গত সপ্তাহের মাইন্ড মাস্টার্স বিজয়ীদের ফলাফল দেখানো হয়।"
        : activeLeaderboardName === "leaderboard_w_bcs"
        ? "সাপ্তাহিক স্কোরে এই সপ্তাহের সেরা মাইন্ড মাস্টার্স খেলোয়াড়দের দেখা যায়।"
        : activeLeaderboardName === "winner_y_bcs"
          ? "এখানে আগের দিনের মাইন্ড মাস্টার্স বিজয়ীদের ফলাফল দেখানো হয়।"
          : "এখানে আজকের মাইন্ড মাস্টার্স স্কোর ও র‍্যাঙ্ক দেখানো হয়।",
    },
    tournament: {
      title: "কুইজ টুর্নামেন্ট",
      text: activeLeaderboardName === "winner_y_tournament"
        ? "এখানে আগের দিনের টুর্নামেন্ট বিজয়ীদের ফলাফল দেখানো হয়।"
        : activeLeaderboardName === "winner_tournament"
          ? "এখানে গত সপ্তাহের টুর্নামেন্ট বিজয়ীদের ফলাফল দেখানো হয়।"
          : activeLeaderboardName === "winner_t_tournament"
            ? "এখানে টুর্নামেন্টের সেরা স্কোরারদের দেখা যায়।"
            : activeLeaderboardName === "leaderboard_w_tournament"
              ? "সাপ্তাহিক স্কোরে এই সপ্তাহের টুর্নামেন্ট পারফরম্যান্স দেখা যায়।"
              : "এখানে আজকের টুর্নামেন্ট স্কোর ও র‍্যাঙ্ক দেখানো হয়।",
    },
  }[activeCategory] || {title:activeEvents.find(event=>event.key===activeCategory)?.name || 'কুইজ',description:'আজকের স্কোর ও র‍্যাঙ্ক'};

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_50%_0%,#f5effe_0%,#faf8fe_45%,#f7f4fc_100%)] flex flex-col font-[family-name:var(--font-noto-bengali),sans-serif] pb-4 relative overflow-x-hidden text-slate-900">
      {/* Top Header Section with Category Navigation Tabs */}
      <div className="relative z-40 w-full px-4 pt-3.5 pb-3 bg-white border-b border-purple-100/80 shadow-[0_4px_16px_rgba(107,70,147,0.05)]">
        <LeaderboardTabs
          catalogEvents={activeEvents}
          activeCategory={activeCategory}
          setActiveCategory={setActiveCategory}
          onCategorySelect={selectCategory}
          activeLeaderboardName={activeLeaderboardName}
          setActiveLeaderboardName={(name) => {
            if (name === activeLeaderboardName) return;
            setLeaderBoardData([]);
            setCurrentUserData({});
            setIsLoading(true);
            setActiveLeaderboardName(name);
          }}
        />
      </div>

      {/* Sticky Logged-in Current User Rank Card */}
      <CurrentUserCard
        currentUserData={currentUserData}
        isLeaderboardContainer={isLeaderboardContainer}
        getBadge={getBadge}
      />

      {isUpdating && (
        <div className="my-2 text-center text-xs font-bold text-purple-700 animate-pulse">
          লিডারবোর্ড আপডেট হচ্ছে…
        </div>
      )}

      {loadError && leaderBoardData.length > 0 && (
        <div
          className="mx-4 my-2 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between gap-2 text-xs font-bold shadow-xs max-w-2xl sm:mx-auto w-full"
          role="alert"
        >
          <span>সর্বশেষ তথ্য আনা যায়নি। আগের ফলাফল দেখানো হচ্ছে।</span>
          <button
            type="button"
            className="border-0 rounded-full px-3 py-1 bg-gradient-to-r from-amber-500 to-amber-600 text-white font-extrabold shadow-xs active:scale-95 cursor-pointer"
            onClick={retryLoad}
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {/* Unified Animated Leaderboard List */}
      <div className="relative z-1 flex-1 px-3.5 pt-2 pb-6 flex flex-col gap-2.5 max-w-2xl w-full mx-auto">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Spinner animation="border" variant="warning" />
          </div>
        ) : loadError && leaderBoardData.length === 0 ? (
          <div
            className="mx-auto my-8 max-w-sm p-6 rounded-3xl bg-white border border-purple-100 shadow-[0_10px_25px_rgba(107,70,147,0.08)] flex flex-col items-center gap-2 text-center"
            role="alert"
          >
            <strong className="text-purple-950 font-extrabold text-base">লিডারবোর্ড লোড করা যাচ্ছে না</strong>
            <span className="text-slate-600 text-xs leading-relaxed">সাময়িক একটি সমস্যা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।</span>
            <button
              type="button"
              className="mt-2 rounded-full px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-extrabold shadow-md hover:shadow-lg active:scale-95 cursor-pointer"
              onClick={retryLoad}
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : visibleLeaderboardData.length > 0 ? (
          visibleLeaderboardData.map((player, index) => (
            <UserLeaderboardRow
              key={player.msisdn || index}
              player={player}
              index={index}
              totalParticipants={leaderBoardData.length}
              currentUserMsisdn={playerData?.msisdn ?? currentUserData?.msisdn}
              isLeaderboardContainer={isLeaderboardContainer}
              getBadge={getBadge}
              getAvatarSrc={getAvatarSrc}
              handleImageError={handleImageError}
            />
          ))
        ) : (
          <div className="text-center py-12 px-4 text-purple-900/60 font-semibold text-sm bg-white/60 rounded-3xl border border-purple-100 mx-4 my-6 shadow-xs">
            {activeLeaderboardName.startsWith('winner_')
              ? 'এই সময়ের জন্য এখনো কোনো বিজয়ী প্রকাশিত হয়নি।'
              : 'আজ এখনো কেউ এই কুইজে অংশ নেয়নি। প্রথম খেলোয়াড় হোন!'}
          </div>
        )}
      </div>

      {categoryDetails && activeLeaderboardName.startsWith("leaderboard_") && (
        <div className="mx-3.5 mb-4 rounded-[18px] border border-purple-100/90 bg-white/70 px-4 py-3 text-center shadow-[inset_0_1px_2px_#ffffff,0_4px_12px_rgba(124,58,237,0.05)]">
          <p className="text-[11px] font-extrabold text-purple-900/75">{categoryDetails.title}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{categoryDetails.text}</p>
        </div>
      )}
    </div>
  );
}
