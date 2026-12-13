"use client";
import React, { useState } from "react";
import {
  Gamepad2,
  X,
  Sparkles
} from "lucide-react";

export default function PersonalizationNudges({ playerData }) {
  const [dismissedNudges, setDismissedNudges] = useState({});

  const currentRank = playerData?.user_position || playerData?.rank || 0;
  const currentScore = playerData?.point || playerData?.score || 0;
  const showCrossGameNudge = Boolean(playerData?.is_new_user_promo || playerData?.isNewUserPromo);

  const dismissNudge = (id) => {
    setDismissedNudges((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <div className="px-4 py-2 font-sans flex flex-col gap-3">
      {/* Rank Velocity & Distance-To-Prize Spotlight Card */}
      {currentRank > 0 && !dismissedNudges["rank_velocity"] && (
        <div className="bg-gradient-to-br from-slate-900 via-purple-950 to-indigo-950 text-white rounded-3xl p-4 sm:p-5 shadow-[0_12px_24px_-4px_rgba(30,27,75,0.45),inset_0_2px_4px_rgba(255,255,255,0.22),inset_0_-2px_4px_rgba(0,0,0,0.5)] border border-purple-800/40 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center shadow-[0_2px_6px_rgba(147,51,234,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.25)] shrink-0">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <h4 className="font-bold text-xs sm:text-sm text-white font-ador">
                  র‍্যাঙ্ক পজিশন ট্র্যাকার
                </h4>
                <p className="text-[10px] text-purple-300 font-medium">
                  লাইভ টুর্নামেন্ট অবস্থান
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-white/10">
            {/* Current Position */}
            <div className="flex flex-col bg-white/5 p-2.5 rounded-2xl border border-white/5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]">
              <span className="text-[10.5px] text-purple-200">বর্তমান অবস্থান:</span>
              <span className="text-sm font-black text-amber-300 font-ador">
                {currentRank}তম স্থান ({currentScore} পয়েন্ট)
              </span>
            </div>

            {/* Distance-to-Prize Gap */}
            <div className="flex flex-col bg-purple-500/10 p-2.5 rounded-2xl border border-purple-400/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]">
              <span className="text-[10.5px] text-purple-200">টপ প্রাইজ জোন:</span>
              <span className="text-sm font-black text-white font-ador">
                সক্রিয় প্রতিযোগী
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Cross-Game Ecosystem Discovery Nudge */}
      {showCrossGameNudge && !dismissedNudges["cross_game"] && (
        <div className="p-3.5 bg-gradient-to-br from-[#f0f9ff] to-[#e0f2fe] border border-blue-200/80 rounded-3xl flex items-start justify-between gap-2.5 relative shadow-[0_8px_18px_-4px_rgba(14,165,233,0.15),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(14,165,233,0.06)]">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-100 to-sky-100 border border-blue-200/80 text-blue-700 flex items-center justify-center shrink-0 mt-0.5 shadow-[0_2px_5px_rgba(14,165,233,0.15),inset_0_1px_1.5px_rgba(255,255,255,1)]">
              <Gamepad2 className="w-4 h-4 text-blue-700" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h5 className="font-bold text-xs sm:text-sm text-blue-950 font-ador leading-tight">
                টুর্নামেন্ট স্পেশালিস্ট! আজ ২x বোনাস XP লুফে নিন
              </h5>
              <p className="text-[11px] text-blue-800 leading-relaxed font-medium">
                আজ <strong className="text-blue-950">বিসিএস মাইন্ড মাস্টার্স</strong> এবং <strong className="text-blue-950">স্পোর্টস কুইজ</strong> খেললেই পাবেন দ্বিগুণ (+২x) এক্সপি বোনাস।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dismissNudge("cross_game")}
            className="text-slate-400 hover:text-slate-600 p-1 shrink-0 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
