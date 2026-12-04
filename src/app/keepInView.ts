import { useCallback, useLayoutEffect, useRef } from 'react';
import { scrollBehavior } from './motion';

/**
 * D-033 „Ausklappen bleibt an Ort“ – EINE Regel für jedes Auf- und Zuklappen der App:
 *
 *  1. Das angetippte Element bleibt, wo es war (`keep`): Vor dem Umschalten wird seine Lage gemerkt,
 *     nach dem Rendern (vor dem Zeichnen) wird die Seite um die Verschiebung zurückgerollt – auch wenn
 *     ein ANDERER Teil darüber zuklappt (Akkordeon). Hat der Browser schon ausgeglichen (Scroll-Anchoring),
 *     ist die Differenz 0. Wird die Seite dabei zu kurz, hält ein Platzhalter die Höhe, bis man nach oben rollt.
 *  2. Neuer Inhalt wird nur gezeigt, wenn er unter dem sichtbaren Bereich läge (`revealBelow`):
 *     dann nur so weit, dass sein Anfang über festen Leisten (Speichern, Tab-Leiste) steht – und nie so
 *     weit, dass der Auslöser oben (unter Kopf- oder Zurück-Leiste) verschwindet. Nie ein ganzes,
 *     hohes Panel per scrollIntoView.
 *  3. Fokus: Bleibt der Auslöser, behält er den Fokus. Verschwindet er, bekommt das erste Feld des neuen
 *     Inhalts den Fokus – ohne Rollen (`focus({ preventScroll: true })`).
 *
 * Die Rückkehr an die alte Stelle nach „Zurück“ regelt der Router (router.ts, `useRoute`).
 */

/** Nächster scrollbarer Vorfahr (z. B. ein Blatt) – oder null, wenn die Seite selbst rollt. */
export function scrollParent(el: Element | null | undefined): HTMLElement | null {
  for (let x = el?.parentElement; x && x !== document.body && x !== document.documentElement; x = x.parentElement) {
    const o = getComputedStyle(x).overflowY;
    if ((o === 'auto' || o === 'scroll') && x.scrollHeight > x.clientHeight + 1) return x;
  }
  return null;
}

/** Feste oder klebende Leiste an diesem Punkt (Tab-Leiste, Speichern-Leiste, Zurück-Leiste …). */
function barAt(x: number, y: number, stop: Element | null): HTMLElement | null {
  if (typeof document.elementsFromPoint !== 'function') return null;
  for (const hit of document.elementsFromPoint(x, y)) {
    for (let n: Element | null = hit; n && n !== stop && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      const r = n.getBoundingClientRect();
      // große klebende Bereiche (ganze Spalten, Blätter) sind keine Leisten
      if (r.height > 0 && r.height < window.innerHeight / 3) return n as HTMLElement;
    }
  }
  return null;
}

/** Sichtbarer Bereich (Bildschirm- bzw. Blatt-Koordinaten) ohne feste Leisten oben und unten. */
export function visibleArea(scroller: HTMLElement | null = null): { top: number; bottom: number } {
  const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth };
  const x = (box.left + box.right) / 2;
  let top = box.top;
  let bottom = box.bottom;
  // gestapelte Leisten (Speichern-Leiste über der Tab-Leiste) nacheinander abziehen
  for (let i = 0; i < 4; i++) {
    const bar = barAt(x, bottom - 1, scroller);
    const r = bar?.getBoundingClientRect();
    if (!r || r.top >= bottom - 1 || r.top <= top) break;
    bottom = r.top;
  }
  for (let i = 0; i < 3; i++) {
    const bar = barAt(x, top + 1, scroller);
    const r = bar?.getBoundingClientRect();
    if (!r || r.bottom <= top + 1 || r.bottom >= bottom) break;
    top = r.bottom;
  }
  return { top, bottom };
}

function scrollByIn(scroller: HTMLElement | null, top: number, behavior: ScrollBehavior) {
  if (scroller) scroller.scrollBy({ top, behavior });
  else window.scrollBy({ top, behavior });
}

/**
 * Neu aufgeklappten Inhalt zeigen – nur wenn sein Anfang unter dem sichtbaren Bereich liegt, und dann
 * nur so weit, dass die ersten ~160 px über den festen Leisten stehen. Der Auslöser bleibt dabei
 * mindestens `gap` px unter dem oberen Rand (bzw. unter einer Kopf-/Zurück-Leiste).
 */
export function revealBelow(trigger: Element | null | undefined, panel: Element | null | undefined, { show = 160, gap = 8 }: { show?: number; gap?: number } = {}) {
  if (!panel?.isConnected) return;
  const scroller = scrollParent(panel);
  const area = visibleArea(scroller);
  const p = panel.getBoundingClientRect();
  // Eine klebende Speichern-Leiste IM neuen Inhalt deckt nach dem Rollen dessen Anfang zu: ihre Höhe
  // zählt dazu (T7) – mehr nicht, also nie das ganze Panel.
  const bar = p.height > show ? [...panel.querySelectorAll('.mc-save')].find((b) => getComputedStyle(b).position === 'sticky') : undefined;
  const want = Math.min(show + (bar?.getBoundingClientRect().height ?? 0), p.height);
  if (p.top + want <= area.bottom) return;
  let delta = p.top + want - area.bottom;
  if (trigger?.isConnected) delta = Math.min(delta, trigger.getBoundingClientRect().top - (area.top + gap));
  if (delta > 1) scrollByIn(scroller, delta, scrollBehavior());
}

const FOCUSABLE = 'input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Erstes sinnvolles Element des neuen Inhalts fokussieren – ohne die Seite zu rollen. */
export function focusFirst(panel: Element | null | undefined) {
  const el = panel?.matches?.(FOCUSABLE) ? panel : panel?.querySelector(FOCUSABLE);
  if (el instanceof HTMLElement) el.focus({ preventScroll: true });
}

