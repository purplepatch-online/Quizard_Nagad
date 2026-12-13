"use client";
import React, { useContext, useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import { dataContext } from "@/context/DataContext";
import ReferralShare from '@/components/Referral/ReferralShare';
import {
  fetchXpCatalog,
  redeemExtraRound,
  redeemStreakRepair,
} from "@/services/fetchXpRedeem";
import { toBengaliNumber } from "@/components/Profile/XpStreaksBadges/xpAlgorithm";

// Shadcn UI Components
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";

// Icons
import {
  FaFire,
  FaShieldHalved,
  FaCalendarDays,
  FaCheck,
  FaArrowRight,
  FaRotateRight,
  FaCircleCheck,
  FaCircleExclamation,
  FaBolt,
  FaGamepad,
  FaCoins,
  FaClock,
  FaLightbulb,
  FaCrown,
} from "react-icons/fa6";
import { IoTrophyOutline, IoSparkles } from "react-icons/io5";
import { GiSamaraMosque, GiBrain, GiSoccerBall, GiTrophyCup } from "react-icons/gi";


const BENGALI_DAYS = {
  Sunday: "রবিবার",
  Monday: "সোমবার",
  Tuesday: "মঙ্গলবার",
  Wednesday: "বুধবার",
  Thursday: "বৃহস্পতিবার",
  Friday: "শুক্রবার",
  Saturday: "শনিবার",
};

const BENGALI_MONTHS = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"
];

function formatBengaliDateString(dateStr, dayNameEng) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const y = parts[0];
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dayName = dayNameEng ? (BENGALI_DAYS[dayNameEng] || dayNameEng) : "";
  const monthName = BENGALI_MONTHS[m] || "";
  const dayNum = toBengaliNumber(d);
  const yearNum = toBengaliNumber(y);
  return `${dayNum} ${monthName}, ${yearNum}${dayName ? ` (${dayName})` : ""}`;
}

