import '../globals.css';
import '../assets/css/modal.css';
// Sidebar.css moved to Sidebar.js to remove it from the critical CSS path
import { DataProvider } from '../context/DataContext';
import localFont from 'next/font/local';
import { Suspense } from 'react';
import { GoogleTagManager } from '@next/third-parties/google';
import { seoData } from '../helper/seoData';
import LandingActivityLogger from '../components/LandingActivityLogger/LandingActivityLogger';
import SwRegister from '../components/SwRegister/SwRegister';
import PwaInstallTracker from '../components/PwaInstallTracker/PwaInstallTracker';
import GoogleAdsPageTracker from '../components/GoogleAdsPageTracker/GoogleAdsPageTracker';
import MetaPixelPageTracker from '../components/MetaPixelPageTracker/MetaPixelPageTracker';
import RedditPixelTracker from '../components/RedditPixelTracker/RedditPixelTracker';
import SnapPixelTracker from '../components/SnapPixelTracker/SnapPixelTracker';
import MetaPurchaseTracker from '../components/MetaPixelPageTracker/MetaPurchaseTracker';
import TikTokPageTracker from '../components/TikTokPageTracker/TikTokPageTracker';
import StarcomAttributionTracker from '../components/StarcomAttributionTracker/StarcomAttributionTracker';
import Script from 'next/script';
import { getUser } from '../lib/auth';
import { getAuthToken } from '../lib/action';
import { getEventCatalog } from '@/lib/eventCatalogServer';
const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID || '28185392587808216';
const tikTokPixelId = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID || 'DAOD27RC77UF5LAHGRGG';

const notoBengaliLocal = localFont({
  src: '../../public/fonts/NotoSansBengali-VariableFont_wdth,wght.ttf',
  variable: '--font-noto-bengali',
  display: 'swap',
  weight: '100 900',
});

const liAdorLocal = localFont({
  src: '../../public/fonts/LiAdorNoirritVR-VF.ttf',
  variable: '--font-li-ador',
  display: 'swap',
});

const anekBanglaLocal = localFont({
  src: '../../public/fonts/AnekBangla-VariableFont_wdth,wght.ttf',
  variable: '--font-anek-bangla',
  display: 'swap',
  weight: '100 900',
});

export const metadata = {
  metadataBase: new URL('https://quizard.live'),
  title: seoData.home.title,
  description: seoData.home.description,
  keywords: seoData.home.keywords,
  robots: 'index, follow',
  manifest: '/manifest.json',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    title: seoData.home.title,
    description: seoData.home.description,
    url: 'https://quizard.live/',
    siteName: 'Quizard Live',
    images: [
      {
        url: 'https://quizard.live/logo512.png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.home.title,
    description: seoData.home.description,
    images: ['https://quizard.live/logo512.png'],
  },
};


export default async function RootLayout({ children }) {
  const initialToken = await getAuthToken();
  const [initialUser, initialEvents] = await Promise.all([
    initialToken ? getUser() : null,
    getEventCatalog().catch(() => []),
  ]);

  return (
    <html lang="bn" suppressHydrationWarning className={`${notoBengaliLocal.variable} ${liAdorLocal.variable} ${anekBanglaLocal.variable}`}>
      <head suppressHydrationWarning>
        {/* Only the first home banner is a likely LCP candidate. Other banners load lazily. */}
        <link rel="icon" href="/favicon2.png" />
        {/* Discovery: point agents at the API catalog (RFC 9727) and OpenAPI description */}
        <link rel="api-catalog" href="/.well-known/api-catalog" />
        <link
          rel="describedby"
          href="/openapi.json"
          type="application/vnd.oai.openapi+json;version=3.1"
        />
        <script
          id="json-ld-schema"
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.home.jsonLd) }}
        />
      </head>
      <body style={{ fontFamily: 'var(--font-noto-bengali), sans-serif' }}>
        <GoogleTagManager gtmId="GTM-5NLLCJVF" />
        {tikTokPixelId ? (
          <Script id="tiktok-pixel" strategy="afterInteractive">
            {`
              !function (w, d, t) {
                w.TiktokAnalyticsObject=t;
                var ttq=w[t]=w[t]||[];
                ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];
                ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};
                for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);
                ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};
                ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};
                ttq.load(${JSON.stringify(tikTokPixelId)});

              }(window, document, 'ttq');
            `}
          </Script>
        ) : null}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=AW-18220209988"
          strategy="afterInteractive"
        />
        <Script id="google-ads-config" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'AW-18220209988');
          `}
        </Script>
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', ${JSON.stringify(metaPixelId)});
          `}
        </Script>
        <noscript>
          <img height="1" width="1" style={{display:"none"}}
            src={`https://www.facebook.com/tr?id=${encodeURIComponent(metaPixelId)}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript>
        <Script
          src="https://analytics.ahrefs.com/analytics.js"
          data-key="RFTdDQqK3gD+hlamhyweUg"
          strategy="afterInteractive"
          async
        />
        <DataProvider initialEvents={initialEvents} initialPlayerData={initialUser || {}} initialToken={initialUser ? initialToken : null}>
          <MetaPurchaseTracker />
          <SwRegister />
          <PwaInstallTracker />
          <LandingActivityLogger />
          <Suspense fallback={<span role="status" aria-live="polite" className="sr-only">লোড হচ্ছে…</span>}>
            <GoogleAdsPageTracker />
          </Suspense>
          <Suspense fallback={<span role="status" aria-live="polite" className="sr-only">লোড হচ্ছে…</span>}>
            <MetaPixelPageTracker />
            <TikTokPageTracker />
            <StarcomAttributionTracker />
            <RedditPixelTracker />
            <SnapPixelTracker />
          </Suspense>
          <div className="App">
            <div className="ppm_quiz_body">
              {children}
            </div>
          </div>
        </DataProvider>
      </body>
    </html>
  );
}
