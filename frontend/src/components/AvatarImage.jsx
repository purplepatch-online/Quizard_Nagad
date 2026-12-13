"use client";

import Image from "next/image";
import { useState } from "react";

// Share failures across navbar, sidebar, leaderboards and admin views.
// Retry on a later mount after five minutes so temporary failures can recover.
const failedAvatars = new Map();
const FAILURE_TTL_MS = 5 * 60 * 1000;
const MAX_FAILURES = 200;
const sourceKey = (src) => typeof src === "string" ? src : src?.src;

function isKnownFailure(src) {
  const key = sourceKey(src);
  const expires = failedAvatars.get(key);
  if (!expires) return false;
  if (expires <= Date.now()) {
    failedAvatars.delete(key);
    return false;
  }
  return true;
}

export default function AvatarImage({ src, alt = "User avatar", quality = 80, onError, fallbackSrc = "/avatar1.png", placeholder, blurDataURL, ...props }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const imageSrc = !src || failedSrc === src || isKnownFailure(src) ? fallbackSrc : src;
  const isLocalPreview = typeof imageSrc === "string" && /^(blob:|data:)/.test(imageSrc);
  const isRemote = typeof imageSrc === "string" && /^https?:\/\//i.test(imageSrc);
  const renderedSrc = isRemote
    ? `/api/avatar?${new URLSearchParams({ src: imageSrc, fallback: sourceKey(fallbackSrc) || "/avatar1.png" })}`
    : imageSrc;

  return (
    <Image
      {...props}
      src={renderedSrc}
      alt={alt}
      quality={quality}
      unoptimized={isLocalPreview || isRemote}
      onError={(event) => {
        if (sourceKey(imageSrc) !== sourceKey(fallbackSrc)) {
          const key = sourceKey(src);
          if (key) {
            failedAvatars.delete(key);
            failedAvatars.set(key, Date.now() + FAILURE_TTL_MS);
            if (failedAvatars.size > MAX_FAILURES) failedAvatars.delete(failedAvatars.keys().next().value);
          }
          setFailedSrc(src);
          onError?.(event);
        }
      }}
    />
  );
}
