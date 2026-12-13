"use client";
import React, { useState } from "react";
import {
  FaCheck,
  FaXmark,
  FaRotateRight,
  FaArrowRight,
  FaTrophy,
  FaLightbulb,
  FaGripVertical,
  FaHandPointer,
  FaCircleCheck,
  FaCircleXmark,
  FaBolt
} from "react-icons/fa6";
import confetti from "canvas-confetti";

export const PASSAGE_QUESTIONS = [
  {
    id: "pq-1",
    title: "English Interview Practice",
    category: "ভাষা ও যোগাযোগ দক্ষতা",
    icon: "🗣️",
    badge: "প্রশ্ন ১ • ৩টি শূন্যস্থান",
    instruction: "নিচের অপশনগুলো থেকে সঠিক শব্দ টেনে বা ট্যাপ করে প্যাসেজের শূন্যস্থানে বসান:",
    // Cohesive passage with 3 blanks
    passageParts: [
      { type: "text", content: "Please " },
      { type: "blank", blankId: "b1", placeholder: "শূন্যস্থান ১" },
      { type: "text", content: " carefully about your skills before the job interview. It is important to know what you are good " },
      { type: "blank", blankId: "b2", placeholder: "শূন্যস্থান ২" },
      { type: "text", content: " in English, so that you can perform very " },
      { type: "blank", blankId: "b3", placeholder: "শূন্যস্থান ৩" },
      { type: "text", content: " in the speaking session." }
    ],
    blanks: {
      b1: { correctAnswer: "think", label: "১ম শূন্যস্থান" },
      b2: { correctAnswer: "at", label: "২য় শূন্যস্থান" },
      b3: { correctAnswer: "well", label: "৩য় শূন্যস্থান" }
    },
    // Concise options pool without third bracket hints
    optionsPool: [
      { id: "opt_1", text: "think" },
      { id: "opt_2", text: "at" },
      { id: "opt_3", text: "well" },
      { id: "opt_4", text: "thing" },
      { id: "opt_5", text: "for" },
      { id: "opt_6", text: "nice" }
    ],
    explanation: "সঠিক উত্তর: 1. think, 2. at ('good at' কোনো বিষয়ে দক্ষ বোঝায়), 3. well (perform ক্রিয়াপদকে বিশেষায়িত করতে 'well' ব্যবহৃত হয়)।"
  },
  {
    id: "pq-2",
    title: "Daily English Conversation",
    category: "ইংরেজি ব্যাকরণ ও কথ্যরূপ",
    icon: "✍️",
    badge: "প্রশ্ন ২ • ২টি শূন্যস্থান",
    instruction: "প্যাসেজটি পড়ে নিচের অপশন থেকে উপযুক্ত শব্দ বসিয়ে বাক্য সম্পূর্ণ করুন:",
    passageParts: [
      { type: "text", content: "I am preparing for an international conference. I need to focus on my English " },
      { type: "blank", blankId: "b1", placeholder: "শূন্যস্থান ১" },
      { type: "text", content: " and practice regularly to speak " },
      { type: "blank", blankId: "b2", placeholder: "শূন্যস্থান ২" },
      { type: "text", content: " high confidence in public." }
    ],
    blanks: {
      b1: { correctAnswer: "spelling", label: "১ম শূন্যস্থান" },
      b2: { correctAnswer: "with", label: "২য় শূন্যস্থান" }
    },
    optionsPool: [
      { id: "opt_2_1", text: "spelling" },
      { id: "opt_2_2", text: "with" },
      { id: "opt_2_3", text: "spell" },
      { id: "opt_2_4", text: "to" },
      { id: "opt_2_5", text: "for" }
    ],
    explanation: "সঠিক উত্তর: 1. spelling (বিশেষ্য হিসেবে ব্যবহৃত), 2. with ('with confidence' অর্থ আত্মবিশ্বাসের সাথে)।"
  },
  {
    id: "pq-3",
    title: "বাংলাদেশের মুক্তিযুদ্ধ ও মহান বিজয়",
    category: "বাংলাদেশ ও সাধারণ জ্ঞান",
    icon: "🇧🇩",
    badge: "প্রশ্ন ৩ • ২টি শূন্যস্থান",
    instruction: "ঐতিহাসিক প্যাসেজটির শূন্যস্থান পূরণে সঠিক অপশন বেছে নিন:",
    passageParts: [
      { type: "text", content: "১৯৭১ সালের ৭ই মার্চ ঐতিহাসিক ভাষণের পর দীর্ঘ " },
      { type: "blank", blankId: "b1", placeholder: "শূন্যস্থান ১" },
      { type: "text", content: " মাস রক্তক্ষয়ী মুক্তিযুদ্ধ অনুষ্ঠিত হয়। অবশেষে ১৬ই ডিসেম্বর বীর বাঙালি তাদের চূড়ান্ত " },
      { type: "blank", blankId: "b2", placeholder: "শূন্যস্থান ২" },
      { type: "text", content: " অর্জন করে বিশ্ব মানচিত্রে স্থান করে নেয়।" }
    ],
    blanks: {
      b1: { correctAnswer: "৯", label: "১ম শূন্যস্থান" },
      b2: { correctAnswer: "বিজয়", label: "২য় শূন্যস্থান" }
    },
    optionsPool: [
      { id: "opt_3_1", text: "৯" },
      { id: "opt_3_2", text: "বিজয়" },
      { id: "opt_3_3", text: "১২" },
      { id: "opt_3_4", text: "স্বাধীনতা" },
      { id: "opt_3_5", text: "৬" }
    ],
    explanation: "সঠিক উত্তর: দীর্ঘ ৯ মাসের সশস্ত্র সংগ্রামের মাধ্যমে ১৯৭১ সালের ১৬ই ডিসেম্বর বাঙালি জাতি চূড়ান্ত বিজয় অর্জন করে।"
  },
  {
    id: "pq-4",
    title: "বিজ্ঞান ও কৃত্রিম বুদ্ধিমত্তা",
    category: "বিজ্ঞান ও প্রযুক্তি",
    icon: "🤖",
    badge: "প্রশ্ন ৪ • ৩টি শূন্যস্থান",
    instruction: "প্রযুক্তি বিষয়ক প্যাসেজটি ড্র্যাগ বা ট্যাপের মাধ্যমে সম্পূর্ণ করুন:",
    passageParts: [
      { type: "text", content: "আধুনিক ডিজিটাল বিশ্বে " },
      { type: "blank", blankId: "b1", placeholder: "শূন্যস্থান ১" },
      { type: "text", content: " ইন্টেলিজেন্স দৈনন্দিন কাজ সহজ করছে। বিশাল ডেটা বিশ্লেষণের জন্য " },
      { type: "blank", blankId: "b2", placeholder: "শূন্যস্থান ২" },
      { type: "text", content: " এবং ব্যবহারকারীর গোপনীয়তা রক্ষায় শক্তিশালী " },
      { type: "blank", blankId: "b3", placeholder: "শূন্যস্থান ৩" },
      { type: "text", content: " অত্যন্ত জরুরি।" }
    ],
    blanks: {
      b1: { correctAnswer: "আর্টিফিশিয়াল", label: "১ম শূন্যস্থান" },
      b2: { correctAnswer: "মেশিন লার্নিং", label: "২য় শূন্যস্থান" },
      b3: { correctAnswer: "সাইবার নিরাপত্তা", label: "৩য় শূন্যস্থান" }
    },
    optionsPool: [
      { id: "opt_4_1", text: "আর্টিফিশিয়াল" },
      { id: "opt_4_2", text: "মেশিন লার্নিং" },
      { id: "opt_4_3", text: "সাইবার নিরাপত্তা" },
      { id: "opt_4_4", text: "ভার্চুয়াল" },
      { id: "opt_4_5", text: "ক্লাউড" },
      { id: "opt_4_6", text: "হার্ডওয়্যার" }
    ],
    explanation: "সঠিক উত্তর: 1. আর্টিফিশিয়াল, 2. মেশিন লার্নিং, 3. সাইবার নিরাপত্তা।"
  }
];

