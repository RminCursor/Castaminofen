'use client';

import { useEffect, useState } from 'react';
import { restoreSession } from '@/lib/auth-api';
import { readPersistedOfflineUser, useAuthStore } from '@/lib/auth-store';

export function AuthSessionBootstrap({ locale }: { locale: string }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    void restoreSession();
    const onOffline = () => {
      const persisted = readPersistedOfflineUser();
      if (persisted) useAuthStore.getState().setOfflineRestoredUser(persisted);
    };
    const onOnline = () => { void restoreSession(); };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);
  return offline ? <div className="offline-status-banner" role="status">{locale === 'fa' ? 'شما آفلاین هستید. محتوای دانلودشده در دسترس است.' : 'You are offline. Downloaded content remains available.'}</div> : null;
}
