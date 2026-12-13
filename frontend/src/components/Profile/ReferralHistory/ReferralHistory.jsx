"use client";
import React, { useState, useEffect, useContext } from 'react';
import { formatDate } from './dateFormatter';
import { convertToBengaliNumber } from '../../BannerPart3/helper';
import { dataContext, baseUrl } from '../../../context/DataContext.js';
import { fetchReferralHistory } from '../../../services';
import { getUserAvatarSrc } from '../../../utils/avatar';
import AvatarImage from '../../AvatarImage';

const ReferralHistory = () => {
  const { token } = useContext(dataContext);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    setError(false);
    setData(null);
    fetchReferralHistory(token).then((res) => {
      if (current) setData(res);
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [token]);

  const getStatusText = (status) => {
    switch (status) {
      case 'accepted':
        return 'একসেপ্টেড';
      case 'pending':
        return 'পেন্ডিং';
      default:
        return 'এনরোলমেন্ট';
    }
  };

  const getPaymentStatusText = (status) => status === 'CONFIRMED' ? 'পেমেন্ট কনফার্মড' : 'পেমেন্ট বাকি';

  if (!token) return null;
  if (error) return <p role="status" className="px-6 py-4 text-xs text-slate-600">রেফারেল ইতিহাস লোড করা যায়নি। পরে আবার চেষ্টা করুন।</p>;
  if (!data) {
    return (
      <div className="px-4 py-2 font-sans">
        <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04)] flex flex-col gap-3.5 animate-pulse">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-slate-200/80 shrink-0" />
            <div className="flex flex-col gap-1.5">
              <div className="h-4 w-28 bg-slate-200/80 rounded" />
              <div className="h-3 w-40 bg-slate-200/60 rounded" />
            </div>
          </div>
          <div className="h-14 bg-slate-200/60 rounded-2xl" />
          <div className="h-20 bg-slate-200/50 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center text-base shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
            👥
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
              রিসেন্ট রেফারেল
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
              বন্ধুদের ইনভাইট করে আয় ও বোনাস
            </p>
          </div>
        </div>

        {/* Total Earnings Highlight Card */}
        <div className="flex items-center justify-between p-3.5 sm:p-4 bg-gradient-to-br from-[#1e1b4b] via-[#1e1438] to-[#0f172a] text-white rounded-2xl shadow-[0_10px_24px_-4px_rgba(30,27,75,0.45),inset_0_2px_4px_rgba(255,255,255,0.22),inset_0_-2px_4px_rgba(0,0,0,0.6)] border border-indigo-500/40">
          <div className="flex items-center gap-2">
            <span className="text-xl">💰</span>
            <span className="text-xs font-bold text-purple-200 font-ador">টোটাল রেফারেল আর্নিং</span>
          </div>
          <div>
            <span className="text-lg sm:text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-400 font-ador">
              ৳{convertToBengaliNumber(data.total_referral_amount)}
            </span>
          </div>
        </div>

        {data?.data?.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {data.data.map((referral, index) => {
              const avatarSrc = getUserAvatarSrc(
                { avatar_img: referral.avatarImg, avatar_id: referral.avatarId },
                baseUrl,
              );
              const displayName = (referral.playerName && referral.playerName !== "Quizard Player")
                ? referral.playerName
                : referral.msisdn;

              return (
                <div
                  key={index}
                  className="flex items-center justify-between p-3.5 bg-gradient-to-br from-white via-slate-50/70 to-slate-100/50 hover:to-purple-50/30 border border-slate-200/80 hover:border-purple-300/80 rounded-2xl shadow-[0_6px_16px_-4px_rgba(0,0,0,0.05),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarImage
                      src={avatarSrc} 
                      alt={`Avatar ${referral.avatarId || 1}`}
                      width={40}
                      height={40}
                      sizes="40px"
                      quality={75}
                      className="w-10 h-10 rounded-full object-cover border-2 border-purple-200 shadow-xs shrink-0"
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="font-bold text-xs sm:text-sm text-slate-900 font-ador truncate">
                        {displayName}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">
                        {displayName !== referral.msisdn && (
                          <>
                            <span className="text-[11px] font-mono">{referral.msisdn}</span>
                            <span>•</span>
                          </>
                        )}
                        <span className="text-[10px] font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200 shadow-[0_1px_2px_rgba(147,51,234,0.1),inset_0_1px_1px_rgba(255,255,255,1)]">
                          {getStatusText(referral.referralStatus)}
                        </span>
                        {referral.referral_amount > 0 && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${referral.payment_status === 'CONFIRMED' ? 'text-emerald-800 bg-emerald-100 border-emerald-200' : 'text-amber-800 bg-amber-100 border-amber-200'}`}>
                            {getPaymentStatusText(referral.payment_status)}
                          </span>
                        )}
                        <span>•</span>
                        <span className="text-[11px]">{formatDate(referral.created_at)}</span>
                      </div>
                    </div>
                  </div>
                  <div className={`font-black text-sm font-ador shrink-0 ${referral.referral_amount > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {referral.referral_amount > 0 ? `+৳${convertToBengaliNumber(referral.referral_amount)}` : `৳০`}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 bg-gradient-to-br from-white via-slate-50/70 to-slate-100/50 border border-slate-200/80 rounded-2xl text-center flex flex-col items-center gap-2 shadow-[inset_0_2px_4px_rgba(255,255,255,1)]">
            <span className="text-3xl">🎁</span>
            <p className="text-xs text-slate-500 font-medium font-ador">এখনো কোনো রেফারেল রেকর্ড নেই</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReferralHistory;
