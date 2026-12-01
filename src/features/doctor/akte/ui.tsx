import type { ReactNode } from 'react';
import type { ClinicalItem } from '../../../core/clinical/items';
import type { ProvenanceKind, ProvenanceTag } from '../../../core/clinical/provenance';
import type { FactRow, TriState } from '../../../core/clinical/summary';

/** Gemeinsame Bausteine der Arztansicht: Herkunft immer mit Symbol UND Text, Dreizustand, Einträge. */

const ICON: Record<ProvenanceKind, ReactNode> = {
  // Person
  patient: <path d="M8 8.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Zm-4.6 5.6c.3-2.6 2.2-4 4.6-4s4.3 1.4 4.6 4" />,
  // Blatt mit Ecke
  document: <path d="M4 1.8h5.2L12 4.6v9.6H4Z M9 1.8v3h3 M6 8h4 M6 10.6h4" />,
  // Haken im Kreis
  doctor: <path d="M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4Z M5.2 8.2l2 2 3.6-4" />,
  // Uhr / Gerät
  device: <path d="M5 1.8h6v2.4H5Z M5 11.8h6v2.4H5Z M3.8 4.2h8.4v7.6H3.8Z M8 6v2l1.4 1" />,
};

export function ProvIcon({ kind }: { kind: ProvenanceKind }) {
  return (
    <svg className="ak-prov-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      {ICON[kind]}
    </svg>
  );
}

/** Herkunft: je Art ein Kennzeichen mit Symbol und Text. */
export function Prov({ tags }: { tags: ProvenanceTag[] }) {
  if (!tags.length) return <span className="ak-prov unknown">Herkunft nicht erfasst</span>;
  return (
    <span className="ak-provs">
      {tags.map((t, i) => (
        <span key={i} className={`ak-prov ${t.kind}`}>
          <ProvIcon kind={t.kind} />
          {t.text}
        </span>
      ))}
    </span>
  );
}

/** „nicht erfasst“ – deutlich, nie ausgeblendet */
export const NotRecorded = ({ what }: { what?: string }) => (
  <span className="ak-unrec">
    <span aria-hidden="true">?</span> nicht erfasst{what ? ` (${what})` : ''}
  </span>
);

export function Flags({ flags }: { flags: string[] }) {
  if (!flags.length) return null;
  return (
    <span className="ak-flag" title={flags.join('\n')}>
      <span aria-hidden="true">⚠</span> widersprüchliche Angabe
    </span>
  );
}

export function ItemLine({ item, onRegion, compact }: { item: ClinicalItem; onRegion?: (r: string) => void; compact?: boolean }) {
  return (
    <li className={`ak-item ${item.flags.length ? 'flagged' : ''}`} data-item={item.id}>
      <span className="ak-when">{item.whenText || '–'}</span>
      <span className="ak-what">
        <b>{item.title}</b>
        {item.regions.length > 0 &&
          (onRegion ? (
            <button type="button" className="ak-region-link" onClick={() => onRegion(item.regions[0])}>
              {item.regionText}
            </button>
          ) : (
            <span className="ak-region">{item.regionText}</span>
          ))}
        {item.status && <span className="ak-status">{item.status}</span>}
        {!compact && item.detail && <span className="ak-detail">{item.detail}</span>}
        {!compact && item.docs.length > 0 && item.kind !== 'document' && <span className="ak-docs">Dokumente: {item.docs.map((d) => d.title).join(', ')}</span>}
        <Flags flags={item.flags} />
      </span>
      <Prov tags={item.origin} />
    </li>
  );
}

export function ItemList({ items, empty = 'nicht erfasst', onRegion, compact, label }: { items: ClinicalItem[]; empty?: string; onRegion?: (r: string) => void; compact?: boolean; label?: string }) {
  if (!items.length) return <p className="ak-empty">{empty === 'nicht erfasst' ? <NotRecorded /> : empty}</p>;
  return (
    <ul className="ak-items" aria-label={label}>
      {items.map((i) => (
        <ItemLine key={i.id} item={i} onRegion={onRegion} compact={compact} />
      ))}
    </ul>
  );
}

/** Dreizustand: Liste · „keine bekannt“ mit Datum · nicht erfasst. */
export function Tri({ tri, noneText, render }: { tri: TriState<ClinicalItem>; noneText: string; render: (i: ClinicalItem) => ReactNode }) {
  if (tri.state === 'unrecorded') return <NotRecorded />;
  if (tri.state === 'none')
    return (
      <span className="ak-none">
        <span aria-hidden="true">∅</span> {noneText} <small>(Angabe vom {tri.atText})</small> <Prov tags={tri.origin} />
      </span>
    );
  return (
    <span className="ak-tri-list">
      {tri.items.map((i) => (
        <span key={i.id} className="ak-cave-item">
          {render(i)}
          <Flags flags={i.flags} />
        </span>
      ))}
      {tri.alsoNone && (
        <span className="ak-cave-item ak-conflict">
          <span aria-hidden="true">⚠</span> außerdem angegeben: „{noneText}“ ({tri.alsoNone.atText}) – widersprüchlich
        </span>
      )}
    </span>
  );
}

export function Facts({ rows, label }: { rows: FactRow[]; label?: string }) {
  return (
    <dl className="ak-facts" aria-label={label}>
      {rows.map((r) => (
        <div key={r.label} className={r.recorded ? '' : 'unrec'}>
          <dt>{r.label}</dt>
          <dd>{r.recorded ? r.text : <NotRecorded />} {r.recorded && <Prov tags={r.origin} />}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel({ title, children, id, actions }: { title: string; children: ReactNode; id?: string; actions?: ReactNode }) {
  return (
    <section className="ak-panel" aria-labelledby={id ? `${id}-h` : undefined} aria-label={id ? undefined : title}>
      <div className="ak-panel-head">
        <h2 id={id ? `${id}-h` : undefined}>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
