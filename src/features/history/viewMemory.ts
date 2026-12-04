import { useEffect } from 'react';

/**
 * Was eine Verlaufs-Seite sich merkt, damit „Zurück“ von einem Tag wieder genau hierher führt
 * (nur in diesem Tab): Auswahl und – nur nach dem Öffnen eines Tages – die Scrollposition.
 */
export function readMemory<T extends object>(key: string, valid: (x: T) => boolean): (T & { scrollY?: number }) | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(key) ?? 'null') as (T & { scrollY?: number }) | null;
    return s && typeof s === 'object' && valid(s) ? s : null;
  } catch {
    return null;
  }
}

export function writeMemory(key: string, value: object) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* privater Modus: dann eben ohne Merken */
  }
}

/** Gespeicherte Scrollposition vergessen, die Auswahl bleibt. */
function forgetScroll(key: string) {
  const cur = readMemory<{ scrollY?: number }>(key, () => true);
  if (cur && cur.scrollY !== undefined) {
    const { scrollY: _gone, ...rest } = cur;
    writeMemory(key, rest);
  }
}

/**
 * Nach der Rückkehr von einem Tag an dieselbe Stelle scrollen: so lange versuchen, bis die Seite
 * hoch genug ist (höchstens 3,5 s) – und sofort aufhören, wenn man selbst scrollt.
 */
export function useScrollReturn(key: string, y: number | undefined) {
  useEffect(() => {
    if (y === undefined) return;
    let stop = false;
    const quit = () => {
      stop = true;
      forgetScroll(key);
    };
    const until = Date.now() + 3500;
    const tick = () => {
      if (stop) return;
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) > 2 && Date.now() < until) timer = window.setTimeout(tick, 60);
      else forgetScroll(key);
    };
    let timer = window.setTimeout(tick, 0);
    window.addEventListener('touchstart', quit, { passive: true });
    window.addEventListener('wheel', quit, { passive: true });
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    };
  }, [key, y]);
}
