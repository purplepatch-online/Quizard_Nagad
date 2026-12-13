"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Share2, Copy, Check, X, Smartphone } from "lucide-react";
import { FaWhatsapp, FaFacebookF, FaTelegram, FaXTwitter, FaLinkedinIn } from "react-icons/fa6";

export default function ContentShareButton({
  title = "Quizard",
  categoryTitle = "জ্ঞানকোষ",
  image = "",
  url = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hasNativeShare, setHasNativeShare] = useState(false);
  const [shareUrl, setShareUrl] = useState(url);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
      if (!url) {
        setShareUrl(window.location.href);
      }
    }
  }, [url]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const effectiveUrl = shareUrl || (typeof window !== "undefined" ? window.location.href : "https://quizard.live");
  const encodedUrl = encodeURIComponent(effectiveUrl);
  const encodedTitle = encodeURIComponent(title);

  const handleCopy = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(effectiveUrl);
      } else {
        const input = document.createElement("input");
        input.value = effectiveUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignore
    }
  };

  const handleNativeShare = async () => {
    if (!hasNativeShare) return;
    try {
      await navigator.share({
        title,
        text: title,
        url: effectiveUrl,
      });
      setIsOpen(false);
    } catch (err) {
      if (err.name !== "AbortError") {
        handleCopy();
      }
    }
  };

  const platforms = [
    {
      name: "হোয়াটসঅ্যাপ",
      icon: FaWhatsapp,
      color: "bg-[#25D366] text-white hover:bg-[#20ba59] shadow-[0_6px_16px_rgba(37,211,102,0.35)]",
      href: `https://api.whatsapp.com/send?text=${encodedTitle}%0A%0A${encodedUrl}`,
    },
    {
      name: "ফেসবুক",
      icon: FaFacebookF,
      color: "bg-[#1877F2] text-white hover:bg-[#166fe5] shadow-[0_6px_16px_rgba(24,119,242,0.35)]",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      name: "টেলিগ্রাম",
      icon: FaTelegram,
      color: "bg-[#229ED9] text-white hover:bg-[#1f8ec4] shadow-[0_6px_16px_rgba(34,158,217,0.35)]",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
    },
    {
      name: "এক্স (টুইটার)",
      icon: FaXTwitter,
      color: "bg-slate-900 text-white hover:bg-black shadow-[0_6px_16px_rgba(15,23,42,0.35)]",
      href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    },
    {
      name: "লিঙ্কডইন",
      icon: FaLinkedinIn,
      color: "bg-[#0A66C2] text-white hover:bg-[#095196] shadow-[0_6px_16px_rgba(10,102,194,0.35)]",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
  ];

  return (
    <>
      {/* Primary Clay Action Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="clay-btn clay-btn-emerald inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-extrabold text-white shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 cursor-pointer transition-transform active:translate-y-0.5"
        aria-label="লেখাটি বিভিন্ন মাধ্যমে শেয়ার করুন"
      >
        <Share2 size={16} aria-hidden="true" />
        <span>শেয়ার করুন</span>
      </button>

      {/* Modal Dialog / Bottom Sheet */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-dialog-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setIsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-[32px] sm:rounded-[28px] bg-white p-5 sm:p-6 shadow-[0_25px_50px_-12px_rgba(15,23,42,0.4)] border-2 border-white text-slate-900 overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              aria-label="বন্ধ করুন"
            >
              <X size={18} />
            </button>

            {/* Header */}
            <div className="flex items-center gap-2.5 pr-8">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 shadow-xs">
                <Share2 size={20} />
              </div>
              <div>
                <h3 id="share-dialog-title" className="text-lg font-black text-slate-900 leading-snug">
                  লেখাটি শেয়ার করুন
                </h3>
                <p className="text-xs font-medium text-slate-500">
                  বন্ধুদের সাথে তথ্য ও জ্ঞান ছড়িয়ে দিন
                </p>
              </div>
            </div>

            {/* Article Preview Card */}
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-violet-50/70 border border-violet-100/80 p-3">
              {image ? (
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-violet-200/60 bg-violet-100">
                  <Image
                    src={image}
                    alt={title}
                    fill
                    sizes="56px"
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-violet-200/80 text-violet-700 font-bold text-xs">
                  Quizard
                </div>
              )}
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-full bg-violet-200/70 px-2 py-0.5 text-[10px] font-extrabold text-violet-800">
                  {categoryTitle}
                </span>
                <p className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                  {title}
                </p>
              </div>
            </div>

            {/* Social Share Grid */}
            <div className="mt-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
                সোশ্যাল প্ল্যাটফর্ম
              </p>
              <div className="grid grid-cols-5 gap-2">
                {platforms.map((platform) => {
                  const Icon = platform.icon;
                  return (
                    <a
                      key={platform.name}
                      href={platform.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex flex-col items-center gap-1.5 focus-visible:outline-none"
                    >
                      <span
                        className={`grid h-12 w-12 place-items-center rounded-2xl ${platform.color} transition-transform group-hover:scale-105 active:scale-95`}
                      >
                        <Icon size={20} />
                      </span>
                      <span className="text-[10px] font-bold text-slate-600 group-hover:text-slate-950 transition-colors text-center line-clamp-1">
                        {platform.name}
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Native Device Share (Mobile Web Share API) */}
            {hasNativeShare && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="clay-btn clay-btn-white w-full flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-violet-900 border border-violet-100 shadow-xs active:translate-y-0.5"
                >
                  <Smartphone size={15} />
                  <span>ডিভাইসের অন্যান্য অ্যাপে শেয়ার করুন</span>
                </button>
              </div>
            )}

            {/* Copy Link Section */}
            <div className="mt-4 pt-3 border-t border-slate-100">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                সরাসরি লিংক
              </p>
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500">
                <input
                  type="text"
                  readOnly
                  value={effectiveUrl}
                  className="min-w-0 flex-1 bg-transparent px-2.5 text-xs text-slate-700 outline-none select-all"
                  aria-label="শেয়ারের লিংক"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white transition-all shadow-xs ${
                    copied
                      ? "bg-emerald-600 shadow-[0_4px_12px_rgba(5,150,105,0.4)]"
                      : "bg-violet-700 hover:bg-violet-800 shadow-[0_4px_12px_rgba(109,40,217,0.35)]"
                  }`}
                >
                  {copied ? (
                    <>
                      <Check size={13} />
                      <span>কপি হয়েছে!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>কপি করুন</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
