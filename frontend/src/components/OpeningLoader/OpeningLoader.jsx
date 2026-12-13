import React from 'react'
import logo from '../../assets/logo/logo192.png';

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object' && image.src) return image.src;
  return image;
};

const OpeningLoader = () => {
  return (
    <div className="fixed inset-0 w-full h-full backdrop-blur-[2px] z-[9999] bg-[#433353]/40 flex items-center justify-center flex-col transition-opacity duration-300" role="status" aria-live="polite">
      <img
        src={getImgSrc(logo)}
        alt="Logo"
        className="w-1/4 max-w-[120px] animate-pulse drop-shadow-[0_0_15px_rgba(69,1,163,0.3)]"
      />
      <p className="mt-5 text-[#4501a3] text-lg font-bengali font-semibold tracking-wider animate-pulse">Loading...</p>
    </div>
  )
}

export default OpeningLoader