import type { Page, Worker } from '@playwright/test';

export type Deferred<T> = {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
};

export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

export function createBarrier(participants: number) {
  let arrived = 0;
  const releases = Array.from({ length: participants }, () => createDeferred<void>());
  return {
    async arrive(index: number) {
      arrived += 1;
      if (arrived === participants) releases.forEach((release) => release.resolve(undefined));
      await releases[index]?.promise;
    },
    release() {
      releases.forEach((release) => release.resolve(undefined));
    }
  };
}

export function createExactCounter() {
  let count = 0;
  return {
    increment() { count += 1; },
    value() { return count; },
    reset() { count = 0; }
  };
}

export async function readCacheState(page: Page, cacheName: string, urls: string[]) {
  return page.evaluate(async ({ cacheName, urls }) => {
    const cache = await caches.open(cacheName);
    return Promise.all(urls.map(async (url) => {
      const response = await cache.match(url);
      return {
        url,
        present: Boolean(response),
        size: response ? Number(response.headers.get('content-length') || 0) : 0
      };
    }));
  }, { cacheName, urls });
}

export async function readIndexState(page: Page, ownerId?: string) {
  return page.evaluate((ownerId) => {
    const key = ownerId
      ? `castaminofen.offlineEpisodes.${ownerId}`
      : 'castaminofen.offlineEpisodes';
    const raw = localStorage.getItem(key);
    return { key, raw, entries: raw ? JSON.parse(raw) as unknown[] : [] };
  }, ownerId);
}

export async function workerCacheAudio(worker: Worker, url: string, operationId: string) {
  return worker.evaluate(async ({ url, operationId }) => {
    const registration = await navigator.serviceWorker.ready;
    const active = registration.active;
    if (!active) throw new Error('No active service worker');
    return new Promise<{
      ok?: boolean;
      error?: string;
      operationId?: string;
      states: Array<Record<string, unknown>>;
    }>((resolve, reject) => {
      const channel = new MessageChannel();
      const states: Array<Record<string, unknown>> = [];
      channel.port1.onmessage = (event) => {
        states.push(event.data);
        if (typeof event.data?.ok === 'boolean') {
          resolve({ ...event.data, states });
        }
      };
      channel.port1.onmessageerror = () => reject(new Error('Worker MessageChannel failed.'));
      active.postMessage({ type: 'CACHE_AUDIO', url, operationId }, [channel.port2]);
    });
  }, { url, operationId });
}
