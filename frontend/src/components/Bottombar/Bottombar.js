"use client";
import React, { useContext } from 'react';
import Image from 'next/image';
import { dataContext } from '../../context/DataContext';
import { useRouter, usePathname } from 'next/navigation';

// Import all images
import homeImg from './assets/home.svg';
import selectedHomeImg from './assets/selectedHome.svg';
import leaderImg from './assets/leaderboard.svg';
import selectedLeaderImg from './assets/selectedLeaderboard.svg';
import profileImg from './assets/profile.svg';
import selectedProfileImg from './assets/selectedProfile.svg';
import redeemImg from './assets/redeem.svg';
import selectedRedeemImg from './assets/selectedRedeem.svg';
import tournamentImg from './assets/tournaments.svg';
import selectedTournamentImg from './assets/selectedTournaments.svg';

// Navigation item configuration
const NAV_ITEMS = [
  {
    id: 'home',
    label: 'হোম',
    path: '/',
    icon: homeImg,
    selectedIcon: selectedHomeImg,
  },
  {
    id: 'tournaments',
    label: 'টুর্নামেন্টস',
    path: '/tournaments/islamic-quiz',
    icon: tournamentImg,
    selectedIcon: selectedTournamentImg,
  },
  {
    id: 'leaderboard',
    label: 'স্কোরবোর্ড',
    path: '/leaderboard',
    icon: leaderImg,
    selectedIcon: selectedLeaderImg,
  },
  {
    id: 'redeem',
    label: 'রিডিম',
    path: '/redeem',
    icon: redeemImg,
    selectedIcon: selectedRedeemImg,
    requiresAuth: true,
  },
  {
    id: 'profile',
    label: 'প্রোফাইল',
    path: '/profile',
    icon: profileImg,
    selectedIcon: selectedProfileImg,
    requiresAuth: true,
  },
];

const NavItem = ({ item, isActive, onClick }) => {
  const icon = isActive && item.selectedIcon ? item.selectedIcon : item.icon;

  return (
    <button
      type="button"
      className={`relative flex h-14 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 py-1 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
        isActive
          ? "border-purple-200/80 bg-gradient-to-b from-purple-100/90 to-purple-50 text-[#7c3aed] shadow-[inset_0_1px_2px_#ffffff]"
          : "border-transparent text-slate-500 hover:bg-slate-50 active:scale-95"
      }`}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
    >
      <Image
        src={icon}
        alt={item.label}
        width={22}
        height={22}
        className={`h-6 w-6 transition-opacity duration-150 ${
          isActive ? "scale-105 opacity-100" : "opacity-60"
        }`}
      />
      {item.label && (
        <span
          className={`font-[family-name:var(--font-noto-bengali),sans-serif] text-[11px] leading-tight transition-colors duration-150 ${
            isActive
              ? "text-[#7c3aed] font-extrabold drop-shadow-xs"
              : "text-slate-500 font-semibold"
          }`}
        >
          {item.label}
        </span>
      )}
    </button>
  );
};

const Bottombar = () => {
  const { playerData, setShowLoginModal } = useContext(dataContext);
  const router = useRouter();
  const pathname = usePathname();

  const handleNavClick = (item) => {
    if (item.requiresAuth && !playerData?.id) {
      setShowLoginModal(true);
    } else {
      router.push(item.path);
    }
  };

  const isNavActive = (item) => {
    if (pathname === '/' && item.id === 'home') return true;
    if (pathname === item.path) return true;
    if (pathname?.startsWith('/tournaments') && item.id === 'tournaments') return true;
    if (pathname?.startsWith('/redeem') && item.id === 'redeem') return true;
    if (pathname?.startsWith('/leaderboard') && item.id === 'leaderboard') return true;
    if (pathname?.startsWith('/profile') && item.id === 'profile') return true;
    return false;
  };

  return (
    <nav
      className="relative h-[68px] w-full rounded-t-[22px] border border-b-0 border-white bg-white shadow-[0_-8px_28px_rgba(32,18,82,0.14),inset_0_1px_2px_#ffffff] z-40"
      aria-label="মূল নেভিগেশন"
    >
      <div className="flex h-full items-center justify-around px-1.5 py-1 max-w-[430px] mx-auto">
        {NAV_ITEMS.map((item) => (
          <NavItem
            key={item.id}
            item={item}
            isActive={isNavActive(item)}
            onClick={() => handleNavClick(item)}
          />
        ))}
      </div>
    </nav>
  );
};

export default Bottombar;
