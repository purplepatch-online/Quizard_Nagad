"use client";

import Image from "next/image";

const passthroughImageLoader = ({ src }) => src;

export default function ContentHeroImage({ src, alt }) {
  return <Image loader={passthroughImageLoader} src={src} alt={alt} width={1200} height={675} unoptimized className="h-auto max-h-[520px] w-full object-cover" priority />;
}
