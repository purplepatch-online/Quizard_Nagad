/**
 * XP, Streaks, Milestone Badges & Heatmap Algorithm Module
 */

export const BADGE_TIERS = {
  bronze: { name: "ব্রোঞ্জ", color: "from-amber-600 to-amber-700", bg: "#fef3c7", text: "#92400e", border: "#fde68a" },
  silver: { name: "সিলভার", color: "from-slate-400 to-slate-500", bg: "#f1f5f9", text: "#334155", border: "#cbd5e1" },
  gold: { name: "গোল্ড", color: "from-amber-400 to-yellow-500", bg: "#fef9c3", text: "#854d0e", border: "#fef08a" },
  diamond: { name: "ডায়মন্ড", color: "from-cyan-400 to-blue-600", bg: "#e0f2fe", text: "#0369a1", border: "#bae6fd" },
  master: { name: "মাস্টার", color: "from-purple-600 to-pink-600", bg: "#f3e8ff", text: "#6b21a8", border: "#e9d5ff" }
};

const dhakaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export function getDhakaTodayParts() {
  const parts = Object.fromEntries(
    dhakaDateFormatter
      .formatToParts(new Date())
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

  return {
    year: parts.year,
    month: parts.month - 1,
    day: parts.day
  };
}

const currentDhakaYear = getDhakaTodayParts().year;
export const AVAILABLE_YEARS = Array.from({ length: 5 }, (_, index) => {
  const year = currentDhakaYear - index;
  return { val: year, label: String(year), isCurrent: index === 0 };
});

export const ALL_MONTHS = [
  { id: 0, nameEng: "Jan", nameBn: "জানুয়ারি" },
  { id: 1, nameEng: "Feb", nameBn: "ফেব্রুয়ারি" },
  { id: 2, nameEng: "Mar", nameBn: "মার্চ" },
  { id: 3, nameEng: "Apr", nameBn: "এপ্রিল" },
  { id: 4, nameEng: "May", nameBn: "মে" },
  { id: 5, nameEng: "Jun", nameBn: "জুন" },
  { id: 6, nameEng: "Jul", nameBn: "জুলাই" },
  { id: 7, nameEng: "Aug", nameBn: "অগাস্ট" },
  { id: 8, nameEng: "Sep", nameBn: "সেপ্টেম্বর" },
  { id: 9, nameEng: "Oct", nameBn: "অক্টোবর" },
  { id: 10, nameEng: "Nov", nameBn: "নভেম্বর" },
  { id: 11, nameEng: "Dec", nameBn: "ডিসেম্বর" }
];

export const MILESTONE_BADGES = [
  {
    id: "streak_3",
    title: "Streak Starter",
    bengaliTitle: "স্ট্রিক স্টার্টার",
    tier: "bronze",
    criteria: "টানা ৩ দিন কুইজ সেশন সম্পন্ন করুন",
    xpReward: 100,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "🔥"
  },
  {
    id: "streak_7",
    title: "Week Warrior",
    bengaliTitle: "সপ্তাহ যোদ্ধা",
    tier: "silver",
    criteria: "টানা ৭ দিন সক্রিয় স্ট্রিক বজায় রাখুন",
    xpReward: 250,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "⚡"
  },
  {
    id: "streak_15",
    title: "Half-Month Titan",
    bengaliTitle: "হাফ-মান্থ টাইটান",
    tier: "gold",
    criteria: "টানা ১৫ দিন সক্রিয় স্ট্রিক বজায় রাখুন",
    xpReward: 500,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "🛡️"
  },
  {
    id: "streak_30",
    title: "Monthly Legend",
    bengaliTitle: "মান্থলি লিজেন্ড",
    tier: "diamond",
    criteria: "টানা ৩০ দিন সক্রিয় স্ট্রিক বজায় রাখুন",
    xpReward: 1000,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "👑"
  },
  {
    id: "perfect_score_5",
    title: "Flawless Mind",
    bengaliTitle: "নিখুঁত মেধা",
    tier: "silver",
    criteria: "৫টি কুইজে ১০০% সঠিক উত্তর দিন",
    xpReward: 200,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "🎯"
  },
  {
    id: "tournament_champ",
    title: "Tournament Victor",
    bengaliTitle: "টুর্নামেন্ট বিজয়ী",
    tier: "master",
    criteria: "একটি টুর্নামেন্টে শীর্ষ ৩-এ স্থান অর্জন করুন",
    xpReward: 800,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "🏆"
  },
  {
    id: "speed_demon",
    title: "Speed Demon",
    bengaliTitle: "গতিমানব",
    tier: "silver",
    criteria: "প্রতিটি প্রশ্নের উত্তর ৫ সেকেন্ডের নিচে দিন",
    xpReward: 150,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "⚡"
  },
  {
    id: "centurion",
    title: "Centurion",
    bengaliTitle: "শততম কুইজার",
    tier: "diamond",
    criteria: "সর্বমোট ১০০টি কুইজ সেশন সম্পন্ন করুন",
    xpReward: 750,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    icon: "💯"
  }
];

export const SAMPLE_XP_LEDGER = [
  {
    id: 106,
    event: "streak_daily_20",
    title: "দৈনিক স্ট্রিক বোনাস (দিন ৯)",
    amount: 20,
    balanceAfter: 2840,
    date: "৩০ অগাস্ট ২০২৬, ০৯:০০ AM",
    type: "streak"
  },
  {
    id: 105,
    event: "first_game_50",
    title: "দিনের ১ম কুইজ সম্পন্ন বোনাস",
    amount: 50,
    balanceAfter: 2820,
    date: "৩০ অগাস্ট ২০২৬, ০৯:০০ AM",
    type: "bonus"
  },
  {
    id: 104,
    event: "streak_daily_20",
    title: "দৈনিক স্ট্রিক বোনাস (দিন ৮)",
    amount: 20,
    balanceAfter: 2702,
    date: "২৯ অগাস্ট ২০২৬, ১০:৩০ AM",
    type: "streak"
  },
  {
    id: 103,
    event: "quiz_round",
    title: "মেগা টুর্নামেন্ট রাউন্ড সমাপ্তি",
    amount: 70,
    balanceAfter: 2682,
    date: "২৯ অগাস্ট ২০২৬, ১০:২৫ AM",
    type: "quiz"
  },
  {
    id: 102,
    event: "badge_unlock",
    title: "ব্যাজ অর্জন: Master Strategist",
    amount: 600,
    balanceAfter: 2612,
    date: "২৮ অগাস্ট ২০২৬, ০৪:১৫ PM",
    type: "badge"
  },
  {
    id: 101,
    event: "streak_daily_20",
    title: "দৈনিক স্ট্রিক বোনাস (দিন ৭)",
    amount: 20,
    balanceAfter: 2012,
    date: "২৮ অগাস্ট ২০২৬, ০৮:০০ AM",
    type: "streak"
  }
];

export function toBengaliNumber(num) {
  if (num === null || num === undefined) return "০";
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/[0-9]/g, (d) => bengaliDigits[parseInt(d)]);
}

