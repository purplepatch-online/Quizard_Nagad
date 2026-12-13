import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign5.title,
  description: seoData.campaign5.description,
  keywords: seoData.campaign5.keywords,
  alternates: {
    canonical: '/campaign5',
  },
  openGraph: {
    title: seoData.campaign5.title,
    description: seoData.campaign5.description,
    url: '/campaign5',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign5.title,
    description: seoData.campaign5.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign5.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
