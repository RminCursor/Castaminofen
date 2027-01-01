import { chromium, expect, test, type Page } from '@playwright/test';
import { rmSync } from 'node:fs';

const REMOTE_AUDIO = 'http://localhost:9000/audio-local/phase32.wav';
const EMAIL = 'phase32.listener@example.test';
const PASSWORD = 'phase32-test-password';

async function login(page: Page) {
  await page.goto('http://localhost:3000/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(EMAIL);
  await page.getByLabel('گذرواژه').fill(PASSWORD);
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('http://localhost:3000/fa');
}

test('real UI download to library offline playback and seek', async ({ page, context }) => {
  await login(page);
  await page.goto('http://localhost:3000/fa/episodes/phase32-e2e-episode');
  await expect(page.getByRole('heading', { name: 'Phase 3.2 Test Episode' })).toBeVisible();
  await page.locator('.episode-header-play').click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  const download = page.getByRole('button', { name: 'ذخیره برای گوش دادن آفلاین' });
  await expect(download).toBeVisible();
  await download.click();
  await expect(page.getByRole('button', { name: 'برای گوش دادن آفلاین ذخیره شده' })).toBeVisible({ timeout: 30_000 });

  const cacheState = await page.evaluate(async (url) => {
    const cache = await caches.open('castaminofen-audio-v1');
    const response = await cache.match(url);
    const index = JSON.parse(localStorage.getItem('castaminofen.offlineEpisodes') ?? '[]') as Array<{
      id?: string;
      complete?: boolean;
      byteSize?: number;
      audioUrl?: string;
      savedAt?: string;
    }>;
    const item = index.find((entry) => entry.audioUrl === url);
    return {
      cached: Boolean(response),
      contentLength: response ? Number(response.headers.get('content-length') || 0) : 0,
      item
    };
  }, REMOTE_AUDIO);
  expect(cacheState.cached).toBe(true);
  expect(cacheState.contentLength).toBeGreaterThan(0);
  expect(cacheState.item?.id).toBe('phase32-e2e-episode');
  expect(cacheState.item?.complete).toBe(true);
  expect(cacheState.item?.byteSize).toBe(cacheState.contentLength);
  expect(cacheState.item?.savedAt).toBeTruthy();

  await page.goto('http://localhost:3000/fa/library');
  await expect(page.locator('.library-media-card').filter({ hasText: 'Phase 3.2 Test Episode' }).first()).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.offline-status-banner')).toContainText('شما آفلاین هستید');
  await expect(page.locator('.library-media-card').filter({ hasText: 'Phase 3.2 Test Episode' }).first()).toBeVisible();

  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url() === REMOTE_AUDIO) remoteRequests.push(request.url());
  });
  await page.locator('.library-media-card-play').filter({ hasText: 'Phase 3.2 Test Episode' }).click();
  await expect(page.getByRole('button', { name: 'مکث' })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => remoteRequests.length).toBe(0);

  const synthetic = await page.evaluate(() =>
    performance.getEntriesByType('resource').some((entry) => entry.name.includes('/__offline_audio__'))
  );
  expect(synthetic).toBe(true);

  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await page.getByRole('button', { name: '۱۵ ثانیه جلو' }).click();
  await page.waitForTimeout(500);
  const currentTime = await page.evaluate(() => document.querySelector<HTMLElement>('.player-time')?.textContent ?? '');
  expect(currentTime).toContain('0:10');
});

test('corrupt real UI audio rejects and cleans cache/index', async ({ page, context }) => {
  await context.route(REMOTE_AUDIO, async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'audio/wav',
        'content-length': '4',
        'access-control-allow-origin': '*'
      },
      body: Buffer.from('RIFF')
    });
  });
  await login(page);
  await page.goto('http://localhost:3000/fa/episodes/phase32-e2e-episode');
  await page.locator('.episode-header-play').click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  const download = page.getByRole('button', { name: 'ذخیره برای گوش دادن آفلاین' });
  await download.click();
  await expect(page.locator('.player-error').filter({ hasText: 'cannot be decoded' })).toBeVisible({ timeout: 15_000 });
  const state = await page.evaluate(async (url) => {
    const cache = await caches.open('castaminofen-audio-v1');
    const index = JSON.parse(localStorage.getItem('castaminofen.offlineEpisodes') ?? '[]') as Array<{ audioUrl?: string }>;
    return {
      cached: Boolean(await cache.match(url)),
      indexed: index.some((item) => item.audioUrl === url)
    };
  }, REMOTE_AUDIO);
  expect(state).toEqual({ cached: false, indexed: false });
});

test('browser restart preserves offline library playback and seek', async () => {
  const userDataDir = '/tmp/castaminofen-phase322-browser-restart';
  rmSync(userDataDir, { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    baseURL: 'http://localhost:3000',
    viewport: { width: 1280, height: 720 }
  });
  let page = context.pages()[0] ?? await context.newPage();
  await login(page);
  await page.goto('http://localhost:3000/fa/episodes/phase32-e2e-episode');
  await page.locator('.episode-header-play').click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await page.getByRole('button', { name: 'ذخیره برای گوش دادن آفلاین' }).click();
  await expect(page.getByRole('button', { name: 'برای گوش دادن آفلاین ذخیره شده' })).toBeVisible({ timeout: 30_000 });
  await page.goto('http://localhost:3000/fa/library');
  await expect(page.locator('.library-media-card').filter({ hasText: 'Phase 3.2 Test Episode' }).first()).toBeVisible();
  await context.close();

  const restarted = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    baseURL: 'http://localhost:3000',
    viewport: { width: 1280, height: 720 }
  });
  page = restarted.pages()[0] ?? await restarted.newPage();
  await page.goto('http://localhost:3000/fa');
  const controlled = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return Boolean(navigator.serviceWorker.controller);
  });
  if (!controlled) await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await restarted.setOffline(true);
  await page.goto('http://localhost:3000/fa/library');
  await expect(page.locator('.library-media-card').filter({ hasText: 'Phase 3.2 Test Episode' }).first()).toBeVisible();
  await page.locator('.library-media-card-play').filter({ hasText: 'Phase 3.2 Test Episode' }).click();
  await expect(page.getByRole('button', { name: 'مکث' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await page.getByRole('button', { name: '۱۵ ثانیه جلو' }).click();
  await page.waitForTimeout(500);
  const currentTime = await page.evaluate(() => document.querySelector<HTMLElement>('.player-time')?.textContent ?? '');
  expect(currentTime).toContain('0:10');
  await restarted.close();
  rmSync(userDataDir, { recursive: true, force: true });
});
