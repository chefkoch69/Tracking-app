import { useState } from 'react';
import { Doodle } from './Doodle';
import { searchLibrary, type LibItem } from '../core/diary/library';

/**
 * „Suchen oder anlegen“: ein Suchfeld über einer Liste. Gibt es den Begriff nicht,
 * legt ein Tipp ihn neu an. `taken` = schon vorhandene/gewählte Begriffe (mit Haken).
 */
export function SearchOrCreate({
  library,
  own = [],
  taken = [],
  placeholder = 'Suchen oder anlegen',
  onPick,
  limit = 12,
}: {
  library: LibItem[];
  own?: string[];
  taken?: string[];
  placeholder?: string;
  onPick: (label: string) => void;
  limit?: number;
}) {
  const [q, setQ] = useState('');
  const results = searchLibrary(q, library, own).slice(0, limit);
  const exact = results.some((r) => r.label.toLocaleLowerCase('de-DE') === q.trim().toLocaleLowerCase('de-DE'));
  const has = (l: string) => taken.some((t) => t.toLocaleLowerCase('de-DE') === l.toLocaleLowerCase('de-DE'));
  return (
    <div className="soc">
      <input className="soc-input" type="search" value={q} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setQ(e.target.value)} />
      <ul className="soc-list">
        {q.trim() && !exact && (
          <li>
            <button
              type="button"
              className="soc-item create"
              onClick={() => {
                onPick(q.trim().replace(/^./, (c) => c.toLocaleUpperCase('de-DE')));
                setQ('');
              }}
            >
              <span className="soc-icon">＋</span> „{q.trim()}“ neu anlegen
            </button>
          </li>
        )}
        {results.map((r) => (
          <li key={r.label}>
            <button
              type="button"
              className={`soc-item ${has(r.label) ? 'on' : ''}`}
              onClick={() => {
                onPick(r.label);
                setQ('');
              }}
            >
              <span className="soc-icon">{r.icon ? <Doodle name={r.icon} size={22} /> : <Doodle name="note" size={22} />}</span>
              {r.label}
              {has(r.label) && <span className="soc-check">✓</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
