import { seoData } from "../../../helper/seoData";

export const metadata = {
  title: seoData.help.title,
  description: seoData.help.description,
  keywords: seoData.help.keywords,
  alternates: {
    canonical: '/help',
  },
  openGraph: {
    title: seoData.help.title,
    description: seoData.help.description,
    url: '/help',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.help.title,
    description: seoData.help.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.help.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
