"use client";
import React, { useContext, useEffect, useState } from 'react';
import { fetchReferralEventPrice, fetchSubscriptionUrl } from '../../../services';
import useEventCatalog from '@/hooks/useEventCatalog';
import { eventAvailability, isEventSubscribed } from '@/lib/eventCatalog';
import { dataContext } from '../../../context/DataContext.js';
import { FaCheck, FaBolt, FaArrowRight } from 'react-icons/fa6';
import { toBengaliNumber } from '../../../utils';

const SubscriptionStatus = ({ rules = [], isSubscribe, isSubscribeTournament, isSubscribeBcs, isSubscribeSports, setShowLoginModal }) => {
  const { token, playerData } = useContext(dataContext);
  const [referralPrices, setReferralPrices] = useState({});
  const { activeEvents } = useEventCatalog();
  const pricingIds = activeEvents.filter(event => Number(event.subscription_price) > 0)
    .map(event => event.id).sort((a, b) => a - b).join(',');

  useEffect(() => {
    setReferralPrices({});
    if (!token || !pricingIds) return;
    const controller = new AbortController();
    const ids = pricingIds.split(',').map(Number);
    Promise.allSettled(ids.map(id => fetchReferralEventPrice(token, id, 0, controller.signal)))
      .then(results => {
        if (controller.signal.aborted) return;
        setReferralPrices(Object.fromEntries(results.flatMap((result, index) =>
          result.status === 'fulfilled' ? [[ids[index], result.value]] : [])));
      });
    return () => controller.abort();
  }, [token, pricingIds, playerData?.redeemed_code]);

  function handleSubscriptionClick(service_type, event_id) {
    const selectedPlan = plans.find((item) => (event_id ? item.eventId === event_id : item.serviceType === service_type));
    if (selectedPlan?.upcoming) return;
    if (!playerData?.id) {
      setShowLoginModal(true);
      return;
    }
    const plan = selectedPlan;
    fetchSubscriptionUrl(token, service_type, plan?.eventId)
      .then((res) => {
        // Check if user is already subscribed
        if (res?.isSubscribe) {
          console.log('User already subscribed, reloading page');
          // Reload to update subscription status
          window.location.reload();
          return;
        }
        
        // Not subscribed, redirect to payment
        if (res?.redirectURL) {
          window.location.replace(`${res?.redirectURL}`);
        } else {
          console.error('Something went wrong. Redirect URL not found', res);
        }
      })
      .catch(err => {
        console.error('Subscription check failed:', err);
      });
  }

  const plans = activeEvents.filter(event=>Number(event.subscription_price)>0).map(event=>{
    const upcoming = eventAvailability(event) === 'upcoming';
    return {
      id: event.key, eventId:event.id, title:event.name, icon:event.icon,
      price:event.subscription_price, currency:event.subscription_currency || 'BDT', duration:event.subscription_frequency,
      feature:event.description, isSubscribed: !upcoming && isEventSubscribed(event,playerData), serviceType:event.serviceType,
      upcoming,
      startDate:event.sdate ? new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${event.sdate}T12:00:00+06:00`)) : '',
      btnGradient:'from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500',
    };
  });

  const getPlanPrice = (plan) => {
    const response = referralPrices[plan.eventId];
    const priceData = response?.data || response || {};
    const originalPrice = Number(priceData.basePrice ?? priceData.originalPrice ?? plan.price);
    const finalPrice = Number(
      priceData.discountedPrice ??
      priceData.discounted_amount ??
      priceData.finalPrice ??
      priceData.final_amount ??
      priceData.payableAmount ??
      priceData.payable_amount ??
      priceData.price ??
      priceData.amount
    );
    const discountApplied = Boolean(
      priceData.eligible ||
      priceData.isEligible ||
      priceData.discountApplied ||
      priceData.isDiscountApplied ||
      priceData.referralDiscountApplied ||
      (Number.isFinite(finalPrice) && finalPrice < originalPrice)
    );

    return {
      current: discountApplied && Number.isFinite(finalPrice) ? finalPrice : plan.price,
      original: discountApplied && Number.isFinite(originalPrice) && finalPrice < originalPrice ? originalPrice : null,
    };
  };

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center text-base shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
            💎
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
              সাবস্ক্রিপশন প্ল্যান
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
              দৈনিক ও টুর্নামেন্ট কুইজ আনলক করুন
            </p>
          </div>
        </div>

        {/* 1 Plan Per Full Row */}
        <div className="flex flex-col gap-3">
          {plans.map((plan) => (
            (() => {
              const planPrice = getPlanPrice(plan);
              return (
            <div
              key={plan.id}
              className="bg-gradient-to-br from-white via-slate-50/70 to-slate-100/50 hover:to-purple-50/30 border border-slate-200/80 hover:border-purple-300/80 rounded-2xl p-3.5 sm:p-4 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.05),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] transition-all flex flex-col gap-3"
            >
              {/* Card Header: Icon, Full Title & Subscription Status */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl shrink-0">{plan.icon}</span>
                  <span className="font-extrabold text-slate-900 text-xs sm:text-sm font-ador truncate">
                    {plan.title}
                  </span>
                </div>
                {plan.upcoming ? (
                  <span className="text-[10px] sm:text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                    {plan.startDate ? `শুরু হবে ${plan.startDate}` : 'শিগগিরই শুরু হবে'}
                  </span>
                ) : plan.isSubscribed ? (
                  <span className="text-[10px] sm:text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-[0_1px_3px_rgba(16,185,129,0.15),inset_0_1px_1.5px_rgba(255,255,255,1)] flex items-center gap-1 shrink-0">
                    <FaCheck className="text-[8px]" /> সাবস্ক্রাইবড
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-600 border border-slate-300 shrink-0">
                    সাবস্ক্রাইবড নয়
                  </span>
                )}
              </div>

              {/* Price & Feature Info */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-baseline gap-1 bg-gradient-to-b from-purple-50 to-purple-100 border border-purple-200/80 px-2.5 py-0.5 rounded-full shadow-[0_1px_3px_rgba(147,51,234,0.1),inset_0_1px_1.5px_rgba(255,255,255,1)]">
                  <span className="text-xs sm:text-sm font-black text-purple-800 font-ador">
                    {planPrice.current === null || planPrice.current === undefined
                      ? 'মূল্য পাওয়া যায়নি'
                      : `${plan.currency === 'BDT' ? '৳' : plan.currency} ${toBengaliNumber(planPrice.current)}`}
                  </span>
                  {planPrice.original && <span className="text-[10px] text-slate-400 line-through">৳{toBengaliNumber(planPrice.original)}</span>}
                  <span className="text-[10.5px] text-purple-900 font-semibold">
                    {plan.duration ? `/ ${plan.duration.toLowerCase()}` : ''}
                  </span>
                </div>

                {planPrice.original && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    প্রথম পেমেন্টে ৫০% রেফারেল ছাড়
                  </span>
                )}

                <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium font-ador">
                  <FaBolt className="text-amber-500 text-xs shrink-0" />
                  <span>{plan.feature}</span>
                </div>
              </div>

              {planPrice.original && <p className="text-[11px] text-slate-500">
                প্রথম পেমেন্টের পর প্রতি {plan.duration?.toLowerCase()} রিনিউয়ালে ৳{toBengaliNumber(planPrice.original)} প্রযোজ্য।
              </p>}

              {/* Compact Full-Width Action Button */}
              {!plan.isSubscribed && planPrice.current !== null && planPrice.current !== undefined && (
                <button
                  type="button"
                  onClick={() => handleSubscriptionClick(plan.serviceType, plan.eventId)}
                  disabled={plan.upcoming}
                  aria-label={plan.upcoming ? `শুরু হবে ${plan.startDate || 'শিগগিরই'}` : 'সাবস্ক্রাইব করুন'}
                  className={`w-full py-2.5 px-4 ${plan.upcoming ? 'cursor-not-allowed bg-slate-200 text-slate-500 shadow-inner' : `bg-gradient-to-r ${plan.btnGradient} text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.35),inset_0_2px_3px_rgba(255,255,255,0.35),inset_0_-2px_4px_rgba(0,0,0,0.2)] cursor-pointer active:scale-[0.98]`} font-bold text-xs sm:text-sm rounded-2xl flex items-center justify-center gap-1.5 transition-all`}
                >
                  <span>{plan.upcoming ? `শুরু হবে ${plan.startDate || 'শিগগিরই'}` : 'সাবস্ক্রাইব করুন'}</span>
                  {!plan.upcoming && <FaArrowRight className="text-xs" />}
                </button>
              )}
            </div>
              );
            })()
          ))}
        </div>
      </div>
    </div>
  );
};

export default SubscriptionStatus;
