"use client";
import React, { useContext } from 'react';
import { History, Play } from 'lucide-react';
import Link from 'next/link';
import { dataContext } from '../../../context/DataContext.js';
const formatHistoryDateTime = (value) => { const raw = String(value ?? ""); const isDateOnly = raw.length === 10 && raw[4] === "-" && raw[7] === "-"; const hasOffset = raw.endsWith("Z") || /[+-][0-9]{2}:?[0-9]{2}$/.test(raw); const date = new Date(isDateOnly ? raw + "T00:00:00+06:00" : hasOffset ? raw : raw + "+06:00"); if (Number.isNaN(date.getTime())) return ""; return new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date); };
import { convertToBengaliNumber } from '../helper';

const PlayingHistory = ({ initialPlayingHistory }) => {
  const { events, playerData, quizClickHandlerInLogin } = useContext(dataContext);
  if (!playerData?.id) return null;
  const apiHistory = Array.isArray(initialPlayingHistory?.history) ? initialPlayingHistory.history : null;
  const playingHistory = apiHistory ?? playerData?.leaderboard;

  // Filter eligible history items first
  const eligibleHistory = (playingHistory ?? []).filter(history => 
    history.round_number !== 0 && 
    (!events?.length || events.some(event => event.id === history.event_id))
  );

  if (!eligibleHistory?.length) return null;

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center text-base shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
            <History className="w-4 h-4 text-purple-600" />
          </div>
          <div>
            
            <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
              সম্প্রতি খেলেছেন
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
              আপনার পূর্ববর্তী কুইজ হিস্ট্রি
            </p>
          </div>
        </div>

        {/* History Cards List */}
        <div className="flex flex-col gap-2.5">
          {eligibleHistory.map((history, index) => {
            const matchingEvent = events?.find(event => event.id === history.event_id);
            const maxScore = Number(history.question_count || matchingEvent?.question_set || 60);
            const scorePercentage = Math.min(100, Math.round((history.score / maxScore) * 100));
            
            return (
              <div
                key={index}
                className="bg-gradient-to-br from-white via-slate-50/70 to-slate-100/50 hover:to-purple-50/30 border border-slate-200/80 hover:border-purple-300/80 rounded-2xl p-3.5 sm:p-4 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.05),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] transition-all flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 font-ador truncate leading-tight">
                      {Number(history.event_id ?? history.eventId) === 34
                        ? "ইসলামিক কুইজ চ্যালেঞ্জ"
                        : history.event_name || matchingEvent?.events || matchingEvent?.name || "কুইজ"}
                    </h4>
                    <div className="flex items-baseline gap-1 text-[11px] text-slate-500 font-ador">
                      <span>স্কোর:</span>
                      <span className="font-extrabold text-purple-700">{convertToBengaliNumber(Math.round(history.score))}</span>
                      <span>/</span>
                      <span>{convertToBengaliNumber(maxScore)}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-ador">{formatHistoryDateTime(history.created_at || history.date)}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => quizClickHandlerInLogin(history.event_id, playerData)}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white text-xs font-bold rounded-full transition-all shadow-[0_4px_10px_rgba(147,51,234,0.3),inset_0_1.5px_2px_rgba(255,255,255,0.35)] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>আবার খেলুন</span>
                    <Play className="w-3 h-3 fill-white" />
                  </button>
                </div>

                {/* Progress section */}
                <div className="flex items-center gap-2 pt-1 border-t border-slate-900/5">
                  <div className="flex-1 bg-slate-200/70 rounded-full h-1.5 overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] border border-white/80">
                    <div
                      className="h-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-500 rounded-full transition-all duration-500"
                      style={{ width: `${scorePercentage}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] font-bold text-slate-500 font-ador shrink-0">
                    {convertToBengaliNumber(scorePercentage)}% স্কোর
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <Link href="/profile/playing-history" className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[22px] border border-white/30 bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 text-sm font-black text-white shadow-[0_10px_18px_-5px_rgba(124,58,237,0.45),inset_0_2px_3px_rgba(255,255,255,0.35),inset_0_-3px_4px_rgba(67,30,126,0.35)] transition-all hover:from-violet-400 hover:via-purple-500 hover:to-indigo-500 hover:shadow-[0_12px_22px_-5px_rgba(124,58,237,0.5),inset_0_2px_3px_rgba(255,255,255,0.4),inset_0_-3px_4px_rgba(67,30,126,0.35)] active:scale-[0.98]">সব দেখুন →</Link>
      </div>
    </div>
  );
};

export default PlayingHistory;
