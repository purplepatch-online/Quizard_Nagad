"use client";
import { logout } from "@/lib/auth";
import React, { useContext, useMemo } from 'react';
import axios from "axios";
import { MdArrowForward, MdClose } from "react-icons/md";
import { FaArrowLeft } from "react-icons/fa6";
import { useRouter, usePathname } from 'next/navigation';

// Import contexts and helpers
import { baseUrl, dataContext } from '../../context/DataContext.js';
import handleImageError from '../../helper/defaultImage';
import { getUserRatingBandColor } from '../../utils';
import { getAvatarImageUrl } from '../../utils/avatar';
import AvatarImage from '../AvatarImage';

// Import assets
import avatar1 from '../../assets/avatar/avatar1.png';
import avatar2 from '../../assets/avatar/avatar2.png';
import avatar3 from '../../assets/avatar/avatar3.png';
import avatar4 from '../../assets/avatar/avatar4.png';
import avatar5 from '../../assets/avatar/avatar5.png';
import avatar6 from '../../assets/avatar/avatar6.png';
import avatar7 from '../../assets/avatar/avatar7.png';
import avatar8 from '../../assets/avatar/avatar8.png';
import avatar9 from '../../assets/avatar/avatar9.png';
import avatar10 from '../../assets/avatar/avatar10.png';

import {
  home, homeSelected,
  profile, profileSelected,
  rewards, rewardsSelected,
  referral, referralSelected,
  subscription, subscriptionSelected,
  help, helpSelected,
  tc, tcSelected,
  privacy, privacySelected,
  otherService, otherServiceSelected
} from './assets';
import tournament from '../Bottombar/assets/tournaments.svg';
import tournamentSelected from '../Bottombar/assets/selectedTournaments.svg';
import leaderboard from '../Bottombar/assets/leaderboard.svg';
import leaderboardSelected from '../Bottombar/assets/selectedLeaderboard.svg';
import redeem from '../Bottombar/assets/redeem.svg';
import redeemSelected from '../Bottombar/assets/selectedRedeem.svg';

const avatarMap = {
  1: avatar1,
  2: avatar2,
  3: avatar3,
  4: avatar4,
  5: avatar5,
  6: avatar6,
  7: avatar7,
  8: avatar8,
  9: avatar9,
  10: avatar10,
};

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object' && image.src) return image.src;
  return image;
};

const menuItems = [
  { id: 'home', label: 'হোম', icon: home, selectedIcon: homeSelected, requiresAuth: false, path: '/' },
  { id: 'tournaments', label: 'টুর্নামেন্টস', icon: tournament, selectedIcon: tournamentSelected, requiresAuth: false, path: '/tournaments/islamic-quiz' },
  { id: 'leaderboard', label: 'স্কোরবোর্ড', icon: leaderboard, selectedIcon: leaderboardSelected, requiresAuth: false, path: '/leaderboard' },
  { id: 'redeem', label: 'রিডিম', icon: redeem, selectedIcon: redeemSelected, requiresAuth: true, path: '/redeem' },
  { id: 'profile', label: 'প্রোফাইল', icon: profile, selectedIcon: profileSelected, requiresAuth: true, path: '/profile' },
  { id: 'rewards', label: 'প্রাইজ', icon: rewards, selectedIcon: rewardsSelected, requiresAuth: false, path: '/rewards' },
  { id: 'referral', label: 'রেফার', icon: referral, selectedIcon: referralSelected, requiresAuth: false, path: '/referral' },
  { id: 'subscription', label: 'সাবস্ক্রিপশন', icon: subscription, selectedIcon: subscriptionSelected, requiresAuth: false, path: '/subscription' },
  { id: 'help', label: 'হেল্প', icon: help, selectedIcon: helpSelected, requiresAuth: false, path: '/help' },
  { id: 'tc', label: 'শর্তাবলী', icon: tc, selectedIcon: tcSelected, requiresAuth: false, path: '/terms' },
  { id: 'category', label: 'অন্যান্য সার্ভিস', icon: otherService, selectedIcon: otherServiceSelected, requiresAuth: false, path: '/other-services' },
  { id: 'privacy', label: 'প্রাইভেসি পলিসি', icon: privacy, selectedIcon: privacySelected, requiresAuth: false, path: '/privacy-policy' },
];

