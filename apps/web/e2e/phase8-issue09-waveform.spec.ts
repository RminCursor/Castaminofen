import { expect, test, type Page } from '@playwright/test';

const listenerEmail = process.env.ACCEPTANCE_LISTENER_EMAIL;
const listenerPassword = process.env.ACCEPTANCE_LISTENER_PASSWORD;
const waveformEpisodeId = '00a4b214-e8bd-447c-99e7-fdf847e89b0f';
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

test('Issue 09 real waveform API and frontend rendering', async ({ page }) => {
  await login(page);
  const apiResponse = await page.request.get(`http://127.0.0.1:4010/api/v1/catalog/episodes/${waveformEpisodeId}/waveform`);
  expect(apiResponse.status()).toBe(200);
  const apiBody = await apiResponse.json() as { data?: { status?: string; peaks?: number[]; durationSeconds?: number } };
  expect(apiBody.data?.status).toBe('ready');
  expect(apiBody.data?.peaks?.length).toBe(1600);
  expect(apiBody.data?.durationSeconds).toBe(3314);
  const duration = apiBody.data!.durationSeconds!;
  const commentBodies = [
    `phase9 marker start ${Date.now()}`,
    `phase9 marker middle ${Date.now()}`,
    `phase9 marker end ${Date.now()}`,
  ];
  const timestamps = [30, Math.floor(duration / 2), Math.floor(duration - 30)];
  const created: Array<{ id: string; timestampSeconds: number; body: string }> = [];
  for (let index = 0; index < timestamps.length; index += 1) {
    const response = await page.request.post(`http://127.0.0.1:4010/api/v1/social/episodes/${waveformEpisodeId}/comments`, {
      data: { timestampSeconds: timestamps[index], body: commentBodies[index] },
    });
    expect(response.status()).toBe(201);
    const body = await response.json() as { data?: { id?: string; timestampSeconds?: number } };
    expect(body.data?.id).toBeTruthy();
    expect(body.data?.timestampSeconds).toBe(timestamps[index]);
    created.push({ id: body.data!.id!, timestampSeconds: body.data!.timestampSeconds!, body: commentBodies[index]! });
  }

  await page.goto(`/fa/episodes/${waveformEpisodeId}`);
  await page.locator('#main-content .episode-header-play').first().click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
  await expect(page.locator('.player-waveform i').first()).toBeVisible({ timeout: 20_000 });
  const peaks = await page.locator('.player-waveform i').count();
  expect(peaks).toBeGreaterThan(0);
  expect(peaks).toBeLessThanOrEqual(220);
  await expect(page.locator('.player-progress-caption')).not.toContainText('در حال آماده‌سازی شکل موج صوتی');
  const markerCount = await page.locator('.player-progress-marker').count();
  expect(markerCount).toBeGreaterThanOrEqual(created.length);
  const markerPositions = await page.locator('.player-progress-marker').evaluateAll((nodes) => nodes.map((node) => ({
    left: (node as HTMLElement).style.insetInlineStart,
    title: node.getAttribute('title') ?? '',
  })));
  expect(markerPositions.every((item) => item.left.endsWith('%'))).toBe(true);
  for (const comment of created) {
    const marker = page.locator(`.player-progress-marker[title*="${comment.body}"]`);
    await expect(marker).toHaveCount(1);
    const position = parseFloat(await marker.evaluate((node) => (node as HTMLElement).style.insetInlineStart));
    const expected = (comment.timestampSeconds / duration) * 100;
    // Waveform layout is percentage-based; 1 percentage point tolerates CSS transform/padding rounding.
    expect(Math.abs(position - expected)).toBeLessThanOrEqual(1);
    await marker.click();
    await expect.poll(async () => currentTime(page)).toBeGreaterThanOrEqual(comment.timestampSeconds - 2);
    await expect.poll(async () => currentTime(page)).toBeLessThanOrEqual(comment.timestampSeconds + 2);
  }
  await page.reload();
  await page.goto(`/fa/episodes/${waveformEpisodeId}`);
  await page.locator('#main-content .episode-header-play').first().click();
  await page.getByRole('button', { name: 'باز کردن پخش‌کننده' }).click();
  await expect(page.getByRole('dialog', { name: 'پخش‌کنندهٔ کامل' })).toBeVisible();
  for (const comment of created) {
    await expect(page.locator(`.player-progress-marker[title*="${comment.body}"]`)).toHaveCount(1);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.locator('.player-waveform i').first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.player-waveform i').first()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.player-waveform i').first()).toBeVisible();
});
