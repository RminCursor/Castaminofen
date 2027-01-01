export type OfflineStorageAdapter = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export const browserOfflineStorageAdapter: OfflineStorageAdapter = {
  getItem(key) {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  },
  setItem(key, value) {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem(key) {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  }
};

export type OfflineIndexEntry = {
  id: string;
  title: string;
  podcastTitle: string;
  podcastSlug: string;
  audioUrl: string;
  savedAt: string;
  complete?: boolean;
  byteSize?: number | null;
  ownerId?: string | undefined;
};

export function createOfflineIndexStore<T extends OfflineIndexEntry>(adapter: OfflineStorageAdapter, keyPrefix = 'castaminofen.offlineEpisodes') {
  let writeQueue: Promise<void> = Promise.resolve();
  const indexKey = (ownerId?: string) => ownerId ? `${keyPrefix}.${ownerId}` : keyPrefix;

  function readRawIndex(ownerId?: string): unknown[] {
    try {
      const value = JSON.parse(adapter.getItem(indexKey(ownerId)) ?? '[]') as unknown;
      if (!Array.isArray(value)) throw new Error('Offline episode index has an invalid structure.');
      return value;
    } catch (error) {
      console.error('[offline] Unable to read offline episode index.', error);
      throw error;
    }
  }

  function readIndex(ownerId?: string): T[] {
    return readRawIndex(ownerId).filter((item): item is T => Boolean(
      item && typeof item === 'object'
      && typeof (item as T).id === 'string'
      && typeof (item as T).title === 'string'
      && typeof (item as T).podcastTitle === 'string'
      && typeof (item as T).podcastSlug === 'string'
      && typeof (item as T).audioUrl === 'string'
      && typeof (item as T).savedAt === 'string'
    ));
  }

  function enqueueIndexWrite(mutator: (index: T[]) => T[], ownerId?: string): Promise<void> {
    const task = writeQueue.then(() => {
      adapter.setItem(indexKey(ownerId), JSON.stringify(mutator(readIndex(ownerId))));
    });
    writeQueue = task.catch(() => undefined);
    return task;
  }

  function removeIndex(ownerId?: string): void {
    adapter.removeItem(indexKey(ownerId));
  }

  return { readRawIndex, readIndex, enqueueIndexWrite, removeIndex };
}