const MenuItem = ({ item, isActive, onClick }) => {
  return (
    <button
      type="button"
      className={`w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-[16px] text-sm transition-[color,background-color,border-color,transform,box-shadow] duration-150 cursor-pointer select-none text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
        isActive
          ? "bg-gradient-to-r from-purple-100/90 to-purple-50/70 text-[#7c3aed] font-extrabold border border-purple-200/80 shadow-[inset_0_1px_2px_#ffffff,0_2px_6px_rgba(124,58,237,0.06)]"
          : "text-slate-700 hover:text-purple-950 hover:bg-purple-50/70 font-semibold border border-transparent hover:translate-x-1"
      }`}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
    >
      <img 
        src={getImgSrc(item.icon)}
        className="h-5 w-5 brightness-0 opacity-50 transition-transform duration-200"
        alt="" 
      />
      <span className="leading-none">{item.label}</span>
    </button>
  );
};

const Sidebar = ({ props }) => {
  const router = useRouter();
  const pathname = usePathname();
  const { 
    token, setToken, 
    playerData, setPlayerData, 
    setShowLoginModal,
    globalUserRating
  } = useContext(dataContext);

  const { showSidebar, setShowSidebar } = props;

  const isMenuItemActive = (item) => {
    if (pathname === item.path) return true;
    if (item.id === 'tournaments' && pathname?.startsWith('/tournaments')) return true;
    if (item.id === 'leaderboard' && pathname?.startsWith('/leaderboard')) return true;
    if (item.id === 'redeem' && pathname?.startsWith('/redeem')) return true;
    return false;
  };

  const avatarSrc = useMemo(() => {
    if (playerData?.avatar_img) {
      return getAvatarImageUrl(playerData.avatar_img, baseUrl);
    }
    const avatarId = playerData?.avatar_id || 1;
    return getImgSrc(avatarMap[avatarId] || avatar1);
  }, [playerData]);

  const handleLogout = async () => {
    const lastToken = token;
    setToken(null);
    setPlayerData({});
    localStorage.setItem('AuthToken', '');
    localStorage.setItem("user_msisdn", "");
    setShowSidebar(false);

    try {
      await logout();
      router.push("/");
      router.refresh();
      if (lastToken) await axios.post(
        `${baseUrl}/api/logout/`,
        { empty: '' },
        { headers: { Authorization: `Token ${lastToken}` } }
      );
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleMenuClick = (menuItem) => {
    if (menuItem.requiresAuth && !playerData?.id) {
      setShowLoginModal(true);
    } else if (menuItem.id === 'tc') {
      // Load terms as a standalone production route. This avoids an RSC
      // client-transition failure on deployments serving stale route chunks.
      window.location.assign('/terms');
    } else {
      router.push(menuItem.path);
    }
    setShowSidebar(false);
  };

  return (
      <>
            {/* Keep the drawer mounted so opening never waits for a render or chunk. */}
            <div
              aria-hidden={!showSidebar}
              inert={!showSidebar}
              className={`fixed inset-0 z-[1049] bg-slate-950/55 transition-opacity duration-150 ease-out motion-reduce:transition-none ${showSidebar ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              onClick={() => setShowSidebar(false)}
            />

            {/* Sidebar Drawer */}
            <div
              role="dialog"
              aria-modal="true"
              aria-hidden={!showSidebar}
              inert={!showSidebar}
              className={`fixed top-0 bottom-0 left-0 z-[1050] flex w-[82%] max-w-[320px] flex-col overflow-hidden rounded-r-[26px] border-r border-purple-100 bg-white font-[family-name:var(--font-noto-bengali),sans-serif] shadow-[14px_0_40px_rgba(30,10,60,0.22)] transform-gpu will-change-transform transition-transform duration-200 ease-out motion-reduce:transition-none ${showSidebar ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`}
            >
              {/* Header Section (Deep Royal Amethyst Gradient) */}
              <div className="relative w-full p-5 bg-gradient-to-br from-[#1f0945] via-[#2d0f5e] to-[#4c1d95] text-white flex flex-col justify-between min-h-[135px] shrink-0 overflow-hidden shadow-[inset_0_-2px_4px_rgba(0,0,0,0.15)]">
                {/* Ambient Glow */}
                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />

                {/* Close Button */}
                <div className="flex justify-end w-full mb-2">
                  <button 
                    type="button" 
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 border border-white/20 flex items-center justify-center text-white transition-[background-color,transform] cursor-pointer focus:outline-none"
                    onClick={() => setShowSidebar(false)} 
                    aria-label="Close sidebar"
                  >
                    <MdClose size={18} />
                  </button>
                </div>

                {/* User Info or Modern Login Button */}
                <div className="flex items-center gap-3">
                  {playerData?.id ? (
                    <>
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-amber-300 bg-purple-950 shadow-[0_4px_12px_rgba(245,158,11,0.3)]">
                        <AvatarImage
                          src={avatarSrc}
                          fallbackSrc={getImgSrc(avatarMap[playerData?.avatar_id] || avatar1)}
                          alt="User avatar"
                          width={48}
                          height={48}
                          sizes="48px"
                          quality={80}
                          className="block h-full w-full object-cover object-center"
                          onError={handleImageError}
                        />
                      </div>
                      <div className="flex flex-col min-w-0 pr-1">
                        <span
                          className="font-extrabold text-base tracking-wide font-ador text-white truncate"
                          style={{ color: getUserRatingBandColor({ maxCurrentRating: globalUserRating }, true) || "#ffffff" }}
                        >
                          {playerData?.name || `Player #${playerData?.id || ''}`}
                        </span>
                        <span className="text-xs font-semibold text-purple-200/90 font-mono tracking-wider">
                          {playerData?.msisdn ? `0${(playerData.msisdn).toString().slice(-10)}` : "-"}
                        </span>
                      </div>
                    </>
                  ) : (
                    /* Redesigned Premium Login Button (High contrast white clay with purple text) */
                    <button 
                      type="button"
                      className="px-5 py-2.5 rounded-full bg-white text-purple-950 hover:bg-purple-50 active:translate-y-[1px] active:scale-[0.98] font-black text-sm font-ador flex items-center gap-2 shadow-[0_6px_18px_rgba(0,0,0,0.22),inset_0_1.5px_2px_#ffffff] transition-[background-color,transform] cursor-pointer border border-white"
                      onClick={() => { 
                        setShowLoginModal(true);
                        setShowSidebar(false); 
                      }}
                    >
                      <span>লগইন করুন</span>
                      <MdArrowForward size={17} className="text-purple-700" />
                    </button>
                  )}
                </div>
              </div>

              {/* Navigation Menu Part */}
              <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1 bg-white">
                {menuItems.map(item => (
                  <MenuItem
                    key={item.id}
                    item={item}
                    isActive={isMenuItemActive(item)}
                    onClick={() => handleMenuClick(item)}
                  />
                ))}
              </div>

              {/* Logout Button (Logged in only) */}
              {playerData?.id && (
                <div className="p-3 border-t border-purple-100 bg-purple-50/30 shrink-0">
                  <button 
                    type="button"
                    className="w-full py-2.5 px-4 rounded-[16px] bg-rose-50 hover:bg-rose-100 active:scale-[0.99] border border-rose-200 text-rose-700 font-extrabold text-xs flex items-center justify-center gap-2 transition-[background-color,transform] cursor-pointer"
                    onClick={handleLogout}
                  >
                    <FaArrowLeft size={13} />
                    <span>লগ আউট</span>
                  </button>
                </div>
              )}
            </div>
    </>
  );
};

export default Sidebar;
