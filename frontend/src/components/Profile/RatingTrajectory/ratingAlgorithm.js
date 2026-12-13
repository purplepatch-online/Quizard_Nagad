import {
  PERFORMANCE_BANDS,
  PERFORMANCE_BANDS_MAP,
  getPerformanceBand,
  getBandTextColor,
  getBandBadgeStyle,
  QUIZ_LIST,
  QUIZ_METADATA,
  QUIZ_EVENT_ID,
  PORTAL_ID,
  QUIZ_SERVICE_TYPE
} from '../../../config/quizConfig';

export {
  PERFORMANCE_BANDS,
  PERFORMANCE_BANDS_MAP,
  getPerformanceBand,
  getBandTextColor,
  getBandBadgeStyle,
  QUIZ_LIST,
  QUIZ_METADATA,
  QUIZ_EVENT_ID,
  PORTAL_ID,
  QUIZ_SERVICE_TYPE
};

export const QUIZ_CATEGORIES = QUIZ_LIST;

export const ALL_MONTHS = [
  { id: 0, nameEng: "Jan", shortBengali: "Jan" },
  { id: 1, nameEng: "Feb", shortBengali: "Feb" },
  { id: 2, nameEng: "Mar", shortBengali: "Mar" },
  { id: 3, nameEng: "Apr", shortBengali: "Apr" },
  { id: 4, nameEng: "May", shortBengali: "May" },
  { id: 5, nameEng: "Jun", shortBengali: "Jun" },
  { id: 6, nameEng: "Jul", shortBengali: "Jul" },
  { id: 7, nameEng: "Aug", shortBengali: "Aug" },
  { id: 8, nameEng: "Sep", shortBengali: "Sep" },
  { id: 9, nameEng: "Oct", shortBengali: "Oct" },
  { id: 10, nameEng: "Nov", shortBengali: "Nov" },
  { id: 11, nameEng: "Dec", shortBengali: "Dec" }
];

export const AVAILABLE_YEARS = [
  { val: 2026, isCurrent: true },
  { val: 2025, isCurrent: false }
];

/**
 * Calculates the integer delta based on chapter 6 formula
 */
export function calculateRatingDelta(score, currentRating) {
  const gap = score - currentRating;
  return Math.round(0.60 * gap);
}

/**
 * Clamps rating between 0 and 60
 */
export function clampRating(rating) {
  return Math.max(0, Math.min(60, Math.round(rating)));
}

import { getUserTimeZone, parseUtcToLocalDate, getDaysInMonth, toBengaliNumber } from '../../../utils';

export { getUserTimeZone, parseUtcToLocalDate, getDaysInMonth, toBengaliNumber };

/**
 * Generates database-driven time-series rating data across categories filtered by Year & Month.
 * Resolves UTC timestamps using client local timezone.
 * Sets hasData[cat.id] = true only when real gameplay records exist on that date.
 */
