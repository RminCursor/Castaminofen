'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          void registration.update();
          window.addEventListener('online', () => void registration.update());
        })
        .catch(() => undefined);
    }
  }, []);
  return null;
}
