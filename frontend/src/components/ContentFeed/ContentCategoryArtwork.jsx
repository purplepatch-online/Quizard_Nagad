const motifs = {
  nature_travel: <><path d="M20 90 48 56l17 20 13-15 25 29" /><path d="M50 57c-2-20 7-34 24-43 3 20-3 34-24 43Z" /><path d="M51 57c-9-8-17-10-27-8 5 12 13 17 27 17M67 72c3-10 10-16 21-19-1 13-8 20-21 23" /><path d="M49 57 42 91" /></>,
  science_tech: <><rect x="35" y="35" width="50" height="50" rx="10" /><path d="M45 50h30v20H45zM50 58h20M50 64h12" /><path d="M45 25v10m15-10v10m15-10v10M45 85v10m15-10v10m15-10v10M25 45h10m-10 15h10m-10 15h10M85 45h10m-10 15h10m-10 15h10" /><circle cx="60" cy="60" r="3" /></>,
  mystery_exploration: <><circle cx="60" cy="60" r="37" /><circle cx="60" cy="60" r="25" /><path d="m60 34 7 20 20 6-20 7-7 20-7-20-20-7 20-6 7-20Z" /><circle cx="60" cy="60" r="4" /><path d="m86 34 2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7Z" /></>,
  economy_business: <><path d="M27 91V71h15v20M53 91V55h15v36M79 91V37h15v54" /><path d="m27 54 23-18 17 8 28-23" /><path d="M81 21h14v14" /><circle cx="35" cy="34" r="5" /><path d="M32 34h6m-3-3v6" /></>,
  earth_geography: <><circle cx="60" cy="60" r="39" /><path d="M21 60h78M60 21c12 11 18 24 18 39S72 88 60 99M60 21C48 32 42 45 42 60s6 28 18 39M28 42h64M28 78h64" /><path d="m43 45 8-7 7 3 2 8-6 5-1 8-9-3-5-8Zm26 18 9-3 8 6-4 8-9 2-5-6Z" fill="currentColor" stroke="none" opacity=".8" /></>,
  health_medicine: <><path d="M60 88 29 59C8 37 39 20 60 43c21-23 52-6 31 16L60 88Z" /><path d="M27 61h17l7-13 10 27 8-17 5 8h19" /><path d="M60 22v11m-5-6h10" /></>,
  bangladesh_current: <><path d="M41 28 56 22l12 8 9 1 3 10 11 8-5 10 2 12-11 7-8 15-12-5-8-12-12-5 2-12-8-10 8-8Z" /><path d="M34 49c10 3 15 2 22-2m-18 17c12-4 20-4 31 1m-24 10c9-3 16-2 22 3" /><circle cx="61" cy="56" r="8" fill="currentColor" stroke="none" opacity=".9" /></>,
  international_world: <><circle cx="60" cy="60" r="34" /><path d="M26 60h68M60 26c11 9 17 20 17 34S71 85 60 94M60 26C49 35 43 46 43 60s6 25 17 34M33 43h54M33 77h54" /><path d="M22 35c17-18 52-24 75-8M91 20l7 7-10 2" /><path d="m60 39 4 13 13 8-13 2-7 13-2-14-11-7 13-2 3-13Z" fill="currentColor" stroke="none" opacity=".85" /></>,
  history_heritage: <><path d="M23 48 60 25l37 23M29 48h62M34 48v35m17-35v35m18-35v35m17-35v35M26 86h68M22 94h76" /><path d="M54 37h12M57 34v8m6-8v8" /><circle cx="60" cy="20" r="4" /></>,
  canaan_to_gaza: <>
    <path d="M22 91h76M27 91V62h7v29m52 0V62h7v29" />
    <path d="M37 91V70h46v21M42 70c1-13 7-22 18-29 11 7 17 16 18 29" />
    <path d="M54 48c0-7 3-12 6-15 3 3 6 8 6 15M59 33v-5m0 0-3 3m3-3 3 3" />
    <path d="M47 91V79c0-5 4-8 8-8s8 3 8 8v12m-16-8h16M69 91V79c0-5 3-8 7-8s7 3 7 8v12" />
    <path d="M28 57V42h5v15m54 0V42h5v15M25 42l5-6 6 6m48 0 6-6 6 6" />
    <path d="M38 63h44" />
    <text x="60" y="108" textAnchor="middle" fill="currentColor" stroke="none" fontSize="8" fontWeight="700" letterSpacing="1.1">AL AQSA</text>
  </>,
};

export default function ContentCategoryArtwork({ categorySlug, className = "", accent }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 120 120"
      className={className}
      style={{ color: accent || "currentColor" }}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="60" cy="60" r="53" fill="white" fillOpacity=".09" stroke="white" strokeOpacity=".18" />
      {motifs[categorySlug] || motifs.mystery_exploration}
    </svg>
  );
}
