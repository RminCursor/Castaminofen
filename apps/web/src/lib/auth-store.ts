import { create } from 'zustand';

export interface AuthUser {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  createdAt?: string;
  profile?: { displayName: string; locale: string; handle?: string | null; bio?: string | null; avatarKey?: string | null; coverKey?: string | null } | null;
}

export type AuthSessionState = 'online_authenticated' | 'offline_restored' | 'unauthenticated' | 'session_expired';

const OFFLINE_USER_KEY = 'castaminofen.offlineUser.v1';

function readOfflineUser(): AuthUser | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value = JSON.parse(localStorage.getItem(OFFLINE_USER_KEY) ?? 'null') as unknown;
    if (!value || typeof value !== 'object') return null;
    const candidate = value as Partial<AuthUser>;
    return typeof candidate.id === 'string' && typeof candidate.email === 'string'
      ? value as AuthUser
      : null;
  } catch {
    return null;
  }
}

function writeOfflineUser(user: AuthUser | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (user) localStorage.setItem(OFFLINE_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(OFFLINE_USER_KEY);
  } catch {
    // Runtime authentication remains usable when browser storage is unavailable.
  }
}

interface AuthState {
  accessToken: string | null;
  csrfToken: string | null;
  user: AuthUser | null;
  sessionState: AuthSessionState;
  initialized: boolean;
  setInitialized: (initialized: boolean) => void;
  setTokens: (accessToken: string, csrfToken: string) => void;
  setUser: (user: AuthUser | null) => void;
  setOnlineUser: (user: AuthUser) => void;
  setOfflineRestoredUser: (user: AuthUser) => void;
  markSessionExpired: () => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  csrfToken: null,
  user: null,
  sessionState: 'unauthenticated',
  initialized: false,
  setInitialized: (initialized) => set({ initialized }),
  setTokens: (accessToken, csrfToken) => set({ accessToken, csrfToken }),
  setUser: (user) => {
    writeOfflineUser(user);
    set({ user });
  },
  setOnlineUser: (user) => {
    writeOfflineUser(user);
    set({ user, sessionState: 'online_authenticated' });
  },
  setOfflineRestoredUser: (user) => {
    writeOfflineUser(user);
    set({ accessToken: null, csrfToken: null, user, sessionState: 'offline_restored' });
  },
  markSessionExpired: () => {
    writeOfflineUser(null);
    set({ accessToken: null, csrfToken: null, user: null, sessionState: 'session_expired' });
  },
  clear: () => {
    writeOfflineUser(null);
    set({ accessToken: null, csrfToken: null, user: null, sessionState: 'unauthenticated' });
  }
}));

export function readPersistedOfflineUser(): AuthUser | null {
  return readOfflineUser();
}
