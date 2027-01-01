import { expect, test, chromium, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const listenerEmail = process.env.ACCEPTANCE_LISTENER_EMAIL;
const listenerPassword = process.env.ACCEPTANCE_LISTENER_PASSWORD;

async function login(page: Page): Promise<void> {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  await page.goto('/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(listenerEmail);
  await page.getByLabel('گذرواژه').fill(listenerPassword);
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('**/fa');
}

test('production PWA server authenticates and opens a real acceptance episode', async ({ page, context }) => {
  await login(page);
  await page.reload();
  await page.waitForLoadState('networkidle');
  const serviceWorker = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return {
      scope: registration.scope,
      active: Boolean(registration.active),
      controller: Boolean(navigator.serviceWorker.controller),
    };
  });
  expect(serviceWorker.active).toBe(true);
  expect(serviceWorker.scope).toContain('http://127.0.0.1:3010/');
  await page.goto('/fa/episodes/cmyc1c7ba00032y4p2vghu4yy');
  await expect(page.getByRole('heading', { name: 'Acceptance Episode 1' })).toBeVisible();
  await expect(page.locator('.episode-header-play')).toBeVisible();
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await context.setOffline(false);
});

test('persistent profile survives browser restart and service worker becomes ready', async () => {
  if (!listenerEmail || !listenerPassword) throw new Error('Acceptance listener credentials are required');
  const profile = await mkdtemp(join(tmpdir(), 'castaminofen-acceptance-profile-'));
  let context = await chromium.launchPersistentContext(profile, {
    headless: true,
    baseURL: 'http://127.0.0.1:3010',
  });
  let page = context.pages()[0] ?? await context.newPage();
  await login(page);
  await context.close();
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    baseURL: 'http://127.0.0.1:3010',
  });
  page = context.pages()[0] ?? await context.newPage();
  await page.goto('/fa');
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.close();
  await rm(profile, { recursive: true, force: true });
});