export function toBengaliNumber(num) {
  if (num === null || num === undefined) return "০";
  const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return num.toString().replace(/[0-9]/g, (d) => bengaliDigits[parseInt(d)]);
}

export default function PassageFillBlankQuiz({ onComplete }) {
  const [questionIdx, setQuestionIdx] = useState(0);
  // userAnswers: { [blankId]: { optionId, text } }
  const [userAnswers, setUserAnswers] = useState({});
  // Selected option for mobile/touch click-to-place flow: { id, text }
  const [selectedOption, setSelectedOption] = useState(null);
  const [dragOverBlankId, setDragOverBlankId] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [scoreResult, setScoreResult] = useState(null);

  const currentQ = PASSAGE_QUESTIONS[questionIdx];
  const blankKeys = Object.keys(currentQ.blanks);
  const totalBlanks = blankKeys.length;

  // Track placed option IDs
  const placedOptionIds = new Set(
    Object.values(userAnswers)
      .filter(Boolean)
      .map((ans) => ans.optionId)
  );

  // Remaining options pool
  const availableOptions = currentQ.optionsPool.filter(
    (opt) => !placedOptionIds.has(opt.id)
  );

  const filledCount = Object.values(userAnswers).filter(Boolean).length;
  const isAllFilled = filledCount === totalBlanks;

  const handleSelectQuestion = (idx) => {
    setQuestionIdx(idx);
    setUserAnswers({});
    setSelectedOption(null);
    setDragOverBlankId(null);
    setIsSubmitted(false);
    setScoreResult(null);
  };

  // ── Drag & Drop Handlers ──
  const handleDragStart = (e, option, sourceBlankId = null) => {
    if (isSubmitted) return;
    const dragData = {
      optionId: option.id,
      text: option.text,
      sourceBlankId: sourceBlankId
    };
    e.dataTransfer.setData("application/json", JSON.stringify(dragData));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, blankId) => {
    if (isSubmitted) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverBlankId !== blankId) {
      setDragOverBlankId(blankId);
    }
  };

  const handleDragLeave = (e, blankId) => {
    if (dragOverBlankId === blankId) {
      setDragOverBlankId(null);
    }
  };

  const handleDropOnBlank = (e, targetBlankId) => {
    if (isSubmitted) return;
    e.preventDefault();
    setDragOverBlankId(null);

    try {
      const dataStr = e.dataTransfer.getData("application/json");
      if (!dataStr) return;
      const { optionId, text, sourceBlankId } = JSON.parse(dataStr);

      setUserAnswers((prev) => {
        const next = { ...prev };
        if (sourceBlankId && sourceBlankId !== targetBlankId) {
          delete next[sourceBlankId];
        }
        next[targetBlankId] = { optionId, text };
        return next;
      });

      setSelectedOption(null);
    } catch (err) {
      console.error("Drop parsing error:", err);
    }
  };

  const handleDropOnTray = (e) => {
    if (isSubmitted) return;
    e.preventDefault();
    try {
      const dataStr = e.dataTransfer.getData("application/json");
      if (!dataStr) return;
      const { sourceBlankId } = JSON.parse(dataStr);
      if (sourceBlankId) {
        handleRemoveAnswer(sourceBlankId);
      }
    } catch (err) {
      console.error("Tray drop error:", err);
    }
  };

  // ── Click / Tap to Place (Mobile Friendly) ──
  const handleOptionClick = (option) => {
    if (isSubmitted) return;

    if (selectedOption?.id === option.id) {
      setSelectedOption(null);
      return;
    }

    // Auto-place into first empty blank
    const firstEmptyBlank = blankKeys.find((bId) => !userAnswers[bId]);
    if (firstEmptyBlank) {
      setUserAnswers((prev) => ({
        ...prev,
        [firstEmptyBlank]: { optionId: option.id, text: option.text }
      }));
      setSelectedOption(null);
    } else {
      setSelectedOption(option);
    }
  };

  const handleBlankClick = (blankId) => {
    if (isSubmitted) return;

    if (selectedOption) {
      setUserAnswers((prev) => ({
        ...prev,
        [blankId]: { optionId: selectedOption.id, text: selectedOption.text }
      }));
      setSelectedOption(null);
      return;
    }

    if (userAnswers[blankId]) {
      handleRemoveAnswer(blankId);
    }
  };

  const handleRemoveAnswer = (blankId) => {
    if (isSubmitted) return;
    setUserAnswers((prev) => {
      const next = { ...prev };
      delete next[blankId];
      return next;
    });
  };

  const handleClearAll = () => {
    if (isSubmitted) return;
    setUserAnswers({});
    setSelectedOption(null);
  };

  // ── Submit & Validation ──
  const handleSubmit = () => {
    if (!isAllFilled || isSubmitted) return;

    let correctCount = 0;
    let wrongCount = 0;
    const blankValidation = {};

    blankKeys.forEach((blankId) => {
      const userText = userAnswers[blankId]?.text?.trim().toLowerCase();
      const correctText = currentQ.blanks[blankId].correctAnswer.trim().toLowerCase();
      const isCorrect = userText === correctText;

      if (isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }

      blankValidation[blankId] = {
        isCorrect,
        userText: userAnswers[blankId]?.text,
        correctAnswer: currentQ.blanks[blankId].correctAnswer
      };
    });

    const percentage = Math.round((correctCount / totalBlanks) * 100);
    const resultObj = {
      correctCount,
      wrongCount,
      totalBlanks,
      percentage,
      blankValidation,
      isPerfect: correctCount === totalBlanks
    };

    setScoreResult(resultObj);
    setIsSubmitted(true);

    if (percentage >= 50 && typeof window !== "undefined") {
      try {
        confetti({
          particleCount: percentage === 100 ? 100 : 50,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {
        console.error("Confetti trigger error:", e);
      }
    }

    if (onComplete) {
      onComplete(resultObj);
    }
  };

  const handleNextQuestion = () => {
    const nextIdx = (questionIdx + 1) % PASSAGE_QUESTIONS.length;
    handleSelectQuestion(nextIdx);
  };

  return (
    <div className="w-full flex flex-col gap-4 font-sans select-none">
      {/* Question Selector Tabs */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200/70 w-full sm:w-auto">
          {PASSAGE_QUESTIONS.map((q, idx) => {
            const isActive = questionIdx === idx;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => handleSelectQuestion(idx)}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-white text-purple-950 shadow-sm border border-purple-200/50"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                }`}
              >
                <span>{q.icon}</span>
                <span className="font-ador text-[11.5px]">প্রশ্ন {toBengaliNumber(idx + 1)}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline-flex text-[11px] font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-xl border border-purple-200 whitespace-nowrap">
          {currentQ.badge}
        </span>
      </div>

      {/* Main Passage Paper Card */}
      <div className="relative bg-white border border-slate-200/90 rounded-3xl p-4 sm:p-6 shadow-sm shadow-slate-100 flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-xl shadow-inner">
              {currentQ.icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 font-ador leading-snug">
                  {currentQ.title}
                </h3>
                <span className="text-[10px] font-extrabold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full sm:hidden">
                  {toBengaliNumber(questionIdx + 1)}/{toBengaliNumber(PASSAGE_QUESTIONS.length)}
                </span>
              </div>
              <p className="text-[11.5px] text-slate-500 font-medium font-ador">
                {currentQ.category}
              </p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="flex items-center gap-2 self-end sm:self-center">
            <div className="text-right">
              <span className="text-[11px] font-bold text-slate-500 font-ador">
                পূরণ: <strong className="text-purple-700">{toBengaliNumber(filledCount)}</strong> / {toBengaliNumber(totalBlanks)}
              </span>
              <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-0.5">
                <div
                  className={`h-full transition-all duration-300 ${
                    filledCount === totalBlanks ? "bg-emerald-500" : "bg-purple-600"
                  }`}
                  style={{ width: `${(filledCount / totalBlanks) * 100}%` }}
                />
              </div>
            </div>

            {!isSubmitted && filledCount > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[10.5px] text-slate-500 hover:text-rose-600 font-bold px-2 py-1 bg-slate-100 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="রিসেট করুন"
              >
                রিসেট
              </button>
            )}
          </div>
        </div>

        {/* Instructions banner */}
        <div className="bg-slate-50/90 border border-slate-200/60 rounded-2xl p-2.5 px-3.5 flex items-center justify-between text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <FaHandPointer className="text-purple-600 text-sm animate-bounce" />
            <span className="font-ador text-[12px]">{currentQ.instruction}</span>
          </div>
          <span className="text-[10.5px] text-slate-500 hidden sm:inline">
            💡 ড্র্যাগ করুন অথবা ট্যাপ করে বসান
          </span>
        </div>

        {/* ── COHESIVE PASSAGE TEXT WITH INLINE BLANKS ── */}
        <div className="p-4 sm:p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-[14px] sm:text-[15px] leading-loose sm:leading-[2.4] font-medium text-slate-800">
          {currentQ.passageParts.map((part, index) => {
            if (part.type === "text") {
              return <span key={index}>{part.content}</span>;
            }

            // Inline Blank Drop Slot
            const blankId = part.blankId;
            const placedAnswer = userAnswers[blankId];
            const isHovered = dragOverBlankId === blankId;
            const validation = scoreResult?.blankValidation?.[blankId];

            return (
              <span
                key={index}
                className="inline-flex flex-col align-middle mx-1 my-1"
              >
                <span
                  onDragOver={(e) => handleDragOver(e, blankId)}
                  onDragLeave={(e) => handleDragLeave(e, blankId)}
                  onDrop={(e) => handleDropOnBlank(e, blankId)}
                  onClick={() => handleBlankClick(blankId)}
                  className={`inline-flex items-center justify-center min-w-[95px] sm:min-w-[115px] h-[34px] sm:h-[36px] px-3 rounded-xl border-2 transition-all cursor-pointer ${
                    placedAnswer
                      ? isSubmitted
                        ? validation?.isCorrect
                          ? "bg-emerald-100 border-emerald-500 text-emerald-950 font-bold shadow-sm"
                          : "bg-rose-100 border-rose-500 text-rose-950 font-bold shadow-sm"
                        : "bg-purple-100 border-purple-400 text-purple-950 font-bold shadow-sm active:scale-95"
                      : isHovered
                      ? "border-dashed border-purple-600 bg-purple-100/70 scale-105"
                      : selectedOption
                      ? "border-dashed border-purple-400 bg-purple-50/80 animate-pulse text-purple-600 font-medium"
                      : "border-dashed border-slate-300 bg-white hover:border-purple-400 text-slate-400 hover:bg-purple-50/30"
                  }`}
                >
                  {placedAnswer ? (
                    <span
                      draggable={!isSubmitted}
                      onDragStart={(e) =>
                        handleDragStart(
                          e,
                          { id: placedAnswer.optionId, text: placedAnswer.text },
                          blankId
                        )
                      }
                      className="w-full flex items-center justify-between gap-1.5"
                    >
                      <span className="text-xs sm:text-[13px] font-extrabold truncate">
                        {placedAnswer.text}
                      </span>

                      {isSubmitted ? (
                        validation?.isCorrect ? (
                          <FaCheck className="text-emerald-700 text-xs shrink-0" />
                        ) : (
                          <FaXmark className="text-rose-700 text-xs shrink-0" />
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAnswer(blankId);
                          }}
                          className="w-4 h-4 rounded-full bg-purple-200/80 hover:bg-rose-500 hover:text-white text-purple-800 text-[10px] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          title="সরান"
                        >
                          ✕
                        </button>
                      )}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium tracking-normal text-slate-400">
                      {isHovered ? "ছেড়ে দিন ⬇️" : selectedOption ? "ট্যাপ করুন 👆" : part.placeholder}
                    </span>
                  )}
                </span>

                {/* Wrong answer correction tag */}
                {isSubmitted && !validation?.isCorrect && (
                  <span className="text-[10.5px] font-bold text-rose-700 bg-rose-100/90 border border-rose-300 rounded px-1.5 py-0.5 mt-0.5 inline-flex items-center gap-1">
                    <FaCircleXmark className="text-[9px]" />
                    <span>সঠিক: {validation?.correctAnswer}</span>
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {/* ── DRAGGABLE / CLICKABLE OPTIONS TRAY (BELOW PASSAGE) ── */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDrop={handleDropOnTray}
          className="bg-gradient-to-br from-slate-50 to-purple-50/40 border-2 border-slate-200/80 rounded-2xl p-3.5 flex flex-col gap-2.5 shadow-inner"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 font-ador flex items-center gap-1.5">
              <FaGripVertical className="text-purple-600" />
              অপশনসমূহ (টেনে শূন্যস্থানে আনুন অথবা ট্যাপ করুন):
            </span>
            <span className="text-[10.5px] text-purple-700 font-bold">
              বাকি: {toBengaliNumber(availableOptions.length)}টি
            </span>
          </div>

          {availableOptions.length === 0 && !isSubmitted ? (
            <div className="py-2.5 text-center text-xs text-emerald-700 font-bold bg-emerald-50/80 rounded-xl border border-emerald-200">
              🎉 সবগুলো শূন্যস্থান পূরণ করা হয়েছে! নিচের &apos;উত্তর জমা দিন&apos; বাটনে চাপুন।
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 items-center min-h-[42px]">
              {availableOptions.map((opt) => {
                const isCurrentSelected = selectedOption?.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    draggable={!isSubmitted}
                    onDragStart={(e) => handleDragStart(e, opt)}
                    onClick={() => handleOptionClick(opt)}
                    disabled={isSubmitted}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-black border transition-all duration-150 flex items-center gap-1.5 shadow-sm cursor-grab active:cursor-grabbing active:scale-95 ${
                      isCurrentSelected
                        ? "bg-purple-700 text-white border-purple-800 ring-2 ring-purple-300 shadow-md scale-105"
                        : "bg-white text-slate-800 border-slate-200 hover:border-purple-400 hover:bg-purple-50/60 hover:text-purple-950"
                    }`}
                  >
                    <FaGripVertical className="text-[10px] text-slate-400" />
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── SUBMIT / ACTION BUTTON ── */}
        {!isSubmitted ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <p className="text-[11.5px] text-slate-500 font-ador">
              {isAllFilled
                ? "সবগুলো শূন্যস্থান পূরণ হয়েছে। সঠিকতা যাচাই করতে সাবমিট বাটনে চাপুন।"
                : `বাকি আছে আরো ${toBengaliNumber(totalBlanks - filledCount)}টি শূন্যস্থান।`}
            </p>

            <button
              type="button"
              disabled={!isAllFilled}
              onClick={handleSubmit}
              className={`w-full sm:w-auto px-6 py-2.5 rounded-2xl font-extrabold text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer ${
                isAllFilled
                  ? "bg-purple-600 hover:bg-purple-700 text-white shadow-purple-200 active:scale-95"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
              }`}
            >
              <FaBolt className="text-xs" />
              <span>উত্তর জমা দিন (Submit)</span>
            </button>
          </div>
        ) : (
          /* ── RESULTS & SCORE SUMMARY CARD ── */
          <div className="mt-2 p-4 bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 border-2 border-purple-200 rounded-2xl flex flex-col gap-3.5 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-400 text-purple-950 flex items-center justify-center text-lg shadow-md">
                  <FaTrophy />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-purple-950 font-ador">
                    {scoreResult.isPerfect
                      ? "অভিনন্দন! সবগুলো শূন্যস্থান সঠিক হয়েছে! 🎉"
                      : scoreResult.correctCount > 0
                      ? "প্যাসেজ মূল্যায়ন সম্পন্ন হয়েছে! 👍"
                      : "পুনরায় চেষ্টা করে সঠিক উত্তর মিলিয়ে নিন! 💪"}
                  </h4>
                  <p className="text-xs font-bold text-purple-800">
                    স্কোর: {toBengaliNumber(scoreResult.correctCount)} / {toBengaliNumber(scoreResult.totalBlanks)} ({toBengaliNumber(scoreResult.percentage)}% নির্ভুলতা)
                  </p>
                </div>
              </div>

              {/* Score Badges */}
              <div className="flex items-center gap-2 self-start sm:self-center">
                <span className="text-xs font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-xl border border-emerald-300 flex items-center gap-1">
                  <FaCircleCheck className="text-xs" />
                  {toBengaliNumber(scoreResult.correctCount)}টি সঠিক
                </span>
                <span className="text-xs font-extrabold text-rose-800 bg-rose-100 px-3 py-1 rounded-xl border border-rose-300 flex items-center gap-1">
                  <FaCircleXmark className="text-xs" />
                  {toBengaliNumber(scoreResult.wrongCount)}টি ভুল
                </span>
              </div>
            </div>

            {/* Explanation */}
            {currentQ.explanation && (
              <div className="p-3 bg-white/90 border border-purple-200 rounded-xl text-xs text-slate-700 flex items-start gap-2">
                <FaLightbulb className="text-amber-500 text-sm mt-0.5 shrink-0" />
                <div className="flex-1">
                  <strong className="text-purple-950 font-ador">ব্যাখ্যা: </strong>
                  <span className="leading-relaxed">{currentQ.explanation}</span>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-purple-200/60">
              <button
                type="button"
                onClick={() => handleSelectQuestion(questionIdx)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-purple-950 font-bold text-xs rounded-xl border border-purple-200 shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FaRotateRight className="text-xs" />
                <span>আবার চেষ্টা করুন</span>
              </button>

              <button
                type="button"
                onClick={handleNextQuestion}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl shadow-md flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <span>পরবর্তী প্রশ্ন</span>
                <FaArrowRight className="text-xs" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
