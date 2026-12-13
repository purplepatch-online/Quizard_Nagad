import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.subscription.title,
  description: seoData.subscription.description,
  keywords: seoData.subscription.keywords,
  alternates: {
    canonical: '/subscription',
  },
  openGraph: {
    title: seoData.subscription.title,
    description: seoData.subscription.description,
    url: '/subscription',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.subscription.title,
    description: seoData.subscription.description,
  },
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.subscription.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
