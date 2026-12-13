/**
 * Global Quiz & Tournament Configuration Enums & Metadata
 * Single source of truth for all quiz events, portals, categories, and service types.
 */

export const PORTAL_ID = {
  DEFAULT: 15,
  QUIZARD: 15,
  TELECOM: 14,
};

export const QUIZ_EVENT_ID = {
  ISLAMIC: 34,
  SPORTS: 75,
  TOURNAMENT: 150,
  BCS: 149,
  DAILY: 15,
};

export const QUIZ_SERVICE_TYPE = {
  DAILY: 'Daily',
  TOURNAMENT: 'Tournament',
  SPORTS: 'Sports',
  BCS: 'BCS',
};

export const QUIZ_METADATA = {
  [QUIZ_EVENT_ID.ISLAMIC]: {
    id: 'islamic',
    eventId: QUIZ_EVENT_ID.ISLAMIC,
    portalId: PORTAL_ID.DEFAULT,
    name: 'ইসলামিক কুইজ',
    englishName: 'Islamic Quiz',
    serviceType: QUIZ_SERVICE_TYPE.DAILY,
    icon: '🕌',
    color: '#10b981',
    strokeColor: '#059669',
    badgeBg: '#dcfce7',
    badgeText: '#15803d',
    border: '#86efac',
    defaultInitialRating: 25,
    maxScore: 60,
    passingScore: 30,
    roundsPerDay: 2,
    description: 'প্রতিদিন ২ রাউন্ড ইসলামিক কুইজ চ্যালেঞ্জ'
  },
  [QUIZ_EVENT_ID.SPORTS]: {
    id: 'sports',
    eventId: QUIZ_EVENT_ID.SPORTS,
    portalId: PORTAL_ID.DEFAULT,
    name: 'স্পোর্টস কুইজ',
    englishName: 'Sports Quiz Arena',
    serviceType: QUIZ_SERVICE_TYPE.SPORTS,
    icon: '⚽',
    color: '#f97316',
    strokeColor: '#ea580c',
    badgeBg: '#ffedd5',
    badgeText: '#c2410c',
    border: '#fdba74',
    defaultInitialRating: 22,
    maxScore: 60,
    passingScore: 30,
    roundsPerDay: 2,
    description: 'প্রতিদিন ২ রাউন্ড স্পোর্টস কুইজ অ্যারেনা'
  },
  [QUIZ_EVENT_ID.TOURNAMENT]: {
    id: 'tournament',
    eventId: QUIZ_EVENT_ID.TOURNAMENT,
    portalId: PORTAL_ID.DEFAULT,
    name: 'মেগা টুর্নামেন্ট',
    englishName: 'Quiz Tournament',
    serviceType: QUIZ_SERVICE_TYPE.TOURNAMENT,
    icon: '🏆',
    color: '#8b5cf6',
    strokeColor: '#7c3aed',
    badgeBg: '#ede9fe',
    badgeText: '#6d28d9',
    border: '#c4b5fd',
    defaultInitialRating: 24,
    maxScore: 60,
    passingScore: 35,
    roundsPerDay: 2,
    description: 'প্রতিদিন ২ রাউন্ড কুইজ টুর্নামেন্ট'
  },
  [QUIZ_EVENT_ID.BCS]: {
    id: 'bcs',
    eventId: QUIZ_EVENT_ID.BCS,
    portalId: PORTAL_ID.DEFAULT,
    name: 'বিসিএস',
    englishName: 'BCS & Mind Masters',
    serviceType: QUIZ_SERVICE_TYPE.BCS,
    icon: '🧠',
    color: '#0284c7',
    strokeColor: '#0369a1',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
    border: '#7dd3fc',
    defaultInitialRating: 26,
    maxScore: 60,
    passingScore: 30,
    roundsPerDay: 2,
    description: 'প্রতিদিন ২ রাউন্ড মাইন্ড মাস্টার্স কুইজ'
  },
  [QUIZ_EVENT_ID.DAILY]: {
    id: 'daily',
    eventId: QUIZ_EVENT_ID.DAILY,
    portalId: PORTAL_ID.DEFAULT,
    name: 'দৈনিক কুইজ',
    englishName: 'Daily General Quiz',
    serviceType: QUIZ_SERVICE_TYPE.DAILY,
    icon: '⚡',
    color: '#e11d48',
    strokeColor: '#be123c',
    badgeBg: '#ffe4e6',
    badgeText: '#be123c',
    border: '#fda4af',
    defaultInitialRating: 20,
    maxScore: 60,
    passingScore: 25,
    roundsPerDay: 2,
    description: 'দৈনিক সাধারণ জ্ঞান কুইজ'
  }
};

export const QUIZ_LIST = Object.values(QUIZ_METADATA);

export const QUIZ_BY_KEY = Object.fromEntries(
  QUIZ_LIST.map(item => [item.id, item])
);

export const QUIZ_BY_EVENT_ID = Object.fromEntries(
  QUIZ_LIST.map(item => [item.eventId, item])
);

/**
 * Performance Bands & Tier Registry (0 to 60 Scale)
 * Unified color palette, badge styles, and contrast text colors for light & dark surfaces.
 */
