const TTL_MS = 5 * 60 * 1000;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_CACHE_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 128;

function allowedSource(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const legacy = url.hostname === 'dotnet.quizard.live' && /^\/(images|media)\//.test(url.pathname);
    const uploaded = url.hostname === 's3.quizard.live' && url.pathname.startsWith('/quizard-images/avatars/');
    return legacy || uploaded ? url.href : null;
  } catch { return null; }
}

function safeFallback(value) {
  return /^\/avatar1\.png$/.test(value || '') ||
    /^\/_next\/static\/media\/avatar(?:10|[1-9])\.[a-zA-Z0-9_-]+\.png$/.test(value || '')
    ? value : '/avatar1.png';
}

// Only approved public avatar stores are fetched. Redirects are not followed.
// The cache includes misses and shares concurrent requests across all views.
export function createAvatarHandler({ fetchImage = fetch, now = Date.now } = {}) {
  const cache = new Map();
  const pending = new Map();
  let cacheBytes = 0;

  async function load(source) {
    try {
      const response = await fetchImage(source, {
        redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
      });
      const type = response.headers.get('content-type')?.split(';')[0];
      if (!response.ok || !['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'].includes(type) ||
          Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES || !response.body) {
        await response.body?.cancel();
        return null;
      }
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_IMAGE_BYTES) { await reader.cancel(); return null; }
        chunks.push(value);
      }
      if (!size) return null;
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      return { bytes, type };
    } catch { return null; }
  }

  async function resolve(source) {
    const existing = cache.get(source);
    if (existing?.expires > now()) return existing.image;
    if (existing) { cacheBytes -= existing.image?.bytes.byteLength || 0; cache.delete(source); }
    if (pending.has(source)) return pending.get(source);
    if (pending.size >= MAX_ENTRIES) return null;
    const task = load(source).then(image => {
      cache.set(source, { image, expires: now() + TTL_MS });
      cacheBytes += image?.bytes.byteLength || 0;
      while (cache.size > MAX_ENTRIES || cacheBytes > MAX_CACHE_BYTES) {
        const key = cache.keys().next().value;
        cacheBytes -= cache.get(key).image?.bytes.byteLength || 0;
        cache.delete(key);
      }
      return image;
    }).finally(() => pending.delete(source));
    pending.set(source, task);
    return task;
  }

  return async function GET(request) {
    const params = new URL(request.url).searchParams;
    const source = allowedSource(params.get('src'));
    const image = source ? await resolve(source) : null;
    const headers = { 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' };
    if (!image) return new Response(null, {
      status: 307, headers: { ...headers, Location: safeFallback(params.get('fallback')) },
    });
    return new Response(image.bytes, { headers: { ...headers, 'Content-Type': image.type } });
  };
}
