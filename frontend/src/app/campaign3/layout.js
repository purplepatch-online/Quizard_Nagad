import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign3.title,
  description: seoData.campaign3.description,
  keywords: seoData.campaign3.keywords,
  alternates: {
    canonical: '/campaign3',
  },
  openGraph: {
    title: seoData.campaign3.title,
    description: seoData.campaign3.description,
    url: '/campaign3',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign3.title,
    description: seoData.campaign3.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign3.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
