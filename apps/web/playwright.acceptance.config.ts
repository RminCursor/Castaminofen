import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: 'playwright-acceptance-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3010',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4010/api/v1 API_BASE_URL=http://127.0.0.1:4010/api/v1 WEB_ORIGIN=http://127.0.0.1:3010 pnpm build && NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4010/api/v1 API_BASE_URL=http://127.0.0.1:4010/api/v1 pnpm exec next start -p 3010',
    url: 'http://127.0.0.1:3010/fa',
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
