import ContentReadTracker from "@/components/ContentFeed/ContentReadTracker";
import { cache } from "react";
import crypto from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, ArrowRight } from "lucide-react";
import MarkdownInstructions from "@/components/Common/MarkdownInstructions";
import ScrollToTopButton from "@/components/Common/ScrollToTopButton";
import { ContentQuiz } from "@/components/ContentFeed";
import ContentHeroImage from "@/components/ContentFeed/ContentHeroImage";
import ContentShareButton from "@/components/ContentFeed/ContentShareButton";
import { getContentCategoryTheme, getContentCategoryTitle, resolveContentCategorySlug } from "@/lib/contentCategoryStyles";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://cms.quizard.live";
const getContent = cache(async (slug) => {
  try {
    const response = await fetch(`${BASE_URL}/api/v1/content/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300, tags: [`content-${slug}`] },
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
});

function plainText(markdown = "") {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  const wikiMatch = trimmed.match(/commons\.wikimedia\.org\/wiki\/File:(.+)$/i);
  if (wikiMatch) {
    try {
      const rawFile = decodeURIComponent(wikiMatch[1].split("?")[0]).replace(/ /g, "_");
      const hash = crypto.createHash("md5").update(rawFile).digest("hex");
      const encodedFile = encodeURIComponent(rawFile);
      return `https://upload.wikimedia.org/wikipedia/commons/${hash[0]}/${hash.slice(0, 2)}/${encodedFile}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function contentImage(item) {
  const image = item.frontImage || item.front_image || {};
  const url = image.sourceUrl || image.source_url || image.localPath || image.local_path || "";
  return normalizeImageUrl(url);
}

async function contentUrl(slug) {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "quizard.live";
  const protocol = requestHeaders.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  const siteUrl = process.env.WEB_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || `${protocol}://${host}`;
  return new URL(`/content/${encodeURIComponent(slug)}`, siteUrl);
}

function shareImage(image, pageUrl) {
  if (!image) return "";
  const source = new URL(image, pageUrl);
  const canOptimize = source.origin === pageUrl.origin ||
    (source.hostname === "upload.wikimedia.org" && source.pathname.startsWith("/wikipedia/")) ||
    (source.hostname === "s3.quizard.live" && source.pathname.startsWith("/quizard-images/")) ||
    (["localhost", "127.0.0.1"].includes(source.hostname) && ["5000", "5001"].includes(source.port));
  if (!canOptimize) return source.href;
  const optimized = new URL("/_next/image", pageUrl);
  optimized.search = new URLSearchParams({ url: source.origin === pageUrl.origin ? `${source.pathname}${source.search}` : source.href, w: "1200", q: "75" }).toString();
  return optimized.href;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await getContent(slug);
  if (!item) return { title: "লেখা পাওয়া যায়নি | Quizard" };
  const description = plainText(item.nothi).slice(0, 160) || `${item.title} — Quizard-এ পড়ুন এবং কুইজ খেলুন।`;
  const pageUrl = await contentUrl(item.slug || slug);
  const url = pageUrl.href;
  const rawImage = contentImage(item);
  const image = shareImage(rawImage, pageUrl) || (rawImage && rawImage.startsWith("http") ? rawImage : `${pageUrl.origin}/logo512.png`);
  return {
    metadataBase: new URL(pageUrl.origin),
    title: `${item.title} | Quizard`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: item.title,
      description,
      url,
      siteName: "Quizard Live",
      locale: "bn_BD",
      images: [
        {
          url: image,
          secureUrl: image,
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: item.frontImage?.title || item.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: item.title,
      description,
      images: [image],
    },
  };
}

function formatDate(value) {
  if (!value) return "";
  const raw = String(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const date = new Date(hasTimezone ? raw : `${raw}+06:00`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "long", timeStyle: "short" }).format(date);
}

export default async function ContentDetailPage({ params }) {
  const { slug } = await params;
  const item = await getContent(slug);
  if (!item) notFound();

  const image = contentImage(item);
  const imageInfo = item.frontImage || item.front_image || {};
  const quizzes = item.quizzes || [];
  const categorySlug = resolveContentCategorySlug(item);
  const categoryTheme = getContentCategoryTheme(categorySlug);
  const returnToCard = `/#content-card-${encodeURIComponent(item.slug || item.id)}`;
  const pageUrl = await contentUrl(item.slug || slug);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: item.title,
      description: plainText(item.nothi).slice(0, 300),
      datePublished: item.publishedAt || item.published_at,
      dateModified: item.updatedAt || item.updated_at || item.publishedAt || item.published_at,
      inLanguage: "bn-BD",
      articleSection: getContentCategoryTitle(categorySlug) || "সাধারণ জ্ঞান",
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": pageUrl.href,
      },
      author: {
        "@type": "Organization",
        "name": "Quizard",
        "url": pageUrl.origin,
      },
      publisher: {
        "@type": "Organization",
        "name": "Quizard Live",
        "url": pageUrl.origin,
        "logo": {
          "@type": "ImageObject",
          "url": `${pageUrl.origin}/logo512.png`,
        },
      },
      ...(image ? { image: [image] } : {}),
      ...(quizzes.length ? { hasPart: { "@type": "Quiz", name: `${item.title} কুইজ`, numberOfQuestions: quizzes.length } } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "মূল পাতা",
          "item": pageUrl.origin,
        },
        {
          "@type": "ListItem",
          "position": 2,
          "name": getContentCategoryTitle(categorySlug) || "জ্ঞানকোষ",
          "item": `${pageUrl.origin}/#content-card-${encodeURIComponent(item.slug || item.id)}`,
        },
        {
          "@type": "ListItem",
          "position": 3,
          "name": item.title,
          "item": pageUrl.href,
        },
      ],
    },
  ];

  return (
    <main className="mx-auto max-w-3xl px-5 pb-12 pt-4 sm:px-8 sm:pt-8">
      <ContentReadTracker slug={item.slug || slug} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href={returnToCard} aria-label="সব লেখায় ফিরুন" className="group mb-5 inline-flex w-fit items-center gap-2 rounded-full py-1 pr-3 text-[13px] font-bold text-violet-800 transition-colors hover:bg-violet-50 hover:text-violet-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">
        <span className="grid h-8 w-8 place-items-center rounded-full border border-violet-100 bg-white text-violet-700 shadow-sm transition-transform group-hover:-translate-x-0.5"><ArrowLeft size={15} aria-hidden="true" /></span>
        <span>সব লেখায় ফিরুন</span>
      </Link>
      <article>
        <header>
          <p className="mb-2 text-xs font-extrabold text-violet-700">{formatDate(item.publishedAt || item.published_at)}</p>
          <span style={{ background: categoryTheme.background, borderColor: categoryTheme.accent }} className="mb-2 inline-flex rounded-full border px-3 py-1 text-xs font-extrabold text-white">{getContentCategoryTitle(item)}</span>
          <h1 className="font-ador text-2xl font-bold leading-[1.65] text-slate-950 sm:text-3xl">{item.title}</h1>
        </header>
        {image && <figure className="relative mt-5 overflow-hidden rounded-[24px] bg-violet-50">
          <ContentHeroImage src={image} alt={imageInfo.title || item.title} />
          {imageInfo.caption && <figcaption className="px-4 py-3 text-sm text-slate-600">{imageInfo.caption}</figcaption>}
        </figure>}
        <section className="prose-content mt-6 [&_p]:text-justify [&_li]:text-justify" aria-label="সম্পূর্ণ লেখা">
          <MarkdownInstructions
            content={item.nothi}
            className="[font-family:var(--font-anek-bangla),sans-serif] text-base leading-[1.95] sm:text-[17px]"
          />
        </section>
        {!!quizzes.length && <section className="mt-7 border-t border-violet-100 pt-6" aria-labelledby="content-quizzes-title">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-violet-600">নিজেকে যাচাই করুন</p>
          <h2 id="content-quizzes-title" className="mt-1 text-xl font-black text-slate-950">এই লেখার কুইজ</h2>
          <div className="mt-4 space-y-3">{quizzes.map((quiz, index) => <ContentQuiz key={quiz.id} itemId={item.id} quiz={quiz} index={index} categorySlug={categorySlug} />)}</div>
        </section>}
        {categorySlug === "canaan_to_gaza" && <section className="mt-7 rounded-3xl border border-rose-200 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-5 text-center shadow-sm sm:p-6" aria-label="কানআন থেকে গাজা কুইজ">
          <p className="text-sm font-bold text-rose-800">এই বিষয়ের কুইজ চ্যালেঞ্জ</p>
          <Link href="/tournaments/157" className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-700 to-red-600 px-5 py-3 text-sm font-extrabold text-white shadow-md transition hover:from-rose-800 hover:to-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2">
            কানআন থেকে গাজা কুইজে যান <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 border-t border-violet-100 pt-6">
          <Link href={returnToCard} className="clay-btn clay-btn-purple inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-extrabold shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">
            <ArrowLeft size={16} aria-hidden="true" />সব লেখা পড়ুন
          </Link>
          <ContentShareButton
            title={item.title}
            categoryTitle={getContentCategoryTitle(categorySlug) || "জ্ঞানকোষ"}
            image={image}
            url={pageUrl.href}
          />
          <ScrollToTopButton />
        </div>
      </article>
    </main>
  );
}
