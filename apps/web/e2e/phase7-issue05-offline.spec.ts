import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const listenerEmail = process.env.ACCEPTANCE_LISTENER_EMAIL;
const listenerPassword = process.env.ACCEPTANCE_LISTENER_PASSWORD;
const episodeIds = ['cmyc1c7ba00032y4p2vghu4yy', 'cmyc1c7dd00042y4p9u9b4en1'];
const audioUrls = [
  'http://127.0.0.1:9010/acceptance-local/acceptance/episode-1.wav',
  'http://127.0.0.1:9010/acceptance-local/acceptance/episode-2.wav',
];
test.setTimeout(120_000);

async function login(page: Page): Promise<void> {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  await page.goto('/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(listenerEmail);
  await page.getByLabel('گذرواژه').fill(listenerPassword);
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('**/fa');
}

async function downloadEpisode(page: Page, id: string): Promise<void> {
  await page.goto(`/fa/episodes/${id}`);
  const episodePlay = page.locator('#main-content .episode-header-play').first();
  await expect(episodePlay).toBeVisible();
  await episodePlay.click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  const download = page.getByRole('button', { name: 'ذخیره برای گوش دادن آفلاین' });
  await expect(download).toBeVisible();
  await download.click();
  await expect(page.getByRole('button', { name: 'برای گوش دادن آفلاین ذخیره شده' })).toBeVisible({ timeout: 30_000 });
}

async function playbackState(page: Page): Promise<{ currentTime: number; paused: boolean }> {
  const text = await page.locator('.player-time').first().textContent().catch(() => '');
  const first = text?.split('/')[0]?.trim() ?? '';
  const parts = first.split(':').map(Number);
  const currentTime = parts.length === 2 ? (parts[0]! * 60) + parts[1]! : parts.length === 3 ? (parts[0]! * 3600) + (parts[1]! * 60) + parts[2]! : -1;
  return {
    currentTime,
    paused: await page.locator('button[aria-label="پخش"]').count() > 0,
  };
}

test('Issue 05 real two-episode offline download, restart and playback', async () => {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  const profile = await mkdtemp(join(tmpdir(), 'castaminofen-phase7-issue05-'));
  let context = await chromium.launchPersistentContext(profile, {
    headless: true,
    baseURL: 'http://127.0.0.1:3010',
    viewport: { width: 1280, height: 720 },
  });
  let page = context.pages()[0] ?? await context.newPage();
  await login(page);
  await downloadEpisode(page, episodeIds[0]!);
  await downloadEpisode(page, episodeIds[1]!);

  const cacheState = await page.evaluate(async (urls) => {
    const cache = await caches.open('castaminofen-audio-v1');
    const index = Object.entries(localStorage)
      .filter(([key]) => key === 'castaminofen.offlineEpisodes' || key.startsWith('castaminofen.offlineEpisodes.'))
      .flatMap(([, value]) => JSON.parse(value) as Array<{ audioUrl?: string; complete?: boolean; byteSize?: number }>);
    const rows = await Promise.all(urls.map(async (url) => {
      const response = await cache.match(url);
      const item = index.find((entry) => entry.audioUrl === url);
      return {
        url,
        cached: Boolean(response),
        bytes: response ? Number(response.headers.get('content-length') || 0) : 0,
        complete: item?.complete,
        indexedBytes: item?.byteSize,
      };
    }));
    return rows;
  }, audioUrls);
  expect(cacheState).toHaveLength(2);
  for (const row of cacheState) {
    expect(row.cached).toBe(true);
    expect(row.bytes).toBeGreaterThan(100_000);
    expect(row.complete).toBe(true);
    expect(row.indexedBytes).toBe(row.bytes);
  }

  await page.goto('/fa/library');
  const offlineSection = page.locator('#offline-downloads');
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 1' })).toBeVisible();
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 2' })).toBeVisible();
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await page.goto('/fa/library');
  await expect(page.locator('.offline-status-banner')).toContainText('شما آفلاین هستید');
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 1' })).toBeVisible();
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 2' })).toBeVisible();

  await offlineSection.locator('.library-media-card-play').filter({ hasText: 'Acceptance Episode 1' }).click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThan(0);
  await page.locator('.player-expanded').getByRole('button', { name: 'مکث', exact: true }).click();
  const paused = await playbackState(page);
  expect(paused.paused).toBe(true);
  await page.locator('.player-expanded').getByRole('button', { name: 'پخش', exact: true }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThan(paused.currentTime);
  await page.getByRole('button', { name: '۱۵ ثانیه جلو' }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThanOrEqual(10);
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeLessThanOrEqual(12);
  await page.keyboard.press('Escape');
  await offlineSection.locator('.library-media-card-play').filter({ hasText: 'Acceptance Episode 2' }).click();
  await expect(page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).filter({ hasText: 'Acceptance Episode 2' })).toBeVisible();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThan(0);
  await context.close();

  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    baseURL: 'http://127.0.0.1:3010',
    viewport: { width: 1280, height: 720 },
  });
  page = context.pages()[0] ?? await context.newPage();
  await context.setOffline(true);
  await page.goto('/fa');
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
  await page.goto('/fa/library');
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 1' })).toBeVisible();
  await expect(offlineSection.locator('.library-media-card').filter({ hasText: 'Acceptance Episode 2' })).toBeVisible();
  await offlineSection.locator('.library-media-card-play').filter({ hasText: 'Acceptance Episode 1' }).click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await offlineSection.locator('.library-media-card-play').filter({ hasText: 'Acceptance Episode 2' }).click();
  await expect(page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).filter({ hasText: 'Acceptance Episode 2' })).toBeVisible();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect.poll(async () => (await playbackState(page)).currentTime).toBeGreaterThan(0);
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
  await context.close();
  await rm(profile, { recursive: true, force: true });
});
