"use client";
import useEventCatalog from '@/hooks/useEventCatalog';
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, History, Trophy, XCircle } from 'lucide-react';
import { convertToBengaliNumber } from '../../BannerPart3/helper';
const formatHistoryDateTime = (value) => { const raw = String(value ?? ""); const isDateOnly = raw.length === 10 && raw[4] === "-" && raw[7] === "-"; const hasOffset = raw.endsWith("Z") || /[+-][0-9]{2}:?[0-9]{2}$/.test(raw); const date = new Date(isDateOnly ? raw + "T00:00:00+06:00" : hasOffset ? raw : raw + "+06:00"); if (Number.isNaN(date.getTime())) return ""; return new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date); };
const scorePercent = (row) => { const score = Number(row.score ?? 0); const total = Number(row.question_count ?? 0); return total > 0 ? Math.min(100, Math.round((score / total) * 100)) : 0; };
const getQuizTitle = (row) => Number(row.event_id ?? row.eventId) === 34 ? "ইসলামিক কুইজ চ্যালেঞ্জ" : row.event_name || "কুইজ";

export default function PlayingHistoryPage({ initialData }) {
  const {byId}=useEventCatalog();
  const rows = initialData?.history ?? [];
  const pagination = initialData?.pagination ?? {};
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <Link href="/profile" className="inline-flex items-center gap-2 text-sm font-bold text-purple-700"><ArrowLeft className="h-4 w-4" />প্রোফাইলে ফিরুন</Link>
        <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-slate-50/70 to-violet-50/40 p-4 shadow-[0_18px_40px_-18px_rgba(76,29,149,0.25),inset_0_2px_4px_rgba(255,255,255,1)] sm:p-5">
          <div className="mb-4 flex items-center gap-3"><History className="h-6 w-6 text-purple-600" /><div><h1 className="font-ador text-xl font-black text-slate-900">কুইজ প্লে হিস্ট্রি</h1><p className="text-xs text-slate-500">আপনার সম্পূর্ণ কুইজ হিস্ট্রি</p></div></div>
          <div className="space-y-3">
            {rows.map((row) => { const percentage = scorePercent(row); const valid = row.is_valid !== false; return <article key={row.id} className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/80 to-slate-100/50 p-4 shadow-[0_7px_18px_-7px_rgba(15,23,42,0.14),inset_0_1px_3px_rgba(255,255,255,1)] transition hover:border-purple-300/80 hover:shadow-[0_10px_24px_-8px_rgba(124,58,237,0.2)]"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-ador text-base font-black text-slate-900 sm:text-lg">{byId[Number(row.event_id ?? row.eventId)]?.name || getQuizTitle(row)}</h2><div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-purple-500" />{formatHistoryDateTime(row.created_at || row.date)}</span><span className="text-slate-300">•</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5 text-indigo-500" />{convertToBengaliNumber(row.time_taken ?? 0)} সেকেন্ড</span></div></div><div className="shrink-0 rounded-xl bg-purple-100/80 px-2.5 py-1.5 text-right"><div className="font-ador text-lg font-black leading-none text-purple-700">{convertToBengaliNumber(row.score)} / {convertToBengaliNumber(row.question_count)}</div><div className="mt-1 text-[10px] font-bold text-purple-500">{convertToBengaliNumber(percentage)}% স্কোর</div></div></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200/80"><div className="h-full rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-violet-500 transition-all" style={{ width: `${percentage}%` }} /></div><div className="mt-3 flex items-center justify-between gap-2 text-[10px] font-bold"><span className={valid ? "inline-flex items-center gap-1 text-emerald-700" : "inline-flex items-center gap-1 text-rose-700"}>{valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}{valid ? "সঠিকভাবে সম্পন্ন" : "যাচাই প্রয়োজন"}</span><div className="flex items-center gap-2">{percentage >= 80 && <span className="hidden items-center gap-1 text-amber-600 sm:inline-flex"><Trophy className="h-3.5 w-3.5" />দারুণ স্কোর</span>}{/* Answer review temporarily hidden. */}</div></div></article>; })}
            {!rows.length && <p className="py-8 text-center text-sm text-slate-500">এখনো কোনো কুইজ হিস্ট্রি নেই।</p>}
          </div>
          <div className="mt-5 flex items-center justify-between text-sm"><span className="text-slate-500">মোট {convertToBengaliNumber(pagination.total ?? 0)}টি কুইজ</span><div className="flex gap-2">{pagination.page > 1 && <Link className="rounded-full border px-3 py-1.5 font-bold" href={`/profile/playing-history?page=${pagination.page - 1}`}>আগের</Link>}{pagination.has_next && <Link className="rounded-full bg-purple-600 px-3 py-1.5 font-bold text-white" href={`/profile/playing-history?page=${pagination.page + 1}`}>পরের</Link>}</div></div>
        </section>
      </div>
    </main>
  );
}
