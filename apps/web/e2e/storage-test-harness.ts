import type { Page, Worker } from '@playwright/test';

export type CacheFailure = 'open' | 'match' | 'put' | 'delete' | 'keys';

type WorkerHarnessState = {
  originalOpenDescriptor?: PropertyDescriptor;
  originalMethodDescriptors: Partial<Record<CacheFailure, PropertyDescriptor>>;
  operationStates: Partial<Record<CacheFailure, { remaining: number; delayMs: number; errorName: string; errorMessage: string }>>;
  log: Array<{ operation: CacheFailure; call: number; result: 'failure' | 'native' }>;
};

type PageHarnessState = {
  originalDescriptors: Partial<Record<'getItem' | 'setItem' | 'removeItem', PropertyDescriptor>>;
  operationStates: Partial<Record<'getItem' | 'setItem' | 'removeItem', { remaining: number; delayMs: number; errorName: string; errorMessage: string }>>;
  log: Array<{ operation: 'getItem' | 'setItem' | 'removeItem'; call: number; result: 'failure' | 'native' }>;
};

type WorkerFetchLogEntry = {
  attempt: number;
  url: string;
  startMs: number;
  result?: 'response' | 'rejection';
  status?: number;
  errorName?: string;
  errorMessage?: string;
  endMs?: number;
};

export async function installWorkerCacheFailure(
  worker: Worker,
  failure: CacheFailure,
  options: { failures?: number; delayMs?: number } = {}
) {
  await worker.evaluate(({ failure, failures, delayMs }) => {
    const root = globalThis as typeof globalThis & { __castaminofenWorkerHarness?: WorkerHarnessState };
    const state = root.__castaminofenWorkerHarness ?? {
      originalMethodDescriptors: {},
      operationStates: {},
      log: []
    };
    root.__castaminofenWorkerHarness = state;
    const errorName = 'QuotaExceededError';
    const errorMessage = `Controlled cache ${failure} failure`;
    state.operationStates[failure] = { remaining: failures, delayMs, errorName, errorMessage };
    const getCall = () => {
      const operation = state.operationStates[failure];
      const call = state.log.filter((entry) => entry.operation === failure).length + 1;
      if (operation && operation.remaining > 0) {
        operation.remaining -= 1;
        state.log.push({ operation: failure, call, result: 'failure' });
        return true;
      }
      state.log.push({ operation: failure, call, result: 'native' });
      return false;
    };
    const fail = async () => {
      const operation = state.operationStates[failure];
      if (operation?.delayMs) await new Promise((resolve) => setTimeout(resolve, operation.delayMs));
      if (getCall()) throw new DOMException(operation?.errorMessage ?? errorMessage, operation?.errorName ?? errorName);
    };
    if (failure === 'open') {
      if (!state.originalOpenDescriptor) state.originalOpenDescriptor = Object.getOwnPropertyDescriptor(caches, 'open') ?? {
        configurable: true,
        writable: true,
        value: caches.open.bind(caches)
      };
      const original = state.originalOpenDescriptor.value as CacheStorage['open'];
      Object.defineProperty(caches, 'open', {
        configurable: true,
        writable: true,
        value: async (name: string) => {
          const operation = state.operationStates.open;
          if (operation?.delayMs) await new Promise((resolve) => setTimeout(resolve, operation.delayMs));
          if (getCall()) throw new DOMException(operation?.errorMessage ?? errorMessage, operation?.errorName ?? errorName);
          return original.call(caches, name);
        }
      });
      return;
    }
    const descriptor = Object.getOwnPropertyDescriptor(Cache.prototype, failure);
    if (!state.originalMethodDescriptors[failure]) state.originalMethodDescriptors[failure] = descriptor ?? {
      configurable: true,
      writable: true,
      value: Cache.prototype[failure]
    };
    const original = state.originalMethodDescriptors[failure]?.value as (this: Cache, ...args: unknown[]) => unknown;
    Object.defineProperty(Cache.prototype, failure, {
      configurable: true,
      writable: true,
      value: async function (this: Cache, ...args: unknown[]) {
        await fail();
        return original.apply(this, args);
      }
    });
  }, { failure, failures: options.failures ?? 1, delayMs: options.delayMs ?? 0 });
}

export async function restoreWorkerCacheFailure(worker: Worker) {
  await worker.evaluate(() => {
    const root = globalThis as typeof globalThis & { __castaminofenWorkerHarness?: WorkerHarnessState };
    const harness = root.__castaminofenWorkerHarness;
    if (!harness) return;
    if (harness.originalOpenDescriptor) {
      const own = Object.getOwnPropertyDescriptor(caches, 'open');
      if (own) Object.defineProperty(caches, 'open', harness.originalOpenDescriptor);
      else delete (caches as unknown as Record<string, unknown>).open;
    }

    for (const operation of ['match', 'put', 'delete', 'keys'] as const) {
      const descriptor = harness.originalMethodDescriptors[operation];
      if (descriptor) Object.defineProperty(Cache.prototype, operation, descriptor);
    }

    delete root.__castaminofenWorkerHarness;
  });
}

