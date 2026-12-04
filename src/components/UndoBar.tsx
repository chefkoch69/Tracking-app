import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** So lange steht die Leiste mindestens (wie „✓ beendet · Rückgängig“, HEUTE-6). */
export const UNDO_MS = 6000;
/** So lange steht „✓ Zurückgenommen“. */
const DONE_MS = 2000;
/** So lange steht „Inzwischen geändert – nicht zurückgenommen“ (länger zu lesen). */
const FAILED_MS = 5000;

/**
 * Rückgängig-Funktion: nimmt zurück und liefert nichts – oder liefert den Grund, warum sie nichts
 * geschrieben hat (#76 §2-4, z. B. „Inzwischen geändert – nicht zurückgenommen“).
 */
export type UndoFn = () => string | void;

interface UndoItem {
  key: number;
  text: string;
  undo?: UndoFn;
  done?: boolean;
  failed?: boolean;
}

/**
 * D-034: „Kopfschmerz: 13:30 → 14:00 · Rückgängig“ nach Verschieben, Dauer ziehen und Löschen.
 * Steht mindestens 6 s; danach geht sie erst mit der nächsten Berührung außerhalb oder beim Verlassen
 * der Seite – nie unter dem Finger weg (R-4). Eine neue Änderung ersetzt sie (die ältere gilt dann).
 */
export function useUndo() {
  const [item, setItem] = useState<UndoItem | null>(null);
  const itemRef = useRef(item);
  itemRef.current = item;
  const expired = useRef(false);
  const show = useCallback((text: string, undo: UndoFn) => {
    expired.current = false;
    setItem({ key: Date.now() + Math.random(), text, undo });
  }, []);
  const clear = useCallback(() => setItem(null), []);
  const run = useCallback(() => {
    const cur = itemRef.current;
    if (!cur?.undo || cur.done) return;
    // #76 §2-4: nur „✓ Zurückgenommen“, wenn wirklich zurückgenommen – sonst der Grund
    const reason = cur.undo();
    setItem(reason ? { key: cur.key, text: reason, done: true, failed: true } : { key: cur.key, text: '✓ Zurückgenommen', done: true });
  }, []);

  useEffect(() => {
    if (!item) return;
    if (item.done) {
      const t = window.setTimeout(() => setItem((cur) => (cur?.key === item.key ? null : cur)), item.failed ? FAILED_MS : DONE_MS);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => {
      expired.current = true;
    }, UNDO_MS);
    const down = (e: Event) => {
      if (!expired.current) return;
      if ((e.target as Element | null)?.closest?.('.undo-bar')) return;
      setItem((cur) => (cur?.key === item.key ? null : cur));
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('touchstart', down, { capture: true, passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('touchstart', down, true);
    };
  }, [item]);

  return { item, show, run, clear };
}

/**
 * Die Leiste selbst. `inline`: im Fenster an Ort und Stelle (wie R-5); sonst fest über der Tab-Leiste
 * bzw. über einem offenen kleinen Fenster unten.
 */
export function UndoBar({ undo, inline = false }: { undo: ReturnType<typeof useUndo>; inline?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { item, run } = undo;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || inline) return;
    // über einem offenen kleinen Fenster (Entwurf) statt dahinter
    const peek = document.querySelector('.sheet-layer.is-peek .sheet');
    el.style.bottom = peek ? `${Math.max(0, window.innerHeight - peek.getBoundingClientRect().top) + 10}px` : '';
  });
  if (!item) return null;
  return (
    <div ref={ref} className={`undo-bar ${inline ? 'inline' : ''} ${item.done ? 'done' : ''} ${item.failed ? 'failed' : ''}`} role="status" aria-live="polite">
      <span className="undo-text">{item.text}</span>
      {!item.done && item.undo && (
        <button type="button" className="btn small undo-btn" onClick={run}>
          Rückgängig
        </button>
      )}
    </div>
  );
}
