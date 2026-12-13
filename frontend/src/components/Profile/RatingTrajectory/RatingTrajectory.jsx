"use client";
import { eventAvailability } from '@/lib/eventCatalog';
import useEventCatalog from '@/hooks/useEventCatalog';
import React, { useState, useMemo, useRef, useEffect, useContext, useCallback } from "react";
import {
  PERFORMANCE_BANDS,
  ALL_MONTHS,
  AVAILABLE_YEARS,
  getPerformanceBand,
  toBengaliNumber,
  generateCategoryRatingHistory,
  calculateRatingDelta
} from "./ratingAlgorithm";
import { dataContext } from "../../../context/DataContext";
import { fetchAllEventRatings } from "../../../services/fetchRatingHistory";
import { FaCheck, FaChevronDown, FaCalendarDays, FaBullseye } from "react-icons/fa6";
import { IoTrendingUpOutline, IoFilterOutline, IoSparkles } from "react-icons/io5";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

const MIN_CHART_ZOOM = 1;
const MAX_CHART_ZOOM = 6;
const CHART_ZOOM_STEP = 0.5;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function RatingTrajectory({ playerData, extraData }) {
  const { token } = useContext(dataContext);
  const { categories: catalogCategories } = useEventCatalog();
  const QUIZ_CATEGORIES = useMemo(()=>catalogCategories.filter(cat=>['upcoming','playable'].includes(eventAvailability(cat)) || extraData?.allRatings?.[cat.id]?.recentHistory?.length),[catalogCategories,extraData?.allRatings]);
  const [initialPeriod] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka", year: "numeric", month: "numeric",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return { year: Number(values.year), month: String(Number(values.month) - 1) };
  });
  const [selectedYear, setSelectedYear] = useState(initialPeriod.year);
  const [selectedMonth, setSelectedMonth] = useState(initialPeriod.month); // 'all' | 0..11
  const [activeCategories, setActiveCategories] = useState(()=>Object.fromEntries(QUIZ_CATEGORIES.map(cat=>[cat.id,true])));
  useEffect(()=>setActiveCategories(current=>Object.fromEntries(QUIZ_CATEGORIES.map(cat=>[cat.id,current[cat.id] ?? true]))),[QUIZ_CATEGORIES]);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [liveRatings, setLiveRatings] = useState(extraData?.allRatings || {});
  const [chartViewport, setChartViewport] = useState({ zoom: MIN_CHART_ZOOM, start: 0 });
  const [isChartPanning, setIsChartPanning] = useState(false);
  const [isTimelineDragging, setIsTimelineDragging] = useState(false);
  const [isFetchingRatings, setIsFetchingRatings] = useState(false);

  const chartContainerRef = useRef(null);
  const categoryDropdownRef = useRef(null);
  const filterDropdownRef = useRef(null);
  const panGestureRef = useRef(null);
  const didPanRef = useRef(false);
  const timelineTrackRef = useRef(null);
  const isDraggingTimeline = useRef(false);
  const dragStartInfo = useRef(null);

  // Sync initial server-fetched ratings
  useEffect(() => {
    if (extraData?.allRatings && Object.keys(extraData.allRatings).length > 0) {
      setLiveRatings(prev => ({ ...prev, ...extraData.allRatings }));
    }
  }, [extraData?.allRatings]);

  // Live dynamic fetch from backend API when user changes Year/Month filter
  useEffect(() => {
    if (!token) {
      setLiveRatings({});
      setIsFetchingRatings(false);
      return;
    }
    const controller = new AbortController();
    let isMounted = true;
    setIsFetchingRatings(true);
    fetchAllEventRatings(token, QUIZ_CATEGORIES, 15, selectedYear, selectedMonth, controller.signal)
      .then(res => {
        if (isMounted && res?.ratings && Object.keys(res.ratings).length > 0) {
          setLiveRatings(prev => ({ ...prev, ...res.ratings }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsFetchingRatings(false);
      });
    return () => { isMounted = false; controller.abort(); };
  }, [token, selectedYear, selectedMonth, QUIZ_CATEGORIES]);

  useEffect(() => {
    setChartViewport({ zoom: MIN_CHART_ZOOM, start: 0 });
    setHoveredPoint(null);
  }, [selectedYear, selectedMonth]);

  // Close dropdowns and dismiss graph popup on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target)) {
        setIsCategoryDropdownOpen(false);
      }
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target)) {
        setIsFilterDropdownOpen(false);
      }
      if (chartContainerRef.current && !chartContainerRef.current.contains(event.target)) {
        setHoveredPoint(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchend", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchend", handleClickOutside);
    };
  }, []);

  // Generate timeline data filtered by selected Year and Month
  const filteredData = useMemo(() => {
    const avgScore = extraData?.AverageQuizScore || 0;
    return generateCategoryRatingHistory(avgScore, selectedYear, selectedMonth, liveRatings, QUIZ_CATEGORIES);
  }, [extraData, selectedYear, selectedMonth, liveRatings, QUIZ_CATEGORIES]);

  // Latest timeline snapshot
  const latestDataPoint = filteredData[filteredData.length - 1] || {};

  // Compute per-category stats (Current Rating, Peak Rating, Band)
  const categoryStats = useMemo(() => {
    return QUIZ_CATEGORIES.map((cat) => {
      const backendSummary = liveRatings?.[cat.id];
      const backendCurrent = backendSummary?.currentRating ?? backendSummary?.CurrentRating;
      const backendHighest = backendSummary?.highestRating ?? backendSummary?.HighestRating;

      const currentRating = typeof backendCurrent === 'number' && backendCurrent > 0
        ? backendCurrent
        : (latestDataPoint[cat.id] ?? 0);

      let peakRating = typeof backendHighest === 'number' && backendHighest > 0
        ? backendHighest
        : currentRating;
      let peakDate = latestDataPoint.date;

      filteredData.forEach((d) => {
        if (d[cat.id] !== undefined && d[cat.id] > peakRating) {
          peakRating = d[cat.id];
          peakDate = d.date;
        }
      });

      return {
        ...cat,
        currentRating,
        peakRating,
        peakDate,
        currentBand: getPerformanceBand(currentRating),
        peakBand: getPerformanceBand(peakRating),
        isActive: activeCategories[cat.id]
      };
    });
  }, [filteredData, latestDataPoint, activeCategories, liveRatings]);

  // Active category stats
  const activeStats = useMemo(() => {
    return categoryStats.filter((c) => c.isActive);
  }, [categoryStats]);

  // Latest rating is the user's whole rating
  const currentRating = useMemo(() => {
    if (extraData?.latestRating !== undefined && extraData.latestRating > 0) {
      return extraData.latestRating;
    }
    if (playerData?.user_rating !== undefined && playerData.user_rating > 0) {
      return playerData.user_rating;
    }
    if (playerData?.rating !== undefined && playerData.rating > 0) {
      return playerData.rating;
    }
    const activeRatings = activeStats.map(c => c.currentRating).filter(r => r > 0);
    if (activeRatings.length > 0) return activeRatings[0];
    return Math.round(extraData?.AverageQuizScore || 0);
  }, [extraData?.latestRating, playerData?.user_rating, playerData?.rating, activeStats, extraData?.AverageQuizScore]);

  // Player Target Calculation
  const currentBand = useMemo(() => getPerformanceBand(currentRating), [currentRating]);
  const nextBand = useMemo(() => {
    return PERFORMANCE_BANDS.find((b) => b.min > currentRating) || PERFORMANCE_BANDS[PERFORMANCE_BANDS.length - 1];
  }, [currentRating]);

  const pointsToNext = Math.max(0, nextBand.min - currentRating);
  const targetPoints = nextBand.min > 0 ? nextBand.min : 60;
  const nextProgress = targetPoints > 0
    ? Math.min(100, Math.max(0, Math.round((currentRating / targetPoints) * 100)))
    : 100;

  // SVG Chart Dimensions with generous padding for colorful right pills
  const svgWidth = 420;
  const svgHeight = 240;
  const padLeft = 30;
  const padRight = 66;
  const padTop = 30;
  const padBottom = 26;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const getY = (val) => padTop + plotHeight * (1 - Math.max(0, Math.min(60, val)) / 60);
  const getX = useCallback((index, total) => {
    if (total <= 1) return padLeft + plotWidth / 2;
    const ratio = index / (total - 1);
    return padLeft + (ratio - chartViewport.start) * plotWidth * chartViewport.zoom;
  }, [chartViewport.start, chartViewport.zoom, plotWidth]);

  const isXVisible = useCallback(
    (x) => x >= padLeft - 0.5 && x <= padLeft + plotWidth + 0.5,
    [plotWidth]
  );

  const updateChartZoom = useCallback((requestedZoom, anchorRatio = 0.5) => {
    setHoveredPoint(null);
    setChartViewport((current) => {
      const nextZoom = clamp(requestedZoom, MIN_CHART_ZOOM, MAX_CHART_ZOOM);
      const safeAnchor = clamp(anchorRatio, 0, 1);
      const anchoredDataPosition = current.start + safeAnchor / current.zoom;
      const maxStart = 1 - 1 / nextZoom;
      const nextStart = clamp(
        anchoredDataPosition - safeAnchor / nextZoom,
        0,
        maxStart
      );

      return { zoom: nextZoom, start: nextStart };
    });
  }, []);

  const resetChartZoom = useCallback(() => {
    setHoveredPoint(null);
    setChartViewport({ zoom: MIN_CHART_ZOOM, start: 0 });
  }, []);

  const handleChartWheel = useCallback((event) => {
    if (!event.ctrlKey && !event.metaKey) return;

    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerSvgX = ((event.clientX - rect.left) / rect.width) * svgWidth;
    const anchorRatio = clamp((pointerSvgX - padLeft) / plotWidth, 0, 1);
    const direction = event.deltaY < 0 ? CHART_ZOOM_STEP : -CHART_ZOOM_STEP;
    updateChartZoom(chartViewport.zoom + direction, anchorRatio);
  }, [chartViewport.zoom, plotWidth, updateChartZoom]);

  const handleChartPointerDown = useCallback((event) => {
    if (chartViewport.zoom <= MIN_CHART_ZOOM) return;

    panGestureRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      start: chartViewport.start,
      zoom: chartViewport.zoom,
    };
    didPanRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [chartViewport]);

  const handleChartPointerMove = useCallback((event) => {
    const gesture = panGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const deltaSvgX = ((event.clientX - gesture.clientX) / rect.width) * svgWidth;
    if (Math.abs(deltaSvgX) > 3) {
      didPanRef.current = true;
      setIsChartPanning(true);
      setHoveredPoint(null);
    }

    const maxStart = 1 - 1 / gesture.zoom;
    const nextStart = clamp(
      gesture.start - deltaSvgX / (plotWidth * gesture.zoom),
      0,
      maxStart
    );
    setChartViewport({ zoom: gesture.zoom, start: nextStart });
  }, [plotWidth]);

  const endChartPan = useCallback((event) => {
    if (panGestureRef.current?.pointerId === event.pointerId) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      panGestureRef.current = null;
    }
    setIsChartPanning(false);
  }, []);

  const handleTimelineInteraction = useCallback((clientX) => {
    if (!timelineTrackRef.current || chartViewport.zoom <= MIN_CHART_ZOOM) return;
    const rect = timelineTrackRef.current.getBoundingClientRect();
    const clickRatio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const windowSize = 1 / chartViewport.zoom;
    const maxStart = 1 - windowSize;
    const targetStart = clamp(clickRatio - windowSize / 2, 0, maxStart);

    setHoveredPoint(null);
    setChartViewport((current) => ({
      ...current,
      start: targetStart,
    }));
  }, [chartViewport.zoom]);

  const handleTimelineMouseDown = (e) => {
    if (chartViewport.zoom <= MIN_CHART_ZOOM) return;
    e.preventDefault();
    isDraggingTimeline.current = true;
    setIsTimelineDragging(true);

    const rect = timelineTrackRef.current?.getBoundingClientRect();
    if (rect) {
      const clickRatio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const windowSize = 1 / chartViewport.zoom;
      const currentStart = chartViewport.start;
      if (clickRatio < currentStart || clickRatio > currentStart + windowSize) {
        handleTimelineInteraction(e.clientX);
      }
    }

    dragStartInfo.current = {
      clientX: e.clientX,
      start: chartViewport.start,
    };

    const handleMouseMove = (moveEvent) => {
      if (!isDraggingTimeline.current || !timelineTrackRef.current) return;
      const rect = timelineTrackRef.current.getBoundingClientRect();
      const deltaRatio = (moveEvent.clientX - dragStartInfo.current.clientX) / rect.width;
      const windowSize = 1 / chartViewport.zoom;
      const maxStart = 1 - windowSize;
      const nextStart = clamp(dragStartInfo.current.start + deltaRatio, 0, maxStart);

      setHoveredPoint(null);
      setChartViewport((current) => ({
        ...current,
        start: nextStart,
      }));
    };

    const handleMouseUp = () => {
      isDraggingTimeline.current = false;
      setIsTimelineDragging(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleTimelineTouchStart = (e) => {
    if (chartViewport.zoom <= MIN_CHART_ZOOM || !e.touches?.[0]) return;
    isDraggingTimeline.current = true;
    setIsTimelineDragging(true);
    handleTimelineInteraction(e.touches[0].clientX);
    dragStartInfo.current = {
      clientX: e.touches[0].clientX,
      start: chartViewport.start,
    };
  };

  const handleTimelineTouchMove = (e) => {
    if (!isDraggingTimeline.current || !timelineTrackRef.current || !e.touches?.[0]) return;
    const rect = timelineTrackRef.current.getBoundingClientRect();
    const deltaRatio = (e.touches[0].clientX - dragStartInfo.current.clientX) / rect.width;
    const windowSize = 1 / chartViewport.zoom;
    const maxStart = 1 - windowSize;
    const nextStart = clamp(dragStartInfo.current.start + deltaRatio, 0, maxStart);

    setHoveredPoint(null);
    setChartViewport((current) => ({
      ...current,
      start: nextStart,
    }));
  };

  const handleTimelineTouchEnd = () => {
    isDraggingTimeline.current = false;
    setIsTimelineDragging(false);
  };

  const firstDateLabel = filteredData[0]?.date || "০১ তারিখ";
  const lastDateLabel = filteredData[filteredData.length - 1]?.date || "শেষ তারিখ";

  const visibleDateRangeLabel = useMemo(() => {
    if (!filteredData.length) return "";
    if (chartViewport.zoom <= MIN_CHART_ZOOM) {
      return `${firstDateLabel} – ${lastDateLabel}`;
    }
    const totalPoints = filteredData.length;
    const startIndex = Math.min(
      totalPoints - 1,
      Math.max(0, Math.round(chartViewport.start * (totalPoints - 1)))
    );
    const endIndex = Math.min(
      totalPoints - 1,
      Math.max(
        startIndex,
        Math.round((chartViewport.start + 1 / chartViewport.zoom) * (totalPoints - 1))
      )
    );
    const startDate = filteredData[startIndex]?.date || firstDateLabel;
    const endDate = filteredData[endIndex]?.date || lastDateLabel;
    return `${startDate} – ${endDate}`;
  }, [filteredData, chartViewport.start, chartViewport.zoom, firstDateLabel, lastDateLabel]);

  const thumbWidthPercent = useMemo(() => {
    return Math.max(16, (1 / chartViewport.zoom) * 100);
  }, [chartViewport.zoom]);

  const thumbLeftPercent = useMemo(() => {
    const maxStart = 1 - 1 / chartViewport.zoom;
    if (maxStart <= 0) return 0;
    const progressRatio = clamp(chartViewport.start / maxStart, 0, 1);
    return progressRatio * (100 - thumbWidthPercent);
  }, [chartViewport.start, chartViewport.zoom, thumbWidthPercent]);

  const handleRangePreset = useCallback((preset) => {
    setHoveredPoint(null);
    if (preset === "all") {
      resetChartZoom();
    } else if (preset === "15d") {
      updateChartZoom(2.0, 1.0);
    } else if (preset === "7d") {
      updateChartZoom(4.0, 1.0);
    }
  }, [resetChartZoom, updateChartZoom]);

  const activePreset = useMemo(() => {
    if (chartViewport.zoom <= 1.05) return "all";
    if (Math.abs(chartViewport.zoom - 2.0) < 0.3) return "15d";
    if (Math.abs(chartViewport.zoom - 4.0) < 0.3) return "7d";
    return "custom";
  }, [chartViewport.zoom]);

  const isSingleCategory = activeStats.length === 1;
  const singleCategoryStat = isSingleCategory ? activeStats[0] : null;

  // Find Peak Rating Point across active categories for graph highlighting (only where real data exists)
  const peakInfo = useMemo(() => {
    let maxRating = -1;
    let peakData = null;

    filteredData.forEach((d, idx) => {
      QUIZ_CATEGORIES.forEach((cat) => {
        const hasData = d.hasData ? d.hasData[cat.id] : false;
        if (activeCategories[cat.id] && d[cat.id] !== undefined && d[cat.id] !== null && hasData) {
          if (d[cat.id] > maxRating) {
            maxRating = d[cat.id];
            peakData = {
              rating: maxRating,
              val: maxRating,
              category: cat,
              cat: cat,
              date: d.date,
              round: d.round,
              score: d.scores ? d.scores[cat.id] : maxRating,
              x: getX(idx, filteredData.length),
              y: getY(maxRating),
              hasData: true
            };
          }
        }
      });
    });

    return peakData;
  }, [filteredData, activeCategories, getX]);

  // Generate smooth SVG curve path
  const createSmoothPath = (points) => {
    if (!points || points.length === 0) return "";
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i === 0 ? 0 : i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return d;
  };

  const toggleCategory = (catId) => {
    setActiveCategories((prev) => {
      const next = { ...prev, [catId]: !prev[catId] };
      const hasAny = Object.values(next).some(Boolean);
      return hasAny ? next : prev;
    });
  };

  const selectAllCategories = () => {
    const all = {};
    QUIZ_CATEGORIES.forEach((c) => { all[c.id] = true; });
    setActiveCategories(all);
  };

  const activeCategoriesCount = useMemo(() => {
    return activeStats.length;
  }, [activeStats]);

  const selectedCategoryLabel = useMemo(() => {
    if (activeCategoriesCount === QUIZ_CATEGORIES.length) return "সবগুলো কুইজ";
    if (activeCategoriesCount === 1) {
      return singleCategoryStat ? singleCategoryStat.name : "কুইজ সিলেক্ট";
    }
    return `${toBengaliNumber(activeCategoriesCount)}টি কুইজ সক্রিয়`;
  }, [activeCategoriesCount, singleCategoryStat]);

  const currentFilterLabel = useMemo(() => {
    const yearStr = selectedYear.toString();
    if (selectedMonth === "all") {
      return `${yearStr} · All`;
    }
    const monthObj = ALL_MONTHS[parseInt(selectedMonth, 10)];
    return `${yearStr} · ${monthObj ? monthObj.nameEng : "Month"}`;
  }, [selectedYear, selectedMonth]);

  // Compute adaptive inside-box tooltip coordinates ensuring no overflow or clipping
  const tooltipStyle = useMemo(() => {
    if (!hoveredPoint) return {};

    const xPct = (hoveredPoint.x / svgWidth) * 100;
    const yPct = (hoveredPoint.y / svgHeight) * 100;

    // Horizontal placement:
    // If point is on the left half (< 50%), position tooltip to the right with offset
    // If point is on the right half (>= 50%), position tooltip to the left with offset
    let left = `${xPct}%`;
    let xShift = "-50%";

    if (xPct < 50) {
      left = `${Math.max(4, xPct + 5)}%`;
      xShift = "0%";
    } else {
      left = `${Math.min(96, xPct - 5)}%`;
      xShift = "-100%";
    }

    // Vertical placement:
    // If point is at or below 42%, render upward into upper canvas space
    // If point is high in top 42%, render downward into middle canvas space
    let top = `${yPct}%`;
    let yShift = "0%";

    if (yPct >= 42) {
      top = `${Math.max(5, yPct - 4)}%`;
      yShift = "-100%";
    } else {
      top = `${Math.min(85, yPct + 4)}%`;
      yShift = "0%";
    }

    return {
      left,
      top,
      transform: `translate(${xShift}, ${yShift})`
    };
  }, [hoveredPoint]);

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center text-lg shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
              <IoTrendingUpOutline />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
                পারফরম্যান্স গ্রাফ
              </h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
                কুইজ রেটিং ট্র্যাজেক্টরি ও অগ্রগতি
              </p>
            </div>
          </div>
          {isFetchingRatings && (
            <div className="text-[10px] font-semibold text-purple-600 animate-pulse flex items-center gap-1.5" role="status">
              <div className="w-2.5 h-2.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
              <span>লোড হচ্ছে…</span>
            </div>
          )}
        </div>

        {/* Next Target Rank Goal Card */}
        {nextBand.title !== currentBand.title && (
          <div className="relative overflow-hidden bg-gradient-to-br from-[#1e1b4b] via-[#1e1438] to-[#0f172a] text-white border border-indigo-500/40 rounded-2xl p-3.5 sm:p-4 shadow-[0_10px_24px_-4px_rgba(30,27,75,0.45),inset_0_2px_4px_rgba(255,255,255,0.22),inset_0_-2px_4px_rgba(0,0,0,0.6)] flex flex-col gap-2.5 z-10 group">
            {/* Ambient Pulse Glow */}
            <div className="absolute -top-6 -right-6 w-28 h-28 bg-rose-500/20 rounded-full blur-2xl pointer-events-none animate-pulse" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center text-xs shadow-[0_3px_8px_rgba(244,63,94,0.3),inset_0_1px_1.5px_rgba(255,255,255,0.4)] animate-pulse shrink-0">
                  <FaBullseye className="animate-spin" style={{ animationDuration: '6s' }} />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span className="text-[11px] text-purple-200/80 font-bold">
                    পরবর্তী টার্গেট:
                  </span>
                  <span
                    className="font-extrabold text-xs px-2.5 py-0.5 rounded-full border shadow-[0_2px_5px_rgba(0,0,0,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.3)] inline-flex items-center font-sans whitespace-nowrap"
                    style={{
                      background: nextBand.badgeBg,
                      color: nextBand.badgeText,
                      borderColor: nextBand.border
                    }}
                  >
                    {nextBand.title}
                  </span>
                </div>
              </div>

              {/* Glowing Remaining Points Badge */}
              <span className="text-xs font-black font-sans px-2.5 py-0.5 rounded-full bg-gradient-to-b from-amber-400/30 to-amber-500/15 border border-amber-400/40 text-amber-300 shrink-0 whitespace-nowrap shadow-[0_2px_6px_rgba(245,158,11,0.2),inset_0_1px_1.5px_rgba(255,255,255,0.3)]">
                {toBengaliNumber(pointsToNext)} পয়েন্ট বাকি
              </span>
            </div>

            {/* Animated Multi-Stop Radiant Progress Bar */}
            <div className="flex flex-col gap-1">
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden relative p-[1px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)] border border-white/10">
                <div
                  className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-purple-500 via-pink-500 to-rose-500 shadow-md relative"
                  style={{ width: `${nextProgress}%` }}
                >
                  {/* Glowing Shine Beam */}
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-pulse" />
                </div>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-purple-300/80 font-sans px-0.5">
                <span>{toBengaliNumber(currentRating)} রেটিং</span>
                <span>টার্গেট: {toBengaliNumber(nextBand.min)} পয়েন্ট ({toBengaliNumber(nextProgress)}%)</span>
              </div>
            </div>
          </div>
        )}

        {/* Filter Bar with Year/Month Dropdown */}
        <div className="flex items-center justify-between gap-2 relative z-30">
          {/* Custom Multi-Select Dropdown Filter for Quiz Categories */}
          <div className="relative min-w-0" ref={categoryDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setIsCategoryDropdownOpen((prev) => !prev);
                setIsFilterDropdownOpen(false);
              }}
              className="h-8.5 sm:h-9 px-3.5 sm:px-4 bg-gradient-to-b from-white to-slate-100/90 hover:from-purple-50 hover:to-indigo-50 border border-slate-200/80 hover:border-purple-200 rounded-full text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_2px_6px_rgba(0,0,0,0.04),inset_0_1px_1.5px_rgba(255,255,255,1),inset_0_-1px_1.5px_rgba(0,0,0,0.03)] active:scale-95 whitespace-nowrap"
            >
              <IoFilterOutline className="text-purple-600 text-xs shrink-0 self-center" />
              <span className="whitespace-nowrap leading-none self-center">{selectedCategoryLabel}</span>
              <FaChevronDown
                className={`text-[9px] text-slate-400 shrink-0 self-center transition-transform duration-200 ${
                  isCategoryDropdownOpen ? "rotate-180 text-purple-600" : ""
                }`}
              />
            </button>

            {/* Category Dropdown Popover */}
            {isCategoryDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-[290px] sm:w-[320px] bg-white border border-slate-200 rounded-2xl p-2.5 shadow-2xl z-50 flex flex-col gap-1.5 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between px-2 pb-1.5 border-b border-slate-100 text-[10.5px] font-bold text-slate-500">
                  <span>কুইজ তালিকা ও রেটিং স্কোর</span>
                  <button
                    type="button"
                    onClick={selectAllCategories}
                    className="text-purple-600 hover:underline cursor-pointer text-[10.5px]"
                  >
                    সবগুলো সিলেক্ট
                  </button>
                </div>

                <div className="flex flex-col gap-1 max-h-[220px] overflow-y-auto pr-0.5">
                  {categoryStats.map((cat) => {
                    const isActive = activeCategories[cat.id];
                    return (
                      <div
                        key={cat.id}
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors border ${
                          isActive
                            ? "bg-purple-50/90 border-purple-200 text-purple-950 shadow-xs"
                            : "bg-white border-transparent text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {/* Left: Checkbox + Color Dot + Full Quiz Name */}
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition-all flex-shrink-0 ${
                              isActive
                                ? "bg-purple-600 border-purple-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isActive && <FaCheck className="text-[8px]" />}
                          </div>
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ background: cat.color }}
                          />
                          <span className="font-bold text-slate-800 truncate text-[11.5px]">
                            {cat.name}
                          </span>
                        </div>

                        {/* Right: Current Rating + Peak Rating + Band Badge */}
                        <div className="flex items-center gap-1.5 font-sans flex-shrink-0 ml-2">
                          <span className="font-black text-slate-900 text-xs">
                            {cat.currentRating}
                          </span>
                          <span className="text-[9.5px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                            👑 {cat.peakRating}
                          </span>
                          <span
                            className="text-[9px] font-extrabold px-1.5 py-0.5 rounded tracking-wide uppercase shadow-xs"
                            style={{
                              background: cat.currentBand.badgeBg,
                              color: cat.currentBand.badgeText,
                              border: `1px solid ${cat.currentBand.border}`
                            }}
                          >
                            {cat.currentBand.title}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2-Column Year | Month Dropdown Trigger & Popover (Identical to Streak Section) */}
          <div className="relative flex-shrink-0" ref={filterDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setIsFilterDropdownOpen((prev) => !prev);
                setIsCategoryDropdownOpen(false);
              }}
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
                  </div>

                  {/* All Months / Full Year Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth("all");
                      setIsFilterDropdownOpen(false);
                    }}
                    className={`w-full h-7 px-2 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 border box-border ${
                      selectedMonth === "all"
                        ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                        : "bg-slate-100/90 border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200"
                    }`}
                  >
                    <span>All (সারা বছর)</span>
                  </button>

                  {/* 3x4 Month Grid in English */}
                  <div className="grid grid-cols-3 gap-1">
                    {ALL_MONTHS.map((m) => {
                      const isSelected = selectedMonth === m.id.toString() || selectedMonth === m.id;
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


        {/* Vibrant Line Chart Canvas with Clay Inset Frame */}
        <div
          className="relative w-full bg-white border border-slate-200/80 rounded-2xl p-2.5 shadow-[0_4px_12px_rgba(0,0,0,0.03),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] overflow-hidden"
          ref={chartContainerRef}
        >
          <svg
            className={`w-full h-auto block overflow-visible select-none ${
              chartViewport.zoom > MIN_CHART_ZOOM
                ? isChartPanning ? "cursor-grabbing" : "cursor-grab"
                : "cursor-default"
            }`}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            style={{ touchAction: chartViewport.zoom > MIN_CHART_ZOOM ? "pan-y" : "auto" }}
            onWheel={handleChartWheel}
            onPointerDown={handleChartPointerDown}
            onPointerMove={handleChartPointerMove}
            onPointerUp={endChartPan}
            onPointerCancel={endChartPan}
            onClick={() => {
              didPanRef.current = false;
              setHoveredPoint(null);
            }}
          >
            <defs>
              <filter id="glowPeak" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
              <clipPath id="ratingPlotClip">
                <rect x={padLeft} y={padTop - 18} width={plotWidth} height={plotHeight + 36} />
              </clipPath>
            </defs>

            {/* ── 5 Visually Distinct Rank Tier Background Layers ── */}
            {/* Master Tier Layer (50-60): Warm Golden Amber */}
            <rect
              x={padLeft}
              y={getY(60)}
              width={plotWidth}
              height={getY(50) - getY(60)}
              fill="rgba(245, 158, 11, 0.15)"
            />
            {/* Expert Tier Layer (40-50): Amethyst Violet */}
            <rect
              x={padLeft}
              y={getY(50)}
              width={plotWidth}
              height={getY(40) - getY(50)}
              fill="rgba(124, 58, 237, 0.15)"
            />
            {/* Specialist Tier Layer (30-40): Electric Sapphire Blue */}
            <rect
              x={padLeft}
              y={getY(40)}
              width={plotWidth}
              height={getY(30) - getY(40)}
              fill="rgba(37, 99, 235, 0.12)"
            />
            {/* Thinker Tier Layer (20-30): Emerald Mint */}
            <rect
              x={padLeft}
              y={getY(30)}
              width={plotWidth}
              height={getY(20) - getY(30)}
              fill="rgba(16, 185, 129, 0.12)"
            />
            {/* Brainy Tier Layer (0-20): Slate Gray */}
            <rect
              x={padLeft}
              y={getY(20)}
              width={plotWidth}
              height={getY(0) - getY(20)}
              fill="rgba(100, 116, 139, 0.08)"
            />

            {/* Subtle Horizontal Grid Reference Lines */}
            {[0, 20, 30, 40, 50, 60].map((ratingVal) => {
              const y = getY(ratingVal);
              return (
                <g key={ratingVal}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={padLeft + plotWidth}
                    y2={y}
                    stroke="#94a3b8"
                    strokeWidth="0.75"
                    strokeDasharray={ratingVal === 0 || ratingVal === 60 ? "none" : "3,3"}
                    opacity={ratingVal === 0 || ratingVal === 60 ? "0.6" : "0.35"}
                  />
                  <text x={padLeft - 6} y={y + 3.5} fontSize="9" fill="#64748b" textAnchor="end" fontWeight="700">
                    {ratingVal}
                  </text>
                </g>
              );
            })}

            {/* ── High-Contrast Colorful Performance Band Pill Badges (Right Axis) ── */}
            {/* Grandmaster Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(60) - 7.5})`}>
              <rect width="58" height="15" rx="7.5" fill="#ffe4e6" stroke="#fda4af" strokeWidth="1" />
              <text x="29" y="10.5" fontSize="8" fill="#be123c" textAnchor="middle" fontWeight="800">Grandmaster</text>
            </g>

            {/* Master Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(55) - 7.5})`}>
              <rect width="42" height="15" rx="7.5" fill="#fef3c7" stroke="#fde68a" strokeWidth="1" />
              <text x="21" y="10.5" fontSize="8" fill="#b45309" textAnchor="middle" fontWeight="800">Master</text>
            </g>

            {/* Expert Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(45) - 7.5})`}>
              <rect width="42" height="15" rx="7.5" fill="#ede9fe" stroke="#c4b5fd" strokeWidth="1" />
              <text x="21" y="10.5" fontSize="8" fill="#6d28d9" textAnchor="middle" fontWeight="800">Expert</text>
            </g>

            {/* Specialist Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(35) - 7.5})`}>
              <rect width="52" height="15" rx="7.5" fill="#dbeafe" stroke="#93c5fd" strokeWidth="1" />
              <text x="26" y="10.5" fontSize="8" fill="#1d4ed8" textAnchor="middle" fontWeight="800">Specialist</text>
            </g>

            {/* Thinker Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(25) - 7.5})`}>
              <rect width="46" height="15" rx="7.5" fill="#dcfce7" stroke="#86efac" strokeWidth="1" />
              <text x="23" y="10.5" fontSize="8" fill="#15803d" textAnchor="middle" fontWeight="800">Thinker</text>
            </g>

            {/* Brainy Pill */}
            <g transform={`translate(${padLeft + plotWidth + 3}, ${getY(10) - 7.5})`}>
              <rect width="44" height="15" rx="7.5" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
              <text x="22" y="10.5" fontSize="8" fill="#475569" textAnchor="middle" fontWeight="800">Brainy</text>
            </g>

            {/* X-axis Date Labels */}
            {(() => {
              let lastRenderedX = -999;
              return filteredData.map((d, idx) => {
                if (d.isTick === false) return null;
                const x = getX(idx, filteredData.length);
                if (!isXVisible(x)) return null;
                if (Math.abs(x - lastRenderedX) < 32) return null;
                lastRenderedX = x;
                return (
                  <text
                    key={idx}
                    x={x}
                    y={padTop + plotHeight + 16}
                    fontSize="9"
                    fill="#64748b"
                    textAnchor="middle"
                    fontWeight="600"
                    style={{ transition: isChartPanning ? "none" : "x 280ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  >
                    {d.date}
                  </text>
                );
              });
            })()}

            {/* ── All Active Category Rating Lines with Distinct Color Coding ── */}
            <g clipPath="url(#ratingPlotClip)">{QUIZ_CATEGORIES.map((cat) => {
              if (!activeCategories[cat.id]) return null;

              const validPoints = filteredData
                .map((d, idx) => {
                  const val = d[cat.id];
                  if (val === null || val === undefined) return null;
                  return {
                    x: getX(idx, filteredData.length),
                    y: getY(val),
                    val,
                    score: d.scores ? d.scores[cat.id] : val,
                    date: d.date,
                    round: d.round,
                    hasData: d.hasData ? d.hasData[cat.id] : false,
                    cat
                  };
                })
                .filter(Boolean);

              const pathString = createSmoothPath(validPoints);

              return (
                <g key={cat.id}>
                  {validPoints.length > 1 && (
                    <path
                      d={pathString}
                      fill="none"
                      stroke={cat.color}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                      style={{ transition: isChartPanning ? "none" : "d 280ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                    />
                  )}
                  {validPoints.map((pt, pIdx) => {
                    // No dot point if the date has no value
                    if (!pt.hasData || !isXVisible(pt.x)) return null;

                    const isHovered =
                      hoveredPoint &&
                      hoveredPoint.cat?.id === cat.id &&
                      hoveredPoint.round === pt.round;

                    return (
                      <g
                        key={pIdx}
                        className="cursor-pointer group"
                        onMouseEnter={() => setHoveredPoint(pt)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (didPanRef.current) {
                            didPanRef.current = false;
                            return;
                          }
                          setHoveredPoint((prev) =>
                            prev?.cat?.id === cat.id && prev?.round === pt.round ? null : pt
                          );
                        }}
                      >
                        {/* Generous invisible hit area for effortless clicking & touching (40px clickable diameter) */}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={20}
                          fill="transparent"
                          className="cursor-pointer"
                        />
                        {/* Outer Colored Halo on hover */}
                        {isHovered && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={9}
                            fill={cat.color}
                            opacity="0.3"
                            className="animate-ping pointer-events-none"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6 : 4}
                          fill="#ffffff"
                          stroke={cat.color}
                          strokeWidth={isHovered ? 3 : 2.2}
                          className="pointer-events-none transition-all duration-150"
                          style={{
                            transition: isChartPanning
                              ? "none"
                              : "cx 280ms cubic-bezier(0.22, 1, 0.36, 1), cy 280ms cubic-bezier(0.22, 1, 0.36, 1), r 150ms"
                          }}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}</g>

            {/* ── Peak Rating Highlight Point with Sparkling Glow Tag (Interactive) ── */}
            {peakInfo && isXVisible(peakInfo.x) && (
              <g
                className="cursor-pointer"
                clipPath="url(#ratingPlotClip)"
                onMouseEnter={() => setHoveredPoint(peakInfo)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (didPanRef.current) {
                    didPanRef.current = false;
                    return;
                  }
                  setHoveredPoint((prev) => (prev?.val === peakInfo.val && prev?.date === peakInfo.date ? null : peakInfo));
                }}
              >
                <line
                  x1={peakInfo.x}
                  y1={peakInfo.y}
                  x2={peakInfo.x}
                  y2={padTop + plotHeight}
                  stroke="#f59e0b"
                  strokeWidth="1.5"
                  strokeDasharray="2,2"
                  opacity="0.7"
                  className="pointer-events-none"
                />
                {/* Large transparent hit area covering the peak point and crown tag */}
                <circle cx={peakInfo.x} cy={peakInfo.y} r={22} fill="transparent" />
                <circle cx={peakInfo.x} cy={peakInfo.y} r="8" fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.8" className="pointer-events-none" />
                <circle cx={peakInfo.x} cy={peakInfo.y} r="4.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" filter="url(#glowPeak)" className="pointer-events-none" />
                <g transform={`translate(${peakInfo.x}, ${Math.max(14, peakInfo.y - 13)})`}>
                  <rect x="-26" y="-14" width="52" height="16" rx="8" fill="#b45309" stroke="#ffffff" strokeWidth="1" />
                  <text x="0" y="-3" fontSize="9" fill="#ffffff" textAnchor="middle" fontWeight="800" className="pointer-events-none select-none">
                    👑 {peakInfo.rating}
                  </text>
                </g>
              </g>
            )}
          </svg>

          {/* shadcn Popover - Portal-rendered with automatic collision detection & zero clipping */}
          {hoveredPoint && (
            <Popover open={Boolean(hoveredPoint)} onOpenChange={(open) => { if (!open) setHoveredPoint(null); }}>
              <PopoverAnchor
                style={{
                  position: "absolute",
                  left: `${(hoveredPoint.x / svgWidth) * 100}%`,
                  top: `${(hoveredPoint.y / svgHeight) * 100}%`,
                  width: "1px",
                  height: "1px",
                  pointerEvents: "none"
                }}
              />
              <PopoverContent
                side={hoveredPoint.x < svgWidth * 0.5 ? "right" : "left"}
                align={hoveredPoint.y < svgHeight * 0.5 ? "start" : "end"}
                sideOffset={14}
                collisionPadding={16}
                className="w-auto min-w-[165px] max-w-[220px] p-3 bg-slate-900/95 text-white border border-white/15 rounded-2xl shadow-2xl backdrop-blur-md z-50 pointer-events-auto"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onInteractOutside={() => setHoveredPoint(null)}
              >
                <div className="flex items-center justify-between gap-3 font-bold border-b border-white/10 pb-1.5 text-xs">
                  <span style={{ color: hoveredPoint.cat.color }}>{hoveredPoint.cat.name}</span>
                  <span className="text-slate-400 text-[10px]">{hoveredPoint.date}</span>
                </div>
                <div className="flex flex-col gap-1 pt-1.5 text-xs">
                  <div className="flex items-center justify-between gap-3 text-slate-300">
                    <span>Round Score:</span>
                    <span className="font-bold text-white">{hoveredPoint.score}/60</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-slate-300">
                    <span>Delta (ΔR):</span>
                    <span className="font-bold text-emerald-400">
                      +{Math.max(1, calculateRatingDelta(hoveredPoint.score, hoveredPoint.val - 3))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-slate-300">
                    <span>Rating:</span>
                    <span className="font-bold text-amber-300">{hoveredPoint.val}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-slate-300">
                    <span>Band:</span>
                    <span className="font-bold text-purple-300">{getPerformanceBand(hoveredPoint.val).title}</span>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>

        {/* ── Professional Integrated Timeline Navigator (TradingView / Apple Style) ── */}
        <div className="mt-2.5 w-full flex flex-col gap-2 select-none border-t border-slate-100 pt-2.5">
          {/* Controls Bar: Active Date Window & Range Filter Chips */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-purple-100 text-purple-700 text-[10px] shadow-2xs">
                <FaCalendarDays className="h-2.5 w-2.5" />
              </span>
              <span className="tabular-nums tracking-tight font-sans font-semibold text-slate-800">
                {visibleDateRangeLabel}
              </span>
            </div>

            {/* Quick Range Selector Chips */}
            <div className="flex items-center gap-1 bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/60">
              <button
                type="button"
                onClick={() => handleRangePreset("all")}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                  activePreset === "all"
                    ? "bg-white text-purple-700 shadow-2xs ring-1 ring-purple-500/20"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                }`}
              >
                সম্পূর্ণ মাস
              </button>
              <button
                type="button"
                onClick={() => handleRangePreset("15d")}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                  activePreset === "15d"
                    ? "bg-white text-purple-700 shadow-2xs ring-1 ring-purple-500/20"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                }`}
              >
                ১৫ দিন
              </button>
              <button
                type="button"
                onClick={() => handleRangePreset("7d")}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                  activePreset === "7d"
                    ? "bg-white text-purple-700 shadow-2xs ring-1 ring-purple-500/20"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                }`}
              >
                ৭ দিন
              </button>
            </div>
          </div>

          {/* Precision Draggable Timeline Scrubber Bar */}
          <div className="relative w-full px-0.5">
            <div
              ref={timelineTrackRef}
              onMouseDown={handleTimelineMouseDown}
              onTouchStart={handleTimelineTouchStart}
              onTouchMove={handleTimelineTouchMove}
              onTouchEnd={handleTimelineTouchEnd}
              title="টাইমলাইন স্ক্রোল বা ড্র্যাগ করতে ক্লিক করুন"
              className="relative w-full h-6 rounded-lg bg-slate-100/90 border border-slate-200/80 p-0.5 overflow-hidden shadow-inner cursor-pointer select-none touch-none hover:bg-slate-200/50 transition-colors"
            >
              {/* Subtle Background Time Grid Ticks */}
              <div className="absolute inset-0 flex justify-between items-center px-4 pointer-events-none opacity-25">
                <div className="w-px h-2.5 bg-slate-400" />
                <div className="w-px h-2.5 bg-slate-400" />
                <div className="w-px h-3.5 bg-slate-500" />
                <div className="w-px h-2.5 bg-slate-400" />
                <div className="w-px h-2.5 bg-slate-400" />
              </div>

              {/* Draggable Viewport Window Lens */}
              <div
                className={`h-full rounded-md relative transition-all duration-75 flex items-center justify-between px-1 ${
                  chartViewport.zoom > MIN_CHART_ZOOM
                    ? isTimelineDragging
                      ? "bg-gradient-to-r from-purple-500/30 via-indigo-500/30 to-purple-500/30 border-2 border-purple-700 ring-2 ring-purple-400/50 shadow-md cursor-grabbing"
                      : "bg-gradient-to-r from-purple-500/20 via-indigo-500/20 to-purple-500/20 border-2 border-purple-600 shadow-xs ring-1 ring-purple-400/30 hover:border-purple-700 cursor-grab"
                    : "bg-purple-500/10 border border-purple-300/60 shadow-none cursor-default"
                }`}
                style={{
                  width: `${thumbWidthPercent}%`,
                  marginLeft: `${thumbLeftPercent}%`
                }}
              >
                {/* Left Grip Handle */}
                {chartViewport.zoom > MIN_CHART_ZOOM && (
                  <span className="w-1 h-3 rounded-full bg-purple-600/70 pointer-events-none shrink-0" />
                )}

                {/* Central Drag Grip */}
                {chartViewport.zoom > MIN_CHART_ZOOM && (
                  <div className="flex items-center gap-0.5 opacity-60 pointer-events-none">
                    <span className="w-0.5 h-2 bg-purple-700 rounded-full" />
                    <span className="w-0.5 h-2 bg-purple-700 rounded-full" />
                    <span className="w-0.5 h-2 bg-purple-700 rounded-full" />
                  </div>
                )}

                {/* Right Grip Handle */}
                {chartViewport.zoom > MIN_CHART_ZOOM && (
                  <span className="w-1 h-3 rounded-full bg-purple-600/70 pointer-events-none shrink-0" />
                )}
              </div>
            </div>
          </div>

          {/* Month Boundary & Interaction Guidance Subtext */}
          <div className="flex items-center justify-between px-1 text-[10px] font-semibold text-slate-400">
            <span className="tabular-nums">{firstDateLabel}</span>
            <span className="text-[9.5px] font-medium text-slate-400">
              {chartViewport.zoom > MIN_CHART_ZOOM
                ? "↔️ ড্র্যাগ করে যেকোনো সময়সীমা দেখুন"
                : "দিনভিত্তিক দেখতে উপরের বাটন চাপুন বা গ্রাফ ড্র্যাগ করুন"}
            </span>
            <span className="tabular-nums">{lastDateLabel}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
