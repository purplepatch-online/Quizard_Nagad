import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.profile.title,
  description: seoData.profile.description,
  keywords: seoData.profile.keywords,
  alternates: {
    canonical: '/profile',
  },
  openGraph: {
    title: seoData.profile.title,
    description: seoData.profile.description,
    url: '/profile',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.profile.title,
    description: seoData.profile.description,
  },
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.profile.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
