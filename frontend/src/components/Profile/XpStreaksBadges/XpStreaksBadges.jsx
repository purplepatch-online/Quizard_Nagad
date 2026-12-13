"use client";
import useEventCatalog from '@/hooks/useEventCatalog';
import React, { useState, useMemo, useRef, useEffect, useCallback, useContext } from "react";
import {
  BADGE_TIERS,
  MILESTONE_BADGES,
  ALL_MONTHS,
  AVAILABLE_YEARS,
  getDhakaTodayParts,
  toBengaliNumber,
  generateYearMonthActivity
} from "./xpAlgorithm";
import { dataContext } from "../../../context/DataContext";
import { fetchXpSummary, fetchActivityHistory } from "../../../services/fetchXpSummary";
import { redeemStreakRepair } from "../../../services/fetchXpRedeem";
import confetti from "canvas-confetti";
import {
  FaFire,
  FaCrown,
  FaShieldHalved,
  FaCheck,
  FaClockRotateLeft,
  FaShareNodes,
  FaXmark,
  FaChevronDown,
  FaCalendarDays,
  FaCircleCheck,
  FaCircleExclamation,
  FaRotateRight
} from "react-icons/fa6";
import { IoTrophyOutline, IoSparkles } from "react-icons/io5";

export default function XpStreaksBadges({ playerData }) {
  const {byId}=useEventCatalog();
  const [activeTab, setActiveTab] = useState("streaks"); // 'streaks' | 'badges' | 'ledger'
  const [selectedYear, setSelectedYear] = useState(() => getDhakaTodayParts().year);
  const [selectedMonth, setSelectedMonth] = useState("all"); // 'all' | 0..11
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [hoveredCell, setHoveredCell] = useState(null);
  const [repairingCell, setRepairingCell] = useState(null);
  const [isRepairSubmitting, setIsRepairSubmitting] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dropdownRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const trackRef = useRef(null);
  const isDraggingTrack = useRef(false);
  const isMatrixDragging = useRef(false);
  const matrixStartX = useRef(0);
  const matrixScrollLeft = useRef(0);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsFilterDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Track horizontal scroll progress for the bottom scrollbar indicator
  const handleScrollUpdate = useCallback(() => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      const maxScroll = scrollWidth - clientWidth;
      if (maxScroll > 0) {
        const progress = Math.min(Math.max((scrollLeft / maxScroll) * 100, 0), 100);
        setScrollProgress(progress);
      }
    }
  }, []);

  // Instantaneous, frictionless track dragging without scroll-smooth fighting
  const handleTrackInteraction = useCallback((clientX) => {
    if (!trackRef.current || !scrollContainerRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const clickPos = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percentage = clickPos / rect.width;
    const maxScroll = scrollContainerRef.current.scrollWidth - scrollContainerRef.current.clientWidth;
    scrollContainerRef.current.scrollLeft = percentage * maxScroll;
  }, []);

  const handleMouseDownTrack = (e) => {
    e.preventDefault();
    isDraggingTrack.current = true;
    setIsDragging(true);
    handleTrackInteraction(e.clientX);

    const handleMouseMove = (moveEvent) => {
      if (isDraggingTrack.current) {
        handleTrackInteraction(moveEvent.clientX);
      }
    };

    const handleMouseUp = () => {
      isDraggingTrack.current = false;
      setIsDragging(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: false });
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleTouchStartTrack = (e) => {
    if (e.touches && e.touches[0]) {
      isDraggingTrack.current = true;
      setIsDragging(true);
      handleTrackInteraction(e.touches[0].clientX);
    }
  };

  const handleTouchMoveTrack = (e) => {
    if (e.touches && e.touches[0]) {
      handleTrackInteraction(e.touches[0].clientX);
    }
  };

  const handleTouchEndTrack = () => {
    isDraggingTrack.current = false;
    setIsDragging(false);
  };

  // Direct Mouse Drag on Calendar Matrix for Desktop
  const handleMatrixMouseDown = (e) => {
    if (e.button !== 0 || e.target.closest("button") || !scrollContainerRef.current) return;
    isMatrixDragging.current = true;
    setIsDragging(true);
    matrixStartX.current = e.pageX - scrollContainerRef.current.offsetLeft;
    matrixScrollLeft.current = scrollContainerRef.current.scrollLeft;

    const handleMatrixMouseMove = (moveEvent) => {
      if (!isMatrixDragging.current || !scrollContainerRef.current) return;
      moveEvent.preventDefault();
      const x = moveEvent.pageX - scrollContainerRef.current.offsetLeft;
      const walk = (x - matrixStartX.current) * 1.5;
      scrollContainerRef.current.scrollLeft = matrixScrollLeft.current - walk;
    };

    const handleMatrixMouseUp = () => {
      isMatrixDragging.current = false;
      setIsDragging(false);
      window.removeEventListener("mousemove", handleMatrixMouseMove);
      window.removeEventListener("mouseup", handleMatrixMouseUp);
    };

    window.addEventListener("mousemove", handleMatrixMouseMove);
    window.addEventListener("mouseup", handleMatrixMouseUp);
  };

  const { token } = useContext(dataContext);
  const [xpData, setXpData] = useState(null);
  const [activityData, setActivityData] = useState(null);
  const [isActivityLoading, setIsActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState(false);

  const reloadData = useCallback(() => {
    if (!token) return;
    fetchXpSummary(token)
      .then((data) => setXpData(data))
      .catch(() => setXpData({ totalXp: 0, currentStreak: 0, ledger: [] }));

    setIsActivityLoading(true);
    fetchActivityHistory(token, selectedYear, null, 15)
      .then((data) => {
        if (data) {
          setActivityData(data);
          setActivityError(false);
        }
      })
      .catch((error) => {
        if (
          error?.code !== "ERR_CANCELED" &&
          error?.name !== "CanceledError" &&
          error?.name !== "AbortError"
        ) {
          setActivityError(true);
        }
      })
      .finally(() => setIsActivityLoading(false));
  }, [token, selectedYear]);

  useEffect(() => {
    reloadData();
  }, [reloadData]);

  const isCellRepairable = useCallback((cell) => {
    if (!cell || !cell.isSameMonth || cell.isFuture || cell.isToday || cell.hasActivity || cell.isStreak || cell.isRepaired) {
      return false;
    }
    const todayParts = getDhakaTodayParts();
    const todayDateObj = new Date(todayParts.year, todayParts.month, todayParts.date);
    const cellParts = cell.date.split("-").map((p) => parseInt(p, 10));
    const cellDateObj = new Date(cellParts[0], cellParts[1] - 1, cellParts[2]);
    const diffDays = Math.round((todayDateObj - cellDateObj) / (1000 * 60 * 60 * 24));
    return diffDays >= 1 && diffDays <= 15;
  }, []);

  const handleCellClick = (cell) => {
    if (!cell.isSameMonth) return;
    setHoveredCell(cell);

    if (!cell.isFuture && !cell.isToday && !cell.hasActivity && !cell.isStreak && !cell.isRepaired) {
      const todayParts = getDhakaTodayParts();
      const todayDateObj = new Date(todayParts.year, todayParts.month, todayParts.date);
      const cellParts = cell.date.split("-").map((p) => parseInt(p, 10));
      const cellDateObj = new Date(cellParts[0], cellParts[1] - 1, cellParts[2]);
      const diffDays = Math.round((todayDateObj - cellDateObj) / (1000 * 60 * 60 * 24));

      if (diffDays >= 1 && diffDays <= 15) {
        setRepairingCell(cell);
      } else if (diffDays > 15) {
        setRepairFeedback({
          type: "info",
          title: "মেরামত সীমা উত্তীর্ণ",
          message: "শুধুমাত্র বিগত ১৫ দিনের মিসড স্ট্রিক মেরামত করা সম্ভব। এই দিনটি ১৫ দিনের বেশি আগের।",
        });
      }
    }
  };

  const handleConfirmRepair = async () => {
    if (!token || !repairingCell) return;
    setIsRepairSubmitting(true);
    const target = repairingCell;
    try {
      await redeemStreakRepair(token, 15, target.date);
      setRepairingCell(null);
      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
        });
      } catch {
        // ignore
      }

      setRepairFeedback({
        type: "success",
        title: "স্ট্রিক মেরামত সম্পন্ন!",
        message: `${target.bengaliDate} তারিখের স্ট্রিক সফলভাবে ১০০ XP দিয়ে পুনরুদ্ধার করা হয়েছে। আপনার স্ট্রিক রক্ষা পেল! 🔥`,
      });

      reloadData();
    } catch (err) {
      console.error("Streak repair failed from heatmap:", err);
      const errMsg = err?.response?.data?.error || err?.message || "স্ট্রিক মেরামত করতে ব্যর্থ হয়েছে।";
      setRepairingCell(null);
      setRepairFeedback({
        type: "error",
        title: "মেরামত করা যায়নি",
        message: errMsg,
      });
    } finally {
      setIsRepairSubmitting(false);
    }
  };

  // Real player streak & XP stats (defaulting to 0)
  const currentStreak = activityData?.currentStreak ?? xpData?.currentStreak ?? 0;
  const totalXp = activityData?.totalXp ?? xpData?.totalXp ?? (playerData?.point ?? 0);
  const milestoneDays = xpData?.milestoneDays ?? 15;
  const dailyActivityList = activityData?.dailyActivity ?? xpData?.dailyActivity ?? [];

  // Year & month activity heatmap data
  const heatmapData = useMemo(() => {
    return generateYearMonthActivity(selectedYear, selectedMonth, currentStreak, dailyActivityList);
  }, [selectedYear, selectedMonth, currentStreak, dailyActivityList]);

  // Calculate dynamic milestone badges
  const badgesList = useMemo(() => {
    return MILESTONE_BADGES.map((badge) => {
      let progress = 0;
      let unlocked = false;

      if (badge.id === "streak_3") {
        progress = Math.min(100, Math.round((currentStreak / 3) * 100));
        unlocked = currentStreak >= 3;
      } else if (badge.id === "streak_7") {
        progress = Math.min(100, Math.round((currentStreak / 7) * 100));
        unlocked = currentStreak >= 7;
      } else if (badge.id === "streak_15") {
        progress = Math.min(100, Math.round((currentStreak / milestoneDays) * 100));
        unlocked = Boolean(xpData?.streak15Rewarded);
      } else if (badge.id === "streak_30") {
        progress = Math.min(100, Math.round((currentStreak / 30) * 100));
        unlocked = currentStreak >= 30;
      } else if (badge.id === "perfect_score_5") {
        progress = Math.min(100, Math.round(((playerData?.point ?? 0) / 300) * 100));
        unlocked = (playerData?.point ?? 0) >= 300;
      } else if (badge.id === "centurion") {
        progress = Math.min(100, Math.round(((playerData?.point ?? 0) / 100) * 100));
        unlocked = (playerData?.point ?? 0) >= 100;
      } else {
        progress = totalXp > 0 ? Math.min(100, Math.round((totalXp / (badge.xpReward || 500)) * 100)) : 0;
        unlocked = totalXp >= (badge.xpReward || 500);
      }

      return {
        ...badge,
        unlocked,
        progress
      };
    });
  }, [currentStreak, totalXp, milestoneDays, xpData, playerData]);

  const unlockedBadgesCount = useMemo(() => {
    return badgesList.filter((b) => b.unlocked).length;
  }, [badgesList]);

  const daysTo15 = xpData?.daysRemaining ?? Math.max(0, milestoneDays - currentStreak);
  const progress15 = xpData?.progressPercent ?? Math.min(100, Math.round((currentStreak / milestoneDays) * 100));

  // Auto-scroll to the selected month, or to the current Dhaka month for this year.
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      const dhakaToday = getDhakaTodayParts();
      const targetMonthId = selectedMonth === "all"
        ? (selectedYear === dhakaToday.year ? dhakaToday.month : 0)
        : parseInt(selectedMonth, 10);
      const monthEl = document.getElementById(`month-card-${targetMonthId}`);
      if (monthEl) {
        const scrollOffset = monthEl.offsetLeft - (container.clientWidth / 2) + (monthEl.clientWidth / 2);
        container.scrollTo({ left: Math.max(0, scrollOffset), behavior: "smooth" });
      }
    }
  }, [selectedYear, selectedMonth]);

  const handleBadgeClick = (badge) => {
    setSelectedBadge(badge);
    setCopiedShare(false);
  };

  const handleShareBadge = (badge) => {
    const text = `আমি কুইজার্ডে "${badge.bengaliTitle} (${badge.title})" ব্যাজ অর্জন করেছি! 🏆 আপনি কি আমার রেকর্ড ভাঙতে পারবেন? খেলুন https://quizard.live`;
    if (navigator.share) {
      navigator.share({ title: badge.title, text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const currentFilterLabel = useMemo(() => {
    const yearStr = selectedYear.toString();
    if (selectedMonth === "all") {
      return `${yearStr} · All`;
    }
    const monthObj = ALL_MONTHS[parseInt(selectedMonth, 10)];
    return `${yearStr} · ${monthObj ? monthObj.nameEng : "Month"}`;
  }, [selectedYear, selectedMonth]);

  // Color mapping with sleek VIOLET / PURPLE tonal ramps based on rounds played
  const getCellColorClass = (cell) => {
    if (!cell.isSameMonth) {
      return "opacity-0 pointer-events-none";
    }
    if (cell.isFuture) {
      return "bg-slate-100/90 hover:bg-purple-50 border-slate-200/60";
    }

    if (cell.isRepaired) {
      if (cell.isToday) {
        return "bg-gradient-to-br from-amber-400 to-amber-500 border-amber-500 text-white ring-2 ring-purple-500 ring-offset-1 shadow-md";
      }
      return "bg-gradient-to-br from-amber-400 to-amber-500 border-amber-500 text-white ring-1.5 ring-amber-300 ring-offset-1 shadow-[0_0_6px_rgba(245,158,11,0.6)]";
    }

    if (isCellRepairable(cell)) {
      return "bg-amber-50 hover:bg-amber-100 border-dashed border-amber-400 ring-1 ring-amber-300/80 shadow-xs cursor-pointer";
    }

    let baseClass = "bg-slate-200/80 hover:bg-purple-100 border-slate-200";
    switch (cell.level) {
      case 1:
        baseClass = "bg-[#d8b4fe] hover:bg-[#c084fc] border-[#c084fc]";
        break;
      case 2:
        baseClass = "bg-[#a855f7] hover:bg-[#9333ea] border-[#9333ea]";
        break;
      case 3:
        baseClass = "bg-[#7e22ce] hover:bg-[#6b21a8] border-[#6b21a8] shadow-xs";
        break;
      case 4:
        baseClass = "bg-[#581c87] hover:bg-[#3b0764] border-[#3b0764] shadow-sm";
        break;
      default:
        baseClass = "bg-slate-200/80 hover:bg-purple-100 border-slate-200";
    }

    if (cell.isToday) {
      return `${baseClass} ring-2 ring-purple-500 ring-offset-1 shadow-md`;
    }

    if (cell.isStreak) {
      return `${baseClass} ring-1 ring-amber-400 ring-offset-1`;
    }

    return baseClass;
  };

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center text-base shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
            <FaFire className="text-amber-500" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
              অ্যাক্টিভিটি ও অগ্রগতি
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
              দৈনিক স্ট্রিক, অর্জন এবং XP হিস্ট্রি
            </p>
          </div>
        </div>

        {/* Section Navigation Tabs (Claymorphic Segmented Control) */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/80 shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)]">
          <button
            type="button"
            onClick={() => setActiveTab("streaks")}
            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "streaks"
                ? "bg-white text-purple-950 shadow-[0_3px_8px_rgba(147,51,234,0.15),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(0,0,0,0.03)] border border-purple-100/80"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FaFire className={activeTab === "streaks" ? "text-amber-500" : "text-slate-400"} />
            <span>অ্যাক্টিভিটি</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("badges")}
            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "badges"
                ? "bg-white text-purple-950 shadow-[0_3px_8px_rgba(147,51,234,0.15),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(0,0,0,0.03)] border border-purple-100/80"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <IoTrophyOutline className={activeTab === "badges" ? "text-purple-600" : "text-slate-400"} />
            <span>ব্যাজ</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ledger")}
            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "ledger"
                ? "bg-white text-purple-950 shadow-[0_3px_8px_rgba(147,51,234,0.15),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(0,0,0,0.03)] border border-purple-100/80"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FaClockRotateLeft className={activeTab === "ledger" ? "text-indigo-600" : "text-slate-400"} />
            <span>XP লেজার</span>
          </button>
        </div>

        {/* TAB 1: 12-MONTH HORIZONTAL SCROLL HEATMAP IN VIOLET COLOR THEME */}
        {activeTab === "streaks" && (
          <div className="flex flex-col gap-3">
            {/* Heatmap Card Container */}
            <div className="bg-slate-50/80 text-slate-800 border border-slate-200/90 rounded-2xl p-3 sm:p-4 flex flex-col gap-2.5 shadow-sm relative overflow-hidden">
              {/* Header: Title + Streak Pill on Left, Year/Month Filter Dropdown on Right */}
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5 gap-1.5 sm:gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
                  <span className="font-extrabold text-xs sm:text-sm text-slate-900 font-ador whitespace-nowrap shrink-0">
                    {toBengaliNumber(heatmapData.totalContributions)}টি সেশন
                  </span>
                  <span className="text-[9.5px] sm:text-[10px] text-purple-900 font-bold px-2 py-0.5 rounded-full bg-purple-100 border border-purple-300 shadow-[0_1px_3px_rgba(147,51,234,0.15),inset_0_1px_1.5px_rgba(255,255,255,1)] whitespace-nowrap shrink-0">
                    🔥 {toBengaliNumber(currentStreak)} দিনের স্ট্রিক
                  </span>
                </div>

                {/* Year & Month Dropdown Trigger */}
                <div className="relative z-30 shrink-0" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
                    className="h-8.5 sm:h-9 px-3.5 sm:px-4 bg-gradient-to-b from-white to-slate-100/90 hover:from-purple-50 hover:to-indigo-50 border border-slate-200/80 hover:border-purple-200 rounded-full text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_2px_6px_rgba(0,0,0,0.04),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(0,0,0,0.03)] active:scale-95 whitespace-nowrap shrink-0"
                  >
                    <FaCalendarDays className="text-purple-600 text-xs shrink-0 self-center" />
                    <span className="whitespace-nowrap leading-none self-center">{currentFilterLabel}</span>
                    <FaChevronDown
                      className={`text-[9px] text-slate-400 shrink-0 self-center transition-transform duration-200 ${
                        isFilterDropdownOpen ? "rotate-180 text-purple-600" : ""
                      }`}
                    />
                  </button>

                  {/* 2-Column Shadcn-Style DateTime/Month Picker Popover */}
                  {isFilterDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-[290px] sm:w-[310px] h-[190px] bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xl z-50 flex gap-2.5 animate-in fade-in zoom-in-95 duration-150 box-border">
                      {/* Left Column: Years List */}
                      <div className="w-24 border-r border-slate-100 pr-2 flex flex-col gap-1 flex-shrink-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                          Year
                        </span>
                        {AVAILABLE_YEARS.map((y) => {
                          const isSelectedYear = selectedYear === y.val;
                          return (
                            <button
                              key={y.val}
                              type="button"
                              onClick={() => setSelectedYear(y.val)}
                              className={`w-full h-7 px-2 text-left rounded-lg text-xs font-bold transition-colors flex items-center justify-between border box-border ${
                                isSelectedYear
                                  ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                                  : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              }`}
                            >
                              <span>{y.val}</span>
                              {y.isCurrent && (
                                <span className={`text-[8px] px-1 py-0.2 rounded font-medium ${isSelectedYear ? "bg-purple-700 text-purple-100" : "bg-emerald-100 text-emerald-700"}`}>
                                  Now
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Right Column: Months Grid */}
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Months
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMonth("all");
                              setIsFilterDropdownOpen(false);
                            }}
                            className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded transition-colors ${
                              selectedMonth === "all"
                                ? "bg-purple-100 text-purple-700"
                                : "text-slate-500 hover:text-slate-900"
                            }`}
                          >
                            All Months
                          </button>
                        </div>

                        {/* 3x4 Month Grid in English */}
                        <div className="grid grid-cols-3 gap-1">
                          {ALL_MONTHS.map((m) => {
                            const isSelected = selectedMonth === m.id.toString() || selectedMonth === m.id;
                            const dhakaToday = getDhakaTodayParts();
                            const isCurrentMonth = selectedYear === dhakaToday.year && m.id === dhakaToday.month;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(m.id.toString());
                                  setIsFilterDropdownOpen(false);
                                }}
                                className={`h-7 px-1 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center border box-border ${
                                  isSelected
                                    ? "bg-purple-600 border-purple-600 text-white font-bold shadow-xs"
                                    : isCurrentMonth
                                    ? "bg-purple-50 text-purple-900 font-bold border-purple-200"
                                    : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                }`}
                              >
                                <span>{m.nameEng}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {isActivityLoading && (
                <div className="text-[10px] font-semibold text-purple-600 animate-pulse flex items-center gap-1.5" role="status">
                  <div className="w-2.5 h-2.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>অ্যাক্টিভিটি লোড হচ্ছে…</span>
                </div>
              )}
              {activityError && !activityData && (
                <div className="text-[10px] font-semibold text-rose-600 flex items-center gap-1.5" role="alert">
                  <span>⚠ অ্যাক্টিভিটি লোড করা যায়নি। আবার চেষ্টা করুন।</span>
                </div>
              )}

              {/* Clean Month Container: Non-overlapping Static Day Labels on Left + Fluid Scroll View */}
              <div className="flex items-start gap-1.5 sm:gap-2">
                {/* Static Left Weekday Labels (Sun, Tue, Thu) outside scroll area */}
                <div className="flex flex-col justify-between h-[84px] text-[8.5px] text-slate-400 font-semibold py-0.5 mt-8 flex-shrink-0 select-none">
                  <span>Sun</span>
                  <span>Tue</span>
                  <span>Thu</span>
                </div>

                {/* The Smooth Scrollable Matrix with zero-drag latency */}
                <div
                  ref={scrollContainerRef}
                  onScroll={handleScrollUpdate}
                  onMouseDown={handleMatrixMouseDown}
                  className={`flex-1 overflow-x-auto pb-1 pt-1 relative px-0.5 scrollbar-none rounded-lg cursor-grab active:cursor-grabbing select-none ${
                    isDragging ? "scroll-auto" : "scroll-smooth"
                  }`}
                  style={{
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                    WebkitOverflowScrolling: "touch"
                  }}
                >
                  {isActivityLoading && !activityData ? (
                    <div className="flex items-start gap-2 min-w-max animate-pulse">
                      {[1, 2, 3, 4, 5, 6].map((skIdx) => (
                        <div
                          key={skIdx}
                          className="w-[90px] sm:w-[98px] flex-shrink-0 flex flex-col gap-2 p-2 rounded-xl border border-slate-200/70 bg-slate-50/60"
                        >
                          <div className="h-3 w-10 bg-slate-200/80 rounded" />
                          <div className="grid grid-cols-5 gap-[3px]">
                            {Array.from({ length: 35 }).map((_, cIdx) => (
                              <div
                                key={cIdx}
                                className="w-[11px] h-[11px] sm:w-3 sm:h-3 rounded-[2px] bg-slate-200/50"
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 min-w-max">
                    {heatmapData.months.map((m) => (
                      <div
                        key={m.monthId}
                        id={`month-card-${m.monthId}`}
                        className={`w-[90px] sm:w-[98px] flex-shrink-0 flex flex-col gap-1.5 p-2 rounded-xl border transition-all ${
                          m.isSelectedFilteredMonth
                            ? "bg-purple-50 border-purple-500 ring-2 ring-purple-400/40 shadow-sm"
                            : m.isCurrentMonth
                            ? "bg-purple-50/60 border-purple-300 shadow-xs"
                            : m.isFutureMonth
                            ? "bg-slate-50/50 border-dashed border-slate-200/90"
                            : "bg-white border-slate-200/90 shadow-2xs"
                        }`}
                      >
                        {/* Month Card Header in Clean English */}
                        <div className="flex items-center justify-between px-0.5 pb-0.5 border-b border-slate-100">
                          <span
                            className={`text-[11px] font-bold ${
                              m.isSelectedFilteredMonth || m.isCurrentMonth
                                ? "text-purple-950"
                                : m.isFutureMonth
                                ? "text-slate-400"
                                : "text-slate-800"
                            }`}
                          >
                            {m.nameEng}
                          </span>
                          {m.isSelectedFilteredMonth ? (
                            <span className="text-[8.5px] font-bold text-white bg-purple-600 px-1.5 py-0.2 rounded">
                              Selected
                            </span>
                          ) : m.isCurrentMonth ? (
                            <span className="text-[9px] font-bold text-purple-700 bg-purple-100 px-1.5 py-0.2 rounded">
                              Active
                            </span>
                          ) : null}
                        </div>

                        {/* Weeks Columns for this Month */}
                        <div className="flex gap-[3px] items-center justify-center">
                          {m.weeks.map((week, wIdx) => (
                            <div key={wIdx} className="flex flex-col gap-[3px]">
                              {week.map((cell, dIdx) => (
                                <div
                                  key={dIdx}
                                  onMouseEnter={() => cell.isSameMonth && setHoveredCell(cell)}
                                  onMouseLeave={() => setHoveredCell(null)}
                                  onClick={() => cell.isSameMonth && handleCellClick(cell)}
                                  className={`w-[11px] h-[11px] sm:w-3 sm:h-3 rounded-[2px] border cursor-pointer transition-all duration-150 ${getCellColorClass(
                                    cell
                                  )}`}
                                />
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  )}
                </div>
              </div>

              {/* Silky-Smooth Bottom Horizontal Scroll Trackbar Controller */}
              <div className="w-full flex flex-col items-center justify-center py-1 select-none">
                <div
                  ref={trackRef}
                  onMouseDown={handleMouseDownTrack}
                  onTouchStart={handleTouchStartTrack}
                  onTouchMove={handleTouchMoveTrack}
                  onTouchEnd={handleTouchEndTrack}
                  title="অনুভূমিক স্ক্রোল করতে মসৃণভাবে টেনে নিন"
                  className="w-48 sm:w-64 h-2.5 bg-slate-200/90 hover:bg-slate-300/90 rounded-full relative overflow-hidden cursor-pointer transition-all touch-none shadow-inner p-0.5"
                >
                  <div
                    className={`h-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 rounded-full shadow-sm pointer-events-none relative ${
                      isDragging ? "transition-none shadow-md ring-2 ring-purple-400/40" : "transition-transform duration-100 ease-out"
                    }`}
                    style={{
                      width: "30%",
                      transform: `translateX(${scrollProgress * 2.33}%)`
                    }}
                  />
                </div>
              </div>

              {/* Bottom Legend with Violet Ramp */}
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-1 border-t border-slate-200/80">
                <span className="text-[10px] text-slate-500">
                  দৈনিক প্রথম বৈধ রাউন্ড: +৫ XP · রাউন্ড XP: ইভেন্টের নিয়ম অনুযায়ী · সঠিক উত্তরে স্কোর: +১ পয়েন্ট
                </span>

                <div className="flex items-center gap-2 text-[10px]">
                  <div className="flex items-center gap-1">
                    <span>Less</span>
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-200 border border-slate-200" />
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#d8b4fe] border border-[#c084fc]" />
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#a855f7] border border-[#9333ea]" />
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#7e22ce] border border-[#6b21a8]" />
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#581c87] border border-[#3b0764]" />
                    <span>More</span>
                  </div>
                  <div className="flex items-center gap-1 border-l border-slate-300 pl-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-gradient-to-br from-amber-400 to-amber-500 border border-amber-500 shadow-[0_0_4px_rgba(245,158,11,0.5)]" />
                    <span className="font-bold text-amber-700 whitespace-nowrap">কেনা দিন</span>
                  </div>
                </div>
              </div>

              {/* Floating Tooltip for Hovered Cell */}
              {hoveredCell && (
                <div className="absolute z-40 bottom-12 left-1/2 transform -translate-x-1/2 bg-slate-900/95 backdrop-blur-md text-white p-2.5 rounded-xl shadow-2xl border border-white/10 text-xs flex flex-col gap-0.5 pointer-events-none min-w-[165px] animate-in fade-in zoom-in-95 duration-100">
                  <div className="font-bold text-slate-100 border-b border-slate-700/60 pb-1 flex items-center justify-between gap-2">
                    <span>{hoveredCell.bengaliDate}</span>
                    <span className="text-[10px] text-slate-400">{hoveredCell.date}</span>
                  </div>

                  {hoveredCell.isFuture ? (
                    <div className="text-slate-300 text-[11px] pt-1">
                      🔒 <span className="font-medium text-purple-300">আসন্ন কুইজ সেশন দিন</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-slate-300 pt-0.5">
                        <span>কুইজ সেশন:</span>
                        <span className="font-bold text-purple-300 font-ador">
                          {hoveredCell.count > 0 ? `${toBengaliNumber(hoveredCell.count)}টি ম্যাচ` : "কোন খেলা হয়নি"}
                        </span>
                      </div>
                      {hoveredCell.eventIds?.length > 0 && <p className="text-[10px] text-purple-200">{hoveredCell.eventIds.map(id=>byId[id]?.name || `কুইজ #${id}`).join(' · ')}</p>}
                      {hoveredCell.xp > 0 && (
                        <div className="flex items-center justify-between text-slate-300">
                          <span>অর্জিত XP:</span>
                          <span className="font-bold text-amber-300 font-ador">+{toBengaliNumber(hoveredCell.xp)} XP</span>
                        </div>
                      )}
                      {hoveredCell.isStreak && !hoveredCell.isRepaired && (
                        <div className="text-[10px] font-bold text-amber-400 pt-0.5">
                          🔥 স্ট্রিক সক্রিয় দিন
                        </div>
                      )}
                      {hoveredCell.isRepaired && (
                        <div className="text-[10px] font-bold text-amber-400 pt-0.5 flex items-center gap-1">
                          ✨ মেরামতকৃত স্ট্রিক দিন (১০০ XP)
                        </div>
                      )}
                      {hoveredCell.isToday && (
                        <div className="text-[10px] font-bold text-purple-300 pt-0.5">
                          ⭐ আজ সক্রিয় সেশন
                        </div>
                      )}
                      {isCellRepairable(hoveredCell) && (
                        <div className="text-[10.5px] font-bold text-amber-300 pt-1 border-t border-slate-700/60 mt-0.5 flex items-center gap-1">
                          <FaFire className="text-amber-400" /> ক্লিক করে ১০০ XP দিয়ে মেরামত করুন
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Ultra-Polished, Animated Day 15 Mega Milestone Spotlight Card */}
            <div className="relative overflow-hidden bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 text-white rounded-2xl p-4 border border-purple-500/40 shadow-xl shadow-purple-950/20 flex flex-col gap-3 group">
              {/* Dynamic Animated Ambient Glow Lights */}
              <div className="absolute -top-10 -right-10 w-36 h-36 bg-amber-400/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
              <div className="absolute -bottom-10 -left-10 w-36 h-36 bg-purple-600/25 rounded-full blur-3xl pointer-events-none" />

              {/* Shimmer Light Flare Beam */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent pointer-events-none transform -skew-x-12 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />

              <div className="flex items-center justify-between gap-3 z-10">
                {/* Left: Animated Shield Icon + Milestone Info */}
                <div className="flex items-center gap-3 min-w-0">
                  {/* Floating Glowing Shield Icon */}
                  <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-purple-950 flex items-center justify-center text-2xl shadow-lg shadow-amber-500/40 ring-2 ring-amber-300/60 flex-shrink-0 transition-transform duration-300 group-hover:scale-105">
                    <FaShieldHalved className="drop-shadow" />
                    {/* Glowing Sparkle Corner Accent */}
                    <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-purple-900 border border-amber-300 text-amber-300 rounded-full flex items-center justify-center text-[10px] shadow-sm animate-bounce">
                      <IoSparkles />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-xs sm:text-sm text-amber-300 font-ador tracking-wide drop-shadow-sm">
                        ১৫ দিনের স্ট্রিকে +৫০০ XP
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Polished Glassmorphic Countdown Badge */}
                <div className="bg-white/10 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-xl flex flex-col items-end flex-shrink-0 shadow-inner">
                  <span className="text-[10px] font-bold text-amber-300 font-ador tracking-wider uppercase">
                    {daysTo15 === 0 ? "অর্জন" : "আর মাত্র"}
                  </span>
                  <span className="text-sm sm:text-base font-black text-white font-ador whitespace-nowrap drop-shadow">
                    {daysTo15 === 0 ? "সম্পন্ন!" : `${toBengaliNumber(daysTo15)} দিন বাকি`}
                  </span>
                </div>
              </div>

              {/* Progress Toward Day 15 Surge Bar */}
              <div className="flex flex-col gap-1 z-10 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between text-[10.5px] text-purple-200 font-ador">
                  <span>অগ্রগতি: <strong className="text-amber-300 font-bold">{toBengaliNumber(currentStreak)} / ১৫ দিন স্ট্রিক</strong></span>
                  <span className="font-bold text-purple-300">{toBengaliNumber(progress15)}% সম্পন্ন</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden relative">
                  <div
                    className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-purple-500 via-pink-500 to-amber-300 shadow-sm"
                    style={{ width: `${progress15}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Milestone Achievement Badges Shelf */}
        {activeTab === "badges" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-slate-600 px-1">
              <span>সর্বমোট {toBengaliNumber(badgesList.length)}টি মাইলস্টোন ব্যাজ</span>
              <span className="font-bold text-purple-700 font-ador">
                {toBengaliNumber(unlockedBadgesCount)}/{toBengaliNumber(badgesList.length)} আনলকড
              </span>
            </div>

            {/* Badges Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {badgesList.map((badge) => {
                const tierInfo = BADGE_TIERS[badge.tier];

                return (
                  <div
                    key={badge.id}
                    onClick={() => handleBadgeClick(badge)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                      badge.unlocked
                        ? "bg-white border-slate-200/90 shadow-sm hover:shadow-md hover:border-purple-300"
                        : "bg-slate-50/70 border-slate-200/60 opacity-75 hover:opacity-100"
                    }`}
                  >
                    {/* Top Row: Icon + Tier Pill */}
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{badge.icon}</span>
                      <span
                        className="text-[9.5px] font-bold px-2 py-0.5 rounded-full"
                        style={{
                          background: tierInfo.bg,
                          color: tierInfo.text,
                          border: `1px solid ${tierInfo.border}`
                        }}
                      >
                        {tierInfo.name}
                      </span>
                    </div>

                    {/* Badge Title & Bengali Name */}
                    <div className="flex flex-col">
                      <span className="font-extrabold text-xs text-slate-900 font-ador truncate">
                        {badge.bengaliTitle}
                      </span>
                      <span className="text-[10px] text-slate-500 truncate">
                        {badge.title}
                      </span>
                    </div>

                    {/* Progress or Unlock Status */}
                    {badge.unlocked ? (
                      <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700 pt-1 border-t border-slate-100">
                        <span className="flex items-center gap-1">
                          <FaCheck className="text-[8px]" /> আনলকড
                        </span>
                        <span className="text-purple-700 font-ador">{badge.id === "streak_15" ? "+৫০০ XP" : "অর্জিত"}</span>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-ador">
                          <span>অগ্রগতি</span>
                          <span>{toBengaliNumber(badge.progress)}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-purple-600"
                            style={{ width: `${badge.progress}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Immutable XP Ledger Transaction History */}
        {activeTab === "ledger" && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-slate-600 px-1">
              <span>সাম্প্রতিক XP লেনদেন রেকর্ড</span>
              <span className="font-bold text-slate-900 font-ador">ব্যালেন্স: {toBengaliNumber(totalXp)} XP</span>
            </div>

            <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
              {(xpData?.ledger && Array.isArray(xpData.ledger) && xpData.ledger.length > 0) ? (
                xpData.ledger.map((tx, idx) => (
                  <div
                    key={tx.id || idx}
                    className="p-2.5 bg-slate-50/80 border border-slate-200/80 rounded-lg flex items-center justify-between shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center text-xs flex-shrink-0">
                        {tx.type === "streak" ? (
                          <FaFire className="text-amber-500" />
                        ) : tx.type === "badge" ? (
                          <FaCrown className="text-purple-600" />
                        ) : (
                          <FaClockRotateLeft className="text-indigo-600" />
                        )}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-xs text-slate-800 font-ador truncate">
                          {tx.title || tx.reason || "XP রিওয়ার্ড"}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {tx.date || tx.createdAt || ""}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end flex-shrink-0 font-ador">
                      <span className={`font-black text-xs ${Number(tx.xpAmount ?? tx.amount ?? tx.xpGained ?? 0) < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                        {Number(tx.xpAmount ?? tx.amount ?? tx.xpGained ?? 0) > 0 ? "+" : ""}{toBengaliNumber(tx.xpAmount ?? tx.amount ?? tx.xpGained ?? 0)} XP
                      </span>
                      <span className="text-[10px] text-slate-400">
                        ব্যালেন্স: {toBengaliNumber(tx.balanceAfter ?? tx.newTotal ?? totalXp)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-xs font-semibold text-slate-400">
                  কোনো XP লেনদেন রেকর্ড এখনো তৈরি হয়নি
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Badge Detail & Share Modal */}
      {selectedBadge && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-[340px] w-full border border-slate-200 shadow-2xl flex flex-col gap-4 relative animate-in fade-in zoom-in-95 duration-150">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setSelectedBadge(null)}
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors"
            >
              <FaXmark />
            </button>

            {/* Badge Icon & Tier */}
            <div className="flex flex-col items-center gap-1.5 text-center pt-2">
              <div className="w-16 h-16 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-4xl shadow-inner">
                {selectedBadge.icon}
              </div>
              <h3 className="font-extrabold text-base text-slate-900 font-ador">
                {selectedBadge.bengaliTitle}
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                {selectedBadge.title}
              </span>
              <span
                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full mt-1"
                style={{
                  background: BADGE_TIERS[selectedBadge.tier].bg,
                  color: BADGE_TIERS[selectedBadge.tier].text,
                  border: `1px solid ${BADGE_TIERS[selectedBadge.tier].border}`
                }}
              >
                {BADGE_TIERS[selectedBadge.tier].name} টায়ার
              </span>
            </div>

            {/* Criteria Box */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 flex flex-col gap-1">
              <span className="font-bold text-slate-900">অর্জন শর্ত:</span>
              <p className="leading-relaxed text-slate-600">{selectedBadge.criteria}</p>
            </div>

            <p className="px-1 text-center text-[11px] leading-5 text-slate-500">{selectedBadge.id === "streak_15" ? "টানা ১৫ দিনের স্ট্রিক পূর্ণ হলে একবার ৫০০ XP দেওয়া হয়; পুরস্কারটি XP লেজারে দেখা যাবে।" : "ব্যাজটি প্রোফাইলের অর্জন হিসেবে দেখানো হয়; আলাদা XP লেজার পুরস্কার নয়।"}</p>

            {/* Action Buttons */}
            {selectedBadge.unlocked ? (
              <button
                type="button"
                onClick={() => handleShareBadge(selectedBadge)}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
              >
                <FaShareNodes />
                <span>{copiedShare ? "লিংক কপি হয়েছে!" : "বন্ধুদের সাথে শেয়ার করুন"}</span>
              </button>
            ) : (
              <div className="w-full py-2.5 bg-slate-100 text-slate-500 font-bold text-xs rounded-xl text-center">
                লকড — অগ্রগতি: {toBengaliNumber(selectedBadge.progress)}%
              </div>
            )}
          </div>
        </div>
      )}

      {/* Heatmap Cell Streak Repair Confirmation Modal */}
      {repairingCell && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-slate-100 shadow-2xl flex flex-col gap-4 relative animate-in zoom-in-95 duration-150 text-center">
            <button
              type="button"
              onClick={() => setRepairingCell(null)}
              disabled={isRepairSubmitting}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <FaXmark />
            </button>

            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center text-3xl shadow-lg shadow-amber-500/30">
              <FaFire />
            </div>

            <div className="flex flex-col gap-1">
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-ador">
                স্ট্রিক মেরামত করতে চান?
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                আপনি কি <span className="font-bold text-purple-900">{repairingCell.bengaliDate}</span> ({repairingCell.date})-এর মিসড স্ট্রিক মেরামত করতে ১০০ XP খরচ করতে চান?
              </p>
            </div>

            {/* Price breakdown */}
            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs flex flex-col gap-1.5 text-left">
              <div className="flex items-center justify-between text-slate-600">
                <span>বর্তমান XP ব্যালেন্স:</span>
                <span className="font-bold text-slate-800 font-ador">{toBengaliNumber(totalXp)} XP</span>
              </div>
              <div className="flex items-center justify-between text-rose-600 font-bold">
                <span>মেরামত খরচ:</span>
                <span className="font-ador">-১০০ XP</span>
              </div>
              <div className="border-t border-slate-200 pt-1 flex items-center justify-between text-purple-900 font-black">
                <span>অবশিষ্ট ব্যালেন্স:</span>
                <span className="font-ador">{toBengaliNumber(Math.max(0, totalXp - 100))} XP</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRepairingCell(null)}
                disabled={isRepairSubmitting}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                বাতিল
              </button>
              {totalXp >= 100 ? (
                <button
                  type="button"
                  onClick={handleConfirmRepair}
                  disabled={isRepairSubmitting}
                  className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs shadow-md shadow-amber-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {isRepairSubmitting ? (
                    <FaRotateRight className="animate-spin" />
                  ) : (
                    <>
                      <FaCheck /> মেরামত করুন
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="py-2.5 px-3 rounded-xl bg-slate-200 text-slate-400 font-bold text-[11px] cursor-not-allowed"
                >
                  পর্যাপ্ত XP নেই
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Repair Feedback Modal */}
      {repairFeedback && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-slate-100 shadow-2xl flex flex-col items-center gap-4 text-center animate-in zoom-in-95 duration-150">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-lg ${
                repairFeedback.type === "success"
                  ? "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-emerald-500/30"
                  : repairFeedback.type === "info"
                  ? "bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-purple-500/30"
                  : "bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-rose-500/30"
              }`}
            >
              {repairFeedback.type === "success" ? (
                <FaCircleCheck />
              ) : repairFeedback.type === "info" ? (
                <FaCalendarDays />
              ) : (
                <FaCircleExclamation />
              )}
            </div>

            <div className="flex flex-col gap-1">
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-ador">
                {repairFeedback.title}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {repairFeedback.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setRepairFeedback(null)}
              className="w-full py-2.5 px-4 rounded-xl bg-purple-900 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              ঠিক আছে
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
