"use client";
import useEventCatalog from '@/hooks/useEventCatalog';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { convertToBengaliNumber } from '../../BannerPart3/helper';
import {
  Gamepad2,
  ChevronRight,
  Trophy,
  Crown,
  Medal,
  Rocket,
  Flame,
  Moon,
  Brain,
  Sparkles
} from 'lucide-react';



const CATEGORY_THEMES = {
  islamic: {
    icon: Moon,
    bgGradient: "from-[#f0fdf4] via-[#f7fee7]/40 to-[#ecfdf5]",
    border: "border-emerald-200/80 hover:border-emerald-300",
    clayShadow: "shadow-[0_8px_18px_-4px_rgba(16,185,129,0.18),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(16,185,129,0.08)] hover:shadow-[0_12px_24px_-4px_rgba(16,185,129,0.25),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(16,185,129,0.1)]",
    iconBox: "bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-700 shadow-[0_2px_6px_rgba(16,185,129,0.2),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(16,185,129,0.12)] border border-emerald-200/80",
    scoreText: "text-emerald-800",
    scoreMuted: "text-emerald-600/70",
    progressBg: "bg-emerald-500"
  },
  sports: {
    icon: Flame,
    bgGradient: "from-[#fff7ed] via-[#fffbeb]/40 to-[#ffedd5]",
    border: "border-orange-200/80 hover:border-orange-300",
    clayShadow: "shadow-[0_8px_18px_-4px_rgba(249,115,22,0.18),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(249,115,22,0.08)] hover:shadow-[0_12px_24px_-4px_rgba(249,115,22,0.25),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(249,115,22,0.1)]",
    iconBox: "bg-gradient-to-br from-orange-100 to-amber-100 text-orange-600 shadow-[0_2px_6px_rgba(249,115,22,0.2),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(249,115,22,0.12)] border border-orange-200/80",
    scoreText: "text-orange-800",
    scoreMuted: "text-orange-600/70",
    progressBg: "bg-orange-500"
  },
  bcs: {
    icon: Brain,
    bgGradient: "from-[#f5f3ff] via-[#faf5ff]/40 to-[#ede9fe]",
    border: "border-purple-200/80 hover:border-purple-300",
    clayShadow: "shadow-[0_8px_18px_-4px_rgba(147,51,234,0.18),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(147,51,234,0.08)] hover:shadow-[0_12px_24px_-4px_rgba(147,51,234,0.25),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(147,51,234,0.1)]",
    iconBox: "bg-gradient-to-br from-purple-100 to-violet-100 text-purple-700 shadow-[0_2px_6px_rgba(147,51,234,0.2),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.12)] border border-purple-200/80",
    scoreText: "text-purple-800",
    scoreMuted: "text-purple-600/70",
    progressBg: "bg-purple-600"
  },
  tournament: {
    icon: Trophy,
    bgGradient: "from-[#f0f9ff] via-[#f8fafc]/40 to-[#e0f2fe]",
    border: "border-sky-200/80 hover:border-sky-300",
    clayShadow: "shadow-[0_8px_18px_-4px_rgba(14,165,233,0.18),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(14,165,233,0.08)] hover:shadow-[0_12px_24px_-4px_rgba(14,165,233,0.25),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(14,165,233,0.1)]",
    iconBox: "bg-gradient-to-br from-sky-100 to-blue-100 text-sky-700 shadow-[0_2px_6px_rgba(14,165,233,0.2),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(14,165,233,0.12)] border border-sky-200/80",
    scoreText: "text-sky-800",
    scoreMuted: "text-sky-600/70",
    progressBg: "bg-sky-600"
  }
};

