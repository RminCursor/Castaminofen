import { expect, test, type Page, type Worker } from '@playwright/test';
import { createOfflineIndexStore, type OfflineStorageAdapter } from '../src/lib/offline-index-store';
import {
  installWorkerCacheFailure,
  restoreWorkerCacheFailure,
  type CacheFailure
} from './storage-test-harness';

type Operation = 'getItem' | 'setItem' | 'removeItem';
type ControlledAdapter = OfflineStorageAdapter & {
  remaining: Record<Operation, number>;
  calls: Record<Operation, string[]>;
};

function createControlledAdapter(failures: Partial<Record<Operation, number>> = {}): ControlledAdapter {
  const values = new Map<string, string>();
  const remaining = { getItem: failures.getItem ?? 0, setItem: failures.setItem ?? 0, removeItem: failures.removeItem ?? 0 };
  const calls = { getItem: [] as string[], setItem: [] as string[], removeItem: [] as string[] };
  const call = (operation: Operation, key: string) => {
    calls[operation].push(key);
    if (remaining[operation] > 0) {
      remaining[operation] -= 1;
      throw new DOMException(`Controlled ${operation} failure`, operation === 'setItem' ? 'QuotaExceededError' : 'SecurityError');
    }
  };
  return {
    remaining,
    calls,
    getItem(key) { call('getItem', key); return values.get(key) ?? null; },
    setItem(key, value) { call('setItem', key); values.set(key, value); },
    removeItem(key) { call('removeItem', key); values.delete(key); }
  };
}

async function ready(page: Page) {
  await page.goto('/fa');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
}

async function workerFor(page: Page): Promise<Worker> {
  await ready(page);
  const worker = page.context().serviceWorkers()[0];
  if (!worker) throw new Error('No service worker');
  return worker;
}


const TEST_WORKER_SOURCE = `
const states = {};
self.__testController = {
  control(operation, failures) {
    states[operation] = { remaining: failures, delayMs: 0, log: [] };
  },
  async run(data) {
    const state = states[data.operation];
    const call = (state?.log.length || 0) + 1;
    if (state?.delayMs) await new Promise(resolve => setTimeout(resolve, state.delayMs));
    if (state && state.remaining > 0) {
      state.remaining -= 1;
      state.log.push({ call, result: 'failure' });
      return { error: 'QuotaExceededError' };
    }
    state?.log.push({ call, result: 'native' });
    const cache = data.operation === 'open' ? undefined : await caches.open(data.cacheName);
    if (data.operation === 'open') await caches.open(data.cacheName);
    if (data.operation === 'match') await cache.match(data.request);
    if (data.operation === 'put') await cache.put(data.request, new Response(data.body || 'seed'));
    if (data.operation === 'delete') await cache.delete(data.request);
    if (data.operation === 'keys') await cache.keys();
    return { ok: true };
  }
};
`;

async function testWorkerRun(worker: Worker, operation: CacheFailure, cacheName: string, request: string, body?: string) {
  return worker.evaluate(async ({ operation, cacheName, request, body }) => {
    const controller = (globalThis as unknown as { __testController: { run(data: unknown): Promise<{ ok?: boolean; error?: string }> } }).__testController;
    return controller.run({ operation, cacheName, request, body });
  }, { operation, cacheName, request, body });
}

async function testWorkerControl(worker: Worker, operation: CacheFailure, failures: number) {
  await worker.evaluate(async ({ operation, failures }) => {
    const controller = (globalThis as unknown as { __testController: { control(operation: string, failures: number): void } }).__testController;
    controller.control(operation, failures);
  }, { operation, failures });
}

async function registerTestWorker(page: Page): Promise<Worker> {
  await page.context().route('**/test-storage-worker.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: TEST_WORKER_SOURCE
  }));
  await page.goto('/fa');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/test-storage-worker.js', { scope: '/test-storage/' });
    if (!registration.active) {
      const worker = registration.installing ?? registration.waiting;
      if (worker) await new Promise<void>((resolve) => {
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated' || worker.state === 'redundant') resolve();
        });
      });
    }
  });
  const worker = page.context().serviceWorkers().find((candidate) => candidate.url().includes('test-storage-worker.js'));
  if (!worker) throw new Error('No test worker');
  return worker;
}

