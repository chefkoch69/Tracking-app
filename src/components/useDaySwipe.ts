import { useRef, type TouchEvent } from 'react';

/**
 * Tag wechseln mit einer Wischbewegung zur Seite (Heute und die 24-Stunden-Ansicht, D-032):
 * nach rechts = Tag davor, nach links = Tag danach. Nur deutlich waagerechte Bewegungen ab 40 px
 * zählen, damit normales Scrollen nichts auslöst. Rückgabe: Handler für das Element mit dem Tag.
 * `isBlocked` (D-034, optional): gehört die Berührung gerade einer anderen Geste (Eintrag ziehen,
 * ausgewählt), zählt das Wischen nicht.
 */
export function useDaySwipe(shift: (n: -1 | 1) => void, isBlocked?: () => boolean) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const touch = e.touches[0];
      start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchCancel: () => {
      start.current = null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || isBlocked?.()) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - s.x;
      const dy = touch.clientY - s.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) shift(dx > 0 ? -1 : 1);
    },
  };
}