export const PERFORMANCE_BANDS = [
  {
    tier: 1,
    key: 'brainy',
    title: "Brainy",
    bengaliTitle: "ব্রেইনি",
    min: 0,
    max: 19,
    color: "#64748b",
    darkTextColor: "#94a3b8",
    lightTextColor: "#475569",
    bgColor: "rgba(100, 116, 139, 0.08)",
    badgeBg: "#f1f5f9",
    badgeText: "#475569",
    border: "#cbd5e1",
    meaning: "ক্যাজুয়াল অংশগ্রহণকারী"
  },
  {
    tier: 2,
    key: 'thinker',
    title: "Thinker",
    bengaliTitle: "থিঙ্কার",
    min: 20,
    max: 29,
    color: "#059669",
    darkTextColor: "#34d399",
    lightTextColor: "#059669",
    bgColor: "rgba(16, 185, 129, 0.13)",
    badgeBg: "#dcfce7",
    badgeText: "#15803d",
    border: "#86efac",
    meaning: "বিকাশমান প্রতিযোগী"
  },
  {
    tier: 3,
    key: 'specialist',
    title: "Specialist",
    bengaliTitle: "স্পেশালিস্ট",
    min: 30,
    max: 39,
    color: "#2563eb",
    darkTextColor: "#60a5fa",
    lightTextColor: "#2563eb",
    bgColor: "rgba(37, 99, 235, 0.14)",
    badgeBg: "#dbeafe",
    badgeText: "#1d4ed8",
    border: "#93c5fd",
    meaning: "ধারাবাহিক প্রতিযোগী"
  },
  {
    tier: 4,
    key: 'expert',
    title: "Expert",
    bengaliTitle: "এক্সপার্ট",
    min: 40,
    max: 49,
    color: "#7c3aed",
    darkTextColor: "#c084fc",
    lightTextColor: "#7c3aed",
    bgColor: "rgba(124, 58, 237, 0.15)",
    badgeBg: "#ede9fe",
    badgeText: "#6d28d9",
    border: "#c4b5fd",
    meaning: "শীর্ষ টুর্নামেন্ট প্রতিযোগী"
  },
  {
    tier: 5,
    key: 'master',
    title: "Master",
    bengaliTitle: "মাস্টার",
    min: 50,
    max: 59,
    color: "#d97706",
    darkTextColor: "#fbbf24",
    lightTextColor: "#d97706",
    bgColor: "rgba(245, 158, 11, 0.15)",
    badgeBg: "#fef3c7",
    badgeText: "#b45309",
    border: "#fde68a",
    meaning: "এলিট প্রতিযোগী"
  },
  {
    tier: 6,
    key: 'grandmaster',
    title: "Grandmaster",
    bengaliTitle: "গ্র্যান্ডমাস্টার",
    min: 60,
    max: 60,
    color: "#e11d48",
    darkTextColor: "#fb7185",
    lightTextColor: "#e11d48",
    bgColor: "rgba(225, 29, 72, 0.15)",
    badgeBg: "#ffe4e6",
    badgeText: "#be123c",
    border: "#fda4af",
    meaning: "নিখুঁত পারফেকশন"
  }
];

export const PERFORMANCE_BANDS_MAP = Object.fromEntries(
  PERFORMANCE_BANDS.map(b => [b.key, b])
);

/**
 * Resolves the performance band tier object for a given rating score (0 to 60)
 * @param {number} rating 
 */
export function getPerformanceBand(rating) {
  const r = Math.round(Number(rating) || 0);
  if (r >= 60) return PERFORMANCE_BANDS[5];
  if (r >= 50) return PERFORMANCE_BANDS[4];
  if (r >= 40) return PERFORMANCE_BANDS[3];
  if (r >= 30) return PERFORMANCE_BANDS[2];
  if (r >= 20) return PERFORMANCE_BANDS[1];
  return PERFORMANCE_BANDS[0];
}

/**
 * Resolves high-contrast text color based on rating value or band name
 * Guaranteed to match the performance band theme on both dark & light backgrounds.
 * @param {number|string} ratingOrBand 
 * @param {boolean} isDarkBg 
 */
export function getBandTextColor(ratingOrBand, isDarkBg = true) {
  let band;
  if (typeof ratingOrBand === 'number') {
    band = getPerformanceBand(ratingOrBand);
  } else if (typeof ratingOrBand === 'string' && ratingOrBand.trim() !== '') {
    const trimmed = ratingOrBand.trim();
    const key = trimmed.toLowerCase();
    if (PERFORMANCE_BANDS_MAP[key]) {
      band = PERFORMANCE_BANDS_MAP[key];
    } else {
      const matched = PERFORMANCE_BANDS.find(b => b.title.toLowerCase() === key || b.bengaliTitle === key);
      if (matched) {
        band = matched;
      } else if (!isNaN(Number(trimmed))) {
        band = getPerformanceBand(Number(trimmed));
      } else {
        band = PERFORMANCE_BANDS[0];
      }
    }
  } else {
    band = PERFORMANCE_BANDS[0];
  }

  return isDarkBg ? band.darkTextColor : band.lightTextColor;
}

/**
 * Returns badge style object with backgroundColor, color, and border
 * @param {number|string} ratingOrBand 
 */
export function getBandBadgeStyle(ratingOrBand) {
  const band = typeof ratingOrBand === 'number' ? getPerformanceBand(ratingOrBand) : (PERFORMANCE_BANDS_MAP[ratingOrBand?.toString().toLowerCase()] || PERFORMANCE_BANDS[0]);
  return {
    backgroundColor: band.badgeBg,
    color: band.badgeText,
    border: `1px solid ${band.border}`
  };
}

const UNRESTRICTED_QUIZ_MSISDNS = new Set([
  '1962401320',
  '1867125111',
  '1738246580',
  '1711082515',
]);

export function normalizeQuizMsisdn(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length > 10) return digits.slice(3);
  if (digits.startsWith('0') && digits.length > 10) return digits.slice(1);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function isUnrestrictedQuizPlayer(msisdn) {
  return UNRESTRICTED_QUIZ_MSISDNS.has(normalizeQuizMsisdn(msisdn));
}
