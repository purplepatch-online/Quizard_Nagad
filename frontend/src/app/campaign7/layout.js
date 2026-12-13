import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign7.title,
  description: seoData.campaign7.description,
  keywords: seoData.campaign7.keywords,
  alternates: {
    canonical: '/campaign7',
  },
  openGraph: {
    title: seoData.campaign7.title,
    description: seoData.campaign7.description,
    url: '/campaign7',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign7.title,
    description: seoData.campaign7.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign7.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
