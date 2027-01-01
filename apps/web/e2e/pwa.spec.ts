import { expect, test } from '@playwright/test';

test('manifest and service worker are production-ready', async ({ page }) => {
  const response = await page.request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.id).toBe('/fa');
  expect(manifest.start_url).toBe('/fa');
  expect(manifest.scope).toBe('/');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  await page.goto('/fa');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const worker = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return {
      active: Boolean(registration.active),
      controller: Boolean(navigator.serviceWorker.controller),
      scope: registration.scope
    };
  });
  expect(worker.active).toBe(true);
  expect(worker.controller).toBe(true);
  expect(worker.scope).toBe('http://127.0.0.1:3000/');
});
