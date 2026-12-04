import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Doodle } from './Doodle';

/** Offene Fenster (oberstes zuletzt): Scrollsperre zählt mit, Escape schließt nur das oberste. */
const openSheets: { close: () => void }[] = [];

/**
 * Fenster von unten (wie bei Mobil-Apps üblich): Titel, Inhalt, großer „Fertig“-Knopf.
 * Tippen auf den Hintergrund oder ✕ schließt; alles wird beim Antippen sofort gespeichert.
 */
export function Sheet({ title, icon, color, onClose, children, doneLabel = 'Fertig', hideFoot, modal = true, className, head }: {
  title: string;
  icon?: string;
  color?: string;
  onClose: () => void;
  children: ReactNode;
  doneLabel?: string;
  hideFoot?: boolean;
  /** false: Fenster liegt unten über der Seite, ohne Abdunkeln und ohne Sperre – darüber bleibt alles bedienbar (3D-Figur) */
  modal?: boolean;
  className?: string;
  /** zusätzliche Knöpfe im Kopf vor ✕ */
  head?: ReactNode;
}) {
  // onClose kann sich bei jedem Rendern ändern – über eine Referenz, damit Sperre und Escape-Taste
  // nicht bei jedem Rendern neu gesetzt werden (sonst blieb die Seite nach verschachtelten Fenstern gesperrt).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const me = { close: () => closeRef.current() };
    openSheets.push(me);
    if (modal) document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => {
      // eine offene Bestätigungsfrage fängt Escape selbst ab – das Fenster darunter bleibt offen
      if (e.key === 'Escape' && openSheets[openSheets.length - 1] === me && !document.querySelector('.dialog-backdrop')) me.close();
    };
    window.addEventListener('keydown', esc);
    return () => {
      openSheets.splice(openSheets.indexOf(me), 1);
      if (modal && !openSheets.length) document.body.style.overflow = '';
      window.removeEventListener('keydown', esc);
    };
    // modal ändert sich während das Fenster offen ist nicht
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className={`sheet-layer ${modal ? '' : 'is-peek'} ${className ?? ''}`}>
      {modal && <div className="sheet-backdrop" onClick={onClose} aria-hidden />}
      <div className="sheet" role="dialog" aria-modal={modal ? 'true' : undefined} aria-label={title} style={{ '--cat': color } as React.CSSProperties}>
        <div className="sheet-grab" aria-hidden />
        {/* ohne Symbol bzw. mit Zusatz-Knöpfen eigene Spalten – sonst rutscht ✕ in die Mitte oder aus dem Bild */}
        <header className={`sheet-head ${icon ? '' : 'no-icon'} ${head ? 'has-head' : ''}`}>
          {icon && (
            <span className="sheet-icon">
              <Doodle name={icon} size={24} />
            </span>
          )}
          <h2>{title}</h2>
          {head}
          <button type="button" className="sheet-x" aria-label="Schließen" onClick={onClose}>✕</button>
        </header>
        <div className="sheet-body">{children}</div>
        {!hideFoot && (
          <footer className="sheet-foot">
            <button type="button" className="btn primary big" onClick={onClose}>{doneLabel}</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
