"use client";
import React, { useState, useEffect, useRef } from "react";
import {
  FaImage,
  FaVolumeHigh,
  FaVideo,
  FaKeyboard,
  FaPlay,
  FaPause,
  FaRotateRight,
  FaCheck,
  FaXmark,
  FaBolt,
  FaClock,
  FaArrowRight,
  FaFileLines
} from "react-icons/fa6";
import { IoSparkles, IoLayersOutline } from "react-icons/io5";
import PassageFillBlankQuiz, { toBengaliNumber } from "./PassageFillBlankQuiz";

const SAMPLE_MULTIMODAL_QUESTIONS = [
  {
    id: 8421,
    format_type: "image_mcq",
    format_label: "ভিজ্যুয়াল আইডেন্টিফিকেশন",
    icon: "🖼️",
    question: "নিচের ছবিতে প্রদর্শিত প্রাচীন ঐতিহাসিক প্রত্নতাত্ত্বিক নিদর্শনটির নাম কী?",
    media_url: "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=600&q=80",
    media_caption: "ঐতিহাসিক নিদর্শন (নওগাঁ, বাংলাদেশ)",
    options: [
      { id: "A", text: "পাহাড়পুর সোমপুর মহাবিহার" },
      { id: "B", text: "মহাস্থানগড় দুর্গ" },
      { id: "C", text: "শালবন বৌদ্ধ বিহার" },
      { id: "D", text: "কান্তজিউ মন্দির" }
    ],
    correctAnswer: "A",
    explanation: "সোমপুর মহাবিহার হলো নওগাঁর পাহাড়পুরে অবস্থিত ৮ম শতকের একটি প্রাচীন বৌদ্ধ বিহার ও ইউনেস্কো বিশ্ব ঐতিহ্য।"
  },
  {
    id: 8422,
    format_type: "audio_clip",
    format_label: "অডিও ক্লিপ চ্যালেঞ্জ",
    icon: "🎵",
    question: "অডিওটি শুনুন: এটি বাংলাদেশের কোন জাতীয় প্রতীকের পাখির সুমধুর ডাক?",
    audio_duration: "৩ সেকেন্ড",
    options: [
      { id: "A", text: "ময়না" },
      { id: "B", text: "দোয়েল (ম্যাগপাই রবিন)" },
      { id: "C", text: "শ্যামা" },
      { id: "D", text: "বুলবুলি" }
    ],
    correctAnswer: "B",
    explanation: "দোয়েল পাখি বাংলাদেশের জাতীয় পাখি, যার চমৎকার শিস বাজানোর ডাক অনন্য।"
  },
  {
    id: 8423,
    format_type: "video_clip",
    format_label: "ভিডিও ক্লিপ মোমেন্ট",
    icon: "🎬",
    question: "ভিডিও মুহূর্তটি দেখে বলুন: ২০২২ সাফ মহিলা চ্যাম্পিয়নশিপের সেরা গোলদাতা কে ছিলেন?",
    video_poster: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=600&q=80",
    options: [
      { id: "A", text: "সাবিনা খাতুন" },
      { id: "B", text: "কৃষ্ণা রানী সরকার" },
      { id: "C", text: "সানজিদা আক্তার" },
      { id: "D", text: "মারিয়া মান্দা" }
    ],
    correctAnswer: "A",
    explanation: "অধিনায়ক সাবিনা খাতুন ২০২২ সাফ চ্যাম্পিয়নশিপে সর্বোচ্চ ৮টি গোল করে টুর্নামেন্টের সেরা খেলোয়াড় হন।"
  },
  {
    id: 8424,
    format_type: "fill_blank",
    format_label: "প্যাসেজ ড্র্যাগ অ্যান্ড ড্রপ শূন্যস্থান পূরণ",
    icon: "📝",
    question: "প্যাসেজ ড্র্যাগ অ্যান্ড ড্রপ কুইজ ইঞ্জিন",
    explanation: "সঠিক শব্দ বা অপশন ড্র্যাগ করে উপযুক্ত শূন্যস্থানে বসিয়ে সম্পূর্ণ প্যাসেজ পূরণ করুন।"
  }
];

