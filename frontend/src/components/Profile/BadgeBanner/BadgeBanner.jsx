"use client";
import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { FaWhatsapp, FaFacebookF, FaTelegram } from 'react-icons/fa';

const events = [
  { id: 34, name: 'ইসলামিক কুইজ চ্যালেঞ্জ', url_path: '/?active=quiz_weekly' },
  { id: 75, name: 'স্পোর্টস কুইজ অ্যারেনা', url_path: '/?active=sports_weekly' },
  { id: 149, name: 'Mind Masters কুইজ', url_path: '/?active=bcs_weekly' },
  { id: 150, name: 'কুইজ টুর্নামেন্ট', url_path: '/?active=tournament_weekly' },
];

const allBadges = [
  { id: 1, name: 'Brain Master', img: '/badge/1.png' },
  { id: 2, name: 'Knowledge Hero', img: '/badge/2.png' },
  { id: 3, name: 'Rising Star', img: '/badge/3.png' },
];

import { Award, Share2 } from 'lucide-react';

const BadgeBanner = ({ playerLeaderboardData }) => {
  const [userBadges, setUserBadges] = useState([]);
  const [showFallbackShare, setShowFallbackShare] = useState(false);
  const [shareData, setShareData] = useState({ text: '', url: '' });

  useEffect(() => {
    if (playerLeaderboardData) {
      let awardedBadges = [];
      events.forEach(event => {
        const eventData = playerLeaderboardData.find(item => item.event_id === event.id);
        if (eventData) {
          if (eventData.score >= 48) {
            awardedBadges.push({ ...allBadges[0], quizName: event.name, urlPath: event.url_path });
          } else if (eventData.score >= 42) {
            awardedBadges.push({ ...allBadges[1], quizName: event.name, urlPath: event.url_path });
          } else if (eventData.score >= 36) {
            awardedBadges.push({ ...allBadges[2], quizName: event.name, urlPath: event.url_path });
          }
        }
      });
      setUserBadges(awardedBadges);
    }
  }, [playerLeaderboardData]);

  const handleShare = async (badge) => {
    const text = `আমি ${badge.quizName} এ ${badge.name} ব্যাজ অর্জন করেছি! 🎉 আপনি কি আমাকে challenge করতে পারবেন? Challenge জানাতে খেলুন 👉 https://quizard.live${badge.urlPath}`;
    const url = `https://quizard.live${badge.urlPath}`;
    setShareData({ text, url });

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${badge.name} ব্যাজ অর্জন করেছি!`,
          text: text,
        });
      } catch (error) {
        setShowFallbackShare(true);
      }
    } else {
      setShowFallbackShare(true);
    }
  };

  const getWhatsAppShareUrl = (text) => `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  const getFacebookShareUrl = (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  const getTelegramShareUrl = (text) => `https://t.me/share/url?text=${encodeURIComponent(text)}`;

  if (userBadges.length === 0) {
    return null;
  }

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-gradient-to-br from-white via-slate-50/60 to-slate-100/40 border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-[0_16px_30px_-8px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] flex flex-col gap-3.5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-br from-purple-100 via-indigo-100 to-violet-100 text-purple-700 flex items-center justify-center shadow-[0_3px_8px_rgba(147,51,234,0.18),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(147,51,234,0.1)] border border-purple-200/60 shrink-0">
            <Award className="w-4 h-4 text-purple-600" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 font-ador leading-none tracking-tight">
              ব্যাজ এচিভমেন্ট
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-tight">
              আপনার অর্জিত মেডেল ও ট্রফি
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {userBadges.map((badge) => (
            <div
              key={badge.id}
              className="flex items-center justify-between p-3.5 bg-gradient-to-br from-white via-slate-50/70 to-slate-100/50 hover:to-purple-50/30 border border-slate-200/80 hover:border-purple-300/80 rounded-2xl shadow-[0_6px_16px_-4px_rgba(0,0,0,0.05),inset_0_2px_4px_rgba(255,255,255,1),inset_0_-2px_4px_rgba(0,0,0,0.02)] transition-all gap-3"
            >
              <Image src={badge.img} alt={badge.name} width={40} height={40} className="w-9 h-9 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.15)] shrink-0" />
              <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                <div className="font-extrabold text-xs sm:text-sm text-slate-900 truncate font-ador">{badge.name}</div>
                <div className="text-[11px] text-purple-700 font-bold truncate">{badge.quizName}</div>
              </div>
              {!showFallbackShare && (
                <button 
                  type="button"
                  className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white text-xs font-bold rounded-full transition-all shadow-[0_4px_10px_rgba(147,51,234,0.3),inset_0_1.5px_2px_rgba(255,255,255,0.35)] flex items-center gap-1.5 cursor-pointer shrink-0"
                  onClick={() => handleShare(badge)}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              )}
              {showFallbackShare && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <a href={getWhatsAppShareUrl(shareData.text)} target="_blank" rel="noopener noreferrer" className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-full border border-emerald-200/80 shadow-[0_1px_3px_rgba(16,185,129,0.15)]">
                    <FaWhatsapp className="text-base" />
                  </a>
                  <a href={getFacebookShareUrl(shareData.url)} target="_blank" rel="noopener noreferrer" className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-full border border-blue-200/80 shadow-[0_1px_3px_rgba(37,99,235,0.15)]">
                    <FaFacebookF className="text-base" />
                  </a>
                  <a href={getTelegramShareUrl(shareData.text)} target="_blank" rel="noopener noreferrer" className="p-2 text-sky-500 bg-sky-50 hover:bg-sky-100 rounded-full border border-sky-200/80 shadow-[0_1px_3px_rgba(14,165,233,0.15)]">
                    <FaTelegram className="text-base" />
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default React.memo(BadgeBanner);
