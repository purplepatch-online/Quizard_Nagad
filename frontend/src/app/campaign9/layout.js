import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign9.title,
  description: seoData.campaign9.description,
  keywords: seoData.campaign9.keywords,
  alternates: {
    canonical: '/campaign9',
  },
  openGraph: {
    title: seoData.campaign9.title,
    description: seoData.campaign9.description,
    url: '/campaign9',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign9.title,
    description: seoData.campaign9.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign9.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
