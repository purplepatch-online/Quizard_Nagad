import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign2.title,
  description: seoData.campaign2.description,
  keywords: seoData.campaign2.keywords,
  alternates: {
    canonical: '/campaign2',
  },
  openGraph: {
    title: seoData.campaign2.title,
    description: seoData.campaign2.description,
    url: '/campaign2',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign2.title,
    description: seoData.campaign2.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign2.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
