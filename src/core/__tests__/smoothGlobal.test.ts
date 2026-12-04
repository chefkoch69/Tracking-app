import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseRoute } from '../../app/router';
import { tabAction, tabRootOf } from '../../app/tabScroll';
import { keyboardInset } from '../../app/viewport';
import { calmScrollOptions, scrollBehavior } from '../../app/motion';

/** Smooth · global: Reiter-Verhalten, Tastatur-Abstand, „Bewegung reduzieren“ beim Scrollen. */

describe('Reiter: nochmal antippen und Position merken (GLOBAL-8)', () => {
  const root = (hash: string) => tabRootOf(parseRoute(hash));

  it('Startseiten der drei Reiter – Unterseiten zählen nicht', () => {
    expect(root('#/')).toBe('dashboard');
    expect(root('')).toBe('dashboard');
    expect(root('#/data')).toBe('data');
    expect(root('#/verlauf')).toBe('data');
    expect(root('#/mehr')).toBe('more');
    expect(root('#/?d=2026-11-30')).toBeNull();
    expect(root('#/data/tage')).toBeNull();
    expect(root('#/body?r=knie-r')).toBeNull();
    expect(root('#/mehr/arzt')).toBeNull();
    expect(root('#/settings/data')).toBeNull();
  });

  it('gleicher Reiter → nach oben; anderer Reiter → wechseln mit Position; von Unterseiten → normal navigieren', () => {
    expect(tabAction('data', 'data')).toBe('top');
    expect(tabAction('data', 'more')).toBe('switch');
    expect(tabAction(null, 'data')).toBe('navigate');
    expect(tabAction('dashboard', null)).toBe('navigate');
  });
});

describe('Tastatur-Abstand aus dem sichtbaren Bereich (GLOBAL-7)', () => {
  it('nur beim Tippen und erst ab einer echten Tastatur-Höhe', () => {
    expect(keyboardInset(844, { height: 508, offsetTop: 0 }, true)).toBe(336);
    // iOS rollt den sichtbaren Bereich nach unten: der Versatz zählt mit
    expect(keyboardInset(844, { height: 470, offsetTop: 40 }, true)).toBe(334);
    // nicht beim Tippen (z. B. Zoom mit zwei Fingern) und keine kleinen Unterschiede (Adressleiste)
    expect(keyboardInset(844, { height: 508, offsetTop: 0 }, false)).toBe(0);
    expect(keyboardInset(844, { height: 800, offsetTop: 0 }, true)).toBe(0);
    expect(keyboardInset(844, { height: 400, offsetTop: 0, scale: 2 }, true)).toBe(0);
  });
});

describe('„Bewegung reduzieren“ beim Scrollen (GLOBAL-12)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ohne Einstellung gleitet die Seite, mit Einstellung springt sie', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    expect(scrollBehavior()).toBe('smooth');
    expect(calmScrollOptions({ top: 0, behavior: 'smooth' as ScrollBehavior })).toEqual({ top: 0, behavior: 'smooth' });
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }) });
    expect(scrollBehavior()).toBe('auto');
    expect(calmScrollOptions({ block: 'start', behavior: 'smooth' as ScrollBehavior })).toEqual({ block: 'start', behavior: 'auto' });
    // andere Aufrufe bleiben unverändert
    expect(calmScrollOptions(true)).toBe(true);
    expect(calmScrollOptions(undefined)).toBeUndefined();
  });
});
