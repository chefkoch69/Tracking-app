import { useEffect, useRef, useState } from 'react';
import { searchClinical, type SearchHit } from '../../../core/clinical/search';
import type { ClinicalSummary } from '../../../core/clinical/summary';

/** Suche über alles (Strg+K): Ereignisse, Medikamente, Befunde, Körperstellen. Pfeiltasten + Enter. */
export function SearchDialog({ s, onPick, onClose }: { s: ClinicalSummary; onPick: (h: SearchHit) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const hits = searchClinical(s, q);
  return (
    <div className="ak-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ak-search" role="dialog" aria-modal="true" aria-label="Suche in der Akte">
        <input
          ref={input}
          autoFocus
          type="search"
          value={q}
          placeholder="Suchen: Knie, Ibuprofen, CRP, Operation …"
          aria-label="Suchbegriff"
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel(Math.min(sel + 1, hits.length - 1));
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel(Math.max(sel - 1, 0));
            }
            if (e.key === 'Enter' && hits[sel]) onPick(hits[sel]);
          }}
        />
        {q && (
          <ul className="ak-hits" role="listbox" aria-label="Treffer">
            {hits.map((h, i) => (
              <li key={h.id} role="option" aria-selected={i === sel}>
                <button type="button" className={i === sel ? 'on' : ''} onClick={() => onPick(h)}>
                  <span className="ak-hit-kind">{h.kind}</span> <b>{h.label}</b> <small>{h.detail}</small>
                </button>
              </li>
            ))}
            {!hits.length && <li className="ak-empty">keine Treffer</li>}
          </ul>
        )}
        <p className="ak-hint">Enter öffnet · Esc schließt</p>
      </div>
    </div>
  );
}
