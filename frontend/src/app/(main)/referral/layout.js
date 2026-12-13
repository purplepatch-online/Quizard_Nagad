import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.referral.title,
  description: seoData.referral.description,
  keywords: seoData.referral.keywords,
  alternates: {
    canonical: '/referral',
  },
  openGraph: {
    title: seoData.referral.title,
    description: seoData.referral.description,
    url: '/referral',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.referral.title,
    description: seoData.referral.description,
  },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.referral.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
