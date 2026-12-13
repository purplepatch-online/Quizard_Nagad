"use client";
import React, { useContext, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui/spinner';
import { LuClock3 } from 'react-icons/lu';
import { GrCircleQuestion, GrCircleAlert } from 'react-icons/gr';
import { dataContext } from '../../context/DataContext';
import useEventCatalog from '@/hooks/useEventCatalog';
import { eventAvailability, isEventSubscribed } from '@/lib/eventCatalog';
import RuleInformation from '../Common/RuleInformation';
import useQuizRule from '@/hooks/useQuizRule';
import { fetchSubscriptionUrlByEventId } from '../../services';
import { convertToBengaliNumber } from '../Modal/QuizDetailsModal/helper';
import activityLogSubmission from '../../helper/activitylog';
import { pushAxonEvent } from '../../helper/axonTracking';
import { getItemById } from '../../helper/itemsHelper';
import trackTikTokEvent from '../../helper/tiktokPixelEvent';
import trackSnapEvent from '../../helper/snapPixelEvent';

const EVENT_SERVICE_TYPE = {
  34: 'Daily',
  75: 'Sports',
  149: 'BCS',
  150: 'Tournament',
};



const subTopicConfig = {
  149: [
    { label: 'BCS প্রস্তুতি',          value: 'bcs_prep' },
    { label: 'জব প্রিপারেশন',          value: 'bcs_job' },
    { label: 'বৃত্তি প্রস্তুতি', value: 'bcs_class8' },
  ],
};

const defaultSubTopic = {
  149: 'bcs_prep',
};

const TournamentDetailPage = ({ eventId }) => {
  const { playerData, token, setShowLoginModal, events } = useContext(dataContext);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedSubTopic, setSelectedSubTopic] = useState(() => defaultSubTopic[eventId] ?? null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const { activeEvents } = useEventCatalog();
  const QUIZ_OPTIONS = activeEvents.map(rule=>({id:rule.id,slug:rule.routeSlug,label:rule.name,icon:rule.icon}));
  const { rule: liveRule, loading: rulesLoading, error: rulesError } = useQuizRule(eventId);

  useEffect(() => {
    setSelectedSubTopic(defaultSubTopic[eventId] ?? null);
  }, [eventId]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const event = liveRule;
  useEffect(() => {
    if (!event) return;
    trackTikTokEvent('ViewContent', { content_ids: [String(event.id)], content_name: event.name, content_type: 'product' });
    trackSnapEvent('VIEW_CONTENT', { item_ids: [String(event.id)], item_category: 'quiz' });
  }, [event?.id]);

  const isLoggedIn = !!playerData?.id;
  const isSubscribed = event ? isEventSubscribed(event,playerData) : false;

  const availability = event ? eventAvailability(event) : 'inactive';
  const isUpcoming = availability === 'upcoming';
  const isEnded = availability === 'ended';
  const isPlayable = availability === 'playable';

  const showPlayButton      = isLoggedIn && isSubscribed && isPlayable;
  const showUpcomingButton  = isUpcoming;
  const showEndedButton     = isEnded;
  const showSubscribeButton = !showPlayButton && !isUpcoming && !isEnded;
  const showTrialButton     = isLoggedIn && !isSubscribed && playerData?.is_trial_played !== true && isPlayable;

  function handleSubscribeClick() {
    if (isUpcoming || isEnded) return;
    trackTikTokEvent('AddToCart', { content_ids: [String(eventId)], content_name: event?.name, content_type: 'product' });
    trackSnapEvent('ADD_CART', { item_ids: [String(eventId)], item_category: 'quiz' });
    activityLogSubmission(`tournament-page-subscribe-${eventId}`, playerData?.msisdn);
    if (!isLoggedIn) {
      sessionStorage.setItem('login_ServiceType', (event?.serviceType || EVENT_SERVICE_TYPE[eventId]));
      sessionStorage.setItem('login_subscription_event_id', String(eventId));
      setShowLoginModal(true);
      return;
    }
    setIsLoading(true);
    fetchSubscriptionUrlByEventId(token, eventId, event.serviceType).then(res => {
      if (res?.isSubscribe) {
        setIsLoading(false);
        window.location.reload();
        return;
      }
      
      const redirectUrl = res?.redirectURL || res?.bkashURL;
      if (redirectUrl) {
        window.location.replace(redirectUrl);
      } else {
        setIsLoading(false);
      }
    }).catch(err => {
      console.error("Failed to fetch subscription URL:", err);
      setIsLoading(false);
    });
  }

  function handleTrialClick() {
    if (isUpcoming || isEnded) return;
    sessionStorage.setItem('trial_eventId', eventId);
    const item = getItemById(eventId);
    pushAxonEvent('add_to_cart', {
      items: [{
        item_id: item?.item_id,
        item_name: item?.item_name,
        price: item?.price,
        currency: 'BDT',
        quantity: 1,
        image_url: item?.image_url,
        item_category_id: item?.item_category_id,
        item_variant_id: item?.item_variant_id,
      }],
      value: item?.price,
      currency: 'BDT',
    });
    router.push(`/quiz/?eventId=${eventId}&trial=1`, { replace: true });
  }

  function handlePlayClick() {
    activityLogSubmission(`tournament-page-play-${eventId}`, playerData?.msisdn);
    const quizParams = new URLSearchParams({ eventId });
    if (selectedSubTopic) quizParams.set('subTopic', selectedSubTopic);
    router.push(`/quiz/?${quizParams.toString()}`, { replace: true });
  }

  if (!event || eventAvailability(event) === 'inactive') return <p className="p-6 text-sm text-slate-600">এই কুইজটি এখন সক্রিয় নেই।</p>;

  const currentOption = QUIZ_OPTIONS.find(o => o.id === eventId) || { label: event.events, icon: '🏆' };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_50%_0%,#f5effe_0%,#faf8fe_45%,#f7f4fc_100%)] text-slate-900 pb-5 font-[family-name:var(--font-noto-bengali),sans-serif]">
      <div className="max-w-[480px] mx-auto px-3.5 pt-3.5 flex flex-col gap-3.5">

        {/* Custom Tournament Switcher Claymorphic Dropdown */}
        <div className="relative w-full z-30" ref={dropdownRef}>
          <button 
            type="button"
            className={`w-full min-h-[44px] py-2 px-3.5 rounded-[20px] bg-gradient-to-r from-white via-[#faf8fe] to-[#f5effe] border-2 flex items-center justify-between transition-all duration-200 cursor-pointer select-none active:scale-[0.99] ${
              isDropdownOpen
                ? "border-purple-500 ring-2 ring-purple-400/25 shadow-[0_6px_20px_rgba(124,58,237,0.18)]"
                : "border-purple-200/90 shadow-[0_4px_14px_rgba(124,58,237,0.08),inset_0_1.5px_2px_#ffffff] hover:border-purple-300"
            }`}
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-expanded={isDropdownOpen}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xl drop-shadow-xs leading-none">{currentOption.icon}</span>
              <span className="text-sm sm:text-base font-extrabold text-purple-950 truncate tracking-tight">
                {currentOption.label}
              </span>
            </div>
            <span className={`text-xs text-purple-700 font-black transition-transform duration-200 ml-2 ${
              isDropdownOpen ? "rotate-180" : ""
            }`}>
              ▼
            </span>
          </button>

          {isDropdownOpen && (
            <div className="absolute top-[calc(100%+8px)] left-0 right-0 bg-white rounded-[22px] border-2 border-purple-200 shadow-[0_20px_45px_rgba(45,27,105,0.25)] p-1.5 z-[100] flex flex-col gap-1">
              {QUIZ_OPTIONS.map(opt => {
                const isSelected = opt.id === eventId;
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-[14px] cursor-pointer transition-all duration-150 ${
                      isSelected
                        ? "bg-purple-100 text-purple-950 font-extrabold border border-purple-300/80 shadow-xs"
                        : "bg-white text-slate-800 hover:bg-purple-50 hover:text-purple-950 font-bold border border-transparent"
                    }`}
                    onClick={() => {
                      setIsDropdownOpen(false);
                      router.push(`/tournaments/${opt.slug}`);
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-lg">{opt.icon}</span>
                      <span className="text-sm font-bold">{opt.label}</span>
                    </div>
                    {isSelected && <span className="text-purple-700 font-black text-sm">✓</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Hero Banner Clay Container */}
        <div className="w-full rounded-[24px] overflow-hidden border-2 border-white shadow-[0_8px_24px_rgba(45,27,105,0.1),inset_0_2px_3px_#ffffff] bg-white">
          <img
            src={event.banner_url}
            alt={event.events}
            className="w-full aspect-[272/138] object-cover block"
          />
        </div>

        {/* Info + CTA Clay Card */}
        <div className="p-5 sm:p-6 rounded-[28px] bg-white border border-purple-100/90 shadow-[0_12px_28px_-4px_rgba(45,27,105,0.08),inset_0_2px_4px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.04)] flex flex-col gap-4">
          <h1 className="text-xl sm:text-2xl font-black font-ador text-slate-900 leading-tight tracking-tight">
            {event.events}
          </h1>

          {/* Meta Inset Pills */}
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f5effe] border border-purple-200/80 shadow-[inset_0_1.5px_2px_rgba(124,58,237,0.08),0_1px_0_#ffffff] text-xs font-bold text-purple-900">
              <LuClock3 className="text-purple-600 text-sm shrink-0" />
              <span>খেলার সময়: <strong className="text-purple-950 font-extrabold">{convertToBengaliNumber(event.allocated_time)} সে.</strong></span>
            </div>
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f5effe] border border-purple-200/80 shadow-[inset_0_1.5px_2px_rgba(124,58,237,0.08),0_1px_0_#ffffff] text-xs font-bold text-purple-900">
              <GrCircleQuestion className="text-purple-600 text-sm shrink-0" />
              <span>প্রশ্ন: <strong className="text-purple-950 font-extrabold">{convertToBengaliNumber(event.question_set)}টি</strong></span>
            </div>
          </div>

          {eventId === 150 && (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold shadow-xs">
              <GrCircleAlert className="text-amber-600 text-base shrink-0 mt-0.5" />
              <span className="leading-relaxed">যেকোনো সময় টুর্নামেন্টে জয়েন করুন, Extra Round কিনে খেলে মেগা প্রাইজ জিতুন!</span>
            </div>
          )}

          {subTopicConfig[eventId] && (
            <div className="p-3.5 rounded-2xl bg-[#ede7fa] border border-purple-200/70 shadow-[inset_0_2px_4px_rgba(107,70,147,0.08)] flex flex-col gap-2.5">
              <span className="text-xs font-extrabold text-purple-950 uppercase tracking-wider px-0.5">
                কুইজ সেগমেন্ট সিলেক্ট করুন
              </span>
              <div className="flex flex-wrap gap-2">
                {subTopicConfig[eventId].map(({ label, value }) => {
                  const isSubActive = selectedSubTopic === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      className={`flex-1 min-w-[90px] py-2 px-3 rounded-[16px] text-xs font-extrabold transition-all duration-200 cursor-pointer select-none text-center ${
                        isSubActive
                          ? "bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white shadow-[0_4px_12px_rgba(109,40,217,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.4)]"
                          : "bg-white/90 text-purple-950 hover:bg-white font-bold border border-purple-200/60 shadow-xs"
                      }`}
                      onClick={() => setSelectedSubTopic(value)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* CTA Action Buttons with Arcade 3D Claymorphism */}
          <div className="flex flex-col gap-2.5 pt-1">
            {showPlayButton && (
              <button
                type="button"
                className="w-full h-13 rounded-[20px] bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-extrabold text-base flex items-center justify-center gap-2 font-ador shadow-[0_10px_22px_-3px_rgba(109,40,217,0.45),inset_0_2px_4px_rgba(255,255,255,0.45),inset_0_-3px_6px_rgba(46,16,101,0.55)] active:translate-y-[2px] active:scale-[0.985] cursor-pointer transition-all hover:shadow-[0_14px_28px_-3px_rgba(109,40,217,0.55)]"
                onClick={handlePlayClick}
              >
                <span>খেলুন</span>
                <span className="text-lg">→</span>
              </button>
            )}
            {showUpcomingButton && (
              <button
                type="button"
                disabled
                className="w-full h-13 rounded-[20px] bg-slate-200 text-slate-500 font-extrabold text-base flex items-center justify-center gap-2 font-ador cursor-not-allowed shadow-inner"
              >
                <span>
                  {event?.sdate
                    ? `শুরু হবে ${new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${event.sdate}T12:00:00+06:00`))}`
                    : 'শিগগিরই শুরু হবে'}
                </span>
              </button>
            )}
            {showEndedButton && (
              <button
                type="button"
                disabled
                className="w-full h-13 rounded-[20px] bg-slate-200 text-slate-500 font-extrabold text-base flex items-center justify-center gap-2 font-ador cursor-not-allowed shadow-inner"
              >
                <span>টুর্নামেন্ট সমাপ্ত</span>
              </button>
            )}
            {showSubscribeButton && (
              <button
                type="button"
                className="w-full h-13 rounded-[20px] bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white font-extrabold text-base flex items-center justify-center gap-2 font-ador shadow-[0_10px_22px_-3px_rgba(109,40,217,0.45),inset_0_2px_4px_rgba(255,255,255,0.45),inset_0_-3px_6px_rgba(46,16,101,0.55)] active:translate-y-[2px] active:scale-[0.985] cursor-pointer transition-all hover:shadow-[0_14px_28px_-3px_rgba(109,40,217,0.55)] disabled:opacity-60 disabled:cursor-not-allowed"
                onClick={handleSubscribeClick}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Spinner animation="border" variant="light" size="sm" />
                ) : (
                  <>
                    <span>{isLoggedIn ? 'সাবস্ক্রাইব করে খেলুন' : 'সাবস্ক্রাইব করুন'}</span>
                    <span className="text-lg">→</span>
                  </>
                )}
              </button>
            )}
            {showTrialButton && (
              <button
                type="button"
                className="w-full h-11 rounded-[18px] bg-white text-purple-700 font-extrabold text-sm border-2 border-purple-300 shadow-[0_4px_12px_rgba(124,58,237,0.1),inset_0_1.5px_2px_#ffffff] hover:bg-purple-50 active:translate-y-[1px] cursor-pointer transition-all flex items-center justify-center"
                onClick={handleTrialClick}
              >
                ফ্রি ট্রাই করুন
              </button>
            )}
          </div>
        </div>

        {/* Prize & Rules Clay Card */}
        {event && (
          <div className="p-5 sm:p-6 rounded-[28px] bg-white border border-purple-100/90 shadow-[0_12px_28px_-4px_rgba(45,27,105,0.08),inset_0_2px_4px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.04)]">
            <div className="flex items-center gap-2.5 pb-3 mb-3 border-b border-purple-100">
              <span className="text-2xl drop-shadow-xs">🏆</span>
              <h2 className="text-lg font-black font-ador text-slate-900 tracking-tight">
                পুরস্কার ও নিয়মাবলী
              </h2>
            </div>
            <div className="max-w-none font-medium">
              {rulesLoading ? <p role="status" className="text-sm text-slate-500">নিয়মাবলী আসছে…</p> : rulesError ? <p role="alert" className="text-sm text-rose-600">{rulesError}</p> : <RuleInformation rule={liveRule} />}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default TournamentDetailPage;
