/**
 * E1b – ein Ort zum Eintragen: Karten in „Mein Tag“ tragen nicht selbst ein,
 * sondern öffnen oben die Karte „Eintragen“ an der passenden Stelle.
 */
export type ComposeWant = 'mood' | 'symptom';
const EVENT = 'mb:compose';

export function openCompose(want: ComposeWant) {
  window.dispatchEvent(new CustomEvent<ComposeWant>(EVENT, { detail: want }));
}

export function onCompose(fn: (want: ComposeWant) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<ComposeWant>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
