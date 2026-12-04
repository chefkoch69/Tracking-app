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

/**
 * Pfeil-Knopf neben einer Überschrift. Er bleibt beim Auf- und Zuklappen unter dem Finger (D-033). Beim Aufklappen
 * wird der Anfang des Inhalts gezeigt, falls er unter der Tab-Leiste läge (HEUTE-4, D-033 Regel 2): `reveal`, sonst
 * das Element nach der Kopfzeile, in der der Knopf steht.
 */
export function FoldToggle({ open, onToggle, label, reveal }: { open: boolean; onToggle: () => void; label: string; reveal?: (btn: HTMLElement) => Element | null | undefined }) {
  const keep = useKeepInView();
  return (
    <button
      type="button"
      className={`fold-btn ${open ? 'open' : ''}`}
      aria-expanded={open}
      aria-label={`${label} ${open ? 'einklappen' : 'ausklappen'}`}
      onClick={(e) => {
        const btn = e.currentTarget;
        keep(btn, open ? undefined : { reveal: () => (reveal ? reveal(btn) : btn.parentElement?.nextElementSibling) });
        onToggle();
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}
