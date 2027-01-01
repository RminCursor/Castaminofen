import { test } from '@playwright/test';

const BLOCKED_REASON =
  'BLOCKED: independent test users, isolated test database, real API/MinIO data, and browser context factories are not available in this environment.';

const ids = [
  ...Array.from({ length: 20 }, (_, index) => `MU${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 10 }, (_, index) => `LO${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 10 }, (_, index) => `SE${String(index + 1).padStart(2, '0')}`)
] as const;

for (const id of ids) {
  test.skip(`${id} — real browser multi-user/security execution`, () => {
    throw new Error(BLOCKED_REASON);
  });
}
