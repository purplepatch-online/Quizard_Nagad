'use client';
import React, { useContext, useEffect, useState } from 'react';
import QuizCelebration from './QuizCelebration';
import { readQuizResult, resultNumber } from '@/lib/quizResult';
import { getPerformanceBand, QUIZ_BY_EVENT_ID } from '@/config/quizConfig';
import { getQuizPerformanceLevel } from '@/lib/quizFeedback';
import { fetchEventRatingHistory } from '@/services/fetchRatingHistory';
import { useRouter } from 'next/navigation';
import { pushCleverTapEvent } from '../../helper/clevertapFunction';
import { dataContext } from '../../context/DataContext.js';
import activityLogSubmission from '../../helper/activitylog';
import analyticEvent from '../../helper/gaEvent';
import { fetchLeaderboardForIndividual } from '../../services';
import brainMaster from './badge/brainMaster.png'
import knowledgeHero from './badge/knowledgeHero.png'
import risingStart from './badge/risingStart.png'
import trophy from './trophy.png'
import { EVENT_ID } from '../../assets/constant';
import { FaWhatsapp, FaTelegramPlane, FaFacebookF } from 'react-icons/fa';
import { getLeaderboardRoute } from '../../helper/leaderboardRoute';
import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../../context/DataContext.js';

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object') {
    if (image.src) return image.src;
    if (image.default) return typeof image.default === 'string' ? image.default : image.default.src;
  }
  return image;
};

