import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign4.title,
  description: seoData.campaign4.description,
  keywords: seoData.campaign4.keywords,
  alternates: {
    canonical: '/campaign4',
  },
  openGraph: {
    title: seoData.campaign4.title,
    description: seoData.campaign4.description,
    url: '/campaign4',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign4.title,
    description: seoData.campaign4.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign4.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
