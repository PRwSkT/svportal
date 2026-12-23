'use client';

import { useEffect, useRef } from 'react';

/**
 * Runs a polling callback at `intervalMs` ONLY while the browser tab is visible,
 * and triggers an immediate catch-up fetch when the user returns to the tab.
 * Prevents background tabs from burning Netlify Functions & DB/Egress quotas.
 */
export function useVisibilityPolling(
  callback: () => void | Promise<void>,
  intervalMs: number,
  enabled = true
) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void savedCallback.current();
      }
    };

    const interval = setInterval(tick, intervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void savedCallback.current();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [intervalMs, enabled]);
}
