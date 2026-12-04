import { useEffect, useLayoutEffect } from 'react';
import { scrollBehavior } from './motion';
import { parseRoute, type Route } from './router';
import { restoreScroll } from './keepInView';

/**
 * Smooth (GLOBAL-8): Reiter wie unter iOS gewohnt.
 *  - Den aktiven Reiter nochmal antippen (auf seiner Startseite) scrollt nach oben.
 *  - Jeder Reiter behält beim Wechsel seine Scrollposition (Heute ↔ Verlauf ↔ Mehr).
 * Gilt nur für die Startseiten der Reiter; Unterseiten beginnen wie bisher oben.
 */

export type TabRoot = 'dashboard' | 'data' | 'more';

/** Startseite eines Reiters – oder null für Unterseiten (Tag, Körper, Arzttermin …). */
export function tabRootOf(route: Route): TabRoot | null {
  if (route.name === 'dashboard' && !route.day) return 'dashboard';
  if (route.name === 'data' && !route.sub) return 'data';
  if (route.name === 'settings' && !route.sub) return 'more';
  return null;
}

/** Was ein Tipp auf einen Reiter tun soll. */
export function tabAction(from: TabRoot | null, to: TabRoot | null): 'top' | 'switch' | 'navigate' {
  if (to && from === to) return 'top';
  if (to && from) return 'switch';
  return 'navigate';
}

/** Gemerkte Scrollpositionen der Reiter-Startseiten (nur für diese Sitzung). */
const saved = new Map<TabRoot, number>();
let pending: number | null = null;
let viaTab = false;
let lastHash = typeof window === 'undefined' ? '' : window.location.hash;

const rootOfHash = (hash: string) => tabRootOf(parseRoute(hash));

function onClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = (e.target as Element | null)?.closest?.('nav[aria-label="Hauptnavigation"] a[href^="#"]');
  if (!(link instanceof HTMLAnchorElement)) return;
  const from = rootOfHash(window.location.hash);
  const to = rootOfHash(link.getAttribute('href') ?? '');
  const act = tabAction(from, to);
  if (act === 'top') {
    e.preventDefault();
    saved.delete(to!);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    return;
  }
  if (act === 'switch') {
    saved.set(from!, window.scrollY);
    pending = saved.get(to!) ?? null;
    viaTab = true;
  }
}

function onHashChange() {
  const prev = rootOfHash(lastHash);
  lastHash = window.location.hash;
  // Startseite auf anderem Weg verlassen (z. B. einen Tag geöffnet): dort kümmert sich die Seite
  // selbst um die Rückkehr (viewMemory) – keine alte Reiter-Position dagegen setzen.
  if (prev && !viaTab) saved.delete(prev);
  if (!viaTab) pending = null;
  viaTab = false;
}

/** In App nach useRoute aufrufen: setzt die Position nach dem Rendern der neuen Seite. */
export function useTabScroll(route: Route) {
  useEffect(() => {
    document.addEventListener('click', onClick);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);
  useLayoutEffect(() => {
    if (pending === null || !tabRootOf(route)) return;
    const y = pending;
    pending = null;
    if (y > 0) restoreScroll(y);
  }, [route]);
}
