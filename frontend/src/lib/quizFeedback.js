/**
 * Level-wise feedback, titles, and visual themes for quiz results.
 * Evaluates performance tiers based on score, passing score, question count, and rating band.
 */

/**
 * Returns level-wise feedback attributes for a completed quiz round.
 *
 * @param {Object} params
 * @param {number} params.score - Number of correct answers in this round
 * @param {number} [params.passingScore=1] - Passing score threshold for the quiz
 * @param {number} [params.totalQuestions=10] - Total questions in this round
 * @param {Object|null} [params.ratingBand=null] - Player's performance rating band
 * @param {string} [params.quizName=''] - Name of the quiz/event
 * @returns {Object} Level-wise configuration object
 */
export function getQuizPerformanceLevel({
  score = 0,
  passingScore = 1,
  totalQuestions = 10,
  ratingBand = null,
  quizName = '',
}) {
  const bn = (value) => Number(value || 0).toLocaleString('bn-BD');
  const safeScore = Math.max(0, Number(score) || 0);
  const safeTotal = Math.max(1, Number(totalQuestions) || 10);
  const safePassing = Math.max(1, Number(passingScore) || Math.ceil(safeTotal * 0.5));
  const ratio = safeScore / safeTotal;
  const isPassed = safeScore >= safePassing;

  // Level 0: Zero score
  if (safeScore === 0) {
    return {
      levelKey: 'zero',
      levelRank: 0,
      title: 'আবার চেষ্টা করুন!',
      subtitle: 'পরের রাউন্ডে আরও মনোযোগ দিয়ে খেলে ঘুরে দাঁড়ান!',
      badgeText: 'কুইজ সম্পন্ন • পুনরায় চেষ্টা করুন',
      isTrophy: false,
      hasCrown: false,
      iconEmoji: '🎯',
      iconBoxClass: 'bg-gradient-to-br from-indigo-100 via-purple-100 to-slate-200 border-white/85 shadow-[0_12px_24px_-4px_rgba(99,102,241,0.25),inset_0_3px_4px_rgba(255,255,255,0.95)]',
      heroGradient: 'bg-gradient-to-br from-[#475569] via-[#6366f1] to-[#4338ca]',
      scoreColorClass: 'text-slate-200',
      shouldCelebrate: false,
    };
  }

  // Level 1: Below passing score
  if (!isPassed || ratio < 0.45) {
    const pointsNeeded = Math.max(1, safePassing - safeScore);
    return {
      levelKey: 'needs_work',
      levelRank: 1,
      title: 'ভালো চেষ্টা!',
      subtitle: pointsNeeded > 0
        ? `পাসিং স্কোরে পৌঁছাতে আর মাত্র ${bn(pointsNeeded)} পয়েন্ট প্রয়োজন!`
        : 'আরেকটু অনুশীলন করলেই দারুণ ফলাফল পাবেন!',
      badgeText: 'কুইজ সম্পন্ন • চেষ্টা অব্যাহত রাখুন',
      isTrophy: false,
      hasCrown: false,
      iconEmoji: '⚡',
      iconBoxClass: 'bg-gradient-to-br from-amber-100 via-orange-100 to-yellow-200 border-white/85 shadow-[0_12px_24px_-4px_rgba(245,158,11,0.3),inset_0_3px_4px_rgba(255,255,255,0.95)]',
      heroGradient: 'bg-gradient-to-br from-[#6366f1] via-[#7c3aed] to-[#4f46e5]',
      scoreColorClass: 'text-amber-200',
      shouldCelebrate: false,
    };
  }

  // Level 5: Perfect Score (100% correct)
  if (safeScore >= safeTotal) {
    return {
      levelKey: 'perfect',
      levelRank: 5,
      title: 'অনবদ্য নিখুঁত স্কোর!',
      subtitle: 'শতভাগ সঠিক উত্তর দিয়ে নিখুঁত দক্ষতা প্রমাণ করেছেন!',
      badgeText: '✓ কুইজ সম্পন্ন • নিখুঁত পারফেকশন 👑',
      isTrophy: true,
      hasCrown: true,
      iconEmoji: null,
      iconBoxClass: 'bg-gradient-to-br from-[#fffbeb] via-[#fef08a] via-50% to-[#eab308] border-white/85 shadow-[0_12px_24px_-4px_rgba(234,179,8,0.42),inset_0_3px_4px_rgba(255,255,255,0.95),inset_0_-3px_6px_rgba(161,98,7,0.3)]',
      heroGradient: 'bg-gradient-to-br from-[#7c3aed] via-[#6366f1] to-[#ec4899]',
      scoreColorClass: 'text-yellow-100',
      shouldCelebrate: true,
    };
  }

  // Level 4: Outstanding Score (85%+ correct)
  if (ratio >= 0.85) {
    return {
      levelKey: 'outstanding',
      levelRank: 4,
      title: 'অসাধারণ খেলেছেন!',
      subtitle: 'শীর্ষ প্রতিযোগীর মতো নজরকাড়া পারফরম্যান্স দেখিয়েছেন!',
      badgeText: '✓ কুইজ সম্পন্ন • শীর্ষ পারফরম্যান্স',
      isTrophy: true,
      hasCrown: false,
      iconEmoji: null,
      iconBoxClass: 'bg-gradient-to-br from-[#fffbeb] via-[#fef08a] via-50% to-[#eab308] border-white/85 shadow-[0_12px_24px_-4px_rgba(234,179,8,0.42),inset_0_3px_4px_rgba(255,255,255,0.95),inset_0_-3px_6px_rgba(161,98,7,0.3)]',
      heroGradient: 'bg-gradient-to-br from-[#7c3aed] via-[#6366f1] to-[#4f46e5]',
      scoreColorClass: 'text-yellow-200',
      shouldCelebrate: true,
    };
  }

  // Level 3: Great Score (65% to 84% correct)
  if (ratio >= 0.65) {
    return {
      levelKey: 'great',
      levelRank: 3,
      title: 'দারুণ খেলেছেন!',
      subtitle: 'চমৎকার স্কোর! লিডারবোর্ডে এগিয়ে থাকার দুর্দান্ত সুযোগ।',
      badgeText: '✓ কুইজ সম্পন্ন • দারুণ স্কোর',
      isTrophy: true,
      hasCrown: false,
      iconEmoji: null,
      iconBoxClass: 'bg-gradient-to-br from-[#fffbeb] via-[#fef08a] via-50% to-[#eab308] border-white/85 shadow-[0_12px_24px_-4px_rgba(234,179,8,0.42),inset_0_3px_4px_rgba(255,255,255,0.95),inset_0_-3px_6px_rgba(161,98,7,0.3)]',
      heroGradient: 'bg-gradient-to-br from-[#7c3aed] via-[#6366f1] to-[#4f46e5]',
      scoreColorClass: 'text-yellow-200',
      shouldCelebrate: true,
    };
  }

  // Level 2: Satisfactory / Passed (passingScore reached to 64%)
  return {
    levelKey: 'good',
    levelRank: 2,
    title: 'ভালো খেলেছেন!',
    subtitle: 'পাসিং স্কোর অতিক্রম করেছেন, চমৎকার অগ্রগতি!',
    badgeText: '✓ কুইজ সম্পন্ন • উত্তীর্ণ',
    isTrophy: true,
    hasCrown: false,
    iconEmoji: null,
    iconBoxClass: 'bg-gradient-to-br from-[#fffbeb] via-[#fef08a] via-50% to-[#eab308] border-white/85 shadow-[0_12px_24px_-4px_rgba(234,179,8,0.42),inset_0_3px_4px_rgba(255,255,255,0.95),inset_0_-3px_6px_rgba(161,98,7,0.3)]',
    heroGradient: 'bg-gradient-to-br from-[#7c3aed] via-[#6366f1] to-[#4f46e5]',
    scoreColorClass: 'text-yellow-200',
    shouldCelebrate: true,
  };
}
