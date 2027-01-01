import { describe, expect, it, vi } from 'vitest';
import { deduplicateOfflineEpisodes, downloadEpisodeOffline, getOfflineAudioUrl, listValidOfflineEpisodes } from './offline-audio';

describe('offline audio routing', () => {
  it('uses a same-origin service-worker route for cached remote audio', () => {
    const url = 'https://audio.example/episode.mp3?token=one';
    expect(getOfflineAudioUrl(url)).toBe('/__offline_audio__?url=https%3A%2F%2Faudio.example%2Fepisode.mp3%3Ftoken%3Done');
  });

  describe('offline download deduplication', () => {
    it('shares one in-flight promise for concurrent requests to the same URL', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      const postMessage = vi.fn((data: unknown, transfer: Transferable[]) => {
        const port = transfer[0] as MessagePort;
        port.postMessage({ ok: true, loaded: 160044, total: 160044 });
      });
      const ready = new Promise((resolve) => setTimeout(() => resolve({ active: { postMessage } }), 5));
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { serviceWorker: { ready, controller: null } }
      });
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          setTimeout,
          clearTimeout,
          dispatchEvent: vi.fn()
        }
      });
      const storage = new Map<string, string>();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => storage.set(key, value)
        }
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          createElement: () => {
            let loaded = false;
            return {
              duration: 10,
              preload: '',
              src: '',
              onloadedmetadata: null as (() => void) | null,
              onerror: null as (() => void) | null,
              load() {
                if (!loaded) {
                  loaded = true;
                  this.onloadedmetadata?.();
                }
              },
              removeAttribute() {},
              setAttribute() {}
            };
          }
        }
      });
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { setTimeout, clearTimeout, dispatchEvent: vi.fn() }
      });
      const episode = {
        id: 'episode-1',
        title: 'Episode',
        podcastTitle: 'Podcast',
        podcastSlug: 'podcast',
        audioUrl: 'https://audio.example.test/episode.wav'
      };
      const first = downloadEpisodeOffline(episode);
      const second = downloadEpisodeOffline(episode);
      await Promise.all([first, second]);
      expect(postMessage).toHaveBeenCalledTimes(1);
      vi.unstubAllEnvs();
    });
  });

  describe('offline index recovery', () => {
    it('throws on corrupt JSON instead of silently deleting cache entries', async () => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: () => '{bad json', setItem: vi.fn() }
      });
      await expect(listValidOfflineEpisodes('user-a')).rejects.toThrow();
    });

    it('deduplicates duplicate valid index entries', () => {
      const url = 'https://audio.example.test/duplicate.wav';
      const entry = {
        id: 'episode-1',
        title: 'Episode',
        podcastTitle: 'Podcast',
        podcastSlug: 'podcast',
        audioUrl: url,
        complete: true,
        byteSize: 10,
        savedAt: '2026-01-01T00:00:00.000Z',
        ownerId: 'user-a'
      };
      expect(deduplicateOfflineEpisodes([entry, entry])).toHaveLength(1);
    });
  });
});