export async function installWorkerFetchInstrumentation(worker: Worker) {
  await worker.evaluate(() => {
    const root = globalThis as typeof globalThis & {
      __castaminofenFetchInstrumentation?: {
        originalFetch: typeof fetch;
        log: WorkerFetchLogEntry[];
      };
    };
    const originalFetch = globalThis.fetch;
    const log: WorkerFetchLogEntry[] = [];
    root.__castaminofenFetchInstrumentation = { originalFetch, log };
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const attempt = log.length + 1;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const entry: WorkerFetchLogEntry = { attempt, url, startMs: Date.now() };
      log.push(entry);
      try {
        const response = await originalFetch.call(globalThis, input, init);
        entry.result = 'response';
        entry.status = response.status;
        entry.endMs = Date.now();
        return response;
      } catch (error) {
        entry.result = 'rejection';
        entry.errorName = error instanceof Error ? error.name : typeof error;
        entry.errorMessage = error instanceof Error ? error.message : String(error);
        entry.endMs = Date.now();
        throw error;
      }
    };
  });
}

export async function readWorkerFetchInstrumentation(worker: Worker): Promise<WorkerFetchLogEntry[]> {
  return worker.evaluate(() => {
    const root = globalThis as typeof globalThis & {
      __castaminofenFetchInstrumentation?: { log: WorkerFetchLogEntry[] };
    };
    return root.__castaminofenFetchInstrumentation?.log ?? [];
  });
}

export async function restoreWorkerFetchInstrumentation(worker: Worker) {
  await worker.evaluate(() => {
    const root = globalThis as typeof globalThis & {
      __castaminofenFetchInstrumentation?: { originalFetch: typeof fetch };
    };
    const instrumentation = root.__castaminofenFetchInstrumentation;
    if (instrumentation) globalThis.fetch = instrumentation.originalFetch;
    delete root.__castaminofenFetchInstrumentation;
  });
}

export async function installPageStorageFailure(
  page: Page,
  operation: 'getItem' | 'setItem' | 'removeItem',
  options: { failures?: number; delayMs?: number; quota?: boolean } = {}
) {
  await page.evaluate(({ operation, failures, delayMs, quota }) => {
    const root = globalThis as typeof globalThis & { __castaminofenPageHarness?: PageHarnessState };
    const state = root.__castaminofenPageHarness ?? { originalDescriptors: {}, operationStates: {}, log: [] };
    root.__castaminofenPageHarness = state;
    const proto = Storage.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, operation);
    if (!state.originalDescriptors[operation]) state.originalDescriptors[operation] = descriptor ?? {
      configurable: true,
      writable: true,
      value: proto[operation]
    };
    const original = state.originalDescriptors[operation]?.value as (...args: string[]) => unknown;
    state.operationStates[operation] = {
      remaining: failures,
      delayMs,
      errorName: quota ? 'QuotaExceededError' : 'SecurityError',
      errorMessage: quota ? 'Controlled quota failure' : `Controlled ${operation} failure`
    };
    Object.defineProperty(proto, operation, {
      configurable: true,
      writable: true,
      value: function (this: Storage, ...args: string[]) {
        const operationState = state.operationStates[operation];
        const call = state.log.filter((entry) => entry.operation === operation).length + 1;
        if (operationState && operationState.remaining > 0) {
          operationState.remaining -= 1;
          state.log.push({ operation, call, result: 'failure' });
          if (operationState.delayMs) {
            const start = Date.now();
            while (Date.now() - start < operationState.delayMs) {}
          }
          throw new DOMException(operationState.errorMessage, operationState.errorName);
        }
        state.log.push({ operation, call, result: 'native' });
        return original.apply(this, args);
      }
    });
  }, { operation, failures: options.failures ?? 1, delayMs: options.delayMs ?? 0, quota: options.quota ?? false });
}

export async function restorePageStorageFailure(page: Page, operation: 'getItem' | 'setItem' | 'removeItem') {
  await page.evaluate((operation) => {
    const root = globalThis as typeof globalThis & { __castaminofenPageHarness?: PageHarnessState };
    const state = root.__castaminofenPageHarness;
    const descriptor = state?.originalDescriptors[operation];
    if (descriptor) Object.defineProperty(Storage.prototype, operation, descriptor);
    if (state) {
      delete state.operationStates[operation];
      delete state.originalDescriptors[operation];
      if (Object.keys(state.operationStates).length === 0) delete root.__castaminofenPageHarness;
    }
  }, operation);
}
