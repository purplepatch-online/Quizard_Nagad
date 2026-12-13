"use client";

import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Gift, Copy, Check, Share2, Users, ArrowRight, RefreshCw, Sparkles, ChevronDown, Coins, Banknote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dataContext } from '@/context/DataContext';
import { fetchReferralSummary } from '@/services/referralService';
import { referralLink } from '@/lib/referral';

const number = value => new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }).format(Number(value) || 0);

export default function ReferralShare() {
  const { token, setShowLoginModal } = useContext(dataContext);
  const heading = useId();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [origin, setOrigin] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const timer = useRef(null);
  const linkInput = useRef(null);
  const link = referralLink(summary?.referralCode, origin || 'https://quizard.live');

  useEffect(() => {
    setOrigin(window.location.origin);
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    setError(false);
    setLoading(Boolean(token));
    setNotice('');
    setCopied(false);
    if (token) {
      fetchReferralSummary(token, controller.signal).then(data => {
        if (!controller.signal.aborted) setSummary(data);
      }).catch(() => {
        if (!controller.signal.aborted) setError(true);
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }
    return () => controller.abort();
  }, [token, retry]);

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setNotice('লিংক কপি হয়েছে। এবার বন্ধুকে পাঠান!');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { setCopied(false); setNotice(''); }, 3500);
    } catch {
      if (linkInput.current) linkInput.current.closest('details').open = true;
      linkInput.current?.focus();
      linkInput.current?.select();
      setNotice('অটো কপি করা যায়নি। নিচের লিংকটি সিলেক্ট করে কপি করুন।');
    }
  }

  async function share() {
    if (!link || sharing) return;
    if (!navigator.share) { await copyLink(); return; }
    setSharing(true);
    try {
      await navigator.share({ title: 'Quizard-এ বন্ধুর আমন্ত্রণ', text: 'নতুন অ্যাকাউন্টে রেফারেল কোড ব্যবহার করলে দুজনেই পান ৫০ XP। যোগ্য প্রথম কেনাকাটায় ৫০% ছাড় ও রেফারেল কমিশনের সুযোগ! ' + link, url: link });
    } catch (err) {
      if (err.name !== 'AbortError') setNotice('শেয়ার করা যায়নি। লিংক কপি করে পাঠাতে পারেন।');
    } finally { setSharing(false); }
  }

  return (
    <section className="w-full px-3.5 pt-3 pb-4" aria-labelledby={heading}>
      <div className="p-5 sm:p-6 rounded-[28px] bg-gradient-to-b from-white via-[#faf7ff] to-[#f4edff] border-2 border-white text-[#241052] shadow-[0_16px_36px_-6px_rgba(45,27,105,0.12),inset_0_2px_4px_#ffffff,inset_0_-3px_6px_rgba(124,58,237,0.06)] relative overflow-hidden">
        
        {/* Top Intro Section */}
        <div className="relative text-left pr-16 sm:pr-20">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100/90 border border-amber-200 text-amber-900 text-[10px] font-extrabold uppercase tracking-wider mb-2.5 shadow-xs">
            <Coins size={12} className="text-amber-700" />
            <span>একসাথে খেলায়, বাড়ুক আনন্দ</span>
          </div>

          <h2 id={heading} className="text-xl sm:text-2xl font-black font-ador leading-snug tracking-tight text-slate-900">
            বন্ধু আনুন,<br />
            <em className="not-italic text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-indigo-600">
              নগদ টাকা ও বোনাস জিতে নিন
            </em>
          </h2>
          <p className="text-xs text-purple-900/70 leading-relaxed mt-1.5 mb-4">
            বন্ধুকে আমন্ত্রণ জানান। নতুন অ্যাকাউন্টে কোড ব্যবহার হলে দুজনেই পান ৫০ XP; যোগ্য কেনাকাটায় ছাড় ও কমিশনের সুযোগ থাকে।
          </p>

          {/* Floating Gift Box Illustration */}
          <div className="absolute right-0 top-1 w-14 h-15 sm:w-16 sm:h-18 flex items-center justify-center rounded-2xl bg-gradient-to-tr from-[#7c3aed] to-[#9333ea] text-white border border-white/70 shadow-[0_10px_22px_rgba(109,40,217,0.35),inset_0_2px_4px_rgba(255,255,255,0.5),inset_0_-3px_6px_rgba(76,29,149,0.6)] animate-bounce" style={{ animationDuration: '3s' }} aria-hidden="true">
            <Gift size={28} strokeWidth={1.8} />
            <span className="absolute -top-2 -right-2 flex items-center justify-center w-6 h-6 rounded-lg bg-amber-400 text-amber-950 border border-amber-200 shadow-sm text-xs font-black">
              <Sparkles size={13} />
            </span>
          </div>
        </div>

        {/* Highlighted Benefits Grid: Emphasizing Referrer's Cash Earnings */}
        <div className="grid grid-cols-3 gap-2 my-3">
          {/* Box 1: Referrer Cash Commission (PROMINENTLY HIGHLIGHTED) */}
          <div className="flex flex-col items-center justify-center gap-1 p-2.5 sm:p-3 rounded-2xl bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] border-2 border-amber-300 shadow-[0_4px_12px_rgba(245,158,11,0.15),inset_0_1.5px_2px_#ffffff] text-center">
            <div className="w-7 h-7 rounded-xl bg-amber-400/30 text-amber-800 flex items-center justify-center text-sm shadow-xs">
              <Banknote size={15} />
            </div>
            <strong className="text-base sm:text-lg font-black text-amber-900 leading-none">৫০% ক্যাশ</strong>
            <span className="text-[10px] font-bold text-amber-800 leading-tight">আপনার নগদ কমিশন</span>
          </div>

          {/* Box 2: Mutual XP Reward */}
          <div className="flex flex-col items-center justify-center gap-1 p-2.5 sm:p-3 rounded-2xl bg-gradient-to-b from-[#faf5ff] to-[#f3e8ff] border border-purple-200 shadow-[0_4px_12px_rgba(124,58,237,0.06),inset_0_1.5px_2px_#ffffff] text-center">
            <div className="w-7 h-7 rounded-xl bg-purple-200/60 text-purple-700 flex items-center justify-center text-sm shadow-xs">
              <Users size={15} />
            </div>
            <strong className="text-base sm:text-lg font-black text-purple-900 leading-none">+৫০ XP</strong>
            <span className="text-[10px] font-bold text-purple-700 leading-tight">আপনি ও আপনার বন্ধু</span>
          </div>

          {/* Box 3: Friend's Discount */}
          <div className="flex flex-col items-center justify-center gap-1 p-2.5 sm:p-3 rounded-2xl bg-gradient-to-b from-[#f0fdf4] to-[#dcfce7] border border-emerald-200 shadow-[0_4px_12px_rgba(16,185,129,0.08),inset_0_1.5px_2px_#ffffff] text-center">
            <div className="w-7 h-7 rounded-xl bg-emerald-200/60 text-emerald-800 flex items-center justify-center text-sm shadow-xs">
              <Gift size={15} />
            </div>
            <strong className="text-base sm:text-lg font-black text-emerald-900 leading-none">৫০% ছাড়</strong>
            <span className="text-[10px] font-bold text-emerald-800 leading-tight">বন্ধুর ইভেন্ট কেনায়</span>
          </div>
        </div>

        {/* Cash Commission Banner */}
        <div className="p-2.5 rounded-xl bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-indigo-500/10 border border-amber-300/60 text-center mb-3 flex items-center justify-center gap-1.5">
          <span className="text-xs">💰</span>
          <span className="text-[11px] font-extrabold text-amber-950">
            যোগ্য সফল কেনাকাটায় মূল মূল্যের ৫০% রেফারেল কমিশন হিসাব হয়; পেমেন্টের অবস্থা হিস্টরিতে দেখুন।
          </span>
        </div>

        {!token ? (
          <div className="mt-3">
            <Button
              variant="clayPurple"
              className="w-full h-12 rounded-2xl font-ador font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(109,40,217,0.35)]"
              onClick={() => setShowLoginModal(true)}
            >
              <span>লগইন করে রেফারেল কোড নিন</span>
              <ArrowRight size={17} />
            </Button>
            <p className="text-[10.5px] text-purple-900/60 text-center mt-2 font-medium">
              নতুন বন্ধুর অফার পেতে প্রথম লগইনেই রেফারেল কোড দিন।
            </p>
          </div>
        ) : loading ? (
          <div role="status" className="py-6 text-purple-800 text-xs font-bold text-center animate-pulse">
            আপনার রেফারেল লিংক লোড হচ্ছে…
          </div>
        ) : error ? (
          <div className="py-4 text-center" role="status">
            <p className="text-xs text-rose-700 font-bold mb-2">রেফারেলের তথ্য লোড করা যায়নি।</p>
            <Button
              variant="clayWhite"
              size="sm"
              onClick={() => setRetry(value => value + 1)}
              className="rounded-xl text-xs font-bold gap-1.5"
            >
              <RefreshCw size={14} /> আবার চেষ্টা করুন
            </Button>
          </div>
        ) : (
          <>
            {link ? (
              <div className="mt-3 flex flex-col gap-2.5">
                {/* Referral Code Box */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-purple-50/80 border border-purple-200/90 shadow-[inset_0_1.5px_3px_rgba(107,70,147,0.06)]">
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wide">আপনার রেফারেল কোড</span>
                    <strong className="font-mono text-base font-extrabold text-purple-950 tracking-wider select-all">
                      {summary.referralCode}
                    </strong>
                  </div>
                  <Button
                    variant="clayWhite"
                    size="icon"
                    onClick={copyLink}
                    aria-label="রেফারেল লিংক কপি করুন"
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  >
                    {copied ? <Check size={18} className="text-emerald-600" /> : <Copy size={18} className="text-purple-700" />}
                  </Button>
                </div>

                {/* Primary Share CTA Button */}
                <Button
                  variant="clayPurple"
                  className="w-full h-12 rounded-2xl font-ador font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(109,40,217,0.35)]"
                  onClick={share}
                  disabled={sharing}
                >
                  <Share2 size={17} />
                  <span>{sharing ? 'শেয়ার হচ্ছে…' : 'বন্ধুকে আমন্ত্রণ জানান'}</span>
                  <ArrowRight size={17} />
                </Button>

                {/* Secondary Quick Share Links */}
                <div className="flex items-center justify-center gap-3 text-xs font-bold text-purple-800">
                  <button type="button" onClick={copyLink} className="hover:underline cursor-pointer">
                    লিংক কপি করুন
                  </button>
                  <span aria-hidden="true" className="text-purple-300">·</span>
                  <a
                    href={'https://wa.me/?text=' + encodeURIComponent('Quizard-এ নতুন অ্যাকাউন্ট খুলুন, দুজনেই পান ৫০ XP ও ৫০% ছাড়! ' + link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline text-emerald-700 font-extrabold"
                  >
                    WhatsApp-এ পাঠান
                  </a>
                </div>

                <details className="text-[10px] text-purple-800/80 text-center">
                  <summary className="cursor-pointer font-bold py-1">সম্পূর্ণ লিংক দেখুন</summary>
                  <input
                    ref={linkInput}
                    value={link}
                    readOnly
                    aria-label="আপনার সম্পূর্ণ রেফারেল লিংক"
                    onFocus={event => event.target.select()}
                    className="w-full px-3 py-2 text-xs border border-purple-200 rounded-xl bg-white text-purple-900 select-all my-1.5 focus:outline-none"
                  />
                </details>

                {notice && (
                  <p role="status" aria-live="polite" className="text-xs font-bold text-emerald-700 text-center">
                    {notice}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-rose-600 font-bold text-center my-3">
                আপনার রেফারেল কোড পাওয়া যায়নি। প্রোফাইল সম্পূর্ণ করে আবার চেষ্টা করুন।
              </p>
            )}

            {/* Live Stats: Referrals, XP, and Real Cash Commission */}
            <div className="grid grid-cols-3 gap-2 my-3 py-3 border-y border-purple-100/90 text-center" aria-label="আপনার রেফারেল অর্জন">
              <div className="flex flex-col items-center">
                <strong className="text-lg font-black text-purple-950">{number(summary?.totalReferredPlayers)}</strong>
                <span className="text-[10px] font-bold text-purple-700">নতুন বন্ধু</span>
              </div>
              <div className="flex flex-col items-center border-x border-purple-100">
                <strong className="text-lg font-black text-purple-950">{number(summary?.totalXpEarnedFromReferrals)} <small className="text-[10px]">XP</small></strong>
                <span className="text-[10px] font-bold text-purple-700">অর্জিত বোনাস</span>
              </div>
              <div className="flex flex-col items-center">
                <strong className="text-lg font-black text-amber-600">৳{number(summary?.totalCommissionEarnedTk)}</strong>
                <span className="text-[10px] font-extrabold text-amber-700">অর্জিত ক্যাশ</span>
              </div>
            </div>
          </>
        )}

        {/* How It Works Accordion */}
        <details className="mt-3 text-xs group">
          <summary className="flex justify-between items-center list-none text-purple-900 font-extrabold cursor-pointer py-2 select-none">
            <span>কীভাবে কাজ করে?</span>
            <ChevronDown size={16} className="text-purple-600 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <ol className="mt-2 space-y-2.5 pl-4 list-decimal text-purple-900/80 font-medium text-[11.5px] leading-relaxed">
            <li>
              <strong className="text-purple-950 font-bold">বন্ধুকে লিংক পাঠান:</strong>
              <p className="text-purple-800/70 text-[11px] mt-0.5">যে ফোন নম্বরে আগে Quizard অ্যাকাউন্ট নেই, সেই নম্বর দিয়ে বন্ধু প্রথমবার লগইন করবেন।</p>
            </li>
            <li>
              <strong className="text-purple-950 font-bold">দুজনেই পান ৫০ XP ফ্রি:</strong>
              <p className="text-purple-800/70 text-[11px] mt-0.5">সঠিক কোড দিয়ে নতুন অ্যাকাউন্ট তৈরি হলেই বোনাস যোগ হবে। XP পেতে কারও সাবস্ক্রিপশন লাগে না।</p>
            </li>
            <li>
              <strong className="text-purple-950 font-bold">বন্ধুর ৫০% ছাড়, আপনার ৫০% ক্যাশ টাকা:</strong>
              <p className="text-purple-800/70 text-[11px] mt-0.5">নতুন অ্যাকাউন্টে কোড যুক্ত থাকলে এবং সংশ্লিষ্ট সার্ভিসে আগে সফল সাবস্ক্রিপশন না থাকলে প্রথম যোগ্য কেনাকাটায় ৫০% ছাড় প্রযোজ্য হয়। সফল ও যাচাই করা লেনদেনের কমিশন রেফারেল হিস্টরিতে রেকর্ড হয়; নগদ পেমেন্ট নিশ্চিতকরণসাপেক্ষ।</p>
            </li>
          </ol>
          <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
            💡 কেনাকাটার আগে প্রযোজ্য মূল্য দেখুন। কমিশনের অবস্থা রেফারেল হিস্টরিতে যাচাই করুন।
          </div>
        </details>

        <p className="mt-3 text-[10px] text-purple-800/60 text-center font-medium">
          রেফারেল ছাড় যোগ্য প্রথম কেনাকাটায় প্রযোজ্য · কমিশনের অবস্থা হিস্টরিতে দেখুন
        </p>
      </div>
    </section>
  );
}
