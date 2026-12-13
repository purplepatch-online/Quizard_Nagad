import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign6.title,
  description: seoData.campaign6.description,
  keywords: seoData.campaign6.keywords,
  alternates: {
    canonical: '/campaign6',
  },
  openGraph: {
    title: seoData.campaign6.title,
    description: seoData.campaign6.description,
    url: '/campaign6',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign6.title,
    description: seoData.campaign6.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign6.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