const EventScore = ({
  events = [],
  playerLeaderboardData = [],
  playerNewYearData = { score: 0, User_Rank: 0 },
  isLoading = false
}) => {
  const { events: catalogEvents } = useEventCatalog();
  const getRankBadgeClasses = (rankNum) => {
    const r = Number(rankNum);
    if (r === 1) {
      return "bg-gradient-to-b from-amber-50 to-amber-100 text-amber-900 border-amber-300 shadow-[0_2px_6px_rgba(245,158,11,0.18),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(245,158,11,0.12)]";
    }
    if (r === 2) {
      return "bg-gradient-to-b from-slate-100 to-slate-200 text-slate-800 border-slate-300 shadow-[0_2px_6px_rgba(100,116,139,0.15),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(100,116,139,0.12)]";
    }
    if (r === 3 || r === 4) {
      return "bg-gradient-to-b from-orange-50 to-orange-100 text-orange-950 border-orange-300 shadow-[0_2px_6px_rgba(249,115,22,0.18),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(249,115,22,0.12)]";
    }
    return "bg-gradient-to-b from-purple-50 to-purple-100 text-purple-900 border-purple-200 shadow-[0_2px_6px_rgba(147,51,234,0.15),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(147,51,234,0.1)]";
  };

  const getRankIcon = (rankNum) => {
    const r = Number(rankNum);
    if (r === 1) return <Crown className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />;
    if (r === 2) return <Medal className="w-3 h-3 text-slate-400 fill-slate-400 shrink-0" />;
    if (r === 3 || r === 4) return <Medal className="w-3 h-3 text-amber-700 fill-amber-700 shrink-0" />;
    return <Trophy className="w-3 h-3 text-purple-600 shrink-0" />;
  };

  // This endpoint is the source of truth for today's completed event plays.
  // Rating and profile data are intentionally not used as historical fallbacks.
  const resolvedEventCards = useMemo(() => {
    const baseList = catalogEvents;
    const cards = [];

    const historyIds=new Set(catalogEvents.map(event=>event.id));
    const missing=(Array.isArray(playerLeaderboardData)?playerLeaderboardData:[]).filter(row=>!historyIds.has(Number(row.event_id))).map(row=>({id:Number(row.event_id),key:`event-${row.event_id}`,name:row.event_name || `কুইজ #${row.event_id}`}));
    [...catalogEvents,...missing].forEach((def) => {
      const matchedEvent = baseList.find((e) => Number(e.id) === def.id) || def;

      const lbItem = Array.isArray(playerLeaderboardData)
        ? playerLeaderboardData.find((d) => Number(d?.event_id ?? d?.eventId) === def.id)
        : null;

      const playedToday = lbItem?.played_today ?? lbItem?.playedToday ?? false;
      if (lbItem && playedToday) {
        const score = Number(lbItem.score ?? 0);
        const rank = lbItem.User_Rank ?? lbItem.user_rank ?? lbItem.userRank ?? lbItem.rank ?? 0;
        cards.push({
          id: def.id,
          title: matchedEvent.name || matchedEvent.events,
          category: def.key,
          score,
          maxScore: Number(matchedEvent.question_set || 60),
          rank,
          theme: CATEGORY_THEMES[def.key] || CATEGORY_THEMES.islamic
        });
      }
    });

    return cards;
  }, [catalogEvents, playerLeaderboardData]);

  const totalTournamentScore = useMemo(() => {
    const directScore = Number(playerNewYearData?.score || 0);
    if (directScore > 0) return directScore;
    return resolvedEventCards.reduce((acc, c) => acc + c.score, 0);
  }, [playerNewYearData, resolvedEventCards]);

  const totalTournamentRank = playerNewYearData?.User_Rank ?? playerNewYearData?.userRank ?? 1;

  const hasPlayedAny = resolvedEventCards.length > 0 || totalTournamentScore > 0;

  return (
    <div className="px-4 py-3 font-sans">
      {/* Outer Claymorphic Container */}
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        
        {/* Header Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
              <Gamepad2 className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-purple-600" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight font-ador leading-none">
                আজকের স্কোর
              </h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
                আজকের খেলার সেরা স্কোর ও র‍্যাংক
              </p>
            </div>
          </div>

          <Link
            href="/leaderboard"
            className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-gradient-to-b from-white to-slate-100/90 hover:from-purple-50 hover:to-indigo-50 border border-slate-200/80 hover:border-purple-200 text-slate-700 hover:text-purple-900 text-[11px] sm:text-xs font-bold shadow-[0_2px_5px_rgba(0,0,0,0.04),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(0,0,0,0.03)] transition-all flex items-center gap-0.5 active:scale-95 no-underline shrink-0"
          >
            <span>লিডারবোর্ড</span>
            <ChevronRight className="w-3.5 h-3.5 text-purple-600" />
          </Link>
        </div>

        {/* Content Section */}
        {isLoading && (!playerLeaderboardData || playerLeaderboardData.length === 0) ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {[1, 2, 3, 4].map((sk) => (
              <div
                key={sk}
                className="p-3 sm:p-3.5 bg-gradient-to-br from-slate-50 to-slate-100/60 border border-slate-200/80 rounded-2xl flex flex-col justify-between gap-3 animate-pulse"
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-slate-200/80 shrink-0" />
                  <div className="h-3.5 w-16 sm:w-20 bg-slate-200/80 rounded" />
                </div>
                <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-200/60">
                  <div className="h-5 w-10 bg-slate-200/80 rounded" />
                  <div className="h-4 w-14 bg-slate-200/70 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : !hasPlayedAny ? (
          <div className="bg-gradient-to-br from-slate-50 to-slate-100/80 border border-slate-200/90 rounded-2xl p-5 flex flex-col gap-3.5 items-center text-center shadow-[inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-3.5 text-left w-full">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-100 to-indigo-100 text-purple-600 flex items-center justify-center flex-shrink-0 shadow-[0_4px_10px_rgba(147,51,234,0.15),inset_0_2px_3px_rgba(255,255,255,1),inset_0_-2px_3px_rgba(147,51,234,0.1)] border border-purple-200/60">
                <Gamepad2 className="w-5 h-5 text-purple-600" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-bold text-sm text-slate-900 font-ador">আজ কোনো কুইজ খেলা হয়নি</span>
                <span className="text-xs text-slate-500 font-medium">আজ কুইজ খেললে আপনার স্কোর এখানে দেখা যাবে।</span>
              </div>
            </div>

            <Link
              href="/"
              className="w-full py-2.5 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-[0_8px_20px_-4px_rgba(124,58,237,0.35),inset_0_2px_3px_rgba(255,255,255,0.35),inset_0_-2px_4px_rgba(0,0,0,0.2)] flex items-center justify-center gap-2 transition-all no-underline active:scale-[0.98]"
            >
              <Rocket className="w-4 h-4 text-white" />
              <span>প্রথম কুইজ খেলুন</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {resolvedEventCards.map((card) => {
              const theme = card.theme;
              const IconComponent = theme.icon || Sparkles;
              const scorePct = Math.min(100, Math.round((card.score / card.maxScore) * 100));

              return (
                <div
                  key={card.id}
                  className={`group relative p-3 sm:p-3.5 bg-gradient-to-br ${theme.bgGradient} border ${theme.border} rounded-2xl ${theme.clayShadow} transition-all duration-200 flex flex-col justify-between gap-2.5 overflow-hidden`}
                >
                  {/* Card Top: Category Icon + Title */}
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-xl ${theme.iconBox} flex items-center justify-center shrink-0`}>
                      <IconComponent className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-bold text-slate-900 text-xs sm:text-sm font-ador truncate leading-tight">
                      {card.title}
                    </span>
                  </div>

                  {/* Card Middle: Score + Compact Tactile Rank Pill */}
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-900/5 min-w-0">
                    {/* Score */}
                    <div className="flex items-baseline gap-0.5 whitespace-nowrap">
                      <span className={`text-lg sm:text-2xl font-black font-ador leading-none tracking-tight ${theme.scoreText}`}>
                        {convertToBengaliNumber(card.score)}
                      </span>
                      <span className={`text-[11px] sm:text-xs font-bold font-ador leading-none ${theme.scoreMuted}`}>
                        /{convertToBengaliNumber(card.maxScore)}
                      </span>
                    </div>

                    {/* Rank Badge */}
                    <div className={`px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-bold font-ador flex items-center gap-1 whitespace-nowrap shrink-0 ${getRankBadgeClasses(card.rank)}`}>
                      {getRankIcon(card.rank)}
                      <span>Rank {card.rank === 0 || !card.rank ? '-' : `#${convertToBengaliNumber(card.rank)}`}</span>
                    </div>
                  </div>

                  {/* Subtle Clay Progress Fill */}
                  <div className="w-full bg-white/70 rounded-full h-1.5 overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] border border-white/80">
                    <div
                      className={`h-full ${theme.progressBg} rounded-full transition-all duration-500 shadow-[0_0_6px_rgba(0,0,0,0.1)]`}
                      style={{ width: `${scorePct}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {/* Tournament Total Score Card (The Midnight Clay Highlight Card) */}
            {totalTournamentScore > 0 && (
              <div
                key="newYear"
                className="group relative p-3 sm:p-3.5 bg-gradient-to-br from-[#1e1b4b] via-[#1e1438] to-[#0f172a] border border-indigo-500/40 rounded-2xl shadow-[0_10px_24px_-4px_rgba(30,27,75,0.45),inset_0_2px_4px_rgba(255,255,255,0.22),inset_0_-2px_4px_rgba(0,0,0,0.6)] transition-all duration-200 flex flex-col justify-between gap-2.5 overflow-hidden"
              >
                {/* Highlight Top Row */}
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-gradient-to-br from-amber-400/30 to-amber-500/20 text-amber-300 flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(245,158,11,0.25),inset_0_1px_1.5px_rgba(255,255,255,0.4),inset_0_-1px_1.5px_rgba(0,0,0,0.4)] border border-amber-400/40">
                    <Crown className="w-3.5 h-3.5 fill-amber-300 text-amber-300 shrink-0" />
                  </div>
                  <span className="font-bold text-white text-xs sm:text-sm font-ador truncate tracking-tight leading-tight">
                    টুর্নামেন্ট স্কোর
                  </span>
                </div>

                {/* Highlight Middle Row */}
                <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/10 min-w-0">
                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span className="text-lg sm:text-2xl font-black font-ador leading-none tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-400 drop-shadow-[0_2px_4px_rgba(245,158,11,0.3)]">
                      {convertToBengaliNumber(totalTournamentScore)}
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold font-ador text-purple-200/80 leading-none">pts</span>
                  </div>

                  <div className={`px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-bold font-ador flex items-center gap-1 whitespace-nowrap shrink-0 ${getRankBadgeClasses(totalTournamentRank)}`}>
                    {getRankIcon(totalTournamentRank)}
                    <span>Rank {totalTournamentRank === 0 || !totalTournamentRank ? '-' : `#${convertToBengaliNumber(totalTournamentRank)}`}</span>
                  </div>
                </div>

                {/* Subtle Amber Glow Line */}
                <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)] border border-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 rounded-full shadow-[0_0_8px_rgba(245,158,11,0.6)]"
                    style={{ width: `100%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default EventScore;