export function calculatePlayerLevel(totalXp = 0) {
  const level = Math.floor(totalXp / 200) + 1;
  const currentLevelXp = totalXp % 200;
  const xpNeededForNext = 200 - currentLevelXp;
  const progressPercent = Math.round((currentLevelXp / 200) * 100);
  return { level, currentLevelXp, xpNeededForNext, progressPercent, totalXp };
}

/**
 * Generate Grouped Month-by-Month Activity Grid Filtered by Year
 * Always generates full 12-month array so horizontal scrolling is always continuous
 */
export function generateYearMonthActivity(selectedYear = 2026, selectedMonth = "all", currentStreakDays = 0, dailyActivity = []) {
  const today = getDhakaTodayParts();
  const targetYear = parseInt(selectedYear, 10);
  const todayYear = today.year;
  const todayMonth = today.month;
  const todayDate = today.day;
  const todayStr = `${todayYear}-${String(todayMonth + 1).padStart(2, "0")}-${String(todayDate).padStart(2, "0")}`;

  // Build lookup map from real backend daily activity
  const activityMap = {};
  if (Array.isArray(dailyActivity)) {
    dailyActivity.forEach((act) => {
      const rawDate = act?.date ?? act?.Date;
      if (rawDate) {
        const dateKey = rawDate.split("T")[0];
        const previous = activityMap[dateKey];
        activityMap[dateKey] = {
          roundsCount: (previous?.roundsCount ?? 0) + Number(act.roundsCount ?? act.RoundsCount ?? act.count ?? 0),
          xpEarned: (previous?.xpEarned ?? 0) + Number(act.xpEarned ?? act.XpEarned ?? act.xp ?? 0),
          eventIds: [...new Set([...(previous?.eventIds ?? []), ...(act.eventIds ?? act.EventIds ?? [])])],
          isCurrentStreakDay: Boolean(
            previous?.isCurrentStreakDay || act.isCurrentStreakDay || act.IsCurrentStreakDay
          ),
          isStreakRepaired: Boolean(
            previous?.isStreakRepaired ||
            act.isStreakRepaired ||
            act.IsStreakRepaired ||
            act.is_streak_repaired ||
            act.repaired
          )
        };
      }
    });
  }

  // Always generate all 12 months for seamless horizontal scrolling
  const monthIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  let totalContributions = 0;

  const months = monthIndices.map((monthIndex) => {
    const monthNameEng = ALL_MONTHS[monthIndex].nameEng;
    const monthNameBn = ALL_MONTHS[monthIndex].nameBn;

    const currentYearNum = todayYear;
    const currentMonthNum = todayMonth;

    const isCurrentMonth = targetYear === currentYearNum && monthIndex === currentMonthNum;
    const isFutureMonth = targetYear > currentYearNum || (targetYear === currentYearNum && monthIndex > currentMonthNum);
    const isSelectedFilteredMonth = selectedMonth !== "all" && parseInt(selectedMonth, 10) === monthIndex;

    // Month boundary
    const firstDay = new Date(targetYear, monthIndex, 1);
    const lastDay = new Date(targetYear, monthIndex + 1, 0);

    // Align start to Sunday
    const startSunday = new Date(firstDay);
    startSunday.setDate(firstDay.getDate() - firstDay.getDay());

    const weeks = [];
    let currentDayIter = new Date(startSunday);

    while (currentDayIter <= lastDay || currentDayIter.getDay() !== 0) {
      if (currentDayIter.getDay() === 0) {
        weeks.push([]);
      }

      const currentWeek = weeks[weeks.length - 1];
      const cellYear = currentDayIter.getFullYear();
      const cellMonth = currentDayIter.getMonth();
      const cellDay = currentDayIter.getDate();
      const isSameMonth = cellMonth === monthIndex;

      const cellDateStr = `${cellYear}-${String(cellMonth + 1).padStart(2, "0")}-${String(cellDay).padStart(2, "0")}`;
      const isToday = cellDateStr === todayStr;
      const isFuture = cellYear > todayYear || (cellYear === todayYear && (cellMonth > todayMonth || (cellMonth === todayMonth && cellDay > todayDate)));

      const eventIds = activityMap[cellDateStr]?.eventIds || [];
      let count = 0;
      let xp = 0;
      let level = 0;
      let hasActivity = false;
      let isStreak = false;
      let isRepaired = false;
      let isMegaSurge = false;

      // 1. Check real activity map first
      if (activityMap[cellDateStr]) {
        const act = activityMap[cellDateStr];
        count = act.roundsCount;
        xp = act.xpEarned;
        isRepaired = Boolean(act.isStreakRepaired);
        if (count > 0 || isRepaired) {
          hasActivity = true;
          isStreak = act.isCurrentStreakDay || isRepaired;
          // Intensity level based on exact number of rounds played
          if (count === 1 || (count === 0 && isRepaired)) level = 1;
          else if (count <= 3) level = 2;
          else if (count <= 6) level = 3;
          else level = 4;
        }
      }

      const contributesToSelection = selectedMonth === "all"
        || parseInt(selectedMonth, 10) === monthIndex;
      if (count > 0 && !isFuture && contributesToSelection) {
        totalContributions += count;
      }

      currentWeek.push({
        eventIds,
        date: cellDateStr,
        bengaliDate: `${toBengaliNumber(cellDay)} ${ALL_MONTHS[cellMonth].nameBn}`,
        dayOfWeek: currentDayIter.getDay(),
        count,
        xp,
        level,
        hasActivity,
        isStreak,
        isRepaired,
        isMegaSurge,
        isToday,
        isFuture,
        isSameMonth
      });

      currentDayIter.setDate(currentDayIter.getDate() + 1);
      if (currentDayIter > lastDay && currentDayIter.getDay() === 0) {
        break;
      }
    }

    return {
      monthId: monthIndex,
      nameEng: monthNameEng,
      nameBn: monthNameBn,
      year: targetYear,
      isCurrentMonth,
      isFutureMonth,
      isSelectedFilteredMonth,
      weeks
    };
  });

  return { months, totalContributions, currentStreakDays };
}