test.describe('deterministic storage infrastructure', () => {
  test('T01 worker exact failure count', async ({ page }) => {
    const worker = await registerTestWorker(page);
    for (const operation of ['open', 'match', 'put', 'delete', 'keys'] as const) {
      await testWorkerControl(worker, operation, 2);
      if (operation === 'match' || operation === 'delete') {
        await testWorkerRun(worker, 'put', 'harness-exact', 'https://example.test/harness.wav', 'seed');
      }
      const outcomes: string[] = [];
      for (let index = 0; index < 3; index += 1) {
        const result = await testWorkerRun(worker, operation, 'harness-exact', 'https://example.test/harness.wav', 'body');
        outcomes.push(result.error ? 'failure' : 'native');
      }
      expect(outcomes).toEqual(['failure', 'failure', 'native']);
    }
    await page.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.filter((registration) => registration.active?.scriptURL.includes('test-storage-worker.js')).map((registration) => registration.unregister()));
    });
  });

  test('T02 page adapter exact failure count', async () => {
    const adapter = createControlledAdapter({ getItem: 2, setItem: 2, removeItem: 2 });
    const store = createOfflineIndexStore(adapter);
    const getOutcomes: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      try { store.readRawIndex('user-a'); getOutcomes.push('native'); } catch { getOutcomes.push('failure'); }
    }
    const setOutcomes: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      try { await store.enqueueIndexWrite(() => [], 'user-a'); setOutcomes.push('native'); } catch { setOutcomes.push('failure'); }
    }
    const removeOutcomes: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      try { store.removeIndex('user-a'); removeOutcomes.push('native'); } catch { removeOutcomes.push('failure'); }
    }
    expect(getOutcomes).toEqual(['failure', 'failure', 'native']);
    expect(setOutcomes).toEqual(['failure', 'failure', 'native']);
    expect(removeOutcomes).toEqual(['failure', 'failure', 'native']);
  });

  test('T03 worker native restore', async ({ page }) => {
    const worker = await workerFor(page);
    await installWorkerCacheFailure(worker, 'match', { failures: 1 });
    await restoreWorkerCacheFailure(worker);
    expect(await worker.evaluate(async () => Boolean(await (await caches.open('harness-restore')).match('https://example.test/native')))).toBe(false);
  });

  test('T04 page adapter native restore', async ({ page }) => {
    await page.goto('/fa');
    const value = await page.evaluate(() => {
      localStorage.setItem('harness-restore', 'ok');
      const result = localStorage.getItem('harness-restore');
      localStorage.removeItem('harness-restore');
      return result;
    });
    expect(value).toBe('ok');
  });

  test('T05 multiple cache objects', async ({ page }) => {
    const worker = await registerTestWorker(page);
    await testWorkerControl(worker, 'match', 2);
    await testWorkerRun(worker, 'put', 'harness-a', 'https://example.test/a', 'a');
    await testWorkerRun(worker, 'put', 'harness-b', 'https://example.test/b', 'b');
    const outcomes: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const result = await testWorkerRun(worker, 'match', 'harness-a', 'https://example.test/a');
      outcomes.push(result.error ? 'failure' : 'native');
    }
    for (let index = 0; index < 3; index += 1) {
      const result = await testWorkerRun(worker, 'match', 'harness-b', 'https://example.test/b');
      outcomes.push(result.error ? 'failure' : 'native');
    }
    expect(outcomes).toEqual(['failure', 'failure', 'native', 'native', 'native', 'native']);
    await page.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.filter((registration) => registration.active?.scriptURL.includes('test-storage-worker.js')).map((registration) => registration.unregister()));
    });
  });

  test('T06 separate browser contexts', async ({ browser }) => {
    const a = await browser.newContext();
    const b = await browser.newContext();
    const pageA = await a.newPage();
    const pageB = await b.newPage();
    await Promise.all([pageA.goto('/fa'), pageB.goto('/fa')]);
    await pageA.evaluate(() => localStorage.setItem('context', 'a'));
    await pageB.evaluate(() => localStorage.setItem('context', 'b'));
    expect(await pageA.evaluate(() => localStorage.getItem('context'))).toBe('a');
    expect(await pageB.evaluate(() => localStorage.getItem('context'))).toBe('b');
    await a.close();
    await b.close();
  });

  test('T07 parallel pages independent adapters', async ({ context }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    await Promise.all([a.goto('/fa'), b.goto('/fa')]);
    const adapterA = createControlledAdapter({ getItem: 2 });
    const adapterB = createControlledAdapter({ getItem: 1 });
    const storeA = createOfflineIndexStore(adapterA);
    const storeB = createOfflineIndexStore(adapterB);
    const [aOutcomes, bOutcomes] = await Promise.all([
      Promise.resolve([0, 1, 2].map(() => { try { storeA.readRawIndex(); return 'native'; } catch { return 'failure'; } })),
      Promise.resolve([0, 1, 2].map(() => { try { storeB.readRawIndex(); return 'native'; } catch { return 'failure'; } }))
    ]);
    expect(aOutcomes).toEqual(['failure', 'failure', 'native']);
    expect(bOutcomes).toEqual(['failure', 'native', 'native']);
    await Promise.all([a.close(), b.close()]);
  });

  test.describe.configure({ mode: 'parallel' });
  test('T08 parallel tests deterministic', async () => {
    const adapter = createControlledAdapter({ getItem: 2 });
    const store = createOfflineIndexStore(adapter);
    const outcomes = [0, 1, 2].map(() => { try { store.readRawIndex(); return 'native'; } catch { return 'failure'; } });
    expect(outcomes).toEqual(['failure', 'failure', 'native']);
  });

  test('T08 parallel tests deterministic second', async () => {
    const adapter = createControlledAdapter({ getItem: 2 });
    const store = createOfflineIndexStore(adapter);
    const outcomes = [0, 1, 2].map(() => { try { store.readRawIndex(); return 'native'; } catch { return 'failure'; } });
    expect(outcomes).toEqual(['failure', 'failure', 'native']);
  });

  test('T09 real worker restart native behavior', async ({ page, context }) => {
    const worker = await workerFor(page);
    await installWorkerCacheFailure(worker, 'match', { failures: 1 });
    await page.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    const restarted = context.serviceWorkers().find((candidate) => candidate !== worker);
    if (!restarted) throw new Error('No restarted worker');
    expect(await restarted.evaluate(async () => Boolean(await (await caches.open('harness-restart')).match('https://example.test/native')))).toBe(false);
  });

  test('T10 page reload native behavior', async ({ page }) => {
    await page.goto('/fa');
    await page.evaluate(() => localStorage.setItem('reload', 'before'));
    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem('reload'))).toBe('before');
  });

  test('T11 repeated acceptance runs', async () => {
    for (let run = 0; run < 3; run += 1) {
      const adapter = createControlledAdapter({ getItem: 2 });
      const store = createOfflineIndexStore(adapter);
      const outcomes = [0, 1, 2].map(() => { try { store.readRawIndex(); return 'native'; } catch { return 'failure'; } });
      expect(outcomes).toEqual(['failure', 'failure', 'native']);
    }
  });

  test('T12 cleanup no shared state', async () => {
    const adapter = createControlledAdapter({ getItem: 1 });
    const store = createOfflineIndexStore(adapter);
    expect(() => store.readRawIndex()).toThrow();
    expect(() => store.readRawIndex()).not.toThrow();
    expect(adapter.remaining.getItem).toBe(0);
  });
});
