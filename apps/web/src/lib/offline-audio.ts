import { browserOfflineStorageAdapter, createOfflineIndexStore, type OfflineIndexEntry } from './offline-index-store';

const DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;
const AUDIO_CACHE = 'castaminofen-audio-v1';
const OFFLINE_AUDIO_ROUTE = '/__offline_audio__';
const INVALID_AUDIO_MESSAGE = 'The downloaded file is empty or cannot be decoded as audio.';

export type OfflineEpisode = OfflineIndexEntry & {
  id: string;
  title: string;
  podcastTitle: string;
  podcastSlug: string;
  audioUrl: string;
  artworkUrl?: string | null;
  author?: string | null;
  creatorName?: string | null;
  durationSeconds?: number | null;
  complete?: boolean;
  byteSize?: number | null;
};

const offlineIndexStore = createOfflineIndexStore<OfflineEpisode>(browserOfflineStorageAdapter);

export function deduplicateOfflineEpisodes(entries: OfflineEpisode[]): OfflineEpisode[] {
  const seen = new Set<string>();
  return entries.filter((item) => {
    if (seen.has(item.audioUrl)) return false;
    seen.add(item.audioUrl);
    return true;
  });
}

export type OfflineDownloadProgress = { loaded: number; total: number | null; percent: number | null };

const downloadPromises = new Map<string, Promise<void>>();
export async function downloadEpisodeOffline(episode: Omit<OfflineEpisode, 'savedAt'>, onProgress?: (progress: OfflineDownloadProgress) => void, ownerId?: string): Promise<void> {
  const existing = downloadPromises.get(episode.audioUrl);
  if (existing) return existing;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('Offline downloads require an installed PWA-capable browser.');
  }
  if (process.env.NODE_ENV !== 'production') throw new Error('Offline downloads are available in the production PWA build.');
  const task = (async () => {
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.active ?? navigator.serviceWorker.controller;
  if (!worker) throw new Error('Offline service worker is not active. Reload the app and try again.');
  const loaded = await new Promise<number>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error('Offline download timed out.'));
    }, DOWNLOAD_TIMEOUT_MS);
    channel.port1.onmessage = (event: MessageEvent<{ ok?: boolean; error?: string; loaded?: number; total?: number | null; percent?: number | null }>) => {
      if (event.data?.ok === undefined && !event.data?.error) { onProgress?.({ loaded: event.data.loaded ?? 0, total: event.data.total ?? null, percent: event.data.percent ?? null }); return; }
      window.clearTimeout(timeout);
      channel.port1.close();
      if (event.data?.ok) { onProgress?.({ loaded: event.data.loaded ?? 0, total: event.data.total ?? null, percent: 100 }); resolve(event.data.loaded ?? 0); }
      else reject(new Error(event.data?.error || 'Unable to save this episode offline.'));
    };
    worker.postMessage({ type: 'CACHE_AUDIO', url: episode.audioUrl }, [channel.port2]);
  });

  const valid = await verifyOfflineAudio(episode.audioUrl);
  if (!valid) {
    const cache = await caches.open(AUDIO_CACHE);
    await cache.delete(episode.audioUrl);
    throw new Error(INVALID_AUDIO_MESSAGE);
  }
  const saved: OfflineEpisode = { ...episode, complete: true, byteSize: loaded, savedAt: new Date().toISOString(), ownerId };
  try {
    await offlineIndexStore.enqueueIndexWrite((index) => [saved, ...index.filter((item) => item.id !== episode.id)], ownerId);
  } catch (error) {
    let cleanupError: unknown;
    try {
      const cache = await caches.open(AUDIO_CACHE);
      await cache.delete(episode.audioUrl);
    } catch (cause) {
      cleanupError = cause;
    }
    const message = error instanceof Error && /quota|storage/i.test(error.message)
      ? 'Device storage is full. Remove an offline download and try again.'
      : 'Unable to save the offline episode index.';
    throw new Error(cleanupError ? `${message} Cache cleanup also failed.` : message);
  }
  window.dispatchEvent(new Event('castaminofen:offline-updated'));
  })();
  downloadPromises.set(episode.audioUrl, task);
  try { await task; } finally { if (downloadPromises.get(episode.audioUrl) === task) downloadPromises.delete(episode.audioUrl); }
}

