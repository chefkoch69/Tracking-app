import { useCallback, useEffect, useRef, useState } from 'react';
import { idleExpired, IDLE_LOCK_MS } from '../../../core/clinical/security';

/**
 * Sperre nach Inaktivität (D-024): 5 Minuten ohne Eingabe → gesperrt; auch beim Zurückkehren in den Tab,
 * wenn die Zeit abgelaufen ist. Nur Arbeitsspeicher – nichts im Browser-Speicher.
 */
export function useIdleLock(onLock: () => void, timeoutMs = IDLE_LOCK_MS) {
  const [locked, setLocked] = useState(false);
  const last = useRef(Date.now());
  const lockedRef = useRef(false);
  const cb = useRef(onLock);
  cb.current = onLock;

  const lock = useCallback(() => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    setLocked(true);
    cb.current();
  }, []);
  const unlock = useCallback(() => {
    lockedRef.current = false;
    last.current = Date.now();
    setLocked(false);
  }, []);

  useEffect(() => {
    const touch = () => {
      if (!lockedRef.current) last.current = Date.now();
    };
    const check = () => {
      if (!lockedRef.current && idleExpired(last.current, Date.now(), timeoutMs)) lock();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    const events = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    const t = window.setInterval(check, 5000);
    return () => {
      for (const e of events) window.removeEventListener(e, touch);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.clearInterval(t);
    };
  }, [lock, timeoutMs]);

  return { locked, lock, unlock };
}
