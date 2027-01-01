import { expect, test } from '@playwright/test';

test('real MinIO WAV can be cached by service worker', async ({ page, context }) => {
  await page.goto('http://localhost:3000/fa');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const result = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (!worker) throw new Error('No active worker');
    return await new Promise<{ ok?: boolean; error?: string; loaded?: number }>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        if (event.data?.ok !== undefined || event.data?.error) resolve(event.data);
      };
      worker.postMessage({ type: 'CACHE_AUDIO', url: 'http://localhost:9000/audio-local/phase32.wav' }, [channel.port2]);
    });
  });
  expect(result.ok).toBe(true);
  expect(result.loaded).toBe(160044);
  await context.setOffline(true);
  const cached = await page.evaluate(async () => {
    const cache = await caches.open('castaminofen-audio-v1');
    const response = await cache.match('http://localhost:9000/audio-local/phase32.wav');
    return response ? Number(response.headers.get('content-length') || 0) : 0;
  });
  expect(cached).toBe(160044);
});