/* ---------- Platzhalter, damit „an Ort bleiben“ nicht an einer zu kurzen Seite scheitert ---------- */

let held = 0;
function release() {
  held = 0;
  document.body.style.minHeight = '';
  window.removeEventListener('scroll', onHeldScroll);
  window.removeEventListener('hashchange', release);
}
function onHeldScroll() {
  // nur so viel Höhe halten, wie das Bild gerade braucht – unten rollt der leere Rest unbemerkt weg
  if (window.scrollY <= 0) return release();
  const need = window.scrollY + window.innerHeight;
  if (need >= held) return;
  held = need;
  const bodyTop = document.body.getBoundingClientRect().top + window.scrollY;
  document.body.style.minHeight = `${Math.max(0, need - bodyTop)}px`;
  if (document.documentElement.scrollHeight > need + 1) release();
}
/** Seite mindestens so hoch halten, dass `docHeight` (Dokument-Koordinaten) erreichbar bleibt. */
function holdHeight(docHeight: number) {
  if (typeof document === 'undefined') return;
  const bodyTop = document.body.getBoundingClientRect().top + window.scrollY;
  held = Math.max(held, docHeight);
  document.body.style.minHeight = `${Math.max(0, held - bodyTop)}px`;
  window.addEventListener('scroll', onHeldScroll, { passive: true });
  window.addEventListener('hashchange', release);
}

type Pending = {
  el: Element;
  top: number;
  at: number;
  reveal?: () => Element | null | undefined;
  focus?: boolean;
};

export type KeepOptions = {
  /** Neuer Inhalt, der nach dem Aufklappen ggf. ins Bild geholt wird (Element, Getter oder CSS-Selektor). */
  reveal?: Element | null | string | (() => Element | null | undefined);
  /** Fokus auf das erste Feld des neuen Inhalts – sonst nur, wenn der Auslöser verschwindet. */
  focus?: boolean;
};

/** Das Element nach dem Rendern wieder an `top` (Bildschirm-Koordinaten) bringen. */
function settle(p: Pending) {
  if (!p.el.isConnected) return;
  const scroller = scrollParent(p.el);
  // nie unter einer Kopf- oder Zurück-Leiste stehen lassen (z. B. ein Kopf, der darüber lag)
  const minTop = visibleArea(scroller).top + 8;
  const goal = Math.max(p.top, minTop);
  const diff = p.el.getBoundingClientRect().top - goal;
  if (Math.abs(diff) <= 1) return;
  if (scroller) {
    scroller.scrollTop += diff;
    return;
  }
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (window.scrollY + diff > max) holdHeight(window.scrollY + diff + window.innerHeight);
  window.scrollBy({ top: diff, behavior: 'instant' as ScrollBehavior });
}

/**
 * Für jeden Knopf, der etwas auf- oder zuklappt (auch Akkordeons): im Klick `keep(e.currentTarget)`
 * aufrufen, dann den Zustand ändern. Der Hook muss in der Komponente stehen, die dabei neu rendert
 * (die den Zustand hält oder ihn als Eigenschaft bekommt).
 */
export function useKeepInView(): (el: Element | null | undefined, opts?: KeepOptions) => void {
  const pending = useRef<Pending | null>(null);
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    if (!p || typeof window === 'undefined' || Date.now() - p.at > 1500) return;
    settle(p);
    const panel = p.reveal?.();
    if (panel) revealBelow(p.el.isConnected ? p.el : null, panel);
    // Auslöser weg (durch Inhalt ersetzt) → erstes Feld des neuen Inhalts; sonst behält er den Fokus
    if (panel && (p.focus || !p.el.isConnected)) focusFirst(panel);
  });
  return useCallback((el, opts = {}) => {
    if (!el) return;
    const r = opts.reveal;
    const reveal = typeof r === 'string' ? () => document.querySelector(r) : typeof r === 'function' ? r : r ? () => r : undefined;
    pending.current = { el, top: el.getBoundingClientRect().top, at: Date.now(), reveal, focus: opts.focus };
  }, []);
}

/**
 * Für Klappen ohne React-Zustand (<details>): Lage jetzt merken, im nächsten Bild (vor dem Zeichnen)
 * ausgleichen und – falls geöffnet – den Anfang des neuen Inhalts zeigen.
 */
export function keepOnNextFrame(el: Element | null | undefined, reveal?: () => Element | null | undefined) {
  if (!el || typeof window === 'undefined') return;
  const p: Pending = { el, top: el.getBoundingClientRect().top, at: Date.now() };
  window.requestAnimationFrame(() => {
    settle(p);
    const panel = reveal?.();
    if (panel) revealBelow(el, panel);
  });
}

/**
 * Gemerkte Position wiederherstellen, sobald die Seite hoch genug ist (sie baut sich nach dem Zurück
 * evtl. erst auf); eigenes Scrollen bricht sofort ab. `done` läuft in jedem Fall am Ende.
 */
export function restoreScroll(y: number, done?: () => void, ms = 1500) {
  let stop = false;
  const quit = () => {
    stop = true;
  };
  const until = Date.now() + ms;
  let timer = 0;
  const cleanup = () => {
    window.clearTimeout(timer);
    window.removeEventListener('touchstart', quit);
    window.removeEventListener('wheel', quit);
    done?.();
  };
  const tick = () => {
    if (stop) return cleanup();
    window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    if (Math.abs(window.scrollY - y) > 2 && Date.now() < until) timer = window.setTimeout(tick, 50);
    else cleanup();
  };
  window.addEventListener('touchstart', quit, { passive: true });
  window.addEventListener('wheel', quit, { passive: true });
  tick();
}
