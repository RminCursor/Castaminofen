import { expect, test } from '@playwright/test';

const REMOTE_AUDIO = 'https://audio.example.test/episode.wav';

function wavBytes(): Buffer {
  const sampleRate = 8000;
  const seconds = 2;
  const samples = sampleRate * seconds;
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i += 1) buffer.writeInt16LE(Math.sin(i / 20) * 12000, 44 + i * 2);
  return buffer;
}

test('service worker caches and decodes audio through synthetic offline route', async ({ page, context }) => {
  await context.route(REMOTE_AUDIO, async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'audio/wav',
        'content-length': String(wavBytes().length),
        'accept-ranges': 'bytes',
        'access-control-allow-origin': '*'
      },
      body: wavBytes()
    });
  });
  await page.goto('/fa');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const cached = await page.evaluate(async (url) => {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (!worker) throw new Error('Service worker inactive');
    const result = await new Promise<{ ok?: boolean; error?: string; loaded?: number }>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        if (event.data?.ok !== undefined || event.data?.error) resolve(event.data);
      };
      worker.postMessage({ type: 'CACHE_AUDIO', url }, [channel.port2]);
    });
    if (!result.ok) throw new Error(result.error || 'Download failed');
    const cache = await caches.open('castaminofen-audio-v1');
    return Boolean(await cache.match(url));
  }, REMOTE_AUDIO);
  expect(cached).toBe(true);
  await context.setOffline(true);
  const playback = await page.evaluate(async (url) => {
    const audio = document.createElement('audio');
    audio.muted = true;
    audio.preload = 'auto';
    audio.src = `/__offline_audio__?url=${encodeURIComponent(url)}`;
    audio.load();
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('metadata timeout')), 10_000);
      audio.onloadedmetadata = () => { window.clearTimeout(timeout); resolve(); };
      audio.onerror = () => { window.clearTimeout(timeout); reject(new Error('audio decode failed')); };
    });
    const duration = audio.duration;
    await audio.play();
    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 500);
      audio.onplaying = () => { window.clearTimeout(timeout); resolve(); };
    });
    audio.onseeked = null;
    audio.currentTime = 1;
    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 500);
      audio.onseeked = () => { window.clearTimeout(timeout); resolve(); };
    });
    const seeked = audio.currentTime;
    return { duration, seeked, src: audio.currentSrc };
  }, REMOTE_AUDIO);
  expect(playback.duration).toBeGreaterThan(1);
  expect(playback.seeked).toBeGreaterThanOrEqual(0.9);
  expect(playback.src).toContain('/__offline_audio__');
});
