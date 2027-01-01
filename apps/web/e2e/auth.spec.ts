import { expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const API = 'http://localhost:4000/api/v1';
const user = { id: 'e2e-user', email: 'listener@example.test', emailVerifiedAt: null };

async function routeApi(page: Page) {
  let refreshCalls = 0;
  await page.route(`${API}/**`, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/login') {
      await route.fulfill({ json: { data: { accessToken: 'e2e-access', expiresIn: 900, sessionExpiresAt: '2099-01-01', user } } });
      return;
    }
    if (path === '/auth/csrf') {
      await route.fulfill({ json: { data: { csrfToken: 'e2e-csrf' } } });
      return;
    }
    if (path === '/auth/refresh') {
      refreshCalls += 1;
      if (refreshCalls === 1) {
        await route.fulfill({ status: 401, json: { error: { message: 'No refresh session' } } });
        return;
      }
      await route.fulfill({ json: { data: { accessToken: 'e2e-access', expiresIn: 900, sessionExpiresAt: '2099-01-01' } } });
      return;
    }
    if (path === '/auth/me') {
      await route.fulfill({ json: { data: user } });
      return;
    }
    await route.fulfill({ status: 404, json: { error: { message: 'E2E route not configured' } } });
  });
}

async function login(page: Page) {
  await page.goto('/fa/login');
  await page.getByLabel('نشانی ایمیل').fill(user.email);
  await page.getByLabel('گذرواژه').fill('test-password');
  await page.getByRole('button', { name: 'ورود به حساب' }).click();
  await page.waitForURL('**/fa');
}

test('online login, offline reload, and persisted offline user', async ({ page, context }) => {
  await routeApi(page);
  await login(page);
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
  const stored = await page.evaluate(() => ({
    offlineUser: localStorage.getItem('castaminofen.offlineUser.v1'),
    all: Object.fromEntries(Object.entries(localStorage).map(([key, value]) => [key, value]))
  }));
  expect(stored.offlineUser).toContain(user.id);
  expect(JSON.stringify(stored.all)).not.toContain('e2e-access');
  expect(JSON.stringify(stored.all)).not.toContain('test-password');
  await context.setOffline(true);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await page.reload();
  await expect(page).toHaveURL(/\/fa(?:\/)?$/);
  await expect(page.locator('.offline-status-banner')).toContainText('شما آفلاین هستید');
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
});

test('offline user survives browser context restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'castaminofen-e2e-'));
  let context = await chromium.launchPersistentContext(dir, { headless: true, baseURL: 'http://127.0.0.1:3000' });
  let page = context.pages()[0] ?? await context.newPage();
  await routeApi(page);
  await login(page);
  await context.close();
  context = await chromium.launchPersistentContext(dir, { headless: true, baseURL: 'http://127.0.0.1:3000' });
  page = context.pages()[0] ?? await context.newPage();
  await context.setOffline(true);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await page.goto('http://127.0.0.1:3000/fa');
  await expect(page).toHaveURL(/\/fa(?:\/)?$/);
  await expect(page.locator('.offline-status-banner')).toContainText('شما آفلاین هستید');
  await expect(page.locator('body')).not.toContainText('ورود به حساب');
  await context.close();
  await rm(dir, { recursive: true, force: true });
});
