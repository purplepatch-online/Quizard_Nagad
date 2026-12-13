"use client";
import React from "react";

export default function PageLoader({ text = "লোড হচ্ছে...", subtext = "অনুগ্রহ করে একটু অপেক্ষা করুন" }) {
  return (
    <div className="w-full h-full min-h-[50vh] flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="p-6 sm:p-8 rounded-[28px] bg-white/95 backdrop-blur-md border-2 border-purple-100 shadow-[0_16px_36px_-6px_rgba(45,27,105,0.12),inset_0_2px_4px_#ffffff,inset_0_-2px_4px_rgba(124,58,237,0.06)] flex flex-col items-center gap-4 max-w-xs mx-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Animated 3D Arcade Medallion with Spinning Glow Ring */}
        <div className="relative flex items-center justify-center w-16 h-16">
          <div className="absolute inset-0 rounded-full border-3 border-purple-200 border-t-purple-600 animate-spin" />
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#7c3aed] to-[#9333ea] text-white flex items-center justify-center text-xl shadow-[0_6px_16px_rgba(124,58,237,0.35),inset_0_2px_3px_rgba(255,255,255,0.45),inset_0_-2px_4px_rgba(76,29,149,0.5)] animate-pulse">
            ⚡
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-base font-black text-purple-950 font-ador tracking-wide leading-tight">
            {text}
          </span>
          {subtext && (
            <span className="text-[11px] font-bold text-purple-700/70 leading-normal">
              {subtext}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
