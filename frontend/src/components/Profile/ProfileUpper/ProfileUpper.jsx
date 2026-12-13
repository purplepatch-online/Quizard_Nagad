"use client";
import React, { useContext, useEffect, useState } from 'react';
import AvatarImage from '../../AvatarImage';
import { FaEdit } from 'react-icons/fa';
import handleImageError from '../../../helper/defaultImage';
import { baseUrl, dataContext } from '../../../context/DataContext.js';
import { convertToBengaliNumber } from '../../BannerPart3/helper';
import { fetchXpSummary } from '../../../services/fetchXpSummary';
import { getAvatarImageUrl } from '../../../utils/avatar';

import avatar1 from '../../../assets/avatar/avatar1.png';
import avatar2 from '../../../assets/avatar/avatar2.png';
import avatar3 from '../../../assets/avatar/avatar3.png';
import avatar4 from '../../../assets/avatar/avatar4.png';
import avatar5 from '../../../assets/avatar/avatar5.png';
import avatar6 from '../../../assets/avatar/avatar6.png';
import avatar7 from '../../../assets/avatar/avatar7.png';
import avatar8 from '../../../assets/avatar/avatar8.png';
import avatar9 from '../../../assets/avatar/avatar9.png';
import avatar10 from '../../../assets/avatar/avatar10.png';

const avatarMap = {
  1: avatar1,
  2: avatar2,
  3: avatar3,
  4: avatar4,
  5: avatar5,
  6: avatar6,
  7: avatar7,
  8: avatar8,
  9: avatar9,
  10: avatar10,
};

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object' && image.src) return image.src;
  return image;
};

import { getPerformanceBand } from '../RatingTrajectory/ratingAlgorithm';
import { getUserRatingBandColor, toBengaliNumber } from '../../../utils';
import { Sparkles, Target, Zap, Crown, Flame } from 'lucide-react';

const resolveRatingSummary = (ratingsProp, extra, player) => {
  let currentRating = 0;
  let maxHighest = 0;

  // Rating Strategy: The user's active rating is strictly their LATEST rating
  if (ratingsProp?.latestRating !== undefined && typeof ratingsProp.latestRating === 'number' && ratingsProp.latestRating > 0) {
    currentRating = ratingsProp.latestRating;
    maxHighest = ratingsProp.maxHighestRating || currentRating;
  } else if (extra?.latestRating !== undefined && typeof extra.latestRating === 'number' && extra.latestRating > 0) {
    currentRating = extra.latestRating;
    maxHighest = extra.PeakRating || currentRating;
  } else if (player?.user_rating !== undefined && typeof player.user_rating === 'number' && player.user_rating > 0) {
    currentRating = player.user_rating;
    maxHighest = player.hightest || currentRating;
  } else if (player?.rating !== undefined && typeof player.rating === 'number' && player.rating > 0) {
    currentRating = player.rating;
    maxHighest = player.hightest || currentRating;
  } else if (ratingsProp?.maxCurrentRating !== undefined && typeof ratingsProp.maxCurrentRating === 'number' && ratingsProp.maxCurrentRating > 0) {
    currentRating = ratingsProp.maxCurrentRating;
    maxHighest = ratingsProp.maxHighestRating || currentRating;
  } else if (extra?.AverageQuizScore) {
    currentRating = Math.round(extra.AverageQuizScore);
    maxHighest = extra.PeakRating ? Math.round(extra.PeakRating) : currentRating;
  } else if (player?.point) {
    currentRating = Math.min(60, player.point);
    maxHighest = currentRating;
  }

  const peak = Math.max(
    maxHighest,
    ratingsProp?.maxHighestRating || 0,
    player?.hightest || 0,
    currentRating
  );

  return {
    maxCurrentRating: currentRating,
    maxHighestRating: peak,
    band: getPerformanceBand(currentRating)
  };
};

