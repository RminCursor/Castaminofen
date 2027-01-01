import { expect, test, type Page } from '@playwright/test';
import {
  installWorkerFetchInstrumentation,
  readWorkerFetchInstrumentation,
  restoreWorkerFetchInstrumentation
} from './storage-test-harness';

const REMOTE = 'http://localhost:9000/audio-local/failure-injection.wav';
const VALID_WAV = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
  0x66, 0x6d, 0x74, 0x20, 0x10, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
  0x44, 0xac, 0x00, 0x00, 0x88, 0x58, 0x01, 0x00, 0x02, 0x00, 0x10, 0x00,
  0x64, 0x61, 0x74, 0x61, 0x00, 0x00, 0x00, 0x00
]);

async function ready(page: Page) {
  await page.goto('/fa');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
}

async function cacheAudio(page: Page, url: string) {
  return page.evaluate(async (audioUrl) => {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (!worker) throw new Error('No active worker');
    return new Promise<{ ok?: boolean; error?: string; loaded?: number; __states?: Array<Record<string, unknown>> }>((resolve) => {
      const channel = new MessageChannel();
      const states: Array<Record<string, unknown>> = [];
      channel.port1.onmessage = (event) => {
        states.push(event.data);
        if (typeof event.data?.ok === 'boolean') resolve({ ...event.data, __states: states });
      };
      worker.postMessage({ type: 'CACHE_AUDIO', url: audioUrl, operationId: 'r01-network-retry' }, [channel.port2]);
    });
  }, url);
}

test.describe('controlled offline download failures', () => {
  test('HTTP 500 retries exactly twice then caches the successful response', async ({ page, context }) => {
    let requests = 0;
    await context.route(REMOTE, async (route) => {
      requests += 1;
      await route.fulfill({
        status: requests <= 2 ? 500 : 200,
        headers: { 'content-type': 'audio/wav', 'content-length': String(VALID_WAV.length), 'access-control-allow-origin': '*' },
        body: requests <= 2 ? '' : VALID_WAV
      });
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(true);
    expect(requests).toBe(3);
    const cached = await page.evaluate(async (url) => Boolean(await (await caches.open('castaminofen-audio-v1')).match(url)), REMOTE);
    expect(cached).toBe(true);
  });

  test('HTTP 403 does not retry', async ({ page, context }) => {
    let requests = 0;
    await context.route(REMOTE, async (route) => {
      requests += 1;
      await route.fulfill({
        status: 403,
        headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
        body: ''
      });
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(false);
    expect(requests).toBe(1);
  });

  test('network interruption retries and recovers', async ({ page, context }) => {
    let requests = 0;
    await context.route(REMOTE, async (route) => {
      requests += 1;
      if (requests === 1) {
        await route.abort('internetdisconnected');
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav', 'content-length': String(VALID_WAV.length), 'access-control-allow-origin': '*' },
        body: VALID_WAV
      });
    });
    await ready(page);
    const worker = context.serviceWorkers()[0];
    if (!worker) throw new Error('No service worker');
    await installWorkerFetchInstrumentation(worker);
    try {
    const result = await cacheAudio(page, REMOTE);
    const states = result.__states ?? [];
    expect(result.ok).toBe(true);
    expect(requests).toBe(2);
    expect(states.some((state) => state.state === 'retry_wait' && state.attempt === 1)).toBe(true);
    expect(states.some((state) => state.ok === true)).toBe(true);
    const fetchLog = (await readWorkerFetchInstrumentation(worker)).filter((entry) => entry.url === REMOTE);
    expect(fetchLog).toHaveLength(2);
    expect(fetchLog[0]?.result).toBe('rejection');
    expect(fetchLog[0]?.errorName).toBeTruthy();
    expect(fetchLog[1]?.result).toBe('response');
    expect(fetchLog[1]?.status).toBe(200);
    const cached = await page.evaluate(async (url) => {
      const response = await (await caches.open('castaminofen-audio-v1')).match(url);
      return response ? Number(response.headers.get('content-length') || 0) : 0;
    }, REMOTE);
    expect(cached).toBe(VALID_WAV.length);
    } finally {
      await restoreWorkerFetchInstrumentation(worker);
    }
  });

  for (const status of [403, 404, 500, 502, 503]) {
    test(`HTTP ${status} rejects without caching`, async ({ page, context }) => {
      await context.route(REMOTE, async (route) => {
        await route.fulfill({
          status,
          headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
          body: ''
        });
      });
      await ready(page);
      const result = await cacheAudio(page, REMOTE);
      expect(result.ok).toBe(false);
      expect(result.error).toContain(String(status));
      const cached = await page.evaluate(async (url) => Boolean(await (await caches.open('castaminofen-audio-v1')).match(url)), REMOTE);
      expect(cached).toBe(false);
    });
  }

  test('empty response rejects without caching', async ({ page, context }) => {
    await context.route(REMOTE, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav', 'content-length': '0', 'access-control-allow-origin': '*' },
        body: ''
      });
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('empty');
  });

  test('invalid content type rejects without caching', async ({ page, context }) => {
    await context.route(REMOTE, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/html', 'content-length': '10', 'access-control-allow-origin': '*' },
        body: 'not-audio'
      });
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('content type');
  });

  test('content-length mismatch rejects without caching', async ({ page, context }) => {
    await context.route(REMOTE, async (route) => {
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav', 'content-length': '999', 'access-control-allow-origin': '*' },
        body: Buffer.from('RIFF')
      });
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Incomplete');
  });

  test('network interruption rejects and leaves no cache', async ({ page, context }) => {
    await context.route(REMOTE, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      await route.abort('internetdisconnected');
    });
    await ready(page);
    const result = await cacheAudio(page, REMOTE);
    expect(result.ok).toBe(false);
    const cached = await page.evaluate(async (url) => Boolean(await (await caches.open('castaminofen-audio-v1')).match(url)), REMOTE);
    expect(cached).toBe(false);
  });
});
