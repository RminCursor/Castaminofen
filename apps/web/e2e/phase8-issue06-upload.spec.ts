import { expect, test, type Page } from '@playwright/test';

const listenerEmail = process.env.ACCEPTANCE_LISTENER_EMAIL;
const listenerPassword = process.env.ACCEPTANCE_LISTENER_PASSWORD;
test.setTimeout(120_000);

async function login(page: Page): Promise<void> {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  await page.goto('/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(listenerEmail);
  await page.getByLabel('گذرواژه').fill(listenerPassword);
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('**/fa');
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+Xf8PAAAAAElFTkSuQmCC', 'base64');

async function upload(page: Page, kind: 'avatar' | 'cover', fixture: Buffer): Promise<{ objectKey: string; publicUrl: string }> {
  const uploadUrlRequest = page.waitForResponse((response) => response.url().includes(`/social/me/${kind}/upload-url`) && response.request().method() === 'POST');
  const confirmRequest = page.waitForResponse((response) => response.url().includes(`/social/me/${kind}/confirm`) && response.request().method() === 'POST');
  const input = page.locator(`input[type="file"][accept="image/jpeg,image/png,image/webp"]`).nth(kind === 'avatar' ? 1 : 0);
  await input.setInputFiles({ name: `${kind}.png`, mimeType: 'image/png', buffer: fixture });
  const uploadUrlResponse = await uploadUrlRequest;
  expect(uploadUrlResponse.status()).toBe(201);
  const uploadUrlBody = await uploadUrlResponse.json() as { data?: { objectKey?: string; uploadUrl?: string } };
  const objectKey = uploadUrlBody.data?.objectKey;
  expect(objectKey).toBeTruthy();
  const confirmResponse = await confirmRequest;
  expect(confirmResponse.status()).toBe(201);
  const confirmBody = await confirmResponse.json() as { data?: { avatarUrl?: string } };
  expect(confirmBody.data?.avatarUrl).toBeTruthy();
  await expect(page.locator(kind === 'avatar' ? '.profile-owner-avatar-preview' : '.profile-owner-cover-preview')).toBeVisible();
  return { objectKey: objectKey!, publicUrl: confirmBody.data!.avatarUrl! };
}

test('Issue 06 real avatar and cover upload, replacement and persistence', async ({ page, context }) => {
  await login(page);
  await page.goto('/fa/dashboard');
  await page.getByRole('button', { name: 'حساب', exact: true }).click();
  await expect(page.getByLabel('ویرایش تصویر پروفایل')).toBeVisible();
  await expect(page.getByLabel('ویرایش تصویر کاور')).toBeVisible();

  const avatar1 = await upload(page, 'avatar', PNG);
  const cover1 = await upload(page, 'cover', PNG);
  await page.reload();
  await page.getByRole('button', { name: 'حساب', exact: true }).click();
  await expect(page.locator('.profile-owner-avatar-preview')).toBeVisible();
  await expect(page.locator('.profile-owner-cover-preview')).toBeVisible();

  const avatar2 = await upload(page, 'avatar', PNG);
  const cover2 = await upload(page, 'cover', PNG);
  expect(avatar2.objectKey).not.toBe(avatar1.objectKey);
  expect(cover2.objectKey).not.toBe(cover1.objectKey);
  expect((await page.request.get(avatar1.publicUrl)).status()).toBe(404);
  expect((await page.request.get(cover1.publicUrl)).status()).toBe(404);
  await page.reload();
  await page.getByRole('button', { name: 'حساب', exact: true }).click();
  await expect(page.locator('.profile-owner-avatar-preview')).toBeVisible();
  await expect(page.locator('.profile-owner-cover-preview')).toBeVisible();

  const secondContext = await context.browser()!.newContext();
  const secondPage = await secondContext.newPage();
  await login(secondPage);
  await secondPage.goto('/fa/profiles/acceptance_listener');
  await expect(secondPage.locator('.profile-avatar img')).toBeVisible();
  await expect(secondPage.locator('.profile-cover')).toHaveCSS('background-image', /profiles\/acceptance_listener\/cover/);
  await secondContext.close();
});