export async function isEpisodeAvailableOffline(url: string, ownerId?: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(AUDIO_CACHE);
  const response = await cache.match(url);
  if (!response) return false;
  const headerSize = Number(response.headers.get('content-length') || 0);
  if (headerSize <= 0) return false;
  const index = offlineIndexStore.readIndex(ownerId);
  const item = index.find((entry) => entry.audioUrl === url);
  if (!item) return false;
  if (item.complete !== true) return false;
  if (typeof item.byteSize !== 'number' || !Number.isFinite(item.byteSize) || item.byteSize <= 0) return false;
  return item.byteSize === headerSize ? verifyOfflineAudio(url) : false;
}

async function verifyOfflineAudio(url: string): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  return new Promise<boolean>((resolve) => {
    const audio = document.createElement('audio');
    const timeout = window.setTimeout(() => {
      audio.removeAttribute('src');
      audio.load();
      resolve(false);
    }, 8_000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const valid = Number.isFinite(audio.duration) && audio.duration > 0;
      audio.removeAttribute('src');
      audio.load();
      resolve(valid);
    };
    audio.onerror = () => {
      window.clearTimeout(timeout);
      audio.removeAttribute('src');
      audio.load();
      resolve(false);
    };
    audio.src = getOfflineAudioUrl(url);
    audio.load();
  });
}

export function listOfflineEpisodes(ownerId?: string): OfflineEpisode[] {
  return offlineIndexStore.readIndex(ownerId).filter((item) => item.complete === true);
}

export async function listValidOfflineEpisodes(ownerId?: string): Promise<OfflineEpisode[]> {
  const rawEntries = offlineIndexStore.readRawIndex(ownerId);
  const entries = rawEntries.filter((item): item is OfflineEpisode => Boolean(
    item && typeof item === 'object'
    && typeof (item as OfflineEpisode).id === 'string'
    && typeof (item as OfflineEpisode).title === 'string'
    && typeof (item as OfflineEpisode).podcastTitle === 'string'
    && typeof (item as OfflineEpisode).podcastSlug === 'string'
    && typeof (item as OfflineEpisode).audioUrl === 'string'
    && typeof (item as OfflineEpisode).savedAt === 'string'
  )).filter((item) => item.complete === true);
  const valid = await Promise.all(entries.map(async (item) => (
    await isEpisodeAvailableOffline(item.audioUrl, ownerId).catch(() => false) ? item : null
  )));
  const validEntries = deduplicateOfflineEpisodes(valid.filter((item): item is OfflineEpisode => Boolean(item)));
  const validUrls = new Set(validEntries.map((item) => item.audioUrl));
  const indexUrls = new Set(entries.map((item) => item.audioUrl));
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(AUDIO_CACHE);
    const keys = await cache.keys();
    await Promise.all(keys.map(async (request) => {
      const url = request.url;
      if (!indexUrls.has(url) && !downloadPromises.has(url)) {
        const deleted = await cache.delete(request);
        if (!deleted) throw new Error(`Unable to remove orphan offline cache entry: ${url}`);
      }
    }));
  }
  if (validUrls.size !== entries.length || rawEntries.length !== entries.length) {
    await offlineIndexStore.enqueueIndexWrite((index) => {
      const seen = new Set<string>();
      return index.filter((item) => {
        if (!validUrls.has(item.audioUrl) || seen.has(item.audioUrl)) return false;
        seen.add(item.audioUrl);
        return true;
      });
    }, ownerId);
  }
  return validEntries;
}

export function getOfflineAudioUrl(url: string): string {
  return `${OFFLINE_AUDIO_ROUTE}?url=${encodeURIComponent(url)}`;
}

export async function removeOfflineEpisode(id: string, url: string, ownerId?: string): Promise<void> {
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(AUDIO_CACHE);
    await cache.delete(url);
  }
  await offlineIndexStore.enqueueIndexWrite((index) => index.filter((item) => item.id !== id), ownerId);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('castaminofen:offline-updated'));
}
