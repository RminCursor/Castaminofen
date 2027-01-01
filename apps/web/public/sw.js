const SHELL_CACHE = 'castaminofen-shell-v3';
const PAGE_CACHE = 'castaminofen-pages-v1';
const STATIC_CACHE = 'castaminofen-static-v1';
const AUDIO_CACHE = 'castaminofen-audio-v1';
const OFFLINE_URL = '/offline.html';
const OFFLINE_ASSETS = [OFFLINE_URL, '/fa', '/brand/mascot.png', '/icon-192.png', '/icon-512.png'];
const MAX_AUDIO_BYTES = 250 * 1024 * 1024;
const AUDIO_RETRY_DELAYS_MS = [250, 500];
const AUDIO_FETCH_TIMEOUT_MS = 30 * 1000;
const RETRYABLE_HTTP_STATUSES = new Set([500, 502, 503, 504]);
const audioDownloads = new Map();
const cancelledAudioUrls = new Set();
const parseRange = (value, size) => {
  if (!value) return { kind: 'none' };
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return { kind: 'invalid' };
  if (match[1] && match[2]) {
    const start = Number(match[1]);
    const end = Number(match[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) return { kind: 'invalid' };
    return { kind: 'range', start, end: Math.min(end, size - 1) };
  }
  if (match[1]) {
    const start = Number(match[1]);
    if (!Number.isSafeInteger(start) || start < 0 || start >= size) return { kind: 'invalid' };
    return { kind: 'range', start, end: size - 1 };
  }
  const suffix = Number(match[2]);
  if (!Number.isSafeInteger(suffix) || suffix <= 0) return { kind: 'invalid' };
  return { kind: 'range', start: Math.max(0, size - suffix), end: size - 1 };
};
const isValidAudioContentType = (value) => {
  const type = (value || '').split(';', 1)[0].trim().toLowerCase();
  return type.startsWith('audio/') || type === 'application/octet-stream';
};
const urlIsSameOrigin = (value) => { try { return new URL(value).origin === self.location.origin; } catch { return false; } };
const postState = (port, state, details = {}) => port.postMessage({ state, ...details });
const isRetryableNetworkError = (error) => error instanceof Error && (
  error.name === 'AbortError'
  || error.name === 'TimeoutError'
  || error.name === 'TypeError'
  || /network|fetch|failed|load|connection|cors/i.test(error.message)
);
const wait = (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs));
const fetchAudioWithRetry = async (url, port, operationId) => {
  for (let attempt = 0; attempt <= AUDIO_RETRY_DELAYS_MS.length; attempt += 1) {
    if (cancelledAudioUrls.has(url)) throw new Error('Offline download cancelled.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AUDIO_FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < AUDIO_RETRY_DELAYS_MS.length) {
        postState(port, 'retry_wait', { operationId, attempt: attempt + 1, delayMs: AUDIO_RETRY_DELAYS_MS[attempt], status: response.status });
        await wait(AUDIO_RETRY_DELAYS_MS[attempt]);
        continue;
      }
      return response;
    } catch (error) {
      clearTimeout(timeout);
      if (cancelledAudioUrls.has(url)) throw new Error('Offline download cancelled.');
      if (isRetryableNetworkError(error) && attempt < AUDIO_RETRY_DELAYS_MS.length) {
        postState(port, 'retry_wait', { operationId, attempt: attempt + 1, delayMs: AUDIO_RETRY_DELAYS_MS[attempt], error: error.name });
        await wait(AUDIO_RETRY_DELAYS_MS[attempt]);
        continue;
      }
      throw error;
    }
  }
  throw new Error('Offline download retry limit reached.');
};
const downloadAudio = async (url, port, operationId) => {
  postState(port, 'downloading', { operationId });
  let response;
  try {
    response = await fetchAudioWithRetry(url, port, operationId);
  } catch (error) {
    if (error instanceof Error && error.message === 'Offline download cancelled.') throw error;
    throw new Error('This audio host does not allow cross-origin downloads. Enable CORS on the audio host to use offline listening.');
  }
  if (response.status !== 200) throw new Error(`Audio server must return a complete file (HTTP ${response.status}).`);
  postState(port, 'validating', { operationId });
  const length = Number(response.headers.get('content-length') || 0);
  if (!isValidAudioContentType(response.headers.get('content-type'))) throw new Error('Audio server returned an invalid content type.');
  if (length > MAX_AUDIO_BYTES) throw new Error('Episode exceeds the 250 MB offline download limit.');
  let blob;
  const total = length || null;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      if (loaded > MAX_AUDIO_BYTES) { await reader.cancel(); throw new Error('Episode exceeds the 250 MB offline download limit.'); }
      port.postMessage({ loaded, total, percent: total ? Math.min(99, Math.round(loaded / total * 100)) : null });
    }
    blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/mpeg' });
  } else {
    blob = await response.blob();
    port.postMessage({ loaded: blob.size, total: total || blob.size, percent: 99 });
  }
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('Episode exceeds the 250 MB offline download limit.');
  if (blob.size <= 0) throw new Error('Audio server returned an empty file.');
  if (length > 0 && blob.size !== length) throw new Error(`Incomplete audio response (${blob.size} of ${length} bytes).`);
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.delete('transfer-encoding');
  headers.set('content-length', String(blob.size));
  const cachedResponse = new Response(blob, { status: response.status, statusText: response.statusText, headers });
  postState(port, 'caching', { operationId });
  const cache = await caches.open(AUDIO_CACHE);
  await cache.put(url, cachedResponse);
  return blob.size;
};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(OFFLINE_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => (key.startsWith('castaminofen-shell-') || key.startsWith('castaminofen-pages-') || key.startsWith('castaminofen-static-')) && key !== SHELL_CACHE && key !== PAGE_CACHE && key !== STATIC_CACHE).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  const port = event.ports?.[0];
  const data = event.data;
  if (!port || typeof data?.url !== 'string') return;
  if (data.type === 'CACHE_AUDIO_CANCEL') {
    cancelledAudioUrls.add(data.url);
    postState(port, 'cancelled');
    return;
  }
  if (data.type !== 'CACHE_AUDIO') return;
  const operationId = typeof data.operationId === 'string' ? data.operationId : undefined;
  event.waitUntil((async () => {
    let normalizedKey;
    try {
      const url = new URL(data.url);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid audio URL.');
      if (url.username || url.password) throw new Error('Audio URLs containing credentials are not allowed.');
      const key = url.toString();
      normalizedKey = key;
      cancelledAudioUrls.delete(key);
      let task = audioDownloads.get(key);
      if (!task) {
        task = downloadAudio(key, port, operationId);
        audioDownloads.set(key, task);
      }
      const loaded = await task;
      port.postMessage({ ok: true, operationId, loaded, total: loaded });
    } catch (error) {
      const message = error instanceof Error && /quota|storage/i.test(error.name + error.message)
        ? 'Device storage is full. Remove an offline download and try again.'
        : error instanceof Error ? error.message : 'Offline download failed.';
      port.postMessage({ ok: false, operationId, error: message, state: error instanceof Error && error.message === 'Offline download cancelled.' ? 'cancelled' : 'failed' });
    } finally {
      if (normalizedKey && audioDownloads.get(normalizedKey)?.then) audioDownloads.delete(normalizedKey);
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.destination === 'audio') {
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO_CACHE);
      const url = new URL(request.url);
      const offlineUrl = url.pathname === '/__offline_audio__' ? url.searchParams.get('url') : null;
      const cached = await cache.match(offlineUrl ?? request.url);
      if (cached) {
        const range = request.headers.get('range');
        const size = Number(cached.headers.get('content-length') || 0);
        const parsed = parseRange(range, size);
        if (parsed.kind === 'none') return cached;
        if (parsed.kind === 'invalid' || !Number.isSafeInteger(size) || size <= 0) {
          return new Response(null, {
            status: 416,
            statusText: 'Range Not Satisfiable',
            headers: { 'content-range': `bytes */${size || 0}`, 'accept-ranges': 'bytes' }
          });
        }
        const { start, end } = parsed;
        const blob = await cached.blob();
        const slice = blob.slice(start, end + 1);
        const headers = new Headers(cached.headers);
        headers.set('content-range', `bytes ${start}-${end}/${size}`);
        headers.set('content-length', String(slice.size));
        headers.set('accept-ranges', 'bytes');
        return new Response(slice, { status: 206, statusText: 'Partial Content', headers });
      }
      if (offlineUrl) return Response.error();
      return fetch(request);
    })());
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const url = new URL(request.url);
      // Never persist authentication, administration, or API responses in the page cache.
      const privateRoute = /\/(?:login|register|admin|logout)(?:\/|$)/.test(url.pathname);
      const cache = await caches.open(PAGE_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok && !privateRoute && response.type !== 'opaque') {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        if (!privateRoute) {
          const exact = await caches.match(request);
          if (exact) return exact;
          const localePath = url.pathname.replace(/\/$/, '');
          const candidates = await cache.keys();
          const samePath = candidates.find((item) => new URL(item.url).pathname.replace(/\/$/, '') === localePath);
          if (samePath) return (await cache.match(samePath)) || (await caches.match(OFFLINE_URL)) || Response.error();
        }
        return (await caches.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }
  if (urlIsSameOrigin(request.url) && ['style', 'script', 'image', 'font'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});
