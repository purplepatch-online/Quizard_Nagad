import { seoData } from "../../helper/seoData";

export const metadata = {
  title: seoData.campaign.title,
  description: seoData.campaign.description,
  keywords: seoData.campaign.keywords,
  alternates: {
    canonical: '/campaign',
  },
  openGraph: {
    title: seoData.campaign.title,
    description: seoData.campaign.description,
    url: '/campaign',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: seoData.campaign.title,
    description: seoData.campaign.description,
  }
};

export default function Layout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoData.campaign.jsonLd || {}) }}
      />
      {children}
    </>
  );
}
