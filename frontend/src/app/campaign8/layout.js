import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign8.title,
  description: seoData.campaign8.description,
  keywords: seoData.campaign8.keywords,
  alternates: {
    canonical: '/campaign8',
  },
  openGraph: {
    title: seoData.campaign8.title,
    description: seoData.campaign8.description,
    url: '/campaign8',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign8.title,
    description: seoData.campaign8.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign8.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
