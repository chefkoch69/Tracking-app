import { useState } from 'react';
import { useKeepInView } from '../app/keepInView';

/**
 * Abschnitte zum Einklappen (Rückmeldung 01.12.: „Mein Tag oder gewisse Dinge einklappen können“).
 * Der Zustand bleibt je Abschnitt auf diesem Gerät gespeichert.
 */
const KEY = (id: string) => `byot:fold:${id}`;

export function useFold(id: string, initial = true): [boolean, () => void, (open: boolean) => void] {
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(KEY(id));
      return v === null ? initial : v === '1';
    } catch {
      return initial;
    }
  });
  const set = (next: boolean) => {
    try {
      localStorage.setItem(KEY(id), next ? '1' : '0');
    } catch {
      /* egal */
    }
    setOpen(next);
  };
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(KEY(id), o ? '0' : '1');
      } catch {
        /* egal */
      }
      return !o;
    });
  // dritter Wert: zielgenau öffnen/schließen (ohne veralteten Zustand, z. B. aus Ereignis-Rückrufen)
  return [open, toggle, set];
}

/** Pfeil-Knopf neben einer Überschrift. Er bleibt beim Auf- und Zuklappen unter dem Finger (D-033). */
export function FoldToggle({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  const keep = useKeepInView();
  return (
    <button
      type="button"
      className={`fold-btn ${open ? 'open' : ''}`}
      aria-expanded={open}
      aria-label={`${label} ${open ? 'einklappen' : 'ausklappen'}`}
      onClick={(e) => {
        keep(e.currentTarget);
        onToggle();
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}