const ProfileUpper = ({ playerData, extraData: propExtraData, allRatings, todayScore = 0, setShowProfileEditModal }) => {
  const { extraData: contextExtraData, token, globalUserRating, setGlobalUserRating } = useContext(dataContext);
  const extraData = propExtraData || contextExtraData;
  const [xpData, setXpData] = useState(null);

  const [ratingSummary, setRatingSummary] = useState(() => {
    return resolveRatingSummary(allRatings, extraData, playerData);
  });

  useEffect(() => {
    const updated = resolveRatingSummary(allRatings, extraData, playerData);
    setRatingSummary(updated);
    setGlobalUserRating(updated.maxCurrentRating);
  }, [allRatings, extraData, playerData]);

  useEffect(() => {
    if (!playerData?.msisdn || !token) return;
    fetchXpSummary(token)
      .then(data => setXpData(data))
      .catch(() => setXpData({ totalXp: 0, currentStreak: 0 }));

  }, [playerData?.msisdn, token]);

  return (
    <div className="relative overflow-hidden rounded-b-3xl border-b border-violet-400/30 bg-gradient-to-br from-[#180845] via-[#2a0b63] to-[#120338] px-[18px] py-6 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]">
      {/* Background Glow Orb */}
      <div className="pointer-events-none absolute -top-[60px] left-1/2 h-[200px] w-[280px] -translate-x-1/2 rounded-full bg-violet-400/20 blur-3xl"></div>
      {/* Profile Header */}
      <div className="relative z-10 mb-[22px] flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="relative h-[66px] w-[66px] shrink-0">
            <AvatarImage
              src={playerData?.avatar_img
                ? getAvatarImageUrl(playerData?.avatar_img, baseUrl)
                : getImgSrc(avatarMap[playerData?.avatar_id || 1])} 
              fallbackSrc={getImgSrc(avatarMap[playerData?.avatar_id || 1] || avatarMap[1])}
              alt="profile" 
              fill
              sizes="66px"
              quality={85}
              className="z-[1] h-full w-full rounded-full border-[2.5px] border-[#ffd700] object-cover object-center shadow-[0_0_16px_rgba(255,215,0,0.45)]"
              onError={handleImageError}
            />
            <div className="pointer-events-none absolute -inset-[3px] z-0 rounded-full bg-gradient-to-br from-[#ffd700] via-purple-400 to-pink-500 opacity-60 blur-[4px]" />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <h2
                className="truncate text-[1.3rem] font-extrabold tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
                style={{
                  color: getUserRatingBandColor(
                    { maxCurrentRating: globalUserRating || ratingSummary?.maxCurrentRating },
                    true
                  )
                }}
              >
                {playerData?.name ? playerData?.name : `0${playerData?.msisdn}`}
              </h2>
              <button
                type="button"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 border border-white/20 text-white/90 hover:text-white flex items-center justify-center transition-all shadow-[0_2px_6px_rgba(0,0,0,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.3)] cursor-pointer shrink-0"
                onClick={() => setShowProfileEditModal(true)}
                aria-label="Edit Profile"
                title="প্রোফাইল এডিট করুন"
              >
                <FaEdit className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Polished Rating & Band Stats with Individual Borders for Logged-In User */}
            {(playerData?.msisdn || playerData?.id || token) && ratingSummary && (
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                {/* Metric 1: Current Rating Pill */}
                <div
                  className="flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-black shadow-[0_2px_6px_rgba(0,0,0,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.3),inset_0_-1px_1.5px_rgba(0,0,0,0.3)]"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.12)',
                    borderColor: ratingSummary.band.border,
                    color: ratingSummary.band.darkTextColor
                  }}
                >
                  <Zap
                    className="w-3 h-3 shrink-0"
                    style={{ color: ratingSummary.band.darkTextColor, fill: ratingSummary.band.darkTextColor }}
                  />
                  <span>{ratingSummary.maxCurrentRating} Rating</span>
                </div>

                {/* Metric 2: Band Badge Pill */}
                <div
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide uppercase shadow-[0_2px_6px_rgba(0,0,0,0.25),inset_0_1px_1.5px_rgba(255,255,255,0.35),inset_0_-1px_1.5px_rgba(0,0,0,0.3)] flex items-center"
                  style={{
                    backgroundColor: ratingSummary.band.badgeBg,
                    color: ratingSummary.band.badgeText,
                    border: `1px solid ${ratingSummary.band.border}`
                  }}
                >
                  <span>{ratingSummary.band.title}</span>
                </div>

                {/* Metric 3: Peak Rating Pill */}
                <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-white/15 to-white/5 border border-amber-300/40 text-amber-200 text-[11px] font-bold shadow-[0_2px_6px_rgba(0,0,0,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.3),inset_0_-1px_1.5px_rgba(0,0,0,0.3)]">
                  <Crown className="w-3 h-3 text-amber-300 fill-amber-300 shrink-0" />
                  <span>Peak: {ratingSummary.maxHighestRating}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Claymorphic Stats Card */}
      <div className="relative z-10 rounded-3xl border border-white/20 bg-slate-900/60 backdrop-blur-xl p-4 sm:p-5 shadow-[0_16px_32px_-6px_rgba(0,0,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.2),inset_0_-2px_4px_rgba(0,0,0,0.4)] flex flex-col gap-3.5 mt-2">
        {/* Metric 1: Average Quiz Score */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-rose-500/30 to-pink-600/20 border border-rose-400/40 text-rose-300 flex items-center justify-center shadow-[0_2px_6px_rgba(244,63,94,0.25),inset_0_1px_1.5px_rgba(255,255,255,0.3),inset_0_-1px_1.5px_rgba(0,0,0,0.3)] shrink-0">
                <Target className="w-3.5 h-3.5 text-rose-300" />
              </div>
              <span className="text-xs font-bold text-slate-100 tracking-tight font-ador">
                অ্যাভারেজ কুইজ স্কোর
              </span>
            </div>
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-amber-400/20 to-amber-500/10 border border-amber-400/40 text-amber-300 text-xs font-bold font-ador shadow-[0_2px_6px_rgba(245,158,11,0.15),inset_0_1px_1.5px_rgba(255,255,255,0.25)]">
              <span className="font-extrabold">{toBengaliNumber(Math.round(todayScore))}</span>
              <span className="text-amber-300/70 text-[11px]">/ ৬০</span>
            </div>
          </div>

          {/* Clay Progress Bar */}
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden relative shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)] border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.6)] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, (todayScore / 60) * 100))}%` }}
            />
          </div>
        </div>

        {/* Subtle Separator */}
        <div className="h-[1px] w-full bg-white/10" />

        {/* Metric 2: Total XP & Streaks */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-500/30 to-yellow-600/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shadow-[0_2px_6px_rgba(245,158,11,0.25),inset_0_1px_1.5px_rgba(255,255,255,0.3),inset_0_-1px_1.5px_rgba(0,0,0,0.3)] shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300/40" />
            </div>
            <span className="text-xs font-bold text-slate-100 tracking-tight font-ador">
              মোট এক্সপি
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {xpData?.currentStreak > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-rose-500/25 to-rose-600/15 border border-rose-500/40 text-rose-300 text-[11px] font-bold font-ador shadow-[0_2px_6px_rgba(244,63,94,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.25)]">
                <Flame className="w-3 h-3 text-rose-300 fill-rose-300 shrink-0" />
                <span>{toBengaliNumber(xpData.currentStreak)} দিন</span>
              </span>
            )}
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-emerald-500/25 to-emerald-600/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold font-ador shadow-[0_2px_6px_rgba(16,185,129,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.25)]">
              <span className="font-extrabold">{xpData !== null ? toBengaliNumber(xpData.totalXp ?? 0) : '০'}</span>
              <span className="text-emerald-300/80 text-[11px]">এক্সপি</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileUpper;
