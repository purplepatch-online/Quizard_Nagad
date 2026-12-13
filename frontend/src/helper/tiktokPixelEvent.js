const toTikTokContents = (params) => {
  if (Array.isArray(params.contents)) {
    return params.contents.map((content) => ({
      content_id: String(content.content_id ?? content.id ?? ""),
      content_type: content.content_type ?? params.content_type,
      content_name: content.content_name ?? params.content_name,
      price: content.price ?? params.value,
      num_items: content.num_items ?? content.quantity ?? 1,
    })).filter((content) => content.content_id);
  }

  if (Array.isArray(params.content_ids)) {
    return params.content_ids
      .filter((contentId) => contentId != null)
      .map((contentId) => ({
        content_id: String(contentId),
        content_name: params.content_name,
        price: params.value,
        num_items: 1,
      }));
  }

  return undefined;
};

const normalizeTikTokParams = (params) => {
  const { content_ids, content_name, ...rest } = params;
  const contents = toTikTokContents(params);

  return {
    ...rest,
    ...(contents?.length ? { contents } : {}),
  };
};

const trackTikTokEvent = (eventName, params = {}, eventId = null, attempt = 0) => {
  if (typeof window === "undefined") return;

  if (typeof window.ttq?.track !== "function") {
    if (attempt < 20) {
      window.setTimeout(() => trackTikTokEvent(eventName, params, eventId, attempt + 1), 250);
    }
    return;
  }

  const options = eventId ? { event_id: String(eventId) } : undefined;
  window.ttq.track(eventName, normalizeTikTokParams(params), options);
};

export default trackTikTokEvent;