export default function RedeemContainer({ initialCatalog = null }) {
  const router = useRouter();
  const {
    token,
    playerData,
    setShowLoginModal,
  } = useContext(dataContext);

  const [loading, setLoading] = useState(!initialCatalog && Boolean(token));
  const [catalog, setCatalog] = useState(initialCatalog);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [error, setError] = useState(null);

  // Active redemption tab: 'all' | 'extra-round' | 'streak-repair'
  const [activeTab, setActiveTab] = useState("all");

  // Confirmation Modals State
  const [confirmingExtraRound, setConfirmingExtraRound] = useState(false);
  const [confirmingStreakRepairDate, setConfirmingStreakRepairDate] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Success / Status Feedback Modal
  const [feedback, setFeedback] = useState(null);

  const loadCatalog = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await fetchXpCatalog(token, 15);
      if (data) {
        setCatalog(data);
      }
    } catch (err) {
      console.error("Failed to load XP catalog:", err);
      setError("রিডিম ক্যাটালগ লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (initialCatalog) return;
    loadCatalog();
  }, [initialCatalog, loadCatalog]);

  // Handle Redeem Extra Round
  const handleConfirmExtraRound = async () => {
    if (!token) {
      setShowLoginModal(true);
      return;
    }
    setIsSubmitting(true);
    try {
      await redeemExtraRound(token, 15, selectedTournament.eventId);
      setConfirmingExtraRound(false);
      await loadCatalog();

      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
        });
      } catch {
        // ignore confetti errors
      }

      setFeedback({
        type: "success",
        title: "অতিরিক্ত রাউন্ড সক্রিয়!",
        message: `${selectedTournament.name}-এ ৬০ XP দিয়ে ১টি অতিরিক্ত রাউন্ড যোগ করা হয়েছে। আজই রাউন্ডটি খেলতে পারবেন।`,
        action: {
          label: "এখনই টুর্নামেন্ট খেলুন",
          onClick: () => router.push(`/quiz?eventId=${selectedTournament.eventId}`),
        },
      });


    } catch (err) {
      console.error("Redeem extra round failed:", err);
      const errMsg = err?.response?.data?.error || err?.message || "অতিরিক্ত রাউন্ড রিডিম করতে ব্যর্থ হয়েছে।";
      setConfirmingExtraRound(false);
      setFeedback({
        type: "error",
        title: "রিডিম করা যায়নি",
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Redeem Streak Repair (Past 15 days)
  const handleConfirmStreakRepair = async () => {
    if (!token) {
      setShowLoginModal(true);
      return;
    }
    if (!confirmingStreakRepairDate) return;

    setIsSubmitting(true);
    const target = confirmingStreakRepairDate;
    try {
      const res = await redeemStreakRepair(token, 15, target.date);
      setConfirmingStreakRepairDate(null);

      try {
        confetti({
          particleCount: 100,
          spread: 90,
          origin: { y: 0.55 },
        });
      } catch {
        // ignore
      }

      const formatted = formatBengaliDateString(target.date, target.dayName);
      setFeedback({
        type: "success",
        title: "স্ট্রিক পুনরুদ্ধার সম্পন্ন!",
        message: `অভিনন্দন! ${formatted} তারিখের স্ট্রিক সফলভাবে রিস্টোর করা হয়েছে। আপনার মূল্যবান স্ট্রিক রক্ষা পেল! 🔥`,
        action: {
          label: "প্রোফাইলে স্ট্রিক দেখুন",
          onClick: () => router.push("/profile"),
        },
      });

      setCatalog((prev) => {
        if (!prev) return prev;
        const newTotalXp = res.newTotalXp ?? (prev.totalXp - 100);
        const updatedMissed = (prev.streakRepair?.missedRepairableDates || []).filter(
          (m) => m.date !== target.date
        );
        return {
          ...prev,
          totalXp: newTotalXp,
          streakRepair: {
            ...prev.streakRepair,
            missedRepairableDates: updatedMissed,
            canRedeem: newTotalXp >= 100 && updatedMissed.length > 0,
          },
          extraRound: {
            ...prev.extraRound,
            canRedeem: prev.isSubscribedTournament && newTotalXp >= 60,
          },
        };
      });
    } catch (err) {
      console.error("Streak repair failed:", err);
      const errMsg = err?.response?.data?.error || err?.message || "স্ট্রিক মেরামত করতে ব্যর্থ হয়েছে।";
      setConfirmingStreakRepairDate(null);
      setFeedback({
        type: "error",
        title: "মেরামত করা যায়নি",
        message: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentTotalXp = catalog?.totalXp ?? (playerData?.point ?? 0);
  const tournaments = (catalog?.subscribedTournaments || []);
  const selectedTournament = tournaments.find(t => t.eventId === selectedEventId)
    || tournaments.find(t => t.isSubscribed) || tournaments[0];
  const isSubscribed = selectedTournament?.isSubscribed === true;
  const activeCount = tournaments.filter(t => t.isSubscribed).length;
  const extraRoundItem = selectedTournament || catalog?.extraRound;
  const streakRepairItem = catalog?.streakRepair;
  const missedDates = useMemo(() => streakRepairItem?.missedRepairableDates || [], [streakRepairItem]);
  const repairedDates = useMemo(() => streakRepairItem?.repairedDates || [], [streakRepairItem]);

  // Unauthenticated State
  if (!token) {
    return (
      <div className="w-full max-w-[430px] mx-auto min-h-[80vh] flex flex-col items-center pb-4 font-sans">
        <ReferralShare />
        <div className="w-full clay-card-white p-7 sm:p-8 text-center flex flex-col items-center gap-5 rounded-[30px]">
          <div className="w-16 h-16 rounded-2xl clay-card-purple text-white flex items-center justify-center text-3xl shadow-lg shadow-purple-900/40">
            <IoTrophyOutline />
          </div>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl font-black text-slate-900 font-ador tracking-tight whitespace-nowrap">
              XP রিডিম সেন্টার
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed px-2">
              অতিরিক্ত টুর্নামেন্ট রাউন্ড নিতে এবং বিগত ১৫ দিনের মিসড স্ট্রিক মেরামত করতে লগইন করুন।
            </p>
          </div>
          <Button
            variant="clayPurple"
            size="lg"
            onClick={() => setShowLoginModal(true)}
            className="w-full rounded-2xl font-ador font-black tracking-wide text-sm h-12 whitespace-nowrap"
          >
            লগইন করুন
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[430px] mx-auto pb-4 bg-[#f5f6fa] min-h-screen font-sans flex flex-col">
      <ReferralShare />
      {/* ── TOP HERO & WALLET SECTION (3D Deep Violet Claymorphic Vault) ── */}
      <div className="bg-gradient-to-b from-[#13072b] via-[#1a083b] to-[#0e0422] text-white pt-5 pb-9 px-4 relative overflow-hidden shadow-xl">
        {/* Ambient Glow Lights */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-16 -left-12 w-44 h-44 bg-purple-600/25 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-4">
          {/* Header Bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* 3D Inflated Gold Clay Coin Medallion */}
              <div className="w-11 h-11 rounded-2xl clay-card-gold text-amber-950 flex items-center justify-center text-xl shrink-0">
                <IoSparkles className="drop-shadow-xs" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-black text-white font-ador leading-none tracking-tight whitespace-nowrap truncate drop-shadow-sm">
                  XP রিডিম সেন্টার
                </h1>
                <p className="text-[11px] text-purple-200/80 font-medium mt-1 leading-tight whitespace-nowrap truncate">
                  টুর্নামেন্ট রাউন্ড ও স্ট্রিক রিস্টোরেশন
                </p>
              </div>
            </div>


          </div>

          {/* ── VIP XP Balance Claymorphic Vault Card ── */}
          <div className="relative overflow-hidden rounded-[28px] clay-card-dark p-5 flex flex-col gap-4">
            {/* Top Micro-Row */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider text-amber-300 font-extrabold flex items-center gap-1.5 whitespace-nowrap drop-shadow-xs">
                <IoSparkles className="text-amber-400 text-xs shrink-0" /> আপনার রিডিমেবল ব্যালেন্স
              </span>
              {activeCount > 0 ? (
                <Badge variant="clayEmerald" className="text-[10px] px-2.5 py-0.5 whitespace-nowrap shrink-0">
                  <FaCircleCheck className="text-[9px] shrink-0 mr-1" /> {toBengaliNumber(activeCount)}টি ইভেন্ট সক্রিয়
                </Badge>
              ) : (
                <Badge variant="clayRose" className="text-[10px] px-2.5 py-0.5 whitespace-nowrap shrink-0">
                  সাবস্ক্রিপশন প্রয়োজন
                </Badge>
              )}
            </div>

            {/* Main Balance Display */}
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl clay-card-gold text-amber-950 flex items-center justify-center text-2xl shrink-0">
                <FaFire className="text-amber-950 drop-shadow-xs" />
              </div>
              <div className="flex items-baseline gap-2 whitespace-nowrap min-w-0">
                <span className="text-3xl sm:text-4xl font-black text-white font-ador tracking-tight drop-shadow-md whitespace-nowrap">
                  {toBengaliNumber(currentTotalXp)}
                </span>
                <span className="clay-badge-gold px-2.5 py-0.5 text-xs font-black whitespace-nowrap">
                  XP
                </span>
              </div>
            </div>

            {/* Bottom Sunken Clay Inset Metric Dock */}
            <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
              <div className="clay-inset-dark px-3 py-2 flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center text-xs shrink-0">
                  <FaBolt />
                </div>
                <div className="flex flex-col whitespace-nowrap min-w-0">
                  <span className="text-[9.5px] text-purple-200/80 leading-none">আজকের বাড়তি রাউন্ড</span>
                  <span className="text-xs font-black text-white font-ador leading-tight mt-1 whitespace-nowrap">
                    {toBengaliNumber(extraRoundItem?.extraRoundsAvailableToday ?? 0)}টি বাকি
                  </span>
                </div>
              </div>

              <div className="clay-inset-dark px-3 py-2 flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center text-xs shrink-0">
                  <FaCalendarDays />
                </div>
                <div className="flex flex-col whitespace-nowrap min-w-0">
                  <span className="text-[9.5px] text-purple-200/80 leading-none">মেরামত উইন্ডো</span>
                  <span className="text-xs font-black text-white font-ador leading-tight mt-1 whitespace-nowrap">
                    বিগত ১৫ দিন
                  </span>
                </div>
              </div>
            </div>

            {/* Unsubscribed Callout Banner if applicable */}
            {catalog && activeCount === 0 && (
              <div className="pt-2 flex items-center justify-between gap-2 border-t border-white/10">
                <span className="text-[10.5px] text-purple-200/90 leading-tight">
                  অতিরিক্ত রাউন্ডের জন্য সাবস্ক্রিপশন প্রয়োজন
                </span>
                <Button
                  variant="clayGold"
                  size="sm"
                  onClick={() => router.push("/subscription")}
                  className="h-8 text-[11px] px-3.5 rounded-xl shrink-0 font-ador font-black whitespace-nowrap"
                >
                  সাবস্ক্রাইব করুন
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── MAIN INTERACTIVE BODY (Claymorphic Tabs & Cards) ── */}
      <div className="px-4 -mt-4 relative z-20 flex flex-col gap-4">
        {/* Claymorphic Segmented Floating Tabs with ZERO line breaking */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-3 w-full h-12 clay-tab-track">
            <TabsTrigger
              value="all"
              className="text-xs font-black rounded-xl text-slate-600 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md transition-colors whitespace-nowrap px-1"
            >
              সকল অফার
            </TabsTrigger>
            <TabsTrigger
              value="extra-round"
              className="text-xs font-black rounded-xl text-slate-600 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md transition-colors whitespace-nowrap px-1"
            >
              অতিরিক্ত রাউন্ড
            </TabsTrigger>
            <TabsTrigger
              value="streak-repair"
              className="text-xs font-black rounded-xl text-slate-600 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md transition-colors whitespace-nowrap px-1"
            >
              স্ট্রিক রিস্টোর
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Error Alert */}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-2xl text-xs flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FaCircleExclamation className="text-rose-600 shrink-0 text-base" />
              <span className="truncate">{error}</span>
            </div>
            <Button
              variant="link"
              size="sm"
              onClick={loadCatalog}
              className="text-xs font-bold text-rose-900 p-0 h-auto whitespace-nowrap shrink-0"
            >
              পুনরায় চেষ্টা
            </Button>
          </div>
        )}

        {/* Loading Skeletons */}
        {loading && !catalog && (
          <div className="flex flex-col gap-4 py-2">
            <div className="w-full h-52 bg-white rounded-3xl border border-slate-200 animate-pulse" />
            <div className="w-full h-52 bg-white rounded-3xl border border-slate-200 animate-pulse" />
          </div>
        )}

        {/* Product Cards */}
        {catalog && (
          <div className="flex flex-col gap-4">
            {/* ── CARD 1: EXTRA TOURNAMENT ROUND (60 XP) ── */}
            {(activeTab === "all" || activeTab === "extra-round") && (
              <div className="clay-card-white p-5 sm:p-6 rounded-[28px] flex flex-col gap-4 relative overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl clay-card-purple text-white flex items-center justify-center text-xl shrink-0">
                      <FaGamepad />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-black text-slate-900 font-ador leading-tight whitespace-nowrap">
                        অতিরিক্ত টুর্নামেন্ট রাউন্ড
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-tight whitespace-nowrap">
                        দৈনিক লিমিট শেষ হলেও খেলুন
                      </p>
                    </div>
                  </div>

                  <Badge variant="clayPurple" className="text-[10px] font-black px-2.5 py-0.5 shrink-0 whitespace-nowrap">
                    ৬০ XP / রাউন্ড
                  </Badge>
                </div>

                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-bold text-slate-800 mb-2">ইভেন্ট নির্বাচন করুন</legend>
                  {tournaments.map(tournament => (
                    <label key={tournament.eventId} className={`flex items-center gap-3 rounded-2xl border p-3 cursor-pointer ${selectedTournament?.eventId === tournament.eventId ? "border-purple-500 bg-purple-50 ring-1 ring-purple-500" : "border-slate-200 bg-white"}`}>
                      <input type="radio" name="extra-round-event" value={tournament.eventId}
                        checked={selectedTournament?.eventId === tournament.eventId}
                        onChange={() => setSelectedEventId(tournament.eventId)}
                        disabled={isSubmitting} className="accent-purple-600 h-4 w-4" />
                      <span className="flex-1 text-sm font-bold text-slate-800">{tournament.name}</span>
                      <span className={`text-[10px] font-bold rounded-full px-2 py-1 ${tournament.isSubscribed ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {tournament.isSubscribed ? "সাবস্ক্রাইবড" : "সাবস্ক্রাইবড নয়"}
                      </span>
                    </label>
                  ))}
                  {isSubscribed && currentTotalXp < 60 && <p className="text-xs text-amber-800 bg-amber-50 rounded-xl p-3" role="status">
                    সাবস্ক্রিপশন সক্রিয় আছে। অতিরিক্ত রাউন্ড নিতে আরও {toBengaliNumber(60 - currentTotalXp)} XP প্রয়োজন।
                  </p>}
                </fieldset>

                <section className="rounded-2xl border border-purple-100 bg-purple-50/60 p-4" aria-label="আজকের রাউন্ডের হিসাব">
                  <h3 className="text-sm font-bold text-slate-900">আজকের রাউন্ডের হিসাব</h3>
                  <p className="mt-1 text-xs text-slate-600">{selectedTournament?.name}</p>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                    {[
                      ["কেনা হয়েছে", (extraRoundItem?.extraRoundsAvailableToday ?? 0) + (extraRoundItem?.extraRoundsUsedToday ?? 0)],
                      ["খেলা হয়েছে", selectedTournament?.roundsPlayedToday ?? null],
                      ["বাকি আছে", extraRoundItem?.extraRoundsAvailableToday ?? 0],
                    ].map(([label, count]) => (
                      <div key={label} className="rounded-xl bg-white px-2 py-3">
                        <dt className="text-[11px] text-slate-600">{label}</dt>
                        <dd className="mt-1 text-xl font-bold text-purple-900">{count == null ? "—" : toBengaliNumber(count)}<span className="ml-1 text-xs">টি</span></dd>
                      </div>
                    ))}
                  </dl>

                </section>

                {/* Benefits List inside sculpted clay panel */}
                <div className="flex flex-col gap-2 text-xs text-slate-600 clay-card-subtle p-3.5 rounded-2xl">
                  <div className="flex items-center gap-2">
                    <FaBolt className="text-purple-600 text-[11px] shrink-0" />
                    <span>রাউন্ড রিডিম করা মাত্রই অ্যাকাউন্টে যোগ হবে।</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FaShieldHalved className="text-purple-600 text-[11px] shrink-0" />
                    <span>শুধুমাত্র সক্রিয় টুর্নামেন্ট গ্রাহকদের জন্য প্রযোজ্য।</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FaClock className="text-purple-600 text-[11px] shrink-0" />
                    <span>কেনা রাউন্ডটি আজকের টুর্নামেন্টেই ব্যবহারযোগ্য।</span>
                  </div>
                </div>

                <Separator className="bg-slate-100" />

                {/* Clay Action Trigger Button */}
                <div>
                  {!isSubscribed ? (
                    <Button
                      variant="clayGold"
                      size="lg"
                      onClick={() => router.push("/subscription")}
                      className="w-full h-12 rounded-2xl font-ador font-black text-sm whitespace-nowrap flex items-center justify-center gap-2 clay-shimmer-sweep"
                    >
                      <FaBolt className="text-sm shrink-0" />
                      <span className="whitespace-nowrap">টুর্নামেন্ট সাবস্ক্রাইব করুন</span>
                    </Button>
                  ) : (
                    <Button
                      variant="clayPurple"
                      size="lg"
                      onClick={() => currentTotalXp >= 60
                        ? setConfirmingExtraRound(true)
                        : setFeedback({
                          type: "info",
                          title: "আরও XP প্রয়োজন",
                          message: `আপনার সাবস্ক্রিপশন সক্রিয় আছে। অতিরিক্ত রাউন্ড কিনতে ৬০ XP প্রয়োজন। আপনার আছে ${toBengaliNumber(currentTotalXp)} XP, আরও ${toBengaliNumber(60 - currentTotalXp)} XP সংগ্রহ করুন।`,
                          action: { label: "XP সংগ্রহ করুন", onClick: () => router.push("/") },
                        })}
                      className="w-full h-12 rounded-2xl font-ador font-black text-sm whitespace-nowrap flex items-center justify-center gap-2 clay-shimmer-sweep"
                    >
                      <FaBolt className="text-amber-300 text-sm shrink-0" />
                      <span className="whitespace-nowrap">অতিরিক্ত রাউন্ড কিনুন · ৬০ XP</span>
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* ── CARD 2: STREAK RESTORE / REPAIR (PAST 15 DAYS) ── */}
            {(activeTab === "all" || activeTab === "streak-repair") && (
              <div className="clay-card-white p-5 sm:p-6 rounded-[28px] flex flex-col gap-4 relative overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl clay-card-gold text-amber-950 flex items-center justify-center text-xl shrink-0">
                      <FaFire />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-black text-slate-900 font-ador leading-tight whitespace-nowrap">
                        মিসড স্ট্রিক মেরামত
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-tight whitespace-nowrap">
                        বিগত ১৫ দিনের স্ট্রিক রক্ষা করুন
                      </p>
                    </div>
                  </div>

                  <Badge variant="clayGold" className="text-[10px] font-black px-2.5 py-0.5 shrink-0 whitespace-nowrap">
                    ১০০ XP / দিন
                  </Badge>
                </div>

                {/* Milestone Shield Callout Banner in Clay Inset */}
                <div className="clay-card-subtle p-3.5 rounded-2xl border border-amber-300/40 text-xs text-amber-950 flex items-start gap-2.5 leading-relaxed shadow-xs">
                  <FaShieldHalved className="text-amber-600 text-base shrink-0 mt-0.5" />
                  <p>
                    বিগত ১৫ দিনের যেকোনো মিসড দিন মেরামত করলে আপনার স্ট্রিক সচল থাকবে এবং মেগা মাইলস্টোন ব্যাজের অগ্রগতি সুরক্ষিত থাকবে।
                  </p>
                </div>

                {/* Repairable Missed Dates List (Past 15 Days) */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                      <FaCalendarDays className="text-purple-600 shrink-0" />
                      বিগত ১৫ দিনের মিসড তারিখসমূহ:
                    </h3>
                    <Badge variant="outline" className="text-[10px] px-2.5 py-0.5 font-bold bg-slate-100 text-slate-700 border-slate-200 whitespace-nowrap">
                      {toBengaliNumber(missedDates.length)}টি মিসড
                    </Badge>
                  </div>

                  {missedDates.length === 0 ? (
                    <div className="clay-card-subtle border border-emerald-300/60 rounded-2xl p-5 text-center flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-2xl clay-card-emerald text-white flex items-center justify-center text-base">
                        <FaCircleCheck />
                      </div>
                      <div className="text-xs font-bold text-emerald-900 whitespace-nowrap mt-1">
                        অভিনন্দন! বিগত ১৫ দিনে কোনো মিসড স্ট্রিক নেই।
                      </div>
                      <p className="text-[11px] text-emerald-700 max-w-xs">
                        আপনি চমৎকারভাবে নিয়মিত খেলছেন। প্রোফাইলে গিয়ে আপনার লাইভ স্ট্রিক গ্রাফ দেখতে পারেন।
                      </p>
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => router.push("/profile")}
                        className="text-xs font-black text-emerald-800 p-0 h-auto whitespace-nowrap mt-1"
                      >
                        প্রোফাইলে যান →
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {missedDates.map((item) => {
                        const dateFormatted = formatBengaliDateString(item.date, item.dayName);
                        const canAfford = currentTotalXp >= (item.xpCost || 100);

                        return (
                          <div
                            key={item.date}
                            className="clay-card-subtle hover:border-amber-300/80 rounded-2xl p-3.5 flex flex-col gap-2.5 transition-[border-color,transform] duration-200 shadow-xs active:scale-[0.99]"
                          >
                            {/* Row 1: Full-width Date + Status Badge */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-xl clay-card-white text-purple-700 flex items-center justify-center text-xs shrink-0">
                                  <FaCalendarDays />
                                </div>
                                <span className="font-ador font-bold text-xs sm:text-sm text-slate-900 whitespace-nowrap truncate">
                                  {dateFormatted}
                                </span>
                              </div>

                              <Badge variant="clayRose" className="text-[10px] px-2.5 py-0.5 whitespace-nowrap shrink-0">
                                মিসড দিন
                              </Badge>
                            </div>

                            <Separator className="bg-slate-200/70" />

                            {/* Row 2: Cost & Action Button */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">খরচ:</span>
                                <span className="clay-badge-gold font-ador font-black text-xs px-2.5 py-0.5 whitespace-nowrap">
                                  {toBengaliNumber(item.xpCost || 100)} XP
                                </span>
                              </div>

                              {canAfford ? (
                                <Button
                                  variant="clayGold"
                                  size="sm"
                                  onClick={() => setConfirmingStreakRepairDate(item)}
                                  className="h-8.5 px-3.5 rounded-xl font-ador font-black text-xs whitespace-nowrap flex items-center gap-1.5 shrink-0 clay-shimmer-sweep"
                                >
                                  <FaFire className="text-amber-950 text-xs shrink-0" />
                                  <span className="whitespace-nowrap">স্ট্রিক রিস্টোর করুন</span>
                                </Button>
                              ) : (
                                <Button
                                  disabled
                                  size="sm"
                                  className="h-8.5 px-3 rounded-xl bg-slate-200 text-slate-400 font-bold text-[11px] whitespace-nowrap shrink-0"
                                >
                                  পর্যাপ্ত XP নেই
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Successfully Repaired Streak Dates in the Past 15 Days */}
                {repairedDates.length > 0 && (
                  <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                        <FaCircleCheck className="text-emerald-600 shrink-0 text-xs" />
                        ইতিমধ্যে মেরামত সম্পন্ন:
                      </h4>
                      <Badge variant="clayEmerald" className="text-[10px] px-2.5 py-0.5 font-black whitespace-nowrap">
                        {toBengaliNumber(repairedDates.length)}টি সুরক্ষিত
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-2">
                      {repairedDates.map((item) => {
                        const dateFormatted = formatBengaliDateString(item.date, item.dayName);
                        return (
                          <div
                            key={item.date}
                            className="clay-card-subtle bg-emerald-50/50 border border-emerald-200/80 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-2xs hover:shadow-xs transition-[border-color,box-shadow]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-xl clay-card-emerald text-white flex items-center justify-center text-xs shrink-0">
                                <FaCheck />
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-ador font-bold text-xs sm:text-sm text-slate-900 whitespace-nowrap truncate">
                                  {dateFormatted}
                                </span>
                                <span className="text-[10px] text-emerald-800 font-bold whitespace-nowrap">
                                  ১০০ XP দিয়ে মেরামতকৃত · স্ট্রিক সচল
                                </span>
                              </div>
                            </div>

                            <Badge variant="clayEmerald" className="text-[10px] px-2.5 py-0.5 whitespace-nowrap shrink-0">
                              মেরামতকৃত
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Profile Heatmap Callout */}
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
                    <FaLightbulb className="text-amber-500 shrink-0 text-xs" />
                    <span className="truncate">প্রোফাইলের স্ট্রিক গ্রাফ থেকেও বিগত ১৫ দিনের ঘর মেরামত সম্ভব।</span>
                  </div>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => router.push("/profile")}
                    className="text-purple-700 font-bold p-0 h-auto shrink-0 whitespace-nowrap ml-1"
                  >
                    গ্রাফ দেখুন →
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── SHADCN DIALOG: CONFIRM EXTRA ROUND REDEMPTION ── */}
      <Dialog open={confirmingExtraRound} onOpenChange={setConfirmingExtraRound}>
        <DialogContent className="clay-card-white rounded-[32px] p-6 max-w-[360px] w-[92vw] border-none shadow-2xl">
          <DialogHeader className="flex flex-col items-center text-center gap-2.5">
            <div className="w-14 h-14 rounded-2xl clay-card-purple text-white flex items-center justify-center text-2xl shrink-0">
              <FaGamepad />
            </div>
            <DialogTitle className="text-base font-black text-slate-900 font-ador whitespace-nowrap">
              অতিরিক্ত রাউন্ড নিশ্চিতকরণ
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              {selectedTournament?.name}-এ আজ ১টি অতিরিক্ত রাউন্ড নিতে ৬০ XP খরচ হবে।
            </DialogDescription>
          </DialogHeader>

          {/* Price Breakdown in Sunken Clay Slot */}
          <div className="clay-inset-light p-4 rounded-2xl text-xs flex flex-col gap-2">
            <div className="flex items-center justify-between text-slate-600 whitespace-nowrap">
              <span>বর্তমান ব্যালেন্স:</span>
              <span className="font-bold text-slate-800 font-ador whitespace-nowrap">{toBengaliNumber(currentTotalXp)} XP</span>
            </div>
            <div className="flex items-center justify-between text-rose-600 font-bold whitespace-nowrap">
              <span>কর্তন হবে:</span>
              <span className="font-ador whitespace-nowrap">-৬০ XP</span>
            </div>
            <Separator className="bg-slate-300/60" />
            <div className="flex items-center justify-between text-purple-900 font-black whitespace-nowrap">
              <span>অবশিষ্ট ব্যালেন্স:</span>
              <span className="font-ador whitespace-nowrap">{toBengaliNumber(Math.max(0, currentTotalXp - 60))} XP</span>
            </div>
          </div>

          <DialogFooter className="grid grid-cols-2 gap-2.5 pt-2 sm:space-x-0">
            <Button
              variant="clayWhite"
              size="default"
              onClick={() => setConfirmingExtraRound(false)}
              disabled={isSubmitting}
              className="rounded-xl font-bold text-xs text-slate-700 whitespace-nowrap"
            >
              বাতিল
            </Button>
            <Button
              variant="clayPurple"
              size="default"
              onClick={handleConfirmExtraRound}
              disabled={isSubmitting}
              className="rounded-xl font-black text-xs font-ador whitespace-nowrap flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <Spinner size="sm" variant="white" className="shrink-0" />
              ) : (
                <FaCheck className="text-xs shrink-0" />
              )}
              <span className="whitespace-nowrap">নিশ্চিত করুন</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── SHADCN DIALOG: CONFIRM STREAK REPAIR (PAST 15 DAYS) ── */}
      <Dialog
        open={Boolean(confirmingStreakRepairDate)}
        onOpenChange={(open) => !open && setConfirmingStreakRepairDate(null)}
      >
        <DialogContent className="clay-card-white rounded-[32px] p-6 max-w-[360px] w-[92vw] border-none shadow-2xl">
          <DialogHeader className="flex flex-col items-center text-center gap-2.5">
            <div className="w-14 h-14 rounded-2xl clay-card-gold text-amber-950 flex items-center justify-center text-2xl shrink-0">
              <FaFire />
            </div>
            <DialogTitle className="text-base font-black text-slate-900 font-ador whitespace-nowrap">
              স্ট্রিক মেরামত নিশ্চিতকরণ
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              আপনি কি <span className="font-bold text-purple-900">{confirmingStreakRepairDate && formatBengaliDateString(confirmingStreakRepairDate.date, confirmingStreakRepairDate.dayName)}</span> তারিখের স্ট্রিক রিস্টোর করতে চান?
            </DialogDescription>
          </DialogHeader>

          {/* Price Breakdown */}
          <div className="clay-inset-light p-4 rounded-2xl text-xs flex flex-col gap-2">
            <div className="flex items-center justify-between text-slate-600 whitespace-nowrap">
              <span>বর্তমান ব্যালেন্স:</span>
              <span className="font-bold text-slate-800 font-ador whitespace-nowrap">{toBengaliNumber(currentTotalXp)} XP</span>
            </div>
            <div className="flex items-center justify-between text-rose-600 font-bold whitespace-nowrap">
              <span>মেরামত খরচ:</span>
              <span className="font-ador whitespace-nowrap">-১০০ XP</span>
            </div>
            <Separator className="bg-slate-300/60" />
            <div className="flex items-center justify-between text-purple-900 font-black whitespace-nowrap">
              <span>অবশিষ্ট ব্যালেন্স:</span>
              <span className="font-ador whitespace-nowrap">{toBengaliNumber(Math.max(0, currentTotalXp - 100))} XP</span>
            </div>
          </div>

          <DialogFooter className="grid grid-cols-2 gap-2.5 pt-2 sm:space-x-0">
            <Button
              variant="clayWhite"
              size="default"
              onClick={() => setConfirmingStreakRepairDate(null)}
              disabled={isSubmitting}
              className="rounded-xl font-bold text-xs text-slate-700 whitespace-nowrap"
            >
              বাতিল
            </Button>
            <Button
              variant="clayGold"
              size="default"
              onClick={handleConfirmStreakRepair}
              disabled={isSubmitting}
              className="rounded-xl font-black text-xs font-ador whitespace-nowrap flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <Spinner size="sm" variant="white" className="shrink-0" />
              ) : (
                <FaCheck className="text-xs shrink-0" />
              )}
              <span className="whitespace-nowrap">মেরামত করুন</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── SHADCN DIALOG: FEEDBACK / CELEBRATION MODAL ── */}
      <Dialog open={Boolean(feedback)} onOpenChange={(open) => !open && setFeedback(null)}>
        <DialogContent className="clay-card-white rounded-[32px] p-6 max-w-[360px] w-[92vw] border-none shadow-2xl">
          <DialogHeader className="flex flex-col items-center text-center gap-2.5">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-lg shrink-0 animate-in zoom-in-75 duration-300 ${
                feedback?.type === "success"
                  ? "clay-card-emerald text-white"
                  : "clay-badge-rose text-white"
              }`}
            >
              {feedback?.type === "success" ? <FaCircleCheck /> : <FaCircleExclamation />}
            </div>
            <DialogTitle className="text-base font-black text-slate-900 font-ador whitespace-nowrap">
              {feedback?.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 leading-relaxed">
              {feedback?.message}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex flex-col gap-2.5 pt-2 sm:space-x-0">
            {feedback?.action && (
              <Button
                variant="clayPurple"
                size="default"
                onClick={() => {
                  const act = feedback.action;
                  setFeedback(null);
                  act?.onClick?.();
                }}
                className="w-full rounded-xl font-black text-xs font-ador whitespace-nowrap flex items-center justify-center gap-1"
              >
                <span className="whitespace-nowrap">{feedback.action.label}</span>
                <FaArrowRight className="text-xs shrink-0 ml-1" />
              </Button>
            )}
            <Button
              variant="clayWhite"
              size="default"
              onClick={() => setFeedback(null)}
              className="w-full rounded-xl font-bold text-xs text-slate-700 whitespace-nowrap"
            >
              ঠিক আছে
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
