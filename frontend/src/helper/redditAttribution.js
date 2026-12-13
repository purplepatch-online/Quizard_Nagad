const STORAGE_KEY = "reddit_attribution_v1";
const ATTRIBUTION_PARAMS = [
  "rdt_cid",
  "qcid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];

function readStoredAttribution() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function getCookieClickId() {
  const match = document.cookie.match(/(?:^|;\s*)_rdt_cid=([^;]+)/);
  if (!match) return "";

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function makeSafeLandingUrl(url, values) {
  const safeUrl = new URL(url.origin + url.pathname);
  ATTRIBUTION_PARAMS.forEach((key) => {
    if (values[key]) safeUrl.searchParams.set(key, values[key]);
  });
  return safeUrl.toString();
}

/** Preserve only campaign attribution values, never arbitrary URL query data. */
export function captureRedditAttribution() {
  if (typeof window === "undefined") return {};

  const url = new URL(window.location.href);
  const stored = readStoredAttribution();
  const values = { ...stored };
  let hasNewAttribution = false;

  ATTRIBUTION_PARAMS.forEach((key) => {
    const value = url.searchParams.get(key);
    if (value) {
      values[key] = value;
      hasNewAttribution = true;
    }
  });

  if (!values.rdt_cid) {
    const cookieClickId = getCookieClickId();
    if (cookieClickId) {
      values.rdt_cid = cookieClickId;
      hasNewAttribution = true;
    }
  }

  if (hasNewAttribution && (values.rdt_cid || values.utm_source?.toLowerCase() === "reddit")) {
    values.landing_url = makeSafeLandingUrl(url, values);
    values.captured_at = values.captured_at || new Date().toISOString();
  }

  try {
    if (Object.keys(values).length) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    }
  } catch {
    // Tracking should never prevent a page or checkout from working.
  }

  return values;
}

export function getRedditAttributionPayload() {
  const values = captureRedditAttribution();
  return {
    reddit_rdt_cid: values.rdt_cid || "",
    reddit_qcid: values.qcid || "",
    reddit_utm_source: values.utm_source || "",
    reddit_utm_medium: values.utm_medium || "",
    reddit_utm_campaign: values.utm_campaign || "",
    reddit_utm_content: values.utm_content || "",
    reddit_utm_term: values.utm_term || "",
    reddit_landing_url: values.landing_url || "",
  };
}

export function installRedditSubscriptionAttributionInterceptor(axios) {
  if (typeof window === "undefined" || axios.__redditAttributionInterceptorId !== undefined) return;

  axios.__redditAttributionInterceptorId = axios.interceptors.request.use((config) => {
    try {
      const requestUrl = new URL(config.url || "", window.location.origin);
      if (requestUrl.pathname.endsWith("/subscription/create/") &&
          config.data && typeof config.data === "object" && !(config.data instanceof FormData)) {
        config.data = { ...config.data, ...getRedditAttributionPayload() };
      }
    } catch {
      // Keep the original request untouched if URL parsing or storage fails.
    }
    return config;
  });
}
