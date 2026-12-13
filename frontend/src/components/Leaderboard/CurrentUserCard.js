"use client";
import React, { useContext } from "react";
import Image from "next/image";
import AvatarImage from "../AvatarImage";
import handleImageError from "../../helper/defaultImage";
import { baseUrl, dataContext } from "../../context/DataContext";
import { getUserRatingBandColor } from "../../utils";
import { getUserAvatarSrc, getDefaultAvatarSrc } from "../../utils/avatar";

const CurrentUserCard = ({ currentUserData, isLeaderboardContainer, getBadge }) => {
  const { playerData, globalUserRating } = useContext(dataContext);

  const rank = currentUserData?.user_rank ?? currentUserData?.User_Rank;
  if (!rank || rank === "0") {
    return null;
  }

  const getAvatarSrc = (avatar_img, avatar_id) => {
    return getUserAvatarSrc(avatar_img, avatar_id, baseUrl);
  };

  const badgeLevel = isLeaderboardContainer && getBadge ? getBadge(currentUserData.score) : null;
  const profileName = playerData?.name?.trim() || currentUserData?.name?.trim() || "আপনার স্কোর";
  const profileNameColor = getUserRatingBandColor(
    { maxCurrentRating: globalUserRating || undefined, ...currentUserData },
    true
  );

  const movement = currentUserData?.rank_movement;
  const change = currentUserData?.rank_change;
  const movementLabel =
    movement === "up" ? `↑ ${Math.abs(change || 1)}` :
    movement === "down" ? `↓ ${Math.abs(change || 1)}` :
    movement === "new" ? "নতুন" :
    movement === "unchanged" ? "—" : null;

  return (
    <div className="w-full max-w-2xl mx-auto px-3.5 my-2.5">
      <div className="relative overflow-hidden flex items-center gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5 rounded-[22px] bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#8b5cf6] text-white border border-white/30 shadow-[0_10px_25px_-3px_rgba(109,40,217,0.35),inset_0_2px_4px_rgba(255,255,255,0.4),inset_0_-2px_4px_rgba(46,16,101,0.35)]">
        {/* Rank Badge */}
        <div className="flex items-center justify-center flex-shrink-0">
          <div className="flex flex-col items-center justify-center min-w-[34px] h-[38px] px-1 rounded-xl bg-white/20 border border-white/30 backdrop-blur-sm shadow-inner">
            {badgeLevel && (
              <Image
                src={`/badge/${badgeLevel}.png`}
                alt="Badge"
                width={18}
                height={18}
                className="object-contain"
              />
            )}
            <span className="text-xs font-black text-white leading-none mt-0.5">{rank}</span>
          </div>
        </div>

        {/* Avatar */}
        <div className="relative flex items-center justify-center flex-shrink-0">
          <AvatarImage
            src={getAvatarSrc(playerData?.avatar_img, currentUserData?.avatar_id)}
            fallbackSrc={getDefaultAvatarSrc(currentUserData?.avatar_id)}
            alt="User Avatar"
            width={44}
            height={44}
            sizes="44px"
            quality={80}
            className="w-11 h-11 rounded-full object-cover border-2 border-white/60 shadow-md"
            onError={handleImageError}
          />
        </div>

        {/* User Info & Score */}
        <div className="flex-1 flex justify-between items-center min-w-0">
          <div className="flex flex-col gap-0.5 min-w-0 pr-2">
            <span
              className="text-sm sm:text-base font-extrabold truncate drop-shadow-sm text-white"
              style={{ color: profileNameColor || "#ffffff" }}
            >
              {profileName}
            </span>
            {currentUserData?.points_to_top_10 > 0 && (
              <span className="text-[10px] font-bold text-amber-200 drop-shadow-xs">
                টপ ১০: আরও {currentUserData.points_to_top_10} পয়েন্ট
              </span>
            )}
          </div>

          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <div className="inline-flex items-baseline gap-1 px-2.5 py-1 rounded-xl bg-amber-400/25 border border-amber-300/50 text-amber-200 font-extrabold shadow-inner">
              <span className="text-xs sm:text-sm font-black text-amber-100 leading-none">
                {currentUserData?.score ?? "-"}
              </span>
              <span className="text-[10px] text-amber-200/90 font-bold leading-none">pts</span>
            </div>

            <div className="inline-flex items-center gap-1.5">
              {currentUserData?.time_taken != null && (
                <div className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-white/15 border border-white/25 text-white">
                  <span>⏱️</span>
                  <span>{currentUserData.time_taken}s</span>
                </div>
              )}
              {movementLabel && (
                <span
                  className={`inline-flex items-center justify-center text-[10px] font-black px-1.5 py-0.5 rounded-full border ${
                    movement === "up"
                      ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"
                      : movement === "down"
                      ? "bg-rose-500/25 text-rose-200 border-rose-400/40"
                      : movement === "new"
                      ? "bg-sky-500/25 text-sky-200 border-sky-400/40"
                      : "bg-white/15 text-slate-200 border-white/20"
                  }`}
                >
                  {movementLabel}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CurrentUserCard;
