"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, Eye, EyeOff, Lightbulb, LoaderCircle, X } from "lucide-react";
import MarkdownInstructions from "../Common/MarkdownInstructions";
import clientFetch from "@/lib/clientFetch";
import Link from "next/link";
import { getContentCategoryTheme, getContentCategoryTitle, resolveContentCategorySlug } from "@/lib/contentCategoryStyles";
import ContentCategoryArtwork from "./ContentCategoryArtwork";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://cms.quizard.live";
const FEED_CACHE_KEY = "quizard:content-feed:v3";
const FEED_SCROLL_KEY = "quizard:content-feed-scroll:v3";
const FEED_CACHE_MAX_AGE_MS = 30 * 60 * 1000;
let memoryFeedCache = null;
let memoryFeedScrollTop = 0;

function readFeedCache() {
  const now = Date.now();
  const candidates = [memoryFeedCache];
  try {
    const stored = sessionStorage.getItem(FEED_CACHE_KEY);
    if (stored) candidates.push(JSON.parse(stored));
  } catch {}

  const valid = candidates.filter((cache) =>
    Array.isArray(cache?.items) &&
    typeof cache.savedAt === "number" &&
    now - cache.savedAt < FEED_CACHE_MAX_AGE_MS
  );
  const cache = valid.sort((a, b) => b.savedAt - a.savedAt)[0] || null;
  if (!cache) {
    memoryFeedCache = null;
    memoryFeedScrollTop = 0;
    try {
      sessionStorage.removeItem(FEED_CACHE_KEY);
      sessionStorage.removeItem(FEED_SCROLL_KEY);
    } catch {}
    return null;
  }
  const normalized = { ...cache, items: cache.items.map(normalizeFeedItem) };
  memoryFeedCache = normalized;
  return normalized;
}

function normalizeFeedItem(item) {
  const categorySlug = resolveContentCategorySlug(item);
  return {
    ...item,
    categorySlug,
    categoryTitle: item.categoryTitle || item.category_title || getContentCategoryTitle(categorySlug),
  };
}

function writeFeedCache(cache) {
  memoryFeedCache = { ...cache, savedAt: Date.now() };
  try {
    sessionStorage.setItem(FEED_CACHE_KEY, JSON.stringify(memoryFeedCache));
  } catch {
    // Keep the in-memory cache available if session storage is full.
  }
}

function readFeedScrollTop() {
  try {
    memoryFeedScrollTop = Number(sessionStorage.getItem(FEED_SCROLL_KEY)) || memoryFeedScrollTop;
  } catch {}
  return memoryFeedScrollTop;
}

function writeFeedScrollTop(scrollTop) {
  memoryFeedScrollTop = scrollTop;
  try {
    sessionStorage.setItem(FEED_SCROLL_KEY, String(scrollTop));
  } catch {}
}

