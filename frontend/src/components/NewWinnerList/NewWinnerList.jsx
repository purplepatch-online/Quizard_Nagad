"use client";
import React, { useContext, useEffect, useState } from "react";
import { dataContext } from "../../context/DataContext.js";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";
import MultiModalQuiz from "../MultiModalQuiz/MultiModalQuiz";
import MULTIMODAL_POSTER_SVG from "./cards/multimodalPoster";
import { LuClock3, LuLayers } from "react-icons/lu";
import { GrCircleQuestion } from "react-icons/gr";
import { AiOutlineInfoCircle } from "react-icons/ai";
import { FaBolt, FaGamepad, FaArrowLeft, FaPlay } from "react-icons/fa6";

export default function NewWinnerList() {
  const { setShowTournamentInfoModal, setActiveInfoService } = useContext(dataContext);
  const [isPlayingGame, setIsPlayingGame] = useState(false);

  useEffect(() => {
    activityLogSubmission("winnerlist");
    analyticEvent("winnerlist", "winnerlist-view");
  }, []);

  const handleStartGame = () => {
    setIsPlayingGame(true);
    activityLogSubmission("multimodal_game_start");
    analyticEvent("game", "multimodal-start");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleExitGame = () => {
    setIsPlayingGame(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="w-full pb-24 bg-slate-50 min-h-screen font-sans">
      {/* ── VIEW 1: DEDICATED GAMING PORTAL (Active when 'খেলুন' is clicked) ── */}
      {isPlayingGame ? (
        <div className="w-full flex flex-col gap-3 animate-in fade-in slide-in-from-right-4 duration-300">
          {/* Gaming Portal Top Navigation Bar */}
          <div className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-30 shadow-sm flex items-center justify-between">
            <button
              type="button"
              onClick={handleExitGame}
              className="flex items-center gap-2 text-xs font-extrabold text-purple-900 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-xl border border-purple-200 transition-colors cursor-pointer"
            >
              <FaArrowLeft className="text-xs" />
              <span>উইনার পেজে ফিরুন</span>
            </button>

            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h2 className="text-sm font-extrabold text-slate-800 font-ador">
                মাল্টিমোডাল গেমিং পোর্টাল
              </h2>
            </div>

            <span className="text-[11px] font-bold text-purple-700 bg-purple-100/70 px-2.5 py-1 rounded-lg">
              লাইভ মোড
            </span>
          </div>

          {/* Interactive MultiModal & Fill-in-the-Blanks Quiz Content */}
          <div className="w-full px-2 pt-1">
            <MultiModalQuiz />
          </div>
        </div>
      ) : (
        /* ── VIEW 2: WINNER PAGE (Poster Card with Bluish 'খেলুন' Button) ── */
        <div className="px-4 pt-4 pb-2 flex flex-col gap-4 animate-in fade-in duration-200">
          {/* Top Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-lg shadow-inner">
                <FaGamepad />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 font-ador leading-tight">
                  মাল্টিমোডাল গেম জোন
                </h2>
                <p className="text-[11.5px] text-slate-500 font-medium">
                  ইন্টারেক্টিভ মাল্টি-মোডাল ও ড্র্যাগ-ড্রপ কুইজ
                </p>
              </div>
            </div>

            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 flex items-center gap-1">
              <FaBolt className="text-[10px] text-amber-500" /> ফিচার্ড গেম
            </span>
          </div>

          {/* ── MULTIMODAL GAME POSTER CARD ── */}
          <div
            onClick={handleStartGame}
            className="group w-full bg-white border border-slate-200/90 rounded-3xl p-3.5 sm:p-4 shadow-sm hover:shadow-md hover:border-purple-300 transition-all duration-300 cursor-pointer overflow-hidden"
          >
            {/* Poster Banner Image */}
            <div className="relative w-full aspect-[272/138] rounded-2xl overflow-hidden bg-amber-400">
              <img
                src={MULTIMODAL_POSTER_SVG}
                alt="Multimodal Solutions Poster"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              />
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white text-[10.5px] font-extrabold flex items-center gap-1">
                <LuLayers className="text-[11px] text-amber-300" />
                <span>মাল্টিমোডাল</span>
              </div>
            </div>

            {/* Quiz Card Info & Action Buttons */}
            <div className="pt-3.5 pb-1 px-1">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-ador mb-2 leading-snug group-hover:text-purple-800 transition-colors">
                মাল্টি-মোডাল কুইজ ও শূন্যস্থান ড্র্যাগ-ড্রপ চ্যালেঞ্জ
              </h3>

              <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-3.5">
                  <div className="flex items-center gap-1 font-semibold text-slate-600">
                    <LuClock3 className="text-amber-500 text-sm" />
                    <span>আনলিমিটেড সময়</span>
                  </div>
                  <div className="flex items-center gap-1 font-semibold text-slate-600">
                    <GrCircleQuestion className="text-amber-500 text-sm" />
                    <span>৪টি মোড ও প্যাসেজ</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowTournamentInfoModal(true);
                      setActiveInfoService("winner_daily");
                    }}
                    className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <AiOutlineInfoCircle className="text-purple-600 text-sm" />
                    <span>ইনফো</span>
                  </button>

                  {/* Bluish 'খেলুন' Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartGame();
                    }}
                    className="px-4 py-1.5 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white text-xs font-extrabold shadow-md shadow-blue-200/60 hover:from-blue-700 hover:via-indigo-700 hover:to-purple-700 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <FaPlay className="text-[10px]" />
                    <span>খেলুন →</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
