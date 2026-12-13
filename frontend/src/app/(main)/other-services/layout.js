import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.other_services.title,
  description: seoData.other_services.description,
  keywords: seoData.other_services.keywords,
  alternates: {
    canonical: '/other-services',
  },
  openGraph: {
    title: seoData.other_services.title,
    description: seoData.other_services.description,
    url: '/other-services',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.other_services.title,
    description: seoData.other_services.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.other_services.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
