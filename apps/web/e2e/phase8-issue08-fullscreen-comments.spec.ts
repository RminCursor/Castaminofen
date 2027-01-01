import { expect, test, type Page } from '@playwright/test';

const listenerEmail = process.env.ACCEPTANCE_LISTENER_EMAIL;
const listenerPassword = process.env.ACCEPTANCE_LISTENER_PASSWORD;
const episodeId = 'cmyc1c7ba00032y4p2vghu4yy';
test.setTimeout(120_000);

async function login(page: Page): Promise<void> {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  await page.goto('/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(listenerEmail);
  await page.getByLabel('گذرواژه').fill(listenerPassword);
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('**/fa');
}

async function currentTime(page: Page): Promise<number> {
  const text = await page.locator('.player-time').first().textContent().catch(() => '');
  const parts = (text ?? '').split('/')[0]?.trim().split(':').map(Number) ?? [];
  return parts.length === 2 ? parts[0]! * 60 + parts[1]! : parts.length === 3 ? parts[0]! * 3600 + parts[1]! * 60 + parts[2]! : -1;
}

for (const viewport of [
  { name: '390x844', width: 390, height: 844 },
  { name: '360x800', width: 360, height: 800 },
  { name: 'Desktop', width: 1280, height: 720 },
]) {
  test(`Issue 08 fullscreen comments real ${viewport.name} audio, persistence and seek`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await login(page);
    await page.goto(`/fa/episodes/${episodeId}`);
    await page.locator('#main-content .episode-header-play').first().click();
    await expect.poll(async () => currentTime(page)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
    await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
    const before = await currentTime(page);
    await page.getByRole('button', { name: 'دیدگاه‌ها', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'دیدگاه‌ها' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
    await expect.poll(async () => currentTime(page)).toBeGreaterThanOrEqual(before);
    const body = `phase9 fullscreen ${viewport.name} ${Date.now()}`;
    const post = page.waitForResponse((response) => response.url().includes(`/social/episodes/${episodeId}/comments`) && response.request().method() === 'POST');
    const commentsDialog = page.getByRole('dialog', { name: 'دیدگاه‌ها' });
    await commentsDialog.getByPlaceholder('نظرت درباره این لحظه چیست؟').fill(body);
    await commentsDialog.getByRole('button', { name: 'ثبت در', exact: true }).click();
    const postResponse = await post;
    expect(postResponse.status()).toBe(201);
    const postBody = await postResponse.json() as { data?: { timestampSeconds?: number } };
    const timestamp = postBody.data?.timestampSeconds;
    expect(timestamp).toBeGreaterThanOrEqual(0);
    await expect(page.getByText(body, { exact: true })).toBeVisible();
    await commentsDialog.locator('.player-fullscreen-comments__sheet header button').click();
    await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
    await page.getByRole('button', { name: 'دیدگاه‌ها', exact: true }).click();
    await expect(page.getByText(body, { exact: true })).toBeVisible();
    await page.getByText(body, { exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'دیدگاه‌ها' })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
    await expect.poll(async () => currentTime(page)).toBeGreaterThanOrEqual(timestamp! - 1);
    await expect.poll(async () => currentTime(page)).toBeLessThanOrEqual(timestamp! + 2);
  });
}

test('Issue 08 paused fullscreen comments remain paused', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto(`/fa/episodes/${episodeId}`);
  await page.locator('#main-content .episode-header-play').first().click();
  await expect.poll(async () => currentTime(page)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await page.locator('.player-expanded').getByRole('button', { name: 'مکث', exact: true }).click();
  const pausedBefore = await currentTime(page);
  await page.getByRole('button', { name: 'دیدگاه‌ها', exact: true }).click();
  const body = `phase9 paused ${Date.now()}`;
  const commentsDialog = page.getByRole('dialog', { name: 'دیدگاه‌ها' });
  await commentsDialog.getByPlaceholder('نظرت درباره این لحظه چیست؟').fill(body);
  await commentsDialog.getByRole('button', { name: 'ثبت در', exact: true }).click();
  await expect(page.getByText(body, { exact: true })).toBeVisible();
  await commentsDialog.locator('.player-fullscreen-comments__sheet header button').click();
  await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
  await expect(page.locator('.player-expanded').getByRole('button', { name: 'پخش', exact: true })).toBeVisible();
  await expect.poll(async () => currentTime(page)).toBeGreaterThanOrEqual(pausedBefore - 1);
  await expect.poll(async () => currentTime(page)).toBeLessThanOrEqual(pausedBefore + 1);
});