const ResultPage = () => {
  const router = useRouter();
  const { playerData, token, quizClickHandlerInLogin, setShowFeedbackModal } = useContext(dataContext);
  const [badgeDetails, setBadgeDetails] = useState({});
  const [showBadgeModal, setShowBadgeModal] = useState(false);

  const [rightAnswer, setRightAnswer] = useState(0);
  const [wrongAnswer, setWrongAnswer] = useState(0);
  const [passingScore, setPassingScore] = useState(1);
  const [eventId, setEventId] = useState(null);
  const [isPassed, setIsPassed] = useState(false);
  const [completedResult, setCompletedResult] = useState(null);
  const [latestRating, setLatestRating] = useState(null);
  const [historicalRating, setHistoricalRating] = useState(null);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedPassing = parseInt(sessionStorage.getItem('quizPlay_passingScore')) || 1;
      const urlEventId = new URLSearchParams(window.location.search).get('eventId');
      const storedEventId = sessionStorage.getItem('quizPlay_eventId') || urlEventId;

      const savedResult = readQuizResult(sessionStorage, storedEventId);
      const storedRight = Number.isFinite(savedResult?.right_count)
        ? savedResult.right_count
        : parseInt(sessionStorage.getItem('quizPlay_totalRightScore')) || 0;
      const storedWrong = Number.isFinite(savedResult?.wrong_count)
        ? savedResult.wrong_count
        : Number.isFinite(savedResult?.question_count)
          ? Math.max(0, savedResult.question_count - storedRight)
          : parseInt(sessionStorage.getItem('quizPlay_totalWrongScore')) || 0;
      setCompletedResult(savedResult);
      setLatestRating(resultNumber(savedResult?.rating_after));
      setRightAnswer(storedRight);
      setWrongAnswer(storedWrong);
      setPassingScore(storedPassing);
      setEventId(storedEventId);
      setIsPassed(storedRight >= storedPassing);
    }

    activityLogSubmission("result");
    analyticEvent('result', 'result-view')
    let leaderboardName = '';
    if (eventId) {
      if (eventId == EVENT_ID.DAILY_EVENT)
        leaderboardName = 'leaderboard_daily';
      else if (eventId == EVENT_ID.WEEKLY_EVENT)
        leaderboardName = 'leaderboard_weekly';
      else if (eventId == EVENT_ID.TOURNAMENT_EVENT)
        leaderboardName = 'leaderboard_tournament';
      else if (eventId == EVENT_ID.BCS_EVENT)
        leaderboardName = 'leaderboard_bcs';
      else
        leaderboardName = '';
      if (leaderboardName) {
        fetchLeaderboardForIndividual(leaderboardName, token, playerData)
          .then(data => {
            let percentage = data?.score / 60;
            if (percentage >= 0.8) {
              setBadgeDetails({
                badge_id: 1,
                badge_name: 'Brain Master',
                badge_img: brainMaster,
                badge_description: (percentage * 100).toFixed(0) + '%',
              })
              setShowBadgeModal(true)
            } else if (percentage >= 0.7) {
              setBadgeDetails({
                badge_id: 2,
                badge_name: 'Knowledge Hero',
                badge_img: knowledgeHero,
                badge_description: (percentage * 100).toFixed(0) + '%',
              })
              setShowBadgeModal(true)
            } else if (percentage >= 0.6) {
              setBadgeDetails({
                badge_id: 3,
                badge_name: 'Rising Start',
                badge_img: risingStart,
                badge_description: (percentage * 100).toFixed(0) + '%',
              })
              setShowBadgeModal(true)
            }
          })
      }
    }
    return () => {
      sessionStorage.removeItem('played_eventId');
    }
  }, [])
  useEffect(() => {
    if (!eventId || !token) return;
    const controller = new AbortController();
    if (resultNumber(completedResult?.rating_after) === null) {
      setRatingLoading(true);
    }
    fetchEventRatingHistory(token, eventId, 15, new Date().getFullYear(), null, controller.signal)
      .then(data => {
        if (!controller.signal.aborted && data) {
          const current = resultNumber(data?.currentRating ?? data?.CurrentRating);
          if (current !== null) {
            setLatestRating(prev => (prev !== null ? prev : current));
          }
          const history = data?.recentHistory ?? data?.RecentHistory;
          if (Array.isArray(history) && history.length > 0) {
            const latestItem = history[0];
            const before = resultNumber(latestItem?.ratingBefore ?? latestItem?.RatingBefore);
            const after = resultNumber(latestItem?.ratingAfter ?? latestItem?.RatingAfter);
            const delta = resultNumber(latestItem?.ratingDelta ?? latestItem?.RatingDelta);
            setHistoricalRating({
              before,
              after,
              delta,
              totalRounds: history.length,
            });
          }
          setRatingLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRatingLoading(false);
        }
      });
    return () => controller.abort();
  }, [eventId, token, completedResult]);

  const xpEarned = resultNumber(completedResult?.xp_awarded);

  const rawBefore = resultNumber(completedResult?.rating_before) ?? historicalRating?.before ?? null;
  const rawAfter = resultNumber(completedResult?.rating_after) ?? latestRating ?? historicalRating?.after ?? null;
  const rawDelta = resultNumber(completedResult?.rating_delta)
    ?? historicalRating?.delta
    ?? (rawBefore !== null && rawAfter !== null ? rawAfter - rawBefore : null);

  const isDebut = rawBefore === null || (rawBefore === 0 && (rawDelta === rawAfter || (historicalRating && historicalRating.totalRounds <= 1)));

  const ratingBefore = isDebut ? null : rawBefore;
  const ratingAfter = rawAfter;
  const ratingDelta = rawDelta;
  const previousBand = ratingBefore !== null ? getPerformanceBand(ratingBefore) : null;
  const ratingBand = ratingAfter !== null ? getPerformanceBand(ratingAfter) : null;
  const bn = value => Number(value).toLocaleString('bn-BD');

  const events = [
    { id: 34, name: 'ইসলামিক কুইজ চ্যালেঞ্জ', url_path: '/?active=quiz_weekly' },
    { id: 75, name: 'স্পোর্টস কুইজ অ্যারেনা', url_path: '/?active=sports_weekly' },
    { id: 149, name: 'Mind Masters কুইজ', url_path: '/?active=bcs_weekly' },
    { id: 150, name: 'কুইজ টুর্নামেন্ট', url_path: '/?active=tournament_weekly' },
  ];
  const quizName = events.find(e => e.id == eventId)?.name || QUIZ_BY_EVENT_ID[eventId]?.name || 'Quiz';

  const totalQuestions = Number(completedResult?.question_count)
    || ((rightAnswer + wrongAnswer) > 0 ? (rightAnswer + wrongAnswer) : (QUIZ_BY_EVENT_ID[eventId]?.maxScore || 10));
  const effectivePassingScore = passingScore > 1
    ? passingScore
    : (QUIZ_BY_EVENT_ID[eventId]?.passingScore || Math.ceil(totalQuestions * 0.5));

  const performanceLevel = getQuizPerformanceLevel({
    score: rightAnswer,
    passingScore: effectivePassingScore,
    totalQuestions,
    ratingBand,
    quizName,
  });

  const buildShareLink = () => {
    const event = events.find(e => e.id == eventId);
    const path = event?.url_path || '';
    return `https://quizard.live${path}`;
  };

  const generateShareText = () => {
    return `আমি ${quizName} এ ${badgeDetails.badge_name} ব্যাজ অর্জন করেছি! 🎉
আপনি কি আমাকে challenge করতে পারবেন?

Challenge জানাতে খেলুন 👉 ${buildShareLink()}`;
  };

  const handleNativeShare = async () => {
    try {
      if (navigator.share) {
        const textToShare = generateShareText();
        const titleToShare = `${badgeDetails.badge_name} ব্যাজ অর্জন করেছি!`;

        let shareOptions = {
          title: titleToShare,
          text: textToShare,
        };
        await navigator.share(shareOptions);
      }
    } catch (e) {
      console.log('Native share failed:', e);
    }
  };

  const handlePlatformShare = (platform) => {
    const text = generateShareText();
    const link = buildShareLink();

    let shareUrl = '';
    if (platform === 'whatsapp') {
      shareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    } else if (platform === 'telegram') {
      shareUrl = `https://t.me/share/url?text=${encodeURIComponent(text)}`;
    } else if (platform === 'facebook') {
      shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        link
      )}`;
    }

    window.open(shareUrl, '_blank');
  };

  const openQuizReview = async () => {
    setReviewLoading(true);
    setReviewError('');
    try {
      const response = await clientFetch.get(
        `${baseUrl}/api/participantProfile/playing_history/?portal=15&page=1&page_size=50`,
        { headers: { Authorization: `Token ${token}` } },
      );
      const roundNumber = Number(completedResult?.round_number);
      const attempt = (response.data?.history ?? []).find((item) =>
        Number(item.event_id) === Number(eventId)
        && (!roundNumber || Number(item.round_number) === roundNumber)
        && item.review_available,
      );
      if (!attempt) {
        setReviewError('এই কুইজের রিভিউ এখনো পাওয়া যাচ্ছে না।');
        return;
      }
      router.push(`/profile/playing-history/${attempt.id}/review`);
    } catch {
      setReviewError('রিভিউ লোড করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setReviewLoading(false);
    }
  };



  return (
    <>
      <div className="relative isolate min-h-screen px-4 pt-4 pb-12 bg-slate-50 flex flex-col gap-3.5 text-center font-bengali max-w-[480px] mx-auto select-none">
        <QuizCelebration completionId={performanceLevel.shouldCelebrate ? completedResult?.completed_at : null} />

        {/* 1. Hero / Header Card (Dynamic Level Clay Container) */}
        <div className="relative overflow-hidden rounded-[28px] p-5 flex flex-col items-center gap-3 text-slate-900 bg-white border border-violet-100 shadow-[0_12px_30px_-12px_rgba(76,29,149,0.22),0_3px_8px_rgba(15,23,42,0.05)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-500 via-indigo-500 to-fuchsia-500" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-violet-50 border border-violet-100 text-violet-800 text-[11px] font-bold tracking-wide">
            {performanceLevel.badgeText}
          </span>

          <div className={`w-[92px] h-[92px] grid place-items-center rounded-[28px] my-1 border transition-transform duration-300 hover:scale-105 ${performanceLevel.iconBoxClass}`}>
            {performanceLevel.isTrophy ? (
              <div className="relative flex items-center justify-center">
                <img src={getImgSrc(trophy)} width={68} height={68} className="w-[68px] h-[68px] object-contain drop-shadow-[0_4px_8px_rgba(161,98,7,0.35)]" alt="ট্রফি" />
                {performanceLevel.hasCrown && (
                  <span className="absolute -top-3.5 -right-3 text-2xl drop-shadow-md select-none" role="img" aria-label="মুকুট">👑</span>
                )}
              </div>
            ) : (
              <span className="text-4xl select-none" role="img" aria-label={performanceLevel.title}>
                {performanceLevel.iconEmoji}
              </span>
            )}
          </div>

          <div>
            <h1 className="m-0 text-[26px] font-extrabold leading-tight font-ador text-slate-950">
              {performanceLevel.title}
            </h1>
            <div className="mt-1 flex items-center justify-center gap-1.5 flex-wrap">
              <span className="text-[13px] font-semibold text-slate-700">{quizName}</span>
              {ratingBand && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-100">
                  {ratingBand.bengaliTitle} লেভেল
                </span>
              )}
            </div>
            {performanceLevel.subtitle && (
              <p className="mt-1.5 text-xs text-slate-600 font-medium leading-relaxed max-w-[320px] mx-auto">
                {performanceLevel.subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center justify-center gap-2.5 w-full py-2.5 px-5 rounded-[20px] bg-violet-50 border border-violet-100 text-sm font-semibold text-slate-700">
            আপনার স্কোর <strong className="text-[26px] font-black font-ador text-violet-800">{bn(rightAnswer)}</strong>
          </div>
        </div>

        {/* 2. XP Card (Warm Amber/Gold Clay) */}
        <section className="relative flex items-center gap-3.5 text-left p-4 rounded-[24px] bg-gradient-to-br from-white via-amber-50/70 to-amber-100/60 border-[1.5px] border-amber-200/80 shadow-[0_12px_26px_-6px_rgba(217,119,6,0.12),0_2px_6px_rgba(0,0,0,0.03),inset_0_2.5px_4px_#ffffff,inset_0_-3px_6px_rgba(217,119,6,0.08)]" aria-label="অর্জিত XP">
          <span className="shrink-0 w-[50px] h-[50px] grid place-items-center text-2xl text-amber-800 rounded-[18px] bg-gradient-to-br from-yellow-200 to-amber-500 border border-white/85 shadow-[0_6px_14px_-2px_rgba(245,158,11,0.35),inset_0_2px_3px_#ffffff,inset_0_-2px_3px_rgba(180,83,9,0.3)]" aria-hidden="true">✦</span>
          <div>
            <p className="text-[11px] font-semibold text-amber-800 m-0">এই কুইজে অর্জন</p>
            <strong className="block text-[26px] leading-tight font-black font-ador text-amber-950">{xpEarned === null ? '— XP' : `+${bn(xpEarned)} XP`}</strong>
            <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">{xpEarned === null ? 'XP তথ্য এখন পাওয়া যাচ্ছে না' : completedResult?.streak_milestone_awarded ? '১৫ দিনের স্ট্রিক বোনাসসহ +৫০০ XP!' : 'প্রতিটি রাউন্ডে এগিয়ে যান!'}</p>
          </div>
          <span className="absolute right-4 top-3 text-[22px] text-amber-600/50 select-none" aria-hidden="true">✧</span>
        </section>

        {/* 3. Rating Card (Polished Clay with Comparison & Changes) */}
        <section className="p-5 rounded-[26px] text-left bg-gradient-to-br from-white via-[#faf8fe] to-[#f3eefc] border-[1.5px] border-purple-200/75 shadow-[0_14px_30px_-6px_rgba(124,58,237,0.1),0_2px_6px_rgba(0,0,0,0.03),inset_0_2.5px_4px_#ffffff,inset_0_-3px_6px_rgba(124,58,237,0.05)] flex flex-col gap-3.5" aria-label="রেটিং পরিবর্তন ও পারফরম্যান্স" aria-busy={ratingLoading}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 grid place-items-center rounded-[10px] bg-gradient-to-br from-violet-100 to-purple-200 border border-white/85 shadow-[0_2px_5px_rgba(124,58,237,0.15),inset_0_1.5px_2px_#ffffff] text-sm" aria-hidden="true">🎯</span>
              <span className="text-[13px] font-bold text-purple-950 font-ador">রেটিং পরিবর্তন ও পারফরম্যান্স</span>
            </div>
            {ratingBand && (
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold border shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.7),0_2px_5px_rgba(0,0,0,0.05)]"
                style={{
                  color: ratingBand.badgeText,
                  background: ratingBand.badgeBg,
                  borderColor: ratingBand.border || 'currentColor'
                }}
              >
                {ratingBand.bengaliTitle || ratingBand.title}
              </span>
            )}
          </div>

          {ratingLoading && ratingAfter === null ? (
            <div className="flex flex-col gap-2 py-2">
              <div className="h-12 rounded-[18px] bg-slate-100 animate-pulse" />
              <p className="text-[11px] text-purple-600/80 m-0">রেটিং লোড হচ্ছে…</p>
            </div>
          ) : ratingAfter !== null ? (
            ratingBefore !== null ? (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
                {/* Previous Rating Tile */}
                <div className="p-3 rounded-[20px] flex flex-col items-center text-center gap-0.5 bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200 shadow-[inset_0_2px_3px_#ffffff,inset_0_-2px_4px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.03)]">
                  <span className="text-[11px] font-semibold text-slate-500">পূর্বের রেটিং</span>
                  <span className="text-2xl font-black leading-none font-ador text-slate-700">{bn(ratingBefore)}</span>
                  <span className="text-[11px] text-slate-400 font-medium">/ ৬০</span>
                  {previousBand && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 border shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.7)]"
                      style={{
                        color: previousBand.badgeText,
                        background: previousBand.badgeBg,
                        borderColor: previousBand.border || '#cbd5e1'
                      }}
                    >
                      {previousBand.bengaliTitle || previousBand.title}
                    </span>
                  )}
                </div>

                {/* Rating Transition / Delta */}
                <div className="flex flex-col items-center gap-1.5 px-0.5">
                  <span className="w-8 h-8 grid place-items-center rounded-full bg-gradient-to-br from-violet-100 to-purple-200 border border-white/90 text-violet-600 text-sm font-black shadow-[0_4px_10px_rgba(124,58,237,0.2),inset_0_1.5px_2px_#ffffff]" aria-hidden="true">➔</span>
                  {ratingDelta !== null && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold font-ador whitespace-nowrap ${
                        ratingDelta > 0
                          ? 'bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-700 border border-emerald-200 shadow-[0_2px_6px_rgba(16,185,129,0.15),inset_0_1px_2px_#ffffff]'
                          : ratingDelta < 0
                          ? 'bg-gradient-to-br from-rose-50 to-rose-100 text-rose-700 border border-rose-200 shadow-[0_2px_6px_rgba(244,63,94,0.15),inset_0_1px_2px_#ffffff]'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {ratingDelta > 0 ? `▲ +${bn(ratingDelta)} বৃদ্ধি` : ratingDelta < 0 ? `▼ ${bn(Math.abs(ratingDelta))} হ্রাস` : '— অপরিবর্তিত'}
                    </span>
                  )}
                </div>

                {/* New Rating Tile */}
                <div className="p-3 rounded-[20px] flex flex-col items-center text-center gap-0.5 bg-gradient-to-br from-white to-purple-50 border-[1.5px] border-violet-300 shadow-[0_6px_16px_-2px_rgba(124,58,237,0.18),inset_0_2.5px_4px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.08)]">
                  <span className="text-[11px] font-bold text-violet-600">নতুন রেটিং</span>
                  <span
                    className="text-[28px] font-black leading-none font-ador text-violet-900"
                    style={{ color: ratingBand?.lightTextColor || '#5b21b6' }}
                  >
                    {bn(ratingAfter)}
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">/ ৬০</span>
                  {ratingBand && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 border shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.7)]"
                      style={{
                        color: ratingBand.badgeText,
                        background: ratingBand.badgeBg,
                        borderColor: ratingBand.border || '#cbd5e1'
                      }}
                    >
                      {ratingBand.bengaliTitle || ratingBand.title}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[22px] bg-gradient-to-br from-white to-purple-50 border-[1.5px] border-purple-200 shadow-[0_8px_20px_-4px_rgba(124,58,237,0.14),inset_0_2.5px_4px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.06)] flex items-center justify-between gap-3.5">
                <div className="flex flex-col gap-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold w-fit">
                    🎉 অভিষেক রেটিং
                  </span>
                  <p className="text-[11px] text-slate-500 leading-snug m-0">
                    এটি আপনার প্রথম ম্যাচ রেটিং। পরবর্তী ম্যাচে রেটিং বৃদ্ধি বা হ্রাস দেখতে পারবেন।
                  </p>
                </div>
                <div className="text-right shrink-0 font-ador">
                  <strong className="text-[32px] font-black text-purple-900" style={{ color: ratingBand?.lightTextColor || '#5b21b6' }}>
                    {bn(ratingAfter)}
                  </strong>
                  <span className="text-xs text-purple-600"> / ৬০</span>
                </div>
              </div>
            )
          ) : (
            <p className="text-[11px] text-purple-600/80 m-0">রেটিং এখন পাওয়া যাচ্ছে না</p>
          )}
        </section>

        {/* 4. Stats Card (Dual Clay Pods for Correct / Wrong) */}
        <div className="grid grid-cols-2 gap-3 my-0.5">
          <div className="p-4 rounded-[24px] flex flex-col items-center text-center gap-1.5 bg-gradient-to-br from-white to-emerald-50 border-[1.5px] border-emerald-200 shadow-[0_10px_22px_-4px_rgba(16,185,129,0.15),inset_0_2.5px_3px_#ffffff,inset_0_-2px_4px_rgba(16,185,129,0.08)] transition-transform hover:scale-[1.02]">
            <span className="w-7 h-7 grid place-items-center rounded-[10px] text-[13px] font-black text-emerald-800 bg-gradient-to-br from-emerald-100 to-emerald-200 border border-white/85 shadow-[0_2px_5px_rgba(16,185,129,0.25),inset_0_1.5px_2px_#ffffff]">✓</span>
            <p className="text-xs font-semibold text-emerald-700 m-0">সঠিক উত্তর</p>
            <strong className="text-[26px] font-black font-ador leading-none text-emerald-900">{bn(rightAnswer)}</strong>
          </div>
          <div className="p-4 rounded-[24px] flex flex-col items-center text-center gap-1.5 bg-gradient-to-br from-white to-rose-50 border-[1.5px] border-rose-200 shadow-[0_10px_22px_-4px_rgba(244,63,94,0.15),inset_0_2.5px_3px_#ffffff,inset_0_-2px_4px_rgba(244,63,94,0.08)] transition-transform hover:scale-[1.02]">
            <span className="w-7 h-7 grid place-items-center rounded-[10px] text-[13px] font-black text-rose-800 bg-gradient-to-br from-rose-100 to-rose-200 border border-white/85 shadow-[0_2px_5px_rgba(244,63,94,0.25),inset_0_1.5px_2px_#ffffff]">×</span>
            <p className="text-xs font-semibold text-rose-700 m-0">ভুল উত্তর</p>
            <strong className="text-[26px] font-black font-ador leading-none text-rose-900">{bn(wrongAnswer)}</strong>
          </div>
        </div>

        {/* 5. Buttons */}
        <button
          className="w-full min-h-[52px] py-3.5 px-6 rounded-[22px] text-base font-extrabold font-ador text-white bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 border border-white/30 shadow-[0_12px_24px_-4px_rgba(99,102,241,0.4),inset_0_2px_3px_rgba(255,255,255,0.4),inset_0_-3px_5px_rgba(15,23,42,0.3)] transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 cursor-pointer"
          disabled={!eventId}
          onClick={() => {
            quizClickHandlerInLogin(parseInt(eventId), playerData);
          }}
        >
          আবার খেলুন <span aria-hidden="true">→</span>
        </button>

        <button
          className="w-full min-h-[50px] py-3.5 px-6 rounded-[22px] text-base font-bold font-ador text-violet-700 bg-gradient-to-br from-white to-purple-50 border-[1.5px] border-purple-200 shadow-[0_8px_18px_-4px_rgba(124,58,237,0.12),inset_0_2px_3px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.06)] transition-all active:scale-[0.98] hover:bg-purple-100/50 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          disabled={!eventId}
          onClick={() => {
            router.push(getLeaderboardRoute(eventId));
          }}
        >
          লিডারবোর্ড দেখুন
        </button>

        {/* Answer review temporarily hidden.
        <button
          type="button"
          className="w-full min-h-[50px] py-3.5 px-6 rounded-[22px] text-base font-bold font-ador text-purple-700 bg-gradient-to-br from-white to-violet-50 border-[1.5px] border-violet-200 shadow-[0_8px_18px_-4px_rgba(124,58,237,0.12),inset_0_2px_3px_#ffffff] transition-all active:scale-[0.98] hover:bg-violet-100/50 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          disabled={!eventId || !token || reviewLoading}
          onClick={openQuizReview}
        >
          {reviewLoading ? 'রিভিউ খোঁজা হচ্ছে…' : 'উত্তরের রিভিউ দেখুন'}
        </button>
        {reviewError && <p className="m-0 text-xs font-semibold text-rose-600" role="status">{reviewError}</p>}
        */}

        <button
          className="w-full py-2.5 px-4 rounded-[18px] text-xs font-semibold text-purple-600/80 bg-transparent border border-purple-200/60 hover:bg-purple-100/30 transition-all cursor-pointer"
          onClick={() => setShowFeedbackModal(true)}
        >
          আপনার মতামত দিন ♡
        </button>
      </div>

      {/* 6. Badge Modal */}
      {showBadgeModal && (
        <div className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-[340px] p-6 rounded-[28px] bg-gradient-to-br from-white via-purple-50/50 to-indigo-50/70 border border-purple-100 shadow-[0_24px_48px_-12px_rgba(79,70,229,0.3),inset_0_2px_4px_#ffffff] flex flex-col items-center gap-4 text-center font-bengali">
            <button
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 font-bold flex items-center justify-center text-xs transition-colors cursor-pointer"
              onClick={() => setShowBadgeModal(false)}
            >
              ✕
            </button>

            <div className="w-[130px] h-[130px] rounded-[24px] bg-gradient-to-br from-amber-50 to-amber-100/80 border border-amber-200 shadow-[inset_0_2px_4px_#ffffff,0_8px_16px_rgba(217,119,6,0.15)] grid place-items-center p-3 my-1">
              <img src={getImgSrc(badgeDetails.badge_img)} alt={badgeDetails.badge_name} className="w-full h-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.15)]" />
            </div>

            <div className="text-xl font-extrabold font-ador text-slate-800">
              {badgeDetails.badge_name?.replace('_', ' ')}
            </div>

            <button
              className="w-full py-3 px-5 rounded-[20px] bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-extrabold font-ador text-sm shadow-[0_8px_18px_-4px_rgba(99,102,241,0.4),inset_0_1.5px_2px_rgba(255,255,255,0.4)] cursor-pointer hover:opacity-95 transition-all"
              onClick={handleNativeShare}
            >
              শেয়ার করুন
            </button>

            <div className="flex items-center justify-center gap-3 w-full mt-1">
              <button
                className="w-11 h-11 rounded-[16px] grid place-items-center bg-white border border-slate-200 shadow-[0_4px_10px_rgba(0,0,0,0.06),inset_0_1.5px_2px_#ffffff] text-[#25D366] hover:scale-105 transition-transform cursor-pointer"
                onClick={() => handlePlatformShare('whatsapp')}
                aria-label="Share on WhatsApp"
              >
                <FaWhatsapp size={20} />
              </button>

              <button
                className="w-11 h-11 rounded-[16px] grid place-items-center bg-white border border-slate-200 shadow-[0_4px_10px_rgba(0,0,0,0.06),inset_0_1.5px_2px_#ffffff] text-[#229ED9] hover:scale-105 transition-transform cursor-pointer"
                onClick={() => handlePlatformShare('telegram')}
                aria-label="Share on Telegram"
              >
                <FaTelegramPlane size={20} />
              </button>

              <button
                className="w-11 h-11 rounded-[16px] grid place-items-center bg-white border border-slate-200 shadow-[0_4px_10px_rgba(0,0,0,0.06),inset_0_1.5px_2px_#ffffff] text-[#1877F2] hover:scale-105 transition-transform cursor-pointer"
                onClick={() => handlePlatformShare('facebook')}
                aria-label="Share on Facebook"
              >
                <FaFacebookF size={20} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default ResultPage;
