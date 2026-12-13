"use client";
import React, { useContext } from 'react'
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { baseUrl, dataContext } from '@/context/DataContext';
import AvatarImage from '@/components/AvatarImage';
import { getUserAvatarSrc, getDefaultAvatarSrc } from '@/utils/avatar';
import menuImg from './assets/hambard.png'
import logoImg from './assets/logo.webp'

const Navbar = ({ setShowSidebar, onMenuIntent }) => {
  const router = useRouter();
  const { token, playerData, setShowLoginModal, setLoginRedirectPath } = useContext(dataContext);

  const openProfile = () => {
    if (!token && !playerData?.id) {
      setLoginRedirectPath('/profile');
      setShowLoginModal(true);
      return;
    }
    router.push('/profile');
  };

  const getImgSrc = (img) => {
    if (typeof img === 'object') return img.src || img.default || img;
    return img;
  };

  return (
    <nav aria-label="প্রধান নেভিগেশন" className="relative z-40 flex h-[62px] w-full items-center justify-between border-b border-[#ebebeb] bg-white/90 px-[18px] shadow-[0_6px_24px_rgba(15,23,42,0.05)] backdrop-blur-[16px]">
      <button
        type="button"
        aria-label="মেনু খুলুন"
        className="flex h-8 w-8 items-center justify-center rounded-lg opacity-[0.78] transition hover:scale-110 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none"
        onPointerEnter={onMenuIntent}
        onPointerDown={onMenuIntent}
        onClick={() => { onMenuIntent?.(); setShowSidebar?.(true) }}
      >
      <Image
        src={getImgSrc(menuImg)}
        className="h-[22px] w-[22px]"
        alt=""
        width={24}
        height={24}
      />
      </button>
      <Image
        src={getImgSrc(logoImg)}
        className="h-[19px] w-16 object-contain transition-transform hover:scale-[1.03] motion-reduce:transition-none"
        alt="Quizard"
        width={64}
        height={19}
        priority
      />
      <button type="button" onClick={openProfile} aria-label="প্রোফাইল খুলুন" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-violet-50 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none">
        {playerData?.id ? (
          <span className="h-8 w-8 overflow-hidden rounded-full border-2 border-violet-200 bg-white shadow-[0_2px_6px_rgba(91,33,182,0.18),inset_0_1px_2px_rgba(255,255,255,0.9)]">
            <AvatarImage
              src={getUserAvatarSrc(playerData, baseUrl)}
              fallbackSrc={getDefaultAvatarSrc(playerData.avatar_id)}
              alt=""
              width={32}
              height={32}
              sizes="32px"
              quality={75}
              className="h-full w-full object-cover"
            />
          </span>
        ) : (
          <UserRound size={22} aria-hidden="true" />
        )}
      </button>
    </nav>
  );
}

export default Navbar;
