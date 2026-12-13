import Link from 'next/link';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { convertToBengaliNumber } from '../../BannerPart3/helper';
import { answerLabel, normalizeAnswerKey, reviewCounts, reviewOptions } from './reviewUtils';

const formatDate = (value) => {
  const raw = String(value ?? '');
  const date = new Date(raw.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}+06:00`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('bn-BD', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  }).format(date);
};

export default function QuizAnswerReviewPage({ data }) {
  const summary = data?.summary;
  const questions = data?.questions ?? [];
  const counts = reviewCounts(questions);

  if (!summary || !data?.reviewAvailable) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-6">
        <div className="mx-auto max-w-2xl space-y-4">
          <Link href="/profile/playing-history" className="inline-flex items-center gap-2 text-sm font-bold text-purple-700"><ArrowLeft className="h-4 w-4" />প্লে হিস্ট্রিতে ফিরুন</Link>
          <section className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h1 className="font-ador text-xl font-black text-slate-900">রিভিউ পাওয়া যায়নি</h1>
            <p className="mt-2 text-sm text-slate-500">এই পুরোনো কুইজের প্রশ্নভিত্তিক উত্তর সংরক্ষিত নেই।</p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <Link href="/profile/playing-history" className="inline-flex items-center gap-2 text-sm font-bold text-purple-700"><ArrowLeft className="h-4 w-4" />প্লে হিস্ট্রিতে ফিরুন</Link>
        <section className="rounded-3xl border border-violet-100 bg-gradient-to-br from-white via-violet-50/50 to-purple-50 p-5 shadow-[0_18px_40px_-18px_rgba(76,29,149,0.25)]">
          <div className="flex items-start justify-between gap-3">
            <div><h1 className="font-ador text-xl font-black text-slate-900">{summary.eventName || 'কুইজ রিভিউ'}</h1><p className="mt-1 text-xs text-slate-500">{formatDate(summary.createdAt || summary.date)}</p></div>
            <div className="rounded-2xl bg-purple-100 px-3 py-2 text-right"><div className="font-ador text-lg font-black text-purple-700">{convertToBengaliNumber(summary.score)} / {convertToBengaliNumber(summary.questionCount)}</div><div className="text-[10px] font-bold text-purple-500">স্কোর</div></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-center text-sm font-bold"><div className="rounded-2xl bg-emerald-50 p-3 text-emerald-700">সঠিক উত্তর<br /><span className="font-ador text-2xl">{convertToBengaliNumber(counts.correct)}</span></div><div className="rounded-2xl bg-rose-50 p-3 text-rose-700">ভুল উত্তর<br /><span className="font-ador text-2xl">{convertToBengaliNumber(counts.wrong)}</span></div></div>
        </section>
        <section className="space-y-3">
          {questions.map((item) => {
            const options = item.options || {};
            const optionItems = reviewOptions(options);
            const selectedKey = normalizeAnswerKey(item.selectedAnswer, options);
            const correctKey = normalizeAnswerKey(item.correctAnswer, options);
            return <article key={`${item.questionId}-${item.questionOrder}`} className={`rounded-3xl border bg-white p-4 shadow-sm ${item.isCorrect ? 'border-emerald-200' : 'border-rose-200'}`}>
              <div className="flex items-start gap-3"><div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${item.isCorrect ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{item.isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}</div><div className="min-w-0"><p className="text-xs font-bold text-purple-600">প্রশ্ন {convertToBengaliNumber(item.questionOrder)}</p><h2 className="mt-1 font-ador text-base font-black leading-relaxed text-slate-900">{item.questionText}</h2></div></div>
              <div className="mt-4 space-y-2 text-sm">
                {optionItems.map((option) => {
                  const isSelected = option.key === selectedKey;
                  const isCorrect = option.key === correctKey;
                  const optionTone = isCorrect ? 'bg-emerald-50 text-emerald-800' : isSelected ? 'bg-rose-50 text-rose-800' : 'bg-slate-50 text-slate-700';
                  return <div key={option.key} className={`flex items-start gap-3 rounded-2xl p-3 ${optionTone}`}><span className="font-black">{option.label}.</span><span className={isCorrect || isSelected ? 'font-semibold' : ''}>{option.text}</span>{isCorrect && <span className="ml-auto shrink-0 text-xs font-bold">সঠিক</span>}{isSelected && !isCorrect && <span className="ml-auto shrink-0 text-xs font-bold">আপনার উত্তর</span>}</div>;
                })}
                <p className="pt-1 text-xs text-slate-500"><span className="font-bold">আপনার উত্তর: </span>{answerLabel(item.selectedAnswer, options)}{!item.isCorrect && <><span className="mx-2">·</span><span className="font-bold">সঠিক উত্তর: </span>{answerLabel(item.correctAnswer, options)}</>}</p>
              </div>
            </article>;
          })}
        </section>
      </div>
    </main>
  );
}