export default function MultiModalQuiz() {
  const [currentIdx, setCurrentIdx] = useState(3); // Default to fill_blank to showcase the requested feature directly
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [score, setScore] = useState(0);

  const currentQ = SAMPLE_MULTIMODAL_QUESTIONS[currentIdx];

  const handleOptionClick = (optionId) => {
    if (isAnswered) return;
    setSelectedOption(optionId);
    setIsAnswered(true);
    if (optionId === currentQ.correctAnswer) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOption(null);
    setIsAnswered(false);
    setIsPlayingAudio(false);
    setCurrentIdx((prev) => (prev + 1) % SAMPLE_MULTIMODAL_QUESTIONS.length);
  };

  return (
    <div className="px-4 py-2 font-sans">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-4 sm:p-5 shadow-sm shadow-slate-100 flex flex-col gap-4">
        {/* Header with Multi-Modal Format Indicator */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center text-lg">
              <IoLayersOutline />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 font-ador leading-tight">
                মাল্টি-মোডাল কুইজ ও শূন্যস্থান ড্র্যাগ-ড্রপ
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                ইন্টারেক্টিভ প্যাসেজ, ইমেজ, অডিও এবং ভিডিও ফরম্যাট
              </p>
            </div>
          </div>

          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
            <FaBolt className="text-[10px]" /> লাইভ ড্র্যাগ অ্যান্ড ড্রপ
          </span>
        </div>

        {/* Format Selector Pills */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200/60 text-center">
          {SAMPLE_MULTIMODAL_QUESTIONS.map((q, idx) => (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setCurrentIdx(idx);
                setSelectedOption(null);
                setIsAnswered(false);
              }}
              className={`py-1.5 px-1 rounded-xl text-xs font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer ${
                currentIdx === idx
                  ? "bg-white text-purple-900 shadow-sm border border-purple-200/60"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <span>{q.icon}</span>
              <span className="text-[10.5px] truncate">{q.format_type.replace("_", " ")}</span>
            </button>
          ))}
        </div>

        {/* ── PASSAGE FILL BLANK VIEW (Format 4) ── */}
        {currentQ.format_type === "fill_blank" ? (
          <PassageFillBlankQuiz />
        ) : (
          /* ── STANDARD MULTI-MODAL FORMATS (Image, Audio, Video) ── */
          <>
            {/* Question Header & Counter */}
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 px-1 border-b border-slate-100 pb-2">
              <span className="text-purple-700 font-ador">
                প্রশ্ন {toBengaliNumber(currentIdx + 1)} / {toBengaliNumber(SAMPLE_MULTIMODAL_QUESTIONS.length)}
              </span>
              <span className="text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                {currentQ.format_label}
              </span>
            </div>

            {/* Question Prompt */}
            <h4 className="text-sm font-extrabold text-slate-900 font-ador leading-relaxed">
              {currentQ.question}
            </h4>

            {/* Media Container */}
            <div className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl p-3 flex flex-col items-center justify-center overflow-hidden">
              {/* Format 1: Image MCQ */}
              {currentQ.format_type === "image_mcq" && (
                <div className="relative w-full max-w-sm rounded-xl overflow-hidden shadow-sm flex flex-col gap-1.5">
                  <img
                    src={currentQ.media_url}
                    alt="Archaeological landmark"
                    className="w-full h-44 object-cover rounded-xl"
                  />
                  <span className="text-[10.5px] text-slate-500 text-center italic">
                    {currentQ.media_caption}
                  </span>
                </div>
              )}

              {/* Format 2: Audio Snippet */}
              {currentQ.format_type === "audio_clip" && (
                <div className="w-full max-w-sm p-4 bg-gradient-to-br from-indigo-950 to-purple-900 text-white rounded-2xl flex flex-col items-center gap-3 shadow-md">
                  <div className="flex items-center gap-3 w-full justify-between">
                    <button
                      type="button"
                      onClick={() => setIsPlayingAudio(!isPlayingAudio)}
                      className="w-12 h-12 rounded-full bg-amber-400 text-purple-950 flex items-center justify-center text-lg shadow-lg active:scale-95 transition-all cursor-pointer"
                    >
                      {isPlayingAudio ? <FaPause /> : <FaPlay className="ml-0.5" />}
                    </button>

                    {/* Simulated Audio Waveform */}
                    <div className="flex-1 flex items-center justify-center gap-1 h-10 px-3 bg-white/10 rounded-xl">
                      {[40, 75, 100, 60, 85, 30, 90, 65, 45, 80, 50, 95, 70, 35].map((h, i) => (
                        <div
                          key={i}
                          className={`w-1 rounded-full transition-all duration-300 ${
                            isPlayingAudio ? "bg-amber-300 animate-pulse" : "bg-purple-300/40"
                          }`}
                          style={{ height: `${isPlayingAudio ? h : 25}%` }}
                        />
                      ))}
                    </div>
                  </div>

                  <span className="text-[11px] text-purple-200">
                    {isPlayingAudio ? "অডিও প্লে হচ্ছে (৩ সেকেন্ড)..." : "ডাক শুনতে প্লে বাটনে চাপুন"}
                  </span>
                </div>
              )}

              {/* Format 3: Video Clip */}
              {currentQ.format_type === "video_clip" && (
                <div className="relative w-full max-w-sm rounded-xl overflow-hidden shadow-sm flex flex-col gap-1.5">
                  <div className="relative w-full h-44 bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
                    <img
                      src={currentQ.video_poster}
                      alt="Sports highlight"
                      className="w-full h-full object-cover opacity-85"
                    />
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-white/90 text-purple-900 flex items-center justify-center text-lg shadow-lg">
                        <FaPlay className="ml-1" />
                      </div>
                    </div>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold">
                      ০:০৪
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Options List */}
            {currentQ.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentQ.options.map((opt) => {
                  const isSelected = selectedOption === opt.id;
                  const isCorrect = opt.id === currentQ.correctAnswer;
                  let btnStyle = "bg-white border-slate-200 text-slate-700 hover:bg-slate-50";

                  if (isAnswered) {
                    if (isCorrect) {
                      btnStyle = "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold";
                    } else if (isSelected) {
                      btnStyle = "bg-rose-50 border-rose-400 text-rose-950 font-bold";
                    } else {
                      btnStyle = "bg-slate-50 border-slate-200 text-slate-400 opacity-60";
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleOptionClick(opt.id)}
                      disabled={isAnswered}
                      className={`p-3 rounded-2xl border text-left text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${btnStyle}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold">
                          {opt.id}
                        </span>
                        <span>{opt.text}</span>
                      </div>

                      {isAnswered && isCorrect && <FaCheck className="text-emerald-600 text-sm" />}
                      {isAnswered && isSelected && !isCorrect && <FaXmark className="text-rose-600 text-sm" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Feedback Banner & Next Button */}
            {isAnswered && (
              <div className="p-3 bg-purple-50/80 border border-purple-200 rounded-2xl flex flex-col gap-2 animate-in fade-in duration-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-purple-950">
                    {selectedOption === currentQ.correctAnswer ? "🎉 সঠিক উত্তর! (+১ XP)" : "❌ ভুল উত্তর"}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="px-3 py-1 bg-purple-600 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1 hover:bg-purple-700 transition-colors"
                  >
                    <span>পরবর্তী প্রশ্ন</span>
                    <FaArrowRight className="text-[10px]" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {currentQ.explanation}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
