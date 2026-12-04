import { useEffect, useRef, useState } from 'react';
import { useKeepInView } from '../app/keepInView';
import { NOTE_MAX } from '../core/body/anamnesis';

/**
 * D-031: „＋ Notiz“ direkt unter einer Beschwerde (oder einer Aktivität). Zu: eine kleine Zeile –
 * entweder „＋ Notiz“ oder die Notiz selbst (kursiv, höchstens 2 Zeilen, ✎). Antippen öffnet an
 * derselben Stelle ein Textfeld (kein Fenster, kein Sprung – D-033). Jede Eingabe geht sofort an
 * `onChange`, „Speichern“ im Formular nimmt sie also auch ohne „Fertig“ mit.
 * Mit `onDone` (außerhalb eines Formulars, sofort gespeichert) heißt der Knopf „Notiz speichern“, darunter
 * steht, wann gespeichert wird, und danach kurz „✓ gespeichert“ (EINTRAG-11, HEUTE-10, EINTRAG-10).
 */
export function NoteLine({
  value,
  onChange,
  label = 'Notiz',
  id,
  placeholder = 'In eigenen Worten, z. B. „beim Bücken schlimmer“',
  onDone,
  startOpen = false,
  autoFocus = true,
}: {
  value?: string;
  onChange: (v: string) => void;
  /** Für Vorlesen: „Notiz zu Kopfschmerz“ */
  label?: string;
  id: string;
  placeholder?: string;
  /** Nach „Fertig“ (z. B. sofort speichern, wenn die Zeile außerhalb eines Formulars steht) */
  onDone?: (v: string) => void;
  startOpen?: boolean;
  autoFocus?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!savedFlash) return;
    const t = window.setTimeout(() => setSavedFlash(false), 2500);
    return () => window.clearTimeout(t);
  }, [savedFlash]);
  const anchor = useKeepInView();
  const rootRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const text = value ?? '';

  // Höhe wächst mit dem Text (ohne inneres Scrollen)
  useEffect(() => {
    const a = areaRef.current;
    if (!a) return;
    a.style.height = 'auto';
    a.style.height = `${a.scrollHeight + 2}px`;
  }, [open, text]);
  useEffect(() => {
    // Fokus ohne Springen der Seite (die Zeile steht schon da, wo getippt wurde)
    if (open && autoFocus) areaRef.current?.focus({ preventScroll: true });
  }, [open, autoFocus]);

  const toggle = (next: boolean) => {
    // EINTRAG-4 (D-033 Regel 2): beim Öffnen Textfeld und „Fertig“ über die Speichern-Leiste holen
    anchor(rootRef.current, next ? { reveal: () => rootRef.current } : undefined);
    setOpen(next);
  };
  const done = () => {
    toggle(false);
    if (onDone) {
      onDone(text);
      setSavedFlash(true);
    }
  };

  return (
    <div ref={rootRef} className={`note-line ${open ? 'open' : ''} ${text.trim() ? 'has-note' : ''}`}>
      {open ? (
        <div className="nl-edit">
          <label className="sr-only" htmlFor={id}>{label}</label>
          <textarea
            ref={areaRef}
            id={id}
            className="nl-area"
            rows={2}
            maxLength={NOTE_MAX}
            value={text}
            placeholder={placeholder}
            enterKeyHint="done"
            onChange={(e) => onChange(e.target.value)}
          />
          <div className="nl-foot">
            <small className="muted">{text.length > NOTE_MAX - 100 ? `${text.length}/${NOTE_MAX}` : onDone ? 'Wird auch beim Schließen gespeichert' : 'Wird mit gespeichert'}</small>
            <button type="button" className="btn small nl-done" onClick={done}>
              {onDone ? 'Notiz speichern' : 'Fertig'}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={`nl-btn ${text.trim() ? 'filled' : ''}`} aria-label={text.trim() ? `${label}: ${text.trim()} – ändern` : `${label} hinzufügen`} onClick={() => toggle(true)}>
          {text.trim() ? (
            <>
              <span className="nl-text">„{text.trim()}“</span>
              <span className="nl-pen" aria-hidden>✎</span>
            </>
          ) : (
            <span className="nl-add">＋ Notiz</span>
          )}
          {savedFlash && (
            <span className="nl-saved" role="status">
              ✓ gespeichert
            </span>
          )}
        </button>
      )}
    </div>
  );
}