export function generateCategoryRatingHistory(activeQuizScore = 0, selectedYear = 2026, selectedMonth = "all", backendRatings = null, quizCategories = QUIZ_CATEGORIES) {
  const isAllMonths = selectedMonth === "all";

  // Build helper map of database history records per category with local timezone parsing
  const categoryRecordsMap = {};
  const allParsedRecords = [];

  quizCategories.forEach((cat) => {
    const summary = backendRatings?.[cat.id];
    const history = summary?.recentHistory || summary?.RecentHistory || summary?.history || [];
    const parsedRecords = Array.isArray(history)
      ? history.map((r) => {
          const rawDate = r.createdAt || r.CreatedAt;
          const local = parseUtcToLocalDate(rawDate);
          return {
            ...r,
            ratingAfter: r.ratingAfter ?? r.RatingAfter ?? 0,
            roundScore: r.roundScore ?? r.RoundScore ?? 0,
            ratingBefore: r.ratingBefore ?? r.RatingBefore ?? 0,
            createdAtDate: new Date(rawDate),
            localYear: local.year,
            localMonth: local.month,
            localDay: local.day,
            cat
          };
        }).sort((a, b) => a.createdAtDate - b.createdAtDate)
      : [];

    categoryRecordsMap[cat.id] = {
      currentRating: summary?.currentRating ?? summary?.CurrentRating ?? 0,
      highestRating: summary?.highestRating ?? summary?.HighestRating ?? 0,
      records: parsedRecords
    };

    allParsedRecords.push(...parsedRecords);
  });

  allParsedRecords.sort((a, b) => a.createdAtDate - b.createdAtDate);

  if (!isAllMonths) {
    const monthIdx = parseInt(selectedMonth, 10);
    const monthInfo = ALL_MONTHS[monthIdx] || ALL_MONTHS[0];
    const mShort = monthInfo.shortBengali;
    const totalDays = getDaysInMonth(selectedYear, monthIdx);

    // Filter all records for selected year and month
    const monthAllRecords = allParsedRecords.filter(
      (r) => r.localYear === selectedYear && r.localMonth === monthIdx
    );

    const earliestDay = monthAllRecords.length > 0 ? Math.min(...monthAllRecords.map((r) => r.localDay)) : 999;
    const latestDay = monthAllRecords.length > 0 ? Math.max(...monthAllRecords.map((r) => r.localDay)) : -1;

    // Generate daily points for every day of the month (1..totalDays)
    const daysArray = Array.from({ length: totalDays }, (_, i) => i + 1);

    return daysArray.map((dayNum, idx) => {
      const dayFormatted = dayNum.toString().padStart(2, '0');
      const dateLabel = `${dayFormatted} ${mShort}`;
      const isTick = dayNum === 1 || (dayNum % 5 === 0 && totalDays - dayNum >= 3) || dayNum === totalDays;

      const categoryRatings = {};
      const categoryScores = {};
      const hasDataMap = {};

      // 1. Per-category calculation
      quizCategories.forEach((cat) => {
        const catData = categoryRecordsMap[cat.id];
        const records = catData.records;

        const catMonthRecords = records.filter(
          (r) => r.localYear === selectedYear && r.localMonth === monthIdx
        );

        if (catMonthRecords.length === 0) {
          categoryRatings[cat.id] = null;
          categoryScores[cat.id] = null;
          hasDataMap[cat.id] = false;
          return;
        }

        const catEarliest = Math.min(...catMonthRecords.map((r) => r.localDay));
        const catLatest = Math.max(...catMonthRecords.map((r) => r.localDay));

        if (dayNum < catEarliest || dayNum > catLatest) {
          categoryRatings[cat.id] = null;
          categoryScores[cat.id] = null;
          hasDataMap[cat.id] = false;
          return;
        }

        const dayRecords = catMonthRecords.filter((r) => r.localDay === dayNum);
        const recordsUpToDay = catMonthRecords.filter((r) => r.localDay <= dayNum);

        if (dayRecords.length > 0) {
          const latest = dayRecords[dayRecords.length - 1];
          categoryRatings[cat.id] = clampRating(latest.ratingAfter);
          categoryScores[cat.id] = clampRating(latest.roundScore);
          hasDataMap[cat.id] = true;
        } else if (recordsUpToDay.length > 0) {
          const latest = recordsUpToDay[recordsUpToDay.length - 1];
          categoryRatings[cat.id] = clampRating(latest.ratingAfter);
          categoryScores[cat.id] = clampRating(latest.roundScore);
          hasDataMap[cat.id] = false;
        } else {
          categoryRatings[cat.id] = null;
          categoryScores[cat.id] = null;
          hasDataMap[cat.id] = false;
        }
      });

      // 2. Unified Overall Rating calculation (highest rating among active categories on this date)
      let overallRating = null;
      let overallScore = null;
      let overallCat = quizCategories[0] || {id:'none',name:'কুইজ',color:'#8b5cf6'};
      let overallHasData = false;

      const activeCategoriesOnDate = quizCategories.map((cat) => ({
        cat,
        rating: categoryRatings[cat.id],
        score: categoryScores[cat.id],
        hasData: hasDataMap[cat.id]
      })).filter((item) => typeof item.rating === 'number' && item.rating > 0);

      if (activeCategoriesOnDate.length > 0) {
        const topCatItem = activeCategoriesOnDate.reduce((max, cur) => (cur.rating > max.rating ? cur : max), activeCategoriesOnDate[0]);
        overallRating = topCatItem.rating;
        overallScore = topCatItem.score;
        overallCat = topCatItem.cat;
        overallHasData = activeCategoriesOnDate.some((c) => c.hasData);
      } else if (monthAllRecords.length > 0 && dayNum >= earliestDay && dayNum <= latestDay) {
        const upToDayAll = monthAllRecords.filter((r) => r.localDay <= dayNum);
        if (upToDayAll.length > 0) {
          const maxRecord = upToDayAll.reduce((max, cur) => (cur.ratingAfter > max.ratingAfter ? cur : max), upToDayAll[0]);
          overallRating = clampRating(maxRecord.ratingAfter);
          overallScore = clampRating(maxRecord.roundScore);
          overallCat = maxRecord.cat;
          overallHasData = monthAllRecords.some((r) => r.localDay === dayNum);
        }
      }

      return {
        date: dateLabel,
        dayNum,
        isTick,
        round: dayNum,
        ...categoryRatings,
        overall: overallRating,
        overallScore,
        overallCat,
        scores: categoryScores,
        hasData: {
          ...hasDataMap,
          overall: overallHasData
        }
      };
    });
  }

  // Full-Year overview: Month-by-month historical progression for all 12 months (Jan - Dec)
  const yearAllRecords = allParsedRecords.filter((r) => r.localYear === selectedYear);
  const earliestMonth = yearAllRecords.length > 0 ? Math.min(...yearAllRecords.map((r) => r.localMonth)) : 999;
  const latestMonth = yearAllRecords.length > 0 ? Math.max(...yearAllRecords.map((r) => r.localMonth)) : -1;

  return ALL_MONTHS.map((m, idx) => {
    const dateLabel = m.nameEng;

    const categoryRatings = {};
    const categoryScores = {};
    const hasDataMap = {};

    quizCategories.forEach((cat) => {
      const catData = categoryRecordsMap[cat.id];
      const records = catData.records;

      const yearRecords = records.filter((r) => r.localYear === selectedYear);

      if (yearRecords.length === 0) {
        categoryRatings[cat.id] = null;
        categoryScores[cat.id] = null;
        hasDataMap[cat.id] = false;
        return;
      }

      const catEarliest = Math.min(...yearRecords.map((r) => r.localMonth));
      const catLatest = Math.max(...yearRecords.map((r) => r.localMonth));

      if (m.id < catEarliest || m.id > catLatest) {
        categoryRatings[cat.id] = null;
        categoryScores[cat.id] = null;
        hasDataMap[cat.id] = false;
        return;
      }

      const recordsInMonth = yearRecords.filter((r) => r.localMonth === m.id);
      const recordsUpToMonth = yearRecords.filter((r) => r.localMonth <= m.id);

      if (recordsInMonth.length > 0) {
        const latest = recordsInMonth[recordsInMonth.length - 1];
        categoryRatings[cat.id] = clampRating(latest.ratingAfter);
        categoryScores[cat.id] = clampRating(latest.roundScore);
        hasDataMap[cat.id] = true;
      } else if (recordsUpToMonth.length > 0) {
        const latest = recordsUpToMonth[recordsUpToMonth.length - 1];
        categoryRatings[cat.id] = clampRating(latest.ratingAfter);
        categoryScores[cat.id] = clampRating(latest.ratingAfter);
        hasDataMap[cat.id] = false;
      } else {
        categoryRatings[cat.id] = null;
        categoryScores[cat.id] = null;
        hasDataMap[cat.id] = false;
      }
    });

    // Unified Overall Rating for Year View (highest rating among active categories in this month)
    let overallRating = null;
    let overallScore = null;
    let overallCat = quizCategories[0] || {id:'none',name:'কুইজ',color:'#8b5cf6'};
    let overallHasData = false;

    const activeCategoriesInMonth = quizCategories.map((cat) => ({
      cat,
      rating: categoryRatings[cat.id],
      score: categoryScores[cat.id],
      hasData: hasDataMap[cat.id]
    })).filter((item) => typeof item.rating === 'number' && item.rating > 0);

    if (activeCategoriesInMonth.length > 0) {
      const topCatItem = activeCategoriesInMonth.reduce((max, cur) => (cur.rating > max.rating ? cur : max), activeCategoriesInMonth[0]);
      overallRating = topCatItem.rating;
      overallScore = topCatItem.score;
      overallCat = topCatItem.cat;
      overallHasData = activeCategoriesInMonth.some((c) => c.hasData);
    } else if (yearAllRecords.length > 0 && m.id >= earliestMonth && m.id <= latestMonth) {
      const upToMonthAll = yearAllRecords.filter((r) => r.localMonth <= m.id);
      if (upToMonthAll.length > 0) {
        const maxRecord = upToMonthAll.reduce((max, cur) => (cur.ratingAfter > max.ratingAfter ? cur : max), upToMonthAll[0]);
        overallRating = clampRating(maxRecord.ratingAfter);
        overallScore = clampRating(maxRecord.roundScore);
        overallCat = maxRecord.cat;
        overallHasData = yearAllRecords.some((r) => r.localMonth === m.id);
      }
    }

    return {
      date: dateLabel,
      round: idx + 1,
      ...categoryRatings,
      overall: overallRating,
      overallScore,
      overallCat,
      scores: categoryScores,
      hasData: {
        ...hasDataMap,
        overall: overallHasData
      }
    };
  });
}
