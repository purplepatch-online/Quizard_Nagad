import React, { useMemo } from 'react';

const SingleOption = ({ props }) => {
  const { currentQues, handleAnswerClick, disabled = false, feedback } = props;
  const optionOrder = useMemo(() => {
    const ids = Array.from({ length: Number(currentQues?.options_nub) || 4 }, (_, index) => index + 1);
    for (let index = ids.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [ids[index], ids[other]] = [ids[other], ids[index]];
    }
    return ids;
  }, [currentQues?.id, currentQues?.options_nub]);

  return (
    <div className="flex flex-col gap-2 w-full font-bengali">
      {optionOrder.map((id, index) => {
        const status = feedback?.option === id ? feedback.status : null;

        // Clean, soft claymorphism without any heavy/extruded bottom border slab
        let cardBg = 'bg-gradient-to-r from-white via-[#fcfaff] to-[#f8f4fc] border border-purple-100/80 text-[#3a2258] shadow-[0_2px_8px_rgba(107,70,147,0.04),inset_0_1.5px_2px_#ffffff] hover:border-purple-200 hover:shadow-[0_4px_12px_rgba(124,58,237,0.08),inset_0_1.5px_2px_#ffffff] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]';
        let circleBg = 'bg-gradient-to-br from-[#ede9fe] to-[#ddd6fe]/70 text-[#6d28d9] border border-purple-200/50 shadow-[inset_0_1px_1.5px_#ffffff]';
        let textColor = 'text-[#3a2258]';

        if (status === 'right') {
          cardBg = 'bg-gradient-to-br from-[#10b981] to-[#059669] text-white border-transparent shadow-[0_6px_16px_-2px_rgba(16,185,129,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.4)]';
          circleBg = 'bg-white/25 text-white border-white/40 shadow-none';
          textColor = 'text-white';
        } else if (status === 'wrong') {
          cardBg = 'bg-gradient-to-br from-[#f43f5e] to-[#e11d48] text-white border-transparent shadow-[0_6px_16px_-2px_rgba(244,63,94,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.4)]';
          circleBg = 'bg-white/25 text-white border-white/40 shadow-none';
          textColor = 'text-white';
        } else if (status === 'pending') {
          cardBg = 'bg-gradient-to-br from-[#fffbeb] to-[#fef3c7] text-[#78350f] border-amber-300 shadow-[0_3px_10px_rgba(245,158,11,0.2)]';
          circleBg = 'bg-amber-200 text-amber-800 border-amber-300 shadow-none';
          textColor = 'text-[#78350f]';
        }

        return (
          <button
            key={`${currentQues?.id}-${id}`}
            type="button"
            disabled={disabled || !currentQues?.id}
            aria-busy={status === 'pending'}
            className={`w-full min-h-[48px] sm:min-h-[52px] px-3.5 py-2.5 rounded-[16px] flex items-center gap-3 text-left transition-all duration-150 cursor-pointer disabled:cursor-default disabled:hover:translate-y-0 disabled:hover:shadow-[0_2px_8px_rgba(107,70,147,0.04),inset_0_1.5px_2px_#ffffff] ${cardBg}`}
            onClick={(event) => handleAnswerClick(event, id)}
          >
            <span
              className={`w-7 h-7 sm:w-8 sm:h-8 shrink-0 grid place-items-center rounded-[10px] text-xs font-black transition-colors ${circleBg}`}
              aria-hidden="true"
            >
              {status === 'right' ? '✓' : status === 'wrong' ? '×' : ['ক', 'খ', 'গ', 'ঘ'][index] || index + 1}
            </span>
            <span className={`flex-1 text-[14px] sm:text-[15px] font-bold leading-snug line-clamp-2 ${textColor}`}>
              {currentQues?.[`option${id}`]}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default SingleOption;
