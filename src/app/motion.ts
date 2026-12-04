/**
 * Smooth (GLOBAL-12): „Bewegung reduzieren“ gilt auch für Scrollen per JavaScript.
 * Die CSS-Regel (keine Übergänge/Animationen) greift bei scrollIntoView({ behavior: 'smooth' }) nicht.
 */

const query = '(prefers-reduced-motion: reduce)';

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

/** 'smooth', außer „Bewegung reduzieren“ ist eingeschaltet – dann springt die Seite sofort. */
export function scrollBehavior(): ScrollBehavior {
  return reducedMotion() ? 'auto' : 'smooth';
}

/** Ersetzt 'smooth' durch 'auto', wenn „Bewegung reduzieren“ an ist (für Optionen von scrollTo/scrollIntoView). */
export function calmScrollOptions<T>(opts: T): T {
  if (opts && typeof opts === 'object' && (opts as { behavior?: ScrollBehavior }).behavior === 'smooth' && reducedMotion()) {
    return { ...opts, behavior: 'auto' } as T;
  }
  return opts;
}

let installed = false;
/**
 * Einmal beim Start: alle Scroll-Aufrufe der App (auch künftige) beachten „Bewegung reduzieren“,
 * ohne dass jede Stelle daran denken muss.
 */
export function installCalmScrolling() {
  if (installed || typeof window === 'undefined' || typeof Element === 'undefined') return;
  installed = true;
  const intoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
    return intoView.call(this, calmScrollOptions(arg));
  };
  const winTo = window.scrollTo.bind(window) as (...a: unknown[]) => void;
  window.scrollTo = ((...a: unknown[]) => winTo(...(a.length === 1 ? [calmScrollOptions(a[0])] : a))) as typeof window.scrollTo;
  const winBy = window.scrollBy.bind(window) as (...a: unknown[]) => void;
  window.scrollBy = ((...a: unknown[]) => winBy(...(a.length === 1 ? [calmScrollOptions(a[0])] : a))) as typeof window.scrollBy;
  const elTo = Element.prototype.scrollTo as (this: Element, ...a: unknown[]) => void;
  Element.prototype.scrollTo = function (this: Element, ...a: unknown[]) {
    return elTo.apply(this, a.length === 1 ? [calmScrollOptions(a[0])] : a);
  } as typeof Element.prototype.scrollTo;
}
