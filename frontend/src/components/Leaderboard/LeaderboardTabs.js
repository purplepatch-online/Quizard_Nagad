"use client";
import React, { useState, useRef, useEffect } from "react";

const LEGACY_CATEGORIES = [
  {
    id: "islamic",
    label: "ইসলামিক কুইজ",
    icon: "🌙",
    defaultSubKey: "leaderboard_daily",
    subTabs: [
      { key: "leaderboard_daily", label: "আজকের স্কোর" },
      { key: "winner_y_daily", label: "আগের দিনের উইনার" },
    ],
  },
  {
    id: "sports",
    label: "স্পোর্টস কুইজ",
    icon: "⚽",
    defaultSubKey: "leaderboard_weekly",
    subTabs: [
      { key: "leaderboard_weekly", label: "ডেইলি স্কোর" },
      { key: "leaderboard_w_weekly", label: "উইকলি স্কোর" },
      { key: "winner_y_weekly", label: "আগের দিনের উইনার" },
      { key: "winner_weekly", label: "গতসপ্তাহের উইনার" },
    ],
  },
  {
    id: "bcs",
    label: "মাইন্ড মাস্টার্স",
    icon: "🧠",
    defaultSubKey: "leaderboard_bcs",
    subTabs: [
      { key: "leaderboard_bcs", label: "ডেইলি স্কোর" },
      { key: "leaderboard_w_bcs", label: "উইকলি স্কোর" },
      { key: "winner_y_bcs", label: "আগের দিনের উইনার" },
      { key: "winner_bcs", label: "গতসপ্তাহের উইনার" },
    ],
  },
  {
    id: "tournament",
    label: "কুইজ টুর্নামেন্ট",
    icon: "🏆",
    defaultSubKey: "leaderboard_tournament",
    subTabs: [
      { key: "leaderboard_tournament", label: "ডেইলি স্কোর" },
      { key: "leaderboard_w_tournament", label: "উইকলি স্কোর" },
      { key: "winner_y_tournament", label: "গতদিনের উইনার" },
      { key: "winner_tournament", label: "গতসপ্তাহের উইনার" },
      { key: "winner_t_tournament", label: "টুর্নামেন্ট টপ স্কোরার" },
    ],
  },
];

export default function LeaderboardTabs({
  catalogEvents = [],
  activeCategory,
  setActiveCategory,
  activeLeaderboardName,
  setActiveLeaderboardName,
  onCategorySelect,
}) {
  const CATEGORIES = catalogEvents.map(event=>{
    const legacy=LEGACY_CATEGORIES.find(category=>category.id===event.key);
    return {...legacy,id:event.key,label:event.name,icon:event.icon,defaultSubKey:legacy?.defaultSubKey || `leaderboard_event-${event.id}`,
      subTabs:legacy?.subTabs || [{key:`leaderboard_event-${event.id}`,label:'আজকের স্কোর'},{key:`winner_event-${event.id}`,label:'আগের দিনের উইনার'},...(String(event.leaderboardDuration).toLowerCase()==='weekly'?[{key:`leaderboard_event-${event.id}_weekly`,label:'উইকলি স্কোর'},{key:`winner_event-${event.id}_weekly`,label:'গতসপ্তাহের উইনার'}]:[])]};
  });
  if(!CATEGORIES.length) CATEGORIES.push({id:'none',label:'কোনো সক্রিয় কুইজ নেই',icon:'🏆',subTabs:[]});
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const currentCategory =
    CATEGORIES.find((cat) => cat.id === activeCategory) || CATEGORIES[0];

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectCategory = (category) => {
    if (onCategorySelect) onCategorySelect(category.id);
    else {
      setActiveCategory(category.id);
      setActiveLeaderboardName(category.defaultSubKey);
    }
    setIsOpen(false);
  };

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
      {/* Category Custom Claymorphic Dropdown */}
      <div className="relative w-full" ref={dropdownRef}>
        <div className="text-[11px] font-extrabold text-purple-900/70 uppercase tracking-wider mb-1.5 flex items-center gap-1.5 px-0.5">
          <span>🎮 কুইজ গেম সিলেক্ট করুন</span>
        </div>

        <button
          type="button"
          className={`w-full flex items-center justify-between px-4 py-2.5 sm:py-3 bg-gradient-to-r from-white via-[#faf8fe] to-[#f5effe] rounded-[18px] border-2 transition-all duration-200 cursor-pointer select-none active:scale-[0.99] ${
            isOpen
              ? "border-purple-500 ring-2 ring-purple-400/25 shadow-[0_6px_20px_rgba(124,58,237,0.18)]"
              : "border-purple-200/90 shadow-[0_4px_14px_rgba(124,58,237,0.08),inset_0_1.5px_2px_#ffffff] hover:border-purple-300 hover:shadow-[0_6px_18px_rgba(124,58,237,0.12)]"
          }`}
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl drop-shadow-sm">{currentCategory.icon}</span>
            <span className="text-sm sm:text-base font-extrabold text-purple-950 tracking-tight truncate">
              {currentCategory.label}
            </span>
          </div>

          <span
            className={`text-xs text-purple-700 transition-transform duration-200 font-black ml-2 ${
              isOpen ? "rotate-180" : ""
            }`}
          >
            ▼
          </span>
        </button>

        {/* Dropdown Options Overlay (100% Solid Opaque Background) */}
        {isOpen && (
          <div className="absolute top-[calc(100%+8px)] left-0 right-0 bg-white rounded-[20px] border-2 border-purple-200 shadow-[0_20px_45px_rgba(45,27,105,0.25)] p-2 z-[100] flex flex-col gap-1">
            {CATEGORIES.map((cat) => {
              const isSelected = cat.id === activeCategory;
              return (
                <div
                  key={cat.id}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-[14px] cursor-pointer transition-all duration-150 ${
                    isSelected
                      ? "bg-purple-100 text-purple-950 font-extrabold border border-purple-300/80 shadow-xs"
                      : "bg-white text-slate-800 hover:bg-purple-50 hover:text-purple-950 font-bold border border-transparent"
                  }`}
                  onClick={() => handleSelectCategory(cat)}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg">{cat.icon}</span>
                    <span className="text-sm font-bold">{cat.label}</span>
                  </div>

                  {isSelected && (
                    <span className="text-purple-700 font-black text-sm">✓</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sub-period Tabs with Vibrant Royal Purple Clay Pill */}
      <div className="flex justify-center gap-1 sm:gap-1.5 p-1 bg-[#ede9f6] rounded-[22px] border border-purple-200/70 shadow-[inset_0_2px_4px_rgba(107,70,147,0.1),inset_0_-1px_2px_#ffffff]">
        {currentCategory.subTabs.map((sub) => {
          const isActive = activeLeaderboardName === sub.key;
          return (
            <button
              key={sub.key}
              type="button"
              className={`flex-1 py-2 px-2 sm:px-3 rounded-[18px] text-xs sm:text-[13px] font-extrabold transition-all duration-200 text-center cursor-pointer select-none ${
                isActive
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white shadow-[0_4px_12px_rgba(109,40,217,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.4),inset_0_-2px_4px_rgba(76,29,149,0.5)] active:translate-y-[1px]"
                  : "text-purple-900/70 hover:text-purple-950 hover:bg-white/50"
              }`}
              onClick={() => setActiveLeaderboardName(sub.key)}
            >
              {sub.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