function formatContentDate(value) {
  if (!value) return "";
  const raw = String(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const date = new Date(hasTimezone ? raw : `${raw}+06:00`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium" }).format(date);
}

export function ContentQuiz({ itemId, quiz, index, categorySlug }) {
  const [selected, setSelected] = useState("");
  const [answer, setAnswer] = useState(null);
  const [checking, setChecking] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [error, setError] = useState("");
  const categoryTheme = getContentCategoryTheme(categorySlug);

  const fetchAnswer = async () => {
    const response = await clientFetch.get(`${BASE_URL}/api/v1/content/${itemId}/quizzes/${quiz.id}/answer`);
    return response.data;
  };

  const chooseOption = async (option) => {
    if (answer || checking) return;
    setSelected(option);
    setError("");
    setChecking(true);
    try {
      const result = await fetchAnswer();
      setAnswer(result);
    } catch {
      setError("উত্তর যাচাই করা যায়নি। আবার চেষ্টা করুন।");
      setSelected("");
    } finally {
      setChecking(false);
    }
  };

  const revealAnswer = async () => {
    setError("");
    if (answer) {
      setShowExplanation((value) => !value);
      return;
    }
    setRevealing(true);
    try {
      setAnswer(await fetchAnswer());
      setShowExplanation(true);
    } catch {
      setError("উত্তরটি এখন আনা যাচ্ছে না। আবার চেষ্টা করুন।");
    } finally {
      setRevealing(false);
    }
  };

  const optionKeys = ["A", "B", "C", "D"].filter((key) => quiz.options?.[key]);
  const isCorrect = answer && selected ? selected === answer.correctAnswer : null;

  return (
    <section style={{ background: categoryTheme.background }} className="relative isolate overflow-hidden rounded-[26px] border border-white/25 p-4 text-white shadow-[0_16px_32px_-18px_rgba(30,20,60,0.65),inset_0_2px_4px_rgba(255,255,255,0.2)] sm:p-5" aria-labelledby={`content-quiz-${quiz.id}`}>
      <ContentCategoryArtwork categorySlug={categorySlug} accent={categoryTheme.accent} className="pointer-events-none absolute right-2 top-12 z-0 h-24 w-24 opacity-[0.16] sm:right-4 sm:top-10 sm:h-32 sm:w-32" />
      <div className="relative z-10">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span style={{ backgroundColor: 'rgba(255,255,255,.2)', border: '1px solid rgba(255,255,255,.26)' }} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white"><Lightbulb size={13} /> প্রশ্ন {index + 1}</span>
        <span className="text-[11px] font-bold text-white/70">কুইজ</span>
      </div>
      <h3 id={`content-quiz-${quiz.id}`} className="font-ador text-[17px] font-bold leading-8 text-white sm:text-lg">{quiz.question}</h3>
      <div className="mt-3 grid grid-cols-1 gap-2">
        {optionKeys.map((key) => {
          const correct = answer?.correctAnswer === key;
          const wrongSelection = selected === key && answer && !correct;
          const stateClass = correct
            ? "border-emerald-300 bg-emerald-50 text-emerald-900 shadow-[0_5px_14px_-10px_rgba(5,150,105,0.8)]"
            : wrongSelection
              ? "border-rose-300 bg-rose-50 text-rose-900 shadow-[0_5px_14px_-10px_rgba(225,29,72,0.7)]"
              : selected === key
                ? "border-violet-300 bg-violet-50 text-violet-950"
              : "border-white/30 bg-white/15 text-white hover:bg-white/25";
          return <button key={key} type="button" onClick={() => chooseOption(key)} disabled={Boolean(answer) || checking} aria-pressed={selected === key} className={`group flex min-h-12 items-center gap-2 rounded-2xl border px-2.5 py-2 text-left text-xs leading-5 transition-all duration-200 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-default ${stateClass}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black transition ${correct ? "bg-emerald-600 text-white" : wrongSelection ? "bg-rose-500 text-white" : "bg-white/20 text-white group-hover:bg-white/35"}`}>{correct ? <Check size={13} strokeWidth={3} /> : wrongSelection ? <X size={13} strokeWidth={3} /> : key}</span>
            <span className="min-w-0">{quiz.options[key]}</span>
          </button>;
        })}
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-white/20 pt-3">
        {checking && <p className="text-xs font-semibold text-white/90" role="status">উত্তর যাচাই হচ্ছে…</p>}
        {answer && selected && <p className={`flex items-center gap-2 text-sm font-extrabold ${isCorrect ? "text-emerald-700" : "text-rose-700"}`} role="status">
          {isCorrect ? <Check size={17} /> : <X size={17} />}{isCorrect ? "দারুণ! উত্তরটি সঠিক।" : "এবার সঠিক হয়নি—ব্যাখ্যাটি দেখে নিন।"}
        </p>}
        {answer && !selected && !showExplanation && <p className="text-xs font-semibold text-white/80">সঠিক উত্তরটি প্রকাশ করা হয়েছে।</p>}
        {error && <p className="text-xs font-semibold text-rose-100" role="alert">{error}</p>}
        <div className="flex justify-end">
          <button type="button" onClick={revealAnswer} disabled={revealing} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 text-xs font-extrabold text-white transition hover:bg-white/25 disabled:opacity-60">
            {showExplanation ? <EyeOff size={14} /> : <Eye size={14} />}
            {revealing ? "উত্তর খোঁজা হচ্ছে…" : showExplanation ? "ব্যাখ্যা লুকান" : "উত্তর দেখুন"}
          </button>
        </div>
        {showExplanation && answer && <div className="rounded-2xl border border-white/20 bg-white/95 p-4 text-slate-800" aria-live="polite">
          <p className="mb-2 flex items-center gap-2 text-sm font-black text-emerald-900"><Check size={16} /> সঠিক উত্তর: {answer.correctAnswer} · {quiz.options?.[answer.correctAnswer]}</p>
          {answer.explanation && <div className="border-t border-emerald-200/80 pt-2"><MarkdownInstructions content={answer.explanation} /></div>}
        </div>}
      </div>
      </div>
    </section>
  );
}

const ContentCard = React.memo(function ContentCard({ item }) {
  const [featuredQuizId, setFeaturedQuizId] = useState(null);
  const quizzes = item.quizzes || [];
  const featuredQuiz = quizzes.find((quiz) => quiz.id === featuredQuizId) || null;
  const categorySlug = resolveContentCategorySlug(item);
  const categoryTheme = getContentCategoryTheme(categorySlug);
  const categoryTitle = getContentCategoryTitle(item);
  const publishDate = formatContentDate(item.publishedAt || item.published_at);
  const featuredOptions = ["A", "B", "C", "D"].filter((key) => featuredQuiz?.options?.[key]);

  useEffect(() => {
    if (!quizzes.length) return;
    const randomQuiz = quizzes[Math.floor(Math.random() * quizzes.length)];
    setFeaturedQuizId(randomQuiz.id);
  // Pick once when this content card mounts; pagination keeps existing cards mounted.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  const contentHref = `/content/${encodeURIComponent(item.slug || item.id)}`;
  const cardId = `content-card-${item.slug || item.id}`;


  return (
    <article id={cardId} style={{ background: "#fff", borderColor: "#e5e7eb" }} className="content-feed-card clay-card-white scroll-mt-6 overflow-hidden rounded-[30px] border p-3 sm:p-4">
      {featuredQuiz && <Link href={contentHref} aria-label={`${item.title} পড়ুন`} style={{ background: categoryTheme.background, borderColor: 'rgba(255,255,255,.28)' }} className="group relative mb-4 block overflow-hidden rounded-[26px] border p-5 text-white shadow-[0_18px_32px_-17px_rgba(30,20,60,0.72),inset_0_2px_5px_rgba(255,255,255,0.22)] sm:p-6">
        <ContentCategoryArtwork categorySlug={categorySlug} accent={categoryTheme.accent} className="pointer-events-none absolute right-2 top-12 z-0 h-24 w-24 opacity-[0.16] sm:right-4 sm:top-10 sm:h-32 sm:w-32" />
        <div className="relative z-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span style={{ backgroundColor: 'rgba(255,255,255,.14)', borderColor: 'rgba(255,255,255,.28)' }} className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-extrabold text-white"><CalendarDays size={13} /> {publishDate || "নতুন লেখা"}</span>
            <span style={{ backgroundColor: 'rgba(255,255,255,.2)', border: '1px solid rgba(255,255,255,.26)' }} className="truncate rounded-full px-3 py-1.5 text-[11px] font-bold text-white">{categoryTitle}</span>
          </div>
          <p className="font-ador text-[16px] font-bold leading-8 sm:text-lg">{featuredQuiz.question}</p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            {featuredOptions.map((key) => <div key={key} style={{ borderColor: 'rgba(255,255,255,.3)', backgroundColor: 'rgba(255,255,255,.14)' }} className="flex min-h-11 items-center gap-2 rounded-2xl border px-2.5 py-2 text-xs font-semibold leading-5 text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.12)]">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20 text-[10px] font-black">{key}</span><span className="min-w-0">{featuredQuiz.options[key]}</span>
            </div>)}
          </div>
        </div>
      </Link>}

      <Link href={contentHref} className="group block rounded-[24px] px-1 text-lg font-black leading-8 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 hover:text-violet-800">{item.title}<span className="sr-only"> — পুরো লেখা ও কুইজ দেখুন</span></Link>
    </article>
  );
});

export default function ContentFeed({ initialFeed = null }) {
  const initialItems = Array.isArray(initialFeed?.items) ? initialFeed.items.map(normalizeFeedItem) : [];
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialFeed?.nextCursor || null);
  const [hasMore, setHasMore] = useState(initialFeed ? Boolean(initialFeed.hasMore) : true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [targetCardId, setTargetCardId] = useState("");
  const [restoreScrollTop, setRestoreScrollTop] = useState(null);
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const itemsRef = useRef(initialItems);

  const load = useCallback(async (nextCursor = null) => {
    if (loadingRef.current || (!hasMore && nextCursor)) return;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    try {
      const response = await clientFetch.get(`${BASE_URL}/api/v1/content`, { params: { limit: 10, ...(nextCursor ? { cursor: nextCursor } : {}) } });
      const data = response.data || {};
      const newItems = (data.items || []).map(normalizeFeedItem);
      let mergedItems = newItems;
      if (nextCursor) {
        const seenIds = new Set(itemsRef.current.map((item) => item.id));
        const additions = [];
        for (const item of newItems) {
          if (seenIds.has(item.id)) continue;
          seenIds.add(item.id);
          additions.push(item);
        }
        mergedItems = [...itemsRef.current, ...additions];
      }
      const nextPageCursor = data.nextCursor || null;
      const nextHasMore = Boolean(data.hasMore);
      itemsRef.current = mergedItems;
      setItems(mergedItems);
      setCursor(nextPageCursor);
      setHasMore(nextHasMore);
      writeFeedCache({ items: mergedItems, cursor: nextPageCursor, hasMore: nextHasMore });
    } catch {
      setError("লেখাগুলো আনা যাচ্ছে না। আবার চেষ্টা করুন।");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [hasMore]);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash.startsWith("content-card-")) setTargetCardId(decodeURIComponent(hash));
    if (initialFeed && Array.isArray(initialFeed.items)) {
      const feed = {
        items: initialFeed.items.map(normalizeFeedItem),
        cursor: initialFeed.nextCursor || null,
        hasMore: Boolean(initialFeed.hasMore),
      };
      itemsRef.current = feed.items;
      writeFeedCache(feed);
      if (!hash) setRestoreScrollTop(readFeedScrollTop());
    } else {
      const cached = readFeedCache();
      if (cached) {
        itemsRef.current = cached.items;
        setItems(cached.items);
        setCursor(cached.cursor || null);
        setHasMore(Boolean(cached.hasMore));
        if (!hash) setRestoreScrollTop(readFeedScrollTop());
      } else {
        writeFeedScrollTop(0);
        load();
      }
    }
  }, [initialFeed]);
  useEffect(() => {
    if (restoreScrollTop === null || targetCardId || loading || !items.length) return undefined;
    const scrollPanel = document.getElementById("app-scrollable-content");
    if (!scrollPanel) return undefined;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        scrollPanel.scrollTop = restoreScrollTop;
        setRestoreScrollTop(null);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [restoreScrollTop, targetCardId, loading, items.length]);
  useEffect(() => {
    const scrollPanel = document.getElementById("app-scrollable-content");
    if (!scrollPanel) return undefined;
    let saveTimer = null;
    let latestScrollTop = scrollPanel.scrollTop;
    const saveScrollPosition = () => {
      latestScrollTop = scrollPanel.scrollTop;
      if (saveTimer) return;
      saveTimer = window.setTimeout(() => {
        saveTimer = null;
        writeFeedScrollTop(latestScrollTop);
      }, 200);
    };
    const flushScrollPosition = () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      saveTimer = null;
      latestScrollTop = scrollPanel.scrollTop;
      writeFeedScrollTop(latestScrollTop);
    };
    scrollPanel.addEventListener("scroll", saveScrollPosition, { passive: true });
    window.addEventListener("pagehide", flushScrollPosition);
    return () => {
      scrollPanel.removeEventListener("scroll", saveScrollPosition);
      window.removeEventListener("pagehide", flushScrollPosition);
      flushScrollPosition();
    };
  }, []);
  useEffect(() => {
    if (!targetCardId || loading || !items.length) return;
    const target = document.getElementById(targetCardId);
    if (target) {
      // The page lives inside its own scroll panel. scrollIntoView may move
      // the document instead, so measure against that panel and set its
      // scroll position after the newly appended cards have laid out.
      const scrollPanel = document.getElementById("app-scrollable-content");
      if (scrollPanel) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const currentTarget = document.getElementById(targetCardId);
          if (!currentTarget) return;
          const panelTop = scrollPanel.getBoundingClientRect().top;
          const targetTop = currentTarget.getBoundingClientRect().top;
          const top = scrollPanel.scrollTop + targetTop - panelTop - 24;
          scrollPanel.scrollTop = Math.max(0, top);
          writeFeedScrollTop(scrollPanel.scrollTop);
          // The hash is only a one-time return target. Keeping it would jump
          // back to this card on every later reload, even after the user scrolls.
          if (window.location.hash === `#${encodeURIComponent(targetCardId)}`) {
            window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          }
        }));
      }
      setTargetCardId("");
      return;
    }
    if (hasMore && cursor) load(cursor);
  }, [targetCardId, items, loading, hasMore, cursor, load]);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || loading || error || !cursor || !hasMore) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && cursor && hasMore && !loadingRef.current) load(cursor);
    }, { root: document.getElementById("app-scrollable-content"), rootMargin: "600px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, hasMore, loading, error, load]);

  return (
    <section className="mt-3 space-y-3 px-4 pb-10" aria-label="নতুন লেখা">
      {error && <div className="clay-card-subtle p-4 text-sm font-semibold text-rose-600"><p>{error}</p><button type="button" onClick={() => load(cursor)} className="mt-2 font-black text-violet-700">আবার চেষ্টা করুন</button></div>}
      {!items.length && loading && <div className="clay-card-subtle h-64 animate-pulse" />}
      {items.map((item) => <ContentCard key={item.id} item={item} />)}
      <div ref={sentinelRef} className="flex min-h-12 items-center justify-center" aria-live="polite">
        {loading && items.length > 0 && <span role="status" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><LoaderCircle size={18} className="animate-spin" aria-hidden="true" />আরও লেখা আসছে…</span>}
        {!loading && !error && hasMore && cursor && <button type="button" onClick={() => load(cursor)} className="rounded-xl px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-50">আরও লেখা দেখুন</button>}
      </div>
    </section>
  );
}
