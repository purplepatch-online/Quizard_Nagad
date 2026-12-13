# 🤖 Quizard Next.js Frontend Architecture & AI Agent Guidelines (AGENT.md)

> **Repository:** `quizard-nextjs-frontend`  
> **Platform:** Next.js 16 (Turbopack / Webpack) + React 19 + Tailwind CSS + Native Fetch (`clientFetch` / `action.js`)  
> **Target Audience:** Autonomous AI Coding Assistants (Antigravity, Cursor, Claude Code, Copilot) & Frontend Engineering Team  
> **Authority Level:** **MANDATORY ARCHITECTURAL INVARIANTS**. Every prompt, code change, refactor, and page update MUST strictly comply with the guidelines set forth in this document.

---

## 📑 Table of Contents

1. [Architectural Philosophy: Server Components (RSC) First](#1-architectural-philosophy-server-components-rsc-first)
2. [Rule 1: The Anti-"use client" Directive (Leaf Islands Architecture)](#2-rule-1-the-anti-use-client-directive-leaf-islands-architecture)
3. [Rule 2: Maximizing Static Site Generation (SSG) & Incremental Static Regeneration (ISR)](#3-rule-2-maximizing-static-site-generation-ssg--incremental-static-regeneration-isr)
4. [Rule 3: SEO & Answer Engine Optimization (AEO) Standards](#4-rule-3-seo--answer-engine-optimization-aeo-standards)
5. [Rule 4: High-Performance Real-Time Redis Quiz Runtime Integration](#5-rule-4-high-performance-real-time-redis-quiz-runtime-integration)
6. [Rule 5: Core Web Vitals, Image & Asset Optimization](#6-rule-5-core-web-vitals-image--asset-optimization)
7. [Rule 6: Dynamic Imports, Code-Splitting & Heavy Libraries](#7-rule-6-dynamic-imports-code-splitting--heavy-libraries)
8. [Rule 7: Directory Structure & Code Organization](#8-rule-7-directory-structure--code-organization)
9. [Rule 8: Verification & Build Quality Standard](#9-rule-8-verification--build-quality-standard)
10. [Rule 9: Universal Player Name & Rating Band Color Binding (UserName Component)](#10-rule-9-universal-player-name--rating-band-color-binding-username-component)
11. [Rule 10: Mandatory Design Standard — Claymorphism Everywhere (Claymorphic Gamified System)](#11-rule-10-mandatory-design-standard--claymorphism-everywhere-claymorphic-gamified-system)
12. [Rule 11: Tailwind and shadcn Only](#12-rule-11-tailwind-and-shadcn-only)

---

## 1. Architectural Philosophy: Server Components (RSC) First

In Next.js App Router, **React Server Components (RSC) are the default**. Server Components execute exclusively on the server, producing zero client-side JavaScript overhead, providing instantaneous First Contentful Paint (FCP), and delivering pre-rendered HTML to web crawlers and search engine bots.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Next.js Server Component (RSC)                  │
│  • page.js / layout.js                                                 │
│  • Generates Static HTML & SEO Metadata (generateMetadata)             │
│  • Fetches data server-side (Zero API keys exposed in browser)         │
│  • ZERO client JS bundle impact                                        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ wraps / imports
        ┌───────────────────────────┴───────────────────────────┐
        ▼                                                       ▼
┌───────────────────────────────┐       ┌───────────────────────────────┐
│     Client Island 1           │       │     Client Island 2           │
│  "use client"                 │       │  "use client"                 │
│  • Leaf Interactive Buttons   │       │  • Modals, Audio Players      │
│  • React State & Hooks        │       │  • Confetti, Timers           │
└───────────────────────────────┘       └───────────────────────────────┘
```

---

## 2. Rule 1: The Anti-"use client" Directive (Leaf Islands Architecture)

### 🚨 Strict Prohibitions:
1. **NEVER** place `"use client"` at the top of a `page.js` or `layout.js` unless strictly unavoidable.
2. **NEVER** convert an entire page into a Client Component just because a small modal, dropdown, or timer needs state.
3. **NEVER** put `"use client"` on static informational components (Terms of Service, Privacy Policy, Help, FAQs, Rules).

### ✅ Mandatory Standard (Leaf Islands):
Push `"use client"` down the component tree to the smallest possible leaf components (the "islands of interactivity").

#### Bad Pattern (Converting entire page to Client Component):
```jsx
// ❌ BAD: Whole page ships unnecessary JS to browser, loses static metadata
"use client";
import { useState } from 'react';
import TCModal from '@/components/Modal/TCModal';

export default function TermsPage() {
  const [open, setOpen] = useState(true);
  return <TCModal show={open} onClose={() => setOpen(false)} />;
}
```

#### Good Pattern (Server Component page + Client Island):
```jsx
// ✅ GOOD: Server Component renders instant HTML, exposes SEO metadata
import { TCModalClientIsland } from '@/components/Modal/TCModalClientIsland';

export const metadata = {
  title: 'Terms and Conditions | Quizard Live',
  description: 'Review the terms and conditions for playing tournaments on Quizard.',
};

export default function TermsPage() {
  return (
    <main className="terms-container">
      <h1>Terms and Conditions</h1>
      <TCModalClientIsland />
    </main>
  );
}
```

### Passing Server Components Through Client Boundaries:
When a client layout or wrapper is required, pass Server Components as `children`. Next.js preserves server-rendering for children passed across client component boundaries:

```jsx
// Server Component
import ClientLayoutWrapper from '@/components/ClientLayoutWrapper';
import ServerContent from '@/components/ServerContent';

export default function Page() {
  return (
    <ClientLayoutWrapper>
      <ServerContent /> {/* Rendered on server! */}
    </ClientLayoutWrapper>
  );
}
```

### Isolating `useSearchParams()`:
Whenever `useSearchParams()` is used inside a client component, **ALWAYS** wrap it in a React `<Suspense fallback={<Loader />}>`. Failing to do so forces Next.js to de-opt the entire route into client-side rendering during build!

### Tailwind and shadcn implementation standard

- Use Tailwind utility classes for layout, spacing, color, responsive behavior, state, and motion. Do not add component CSS files or inline style objects for new UI work.
- Use the existing shadcn primitives in `src/components/ui` for buttons, cards, tabs, dialogs, inputs, and overlays. Extend a primitive only when the interaction is genuinely reusable.
- Prefer native CSS transitions on `transform`, `opacity`, `color`, and `background-color`. Do not add Framer Motion or broad `transition-all` to navigation or scrolling surfaces.
- Keep drawers, sheets, and dialogs mounted when practical so their first interaction does not wait for a lazy chunk. Animate only compositor-friendly properties (`transform` and `opacity`). Avoid `backdrop-filter` and large blur layers on frequently scrolled views.
- Do not set global smooth scrolling. Use native scrolling for touch and wheel input; reserve smooth scrolling for an explicit, local user action.
- Keep `"use client"` at the smallest interactive leaf. Pages and layouts should remain Server Components and should fetch user-independent or cookie-authenticated initial data asynchronously on the server where possible.

---

## 3. Rule 2: Maximizing Static Site Generation (SSG) & Incremental Static Regeneration (ISR)

Pages that do not depend on real-time user-specific session headers MUST be prerendered as **Static (`○`)** at build time.

### Static Route Declarations:
For public and marketing routes (`/terms`, `/privacy-policy`, `/help`, `/campaign/*`, static landing sections):
```javascript
// Force static HTML generation at build time
export const dynamic = 'force-static';
// Optional: revalidate every hour (ISR)
export const revalidate = 3600;
```

### Server Data Fetching & Caching:
Use Next.js enhanced `fetch` with granular caching tags instead of client-side Axios on initial page loads:
```javascript
// Server Component data fetching
async function getEventRules(eventId) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/rules/?event=${eventId}`, {
    next: { tags: ['rules', `rules-${eventId}`], revalidate: 300 }
  });
  if (!res.ok) throw new Error('Failed to fetch event rules');
  return res.json();
}
```

---

## 4. Rule 3: SEO & Answer Engine Optimization (AEO) Standards

Every public route MUST provide comprehensive metadata for both traditional search engines (Googlebot) and modern AI/Answer Engines (Perplexity, ChatGPT, Gemini).

### Static Metadata:
```javascript
export const metadata = {
  title: 'Live Quiz Tournament | Win Daily Rewards | Quizard',
  description: "Join thousands of daily players competing in Bangladesh's premier live quiz tournaments. Test your knowledge in General Knowledge, Sports, and Current Affairs.",
  keywords: ['online quiz', 'bangladesh quiz', 'live trivia', 'quizard', 'কুইজ'],
  alternates: {
    canonical: 'https://quizard.live/tournaments',
  },
  openGraph: {
    title: 'Live Quiz Tournament | Quizard Live',
    description: 'Compete daily and claim top ranks on the national leaderboard.',
    url: 'https://quizard.live/tournaments',
    siteName: 'Quizard Live',
    images: [{ url: 'https://quizard.live/logo512.png', width: 512, height: 512, alt: 'Quizard Logo' }],
    locale: 'bn_BD',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Live Quiz Tournament | Quizard Live',
    description: 'Play and win on Quizard Live.',
    images: ['https://quizard.live/logo512.png'],
  },
};
```

### Dynamic Metadata (`generateMetadata`):
For dynamic routes (`/tournaments/[id]`, `/campaign/[slug]`):
```javascript
export async function generateMetadata({ params }) {
  const data = await getTournamentDetails(params.id);
  return {
    title: `${data.name} | Quizard Tournament`,
    description: data.description || 'Play tournament and win.',
  };
}
```

### Structured Data (JSON-LD):
Always inject Schema.org structured data (`Quiz`, `FAQPage`, `WebApplication`, `BreadcrumbList`) in Server Component `<head>` or via `seoData.js`.

---

## 5. Rule 4: High-Performance Real-Time Redis Quiz Runtime Integration

The .NET 10 backend features an ultra-low latency Redis runtime. The frontend communicates with Redis via dedicated endpoints managed by `src/services/quizSessionService.js`.

### 1. Tournament Session Initialization:
When questions load and the countdown finishes, initialize the Redis session hash:
```javascript
import { startQuizSession } from '@/services/quizSessionService';

await startQuizSession({
  eventId: eventDetails.id,
  roundNumber: playerRound + 1,
  allocatedTime: eventDetails.allocated_time || 180,
  subTopic: subTopic || null,
  token: userToken,
});
```

### 2. Sub-Millisecond Non-Blocking Click Streaming:
On option click, trigger immediate UI visual feedback (green/red highlight + audio) **first**, and stream the click telemetry asynchronously without blocking the UI thread:
```javascript
import { recordQuizClick } from '@/services/quizSessionService';

function handleAnswerClick(event, answerId) {
  const selectedAns = `Option${answerId}`;

  // Asynchronous fire-and-forget telemetry stream (< 0.2ms client thread footprint)
  recordQuizClick({
    eventId: eventDetails.id,
    roundNumber: playerRound + 1,
    questionId: currentQuestion.id,
    selectedOption: selectedAns,
    clientElapsedSeconds: parseFloat(elapsedTime.toFixed(2)),
    token: userToken,
  });

  // Instant UI feedback continues uninterrupted
  if (isCorrect) {
    playAudio(rightAudio);
  } else {
    playAudio(wrongAudio);
  }
}
```

### 3. Server-Authoritative Result Reconciliation:
Upon quiz completion, submit results to `POST /api/participant/quizplay_result_submit`. The backend cross-checks the Redis session state and reconciles the final score.

---

## 6. Rule 5: Core Web Vitals, Image & Asset Optimization

### Next.js Image Optimization (`next/image`):
* **BANNED:** Standard HTML `<img src="..." />` for local and remote assets without sizing.
* **MANDATORY:** Use `next/image` (`<Image />`):
  * Above-the-fold hero banners MUST specify `priority={true}` and `fetchPriority="high"` to secure **LCP < 2.0s**.
  * Below-the-fold images MUST use default lazy loading (`loading="lazy"`).
  * Specify explicit `width` and `height`, or use `fill` with appropriate `sizes="(max-width: 768px) 100vw, 50vw"`.

### Preloading Critical Assets:
Critical fonts (`Noto Sans Bengali`, `LiAdor`) and hero banner webp images must be preloaded in `src/app/layout.js`.

---

## 7. Rule 6: Dynamic Imports, Code-Splitting & Heavy Libraries

Heavy third-party client packages must NEVER be included in initial route bundles.

### Mandatory Dynamic Splitting:
```javascript
import dynamic from 'next/dynamic';

// Canvas Confetti (Load only upon victory)
const ConfettiEffect = dynamic(() => import('@/components/ConfettiEffect'), {
  ssr: false,
});

// Heavy Swiper Carousel (Load when viewport reaches carousel)
const BannerSwiper = dynamic(() => import('@/components/BannerSwiper'), {
  ssr: false,
  loading: () => <div className="banner-skeleton animate-pulse h-40 bg-gray-200 rounded-xl" />
});

// Modals (Load on-demand when triggered)
const ResultModal = dynamic(() => import('@/views/QuizPage/ResultModal/ResultModal'), {
  ssr: false,
});
```

---

## 8. Rule 7: Directory Structure & Code Organization

Maintain strict domain and architectural boundaries:

```
src/
├── app/                  # Next.js App Router (Server Components & Route Handlers)
│   ├── (main)/           # Main application routes with shared layout
│   ├── layout.js         # Root Server Layout (Fonts, Metadata, Analytics)
│   └── page.js           # Home Page (Server Component root with Client Islands)
├── components/           # Reusable UI Components
│   ├── Common/           # Universal shared components (UserName, etc.)
│   ├── Modal/            # Client Island Modals (Lazy-loaded)
│   └── Server/           # Pure Server Components (Zero "use client")
├── context/              # React Context Providers (Mounted at leaf boundaries)
├── helper/               # Pure utility functions (Crypto, Activity logs, GA)
├── services/             # API data services (quizSessionService, leaderboards)
│   ├── quizSessionService.js # High-performance Redis click streaming service
│   └── index.js          # Unified service exports
└── views/                # Feature-specific composite views
```

---

## 9. Rule 8: Verification & Build Quality Standard

Before submitting any code change, every human engineer and AI agent MUST run:

```bash
npm run build
```

### Passing Criteria:
1. **0 Errors, 0 Webpack Compilation Failures.**
2. Routes that are non-user-specific (Terms, Privacy, Help, static pages) MUST display as **Static (`○` prerendered as static content)** in the route summary table.
3. No ESLint warnings about missing dependencies in hooks.
4. No broken dynamic imports or missing image dimensions.

---

## 10. Rule 9: Universal Player Name & Rating Band Color Binding (UserName Component)

### 🚨 Mandatory Architectural Invariant:
**Whenever and wherever a player's or user's name is displayed in the application**, it **MUST ALWAYS** be bound to their active rating band color (derived from the .NET backend enum & the player's performance rating from their latest played quiz game).

Hardcoding a static or generic color (such as `text-slate-900`, `text-white`, or `text-purple-600`) for a player's username is strictly prohibited.

### 🎨 The Performance Rating Bands & Color Palette:

| Band Tier | Rating Score | Band Title | Dark Background Surface (`isDarkBg: true`) | Light Background Surface (`isDarkBg: false`) | Meaning |
|---|---|---|---|---|---|
| **Tier 1** | 0 – 19 | **Brainy** | `#94a3b8` (Slate 400) | `#475569` (Slate 600) | Casual Participant |
| **Tier 2** | 20 – 29 | **Thinker** | `#34d399` (Emerald 400) | `#059669` (Emerald 600) | Developing Competitor |
| **Tier 3** | 30 – 39 | **Specialist** | `#60a5fa` (Blue 400) | `#2563eb` (Blue 600) | Consistent Competitor |
| **Tier 4** | 40 – 49 | **Expert** | `#c084fc` (Purple 400) | `#7c3aed` (Purple 600) | Top Tournament Player |
| **Tier 5** | 50 – 59 | **Master** | `#fbbf24` (Amber 400) | `#d97706` (Amber 600) | Elite Contender |
| **Tier 6** | 60 (Max) | **Grandmaster** | `#fb7185` (Rose 400) | `#e11d48` (Rose 600) | Flawless Perfection |

### 🛠️ Standard Implementation: `<UserName />` Component

Future AI agents and developers MUST prioritize the universal `<UserName />` component located at [`src/components/Common/UserName.jsx`](file:///home/eagle/projects/quizard-nextjs-frontend/src/components/Common/UserName.jsx):

```jsx
import UserName from '@/components/Common/UserName';

// Usage on Dark / Purple Surfaces (Home PlayerStatusCard, Sticky CurrentUserCard, Result Header, Top Podium):
<UserName
  name={playerData?.name}
  rating={playerData?.rating}
  ratingBand={playerData?.rating_band}
  isDarkBg={true}
  className="font-bold text-sm"
/>

// Usage on Light Cards, Tables, and Modals (Leaderboard Rows, EventScore, Winner Lists, RefundModal):
<UserName
  name={player.name}
  rating={player.rating}
  ratingBand={player.rating_band}
  isDarkBg={false}
  className="font-semibold text-xs"
/>
```

### 🎛️ Low-Level Helper: `getBandTextColor`

When inline CSS or custom canvas/SVG contexts require the raw color hex code:

```javascript
import { getBandTextColor } from '@/config/quizConfig';

// Resolves safe contrast color against dark surfaces (true) or light surfaces (false)
const textColor = getBandTextColor(
  player.rating_band || player.rating || player.score,
  isDarkBg
);
```

---

## 11. Rule 10: Mandatory Design Standard — Claymorphism Everywhere (Claymorphic Gamified System)

### 🚨 Mandatory Architectural Invariant:
**Every frontend page, modal, card, button, tab, badge, and interactive component in Quizard MUST strictly adopt and adhere to the Claymorphism Design Language.**

Flat, unembossed rectangular cards, generic 1px hairline wireframes, and lifeless flat buttons are **strictly forbidden** for primary interactive elements. Quizard is an educational arcade esports gaming platform, and its design language must feel **tactile, puffy, 3D, playful, and responsive like high-grade molded plasticine or clay**.

---

### 🎨 The 5 Pillars of Quizard Claymorphism

```
┌────────────────────────────────────────────────────────────────────────┐
│                        QUIZARD CLAYMORPHISM SYSTEM                     │
│                                                                        │
│  1. DUAL-SHADOW DEPTH: Floating Outer Drop + Inner Dual Reflection     │
│     • Top-Left Inset: Soft Light Reflection (Embossed Curvature)      │
│     • Bottom-Right Inset: Deep Shade Bevel (Puffiness Depth)          │
│     • Outer Drop Shadow: Colored floating elevation                   │
│                                                                        │
│  2. CHUBBY TACTILE GEOMETRY:                                           │
│     • Cards & Modals: rounded-3xl / rounded-[28px]                    │
│     • Action Buttons: rounded-2xl                                     │
│     • Badges & Chips: rounded-full                                    │
│                                                                        │
│  3. SQUISHY SPRING INTERACTION (Active Press Physics):                 │
│     • active:translate-y-[2px] active:scale-[0.985]                   │
│     • Outer shadow compresses, inner depression deepens               │
│                                                                        │
│  4. SUNKEN INSET SLOTS (clay-inset):                                   │
│     • Counters, metrics, and chips sit inside sculpted cavities       │
│                                                                        │
│  5. VIBRANT GAMIFIED PALETTE:                                         │
│     • Clay Violet / Purple, Clay Gold / Amber, Clay Emerald, Clay Rose │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 🛠️ Standard Claymorphism CSS Classes & Component Variants

The global design tokens are available out-of-the-box in [`src/globals.css`](file:///home/fedora/projects/quizard-nextjs-frontend/src/globals.css) and wired directly into Shadcn UI primitives:

#### 1. Clay Cards (`Card` / Container Classes):
- **`.clay-card-white`**: Elevated puffy white clay card with lilac-indigo floating drop shadow and dual inner bevels. Primary container for light-mode cards, store items, and modal bodies.
- **`.clay-card-dark`**: Deep violet 3D clay vault card with rich outer elevation and top-light gloss. Used for VIP vaults, balance headers, and tournament cards.
- **`.clay-card-gold`**: Inflated warm gold/amber clay medallion or champion card.
- **`.clay-card-purple`**: Saturated arcade purple clay card.
- **`.clay-card-subtle`**: Molded sub-panel for benefit rows, lists, and callouts.
- **Shadcn Card Component**:
  ```jsx
  import { Card } from "@/components/ui/card";
  <Card variant="clayWhite">...</Card>
  <Card variant="clayDark">...</Card>
  <Card variant="clayGold">...</Card>
  ```

#### 2. Clay Buttons (`Button` / Interactive Elements):
Buttons MUST include the signature top highlight and squishy active press physics:
- **`clay-btn-purple`** / `variant="clayPurple"`: Primary action CTA (e.g. "অতিরিক্ত রাউন্ড কিনুন · ৬০ XP").
- **`clay-btn-gold`** / `variant="clayGold"`: High-prestige action CTA (e.g. "স্ট্রিক রিস্টোর করুন", "টুর্নামেন্ট সাবস্ক্রাইব করুন").
- **`clay-btn-emerald`** / `variant="clayEmerald"`: Success, claim, or play action CTA.
- **`clay-btn-white`** / `variant="clayWhite"`: High-contrast cancel/secondary action.
- **`clay-btn-ghost`** / `variant="clayGhost"`: Translucent clay button for dark hero bars (e.g. "রিফ্রেশ").
- **Shadcn Button Component**:
  ```jsx
  import { Button } from "@/components/ui/button";
  <Button variant="clayPurple" size="lg">অতিরিক্ত রাউন্ড কিনুন</Button>
  <Button variant="clayGold" size="sm">স্ট্রিক রিস্টোর করুন</Button>
  ```

#### 3. Clay Badges & Pills (`Badge`):
Puffy, chubby pill badges with inner depth:
- **`clay-badge-gold`** / `variant="clayGold"`: XP price tags and gold achievements.
- **`clay-badge-emerald`** / `variant="clayEmerald"`: Active status indicators.
- **`clay-badge-rose`** / `variant="clayRose"`: Missed days, danger, or urgent reminders.
- **`clay-badge-purple`** / `variant="clayPurple"`: Feature pills and tournament labels.
- **Shadcn Badge Component**:
  ```jsx
  import { Badge } from "@/components/ui/badge";
  <Badge variant="clayGold">১০০ XP</Badge>
  <Badge variant="clayEmerald">টুর্নামেন্ট সক্রিয়</Badge>
  <Badge variant="clayRose">মিসড দিন</Badge>
  ```

#### 4. Sunken Clay Inset Docks (`clay-inset`):
Sunken slots embedded into clay cards for counters, metric docks, and input cavities:
- **`.clay-inset-dark`**: Sunken slot on dark surfaces (e.g. VIP balance card metric chips).
- **`.clay-inset-light`**: Sunken slot on light surfaces (e.g. item cost breakdowns, quiz timer slots).

#### 5. Clay Segmented Tabs (`Tabs`):
- **`.clay-tab-track`**: Sculpted clay track with inner shadow.
- **`.clay-tab-pill-active`**: Elevated, buoyant white clay pill popping out with 3D drop shadow and top-light gloss.
- **Usage**:
  ```jsx
  <Tabs value={activeTab} onValueChange={setActiveTab}>
    <TabsList className="grid grid-cols-3 w-full h-12 clay-tab-track">
      <TabsTrigger value="all" className="data-[state=active]:clay-tab-pill-active">
        সকল অফার
      </TabsTrigger>
    </TabsList>
  </Tabs>
  ```

---

## 12. Rule 11: Tailwind and shadcn Only

All new or modified frontend UI MUST use Tailwind utility classes and the existing shadcn/ui primitives. Never create, import, or extend raw `.css` files for UI styling. When modifying a component that still uses raw CSS, migrate the touched styles to Tailwind/shadcn in the same change and remove the raw stylesheet import. CSS modules may remain only for untouched legacy code and should be migrated when that component is next changed.

Prefer `Button`, `Card`, `Dialog`, `Label`, `Input`, `Textarea`, `Select`, `RadioGroup`, and related primitives from `src/components/ui` over hand-built equivalents. Keep interaction, accessibility states, responsive behavior, and visual variants in `className` utilities or reusable shadcn variants.

---

*This document serves as the supreme design and architectural authority for all AI coding agents contributing to `quizard-nextjs-frontend`.*
