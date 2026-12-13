import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.result.title,
  description: seoData.result.description,
  keywords: seoData.result.keywords,
  alternates: {
    canonical: '/result',
  },
  openGraph: {
    title: seoData.result.title,
    description: seoData.result.description,
    url: '/result',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.result.title,
    description: seoData.result.description,
  },
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.result.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
