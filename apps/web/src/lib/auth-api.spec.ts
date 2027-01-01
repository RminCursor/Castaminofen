import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticatedRequest, login, restoreSession } from './auth-api';
import { useAuthStore } from './auth-store';

const user = { id: 'user_1', email: 'listener@example.com', emailVerifiedAt: null };
const storage = new Map<string, string>();

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key)
  });
  vi.stubGlobal('navigator', { onLine: true, locks: undefined });
  useAuthStore.getState().clear();
  useAuthStore.getState().setInitialized(false);
  vi.restoreAllMocks();
});

describe('authentication session lifecycle', () => {
  it('logs in online and stores an online authenticated user', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ accessToken: 'access', expiresIn: 900, sessionExpiresAt: '2099-01-01', user }))
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(login('listener@example.com', 'password')).resolves.toEqual(user);
    expect(useAuthStore.getState().sessionState).toBe('online_authenticated');
    expect(useAuthStore.getState().accessToken).toBe('access');
  });

  it('restores persisted user context on network failure', async () => {
    storage.set('castaminofen.offlineUser.v1', JSON.stringify(user));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await restoreSession();
    expect(useAuthStore.getState().sessionState).toBe('offline_restored');
    expect(useAuthStore.getState().user).toEqual(user);
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('refreshes and restores the authenticated user while online', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf' }))
      .mockResolvedValueOnce(jsonResponse({ accessToken: 'access', expiresIn: 900, sessionExpiresAt: '2099-01-01' }))
      .mockResolvedValueOnce(jsonResponse(user)));
    await restoreSession();
    expect(useAuthStore.getState().sessionState).toBe('online_authenticated');
    expect(useAuthStore.getState().user).toEqual(user);
    expect(useAuthStore.getState().accessToken).toBe('access');
  });

  it('marks an expired session when refresh is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'csrf' }))
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'Refresh session missing' } }, 401)));
    await restoreSession();
    expect(useAuthStore.getState().sessionState).toBe('session_expired');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('preserves online user context on authenticated request network failure', async () => {
    useAuthStore.getState().setTokens('access', 'csrf');
    useAuthStore.getState().setOnlineUser(user);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(authenticatedRequest('/listener/library')).rejects.toThrow('Failed to fetch');
    expect(useAuthStore.getState().sessionState).toBe('online_authenticated');
    expect(useAuthStore.getState().user).toEqual(user);
  });
});
