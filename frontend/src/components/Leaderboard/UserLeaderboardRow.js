"use client";
import React from "react";
import AvatarImage from "../AvatarImage";
import { getDefaultAvatarSrc } from "../../utils/avatar";
import { getUserRatingBandColor, normalizeMsisdn, resolveUserBand, getUserAvatarSrc } from "../../utils";

// Helper function to return unique trophy/medal emoji based on rank and calculated tier
function getRankIcon(rank, tier) {
  if (rank === 1) return "👑";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  if (tier === "gold") return "🥇";
  if (tier === "silver") return "🥈";
  return "🥉";
}

export default function UserLeaderboardRow({
  player,
  index,
  totalParticipants = 10,
  currentUserMsisdn,
  isLeaderboardContainer,
  getBadge,
  getAvatarSrc,
  handleImageError,
}) {
  const rank = player.user_rank || player.User_Rank || index + 1;
  const isCurrentUser = Boolean(
    player.msisdn &&
    currentUserMsisdn &&
    normalizeMsisdn(player.msisdn) === normalizeMsisdn(currentUserMsisdn)
  );

  // Calculate 1/3rd Tier Distribution:
  const totalCount = Math.max(totalParticipants, index + 1, 1);
  const goldLimit = Math.ceil(totalCount / 3);
  const silverLimit = Math.ceil((totalCount * 2) / 3);

  let tier = "bronze";
  if (rank <= goldLimit) {
    tier = "gold";
  } else if (rank <= silverLimit) {
    tier = "silver";
  } else {
    tier = "bronze";
  }

  // Name resolution
  const displayName =
    player.name && player.name.trim() !== ""
      ? player.name.trim()
      : player.username || player.msisdn || `কুইজার্ড প্লেয়ার #${rank}`;

  // Resolve player performance band
  const userBand = resolveUserBand(player);

  // Determine badge name & style (use player's rating band name)
  let badgeName = player.badge_name || userBand.title;
  let badgeIcon = getRankIcon(rank, tier);

  // Shared appearance for every leaderboard rank.
  const cardClass = "bg-white/95 backdrop-blur-sm border border-purple-100/90 shadow-[0_4px_14px_rgba(45,27,105,0.04),inset_0_2px_3px_#ffffff,inset_0_-1px_3px_rgba(124,58,237,0.03)] hover:border-purple-200 hover:shadow-[0_6px_18px_rgba(124,58,237,0.08)]";
  const rankBadgeClass = "bg-purple-100/90 text-purple-900 border border-purple-200/80 shadow-xs";
  const avatarBorderClass = "border-2 border-purple-200 shadow-xs";
  const scorePillClass = "bg-purple-100/80 border border-purple-200 text-purple-900";
  const timeBadgeClass = "bg-purple-50 text-purple-800 border border-purple-100";
  const badgeSubtitleClass = "text-purple-800 bg-purple-100/60 border border-purple-200/60";

  const trophyEmoji = getRankIcon(rank, tier);

  return (
    <div
      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-[20px] transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden ${cardClass} ${
        isCurrentUser ? "ring-2 ring-purple-500 shadow-md" : ""
      }`}
    >
      {/* Rank Indicator Badge (Vertical layout) */}
      <div className="flex items-center justify-center flex-shrink-0">
        <div
          className={`flex flex-col items-center justify-center min-w-[32px] h-[38px] px-1 rounded-xl font-extrabold ${rankBadgeClass}`}
        >
          <span className={`text-sm leading-none ${rank === 1 ? "animate-bounce" : ""}`}>
            {trophyEmoji}
          </span>
          <span className="text-[11px] font-black leading-none mt-0.5">{rank}</span>
        </div>
      </div>

      {/* Avatar */}
      <div className="relative flex items-center justify-center flex-shrink-0">
        <AvatarImage
          src={getAvatarSrc ? getAvatarSrc(player.avatar_img, player.avatar_id) : getUserAvatarSrc(player)}
          fallbackSrc={getDefaultAvatarSrc(player.avatar_id)}
          alt={displayName}
          width={42}
          height={42}
          sizes="42px"
          quality={75}
          className={`w-[42px] h-[42px] rounded-full object-cover ${avatarBorderClass}`}
          onError={handleImageError}
        />
      </div>

      {/* Player Name and Badge Title Info */}
      <div className="flex-1 flex justify-between items-center min-w-0">
        <div className="flex flex-col gap-0.5 min-w-0 pr-2">
          <span
            className="text-sm font-extrabold truncate text-slate-800"
            style={{
              color: getUserRatingBandColor(player, false),
            }}
          >
            {displayName}
          </span>
          {badgeName && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-lg w-fit ${badgeSubtitleClass}`}
            >
              <span>{badgeIcon}</span> {badgeName}
            </span>
          )}
          {player.points_to_top_10 > 0 && (
            <span className="text-[9.5px] font-bold text-purple-700">
              টপ ১০: আরও {player.points_to_top_10} পয়েন্ট
            </span>
          )}
        </div>

        {/* Score & Time & Movement */}
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <div className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-extrabold text-xs shadow-xs ${scorePillClass}`}>
            <span className="text-xs sm:text-sm font-black leading-none">{player.score} pts</span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <div className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md ${timeBadgeClass}`}>
              ⏱️ {player.time_taken != null ? `${player.time_taken}s` : `${180 - (index % 10) * 12}s`}
            </div>
            {player.rank_movement && (
              <span
                className={`inline-flex items-center justify-center text-[10px] font-black px-1.5 py-0.5 rounded-full border ${
                  player.rank_movement === "up"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 shadow-xs"
                    : player.rank_movement === "down"
                    ? "bg-rose-50 text-rose-700 border-rose-200 shadow-xs"
                    : player.rank_movement === "unchanged"
                    ? "bg-slate-50 text-slate-500 border border-slate-200"
                    : "bg-sky-50 text-sky-700 border-sky-200 shadow-xs"
                }`}
              >
                {player.rank_movement === "up"
                  ? `↑ ${Math.abs(player.rank_change || 1)}`
                  : player.rank_movement === "down"
                  ? `↓ ${Math.abs(player.rank_change || 1)}`
                  : player.rank_movement === "unchanged"
                  ? "—"
                  : player.rank_movement === "new"
                  ? "নতুন"
                  : ""}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
