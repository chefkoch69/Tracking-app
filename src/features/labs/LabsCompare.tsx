import { useMemo, useState } from 'react';
import { CHANGE_TEXT, compareReports, filterRows, LAB_GROUPS, type CompareFilter, type CompareRow } from '../../core/labs/compare';
import { labReports, labResultText, labStatus, rangeText } from '../../core/labs/labs';
import { parseDayKey } from '../../core/model/dates';
import type { LabValue } from '../../core/model/types';

const short = (d: string) => parseDayKey(d).toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
const long = (d: string) => parseDayKey(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric' });

const FILTERS: { id: CompareFilter; label: string }[] = [
  { id: 'abnormal', label: 'nur auffällige' },
  { id: 'changed', label: 'nur veränderte' },
  { id: 'all', label: 'alle' },
];

/**
 * L1 – zwei Befunde nebeneinander: Wert · früher · später · Pfeil · Referenz · eigener Kommentar.
 * Pfeil = Richtung des Werts; Farbe = näher an / weiter von der Norm des Labors. Keine Diagnose.
 */
export function LabsCompare({ labs, onOpen }: { labs: LabValue[]; onOpen: (key: string) => void }) {
  const reports = useMemo(() => labReports(labs), [labs]);
  const [aId, setAId] = useState(reports[1]?.id);
  const [bId, setBId] = useState(reports[0]?.id);
  const [filter, setFilter] = useState<CompareFilter>('abnormal');
  const c = useMemo(() => compareReports(labs, aId, bId), [labs, aId, bId]);

  if (reports.length < 2) return <p className="card muted">Zum Vergleichen braucht es mindestens zwei Befunde.</p>;

  const rows = c ? filterRows(c.rows, filter) : [];
  const label = (id: string) => {
    const r = reports.find((x) => x.id === id)!;
    return `${long(r.date)}${r.lab ? ` · ${r.lab}` : ''} (${r.values.length})`;
  };

  return (
    <section className="card labs-compare" aria-label="Vergleich">
      <div className="lc-pick">
        <label>
          <span>früher</span>
          <select value={aId} onChange={(e) => setAId(e.target.value)}>
            {reports.map((r) => <option key={r.id} value={r.id}>{label(r.id)}</option>)}
          </select>
        </label>
        <label>
          <span>später</span>
          <select value={bId} onChange={(e) => setBId(e.target.value)}>
            {reports.map((r) => <option key={r.id} value={r.id}>{label(r.id)}</option>)}
          </select>
        </label>
      </div>

      {!c ? (
        <p className="muted">Bitte zwei verschiedene Befunde wählen.</p>
      ) : (
        <>
          <p className="lc-sum">
            <span className="lc-closer">{c.counts.closer} näher an der Norm</span>
            <span className="lc-further">{c.counts.further} weiter weg</span>
            <span>außerhalb: {c.counts.outsideA} → {c.counts.outsideB}</span>
            {c.counts.notComparable > 0 && <span>{c.counts.notComparable} nicht vergleichbar</span>}
          </p>
          <div className="chips" role="group" aria-label="Filter">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" className={`chip small ${filter === f.id ? 'active' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <p className="muted">{filter === 'abnormal' ? 'In beiden Befunden ist alles im Referenzbereich.' : 'Keine Werte für diesen Filter.'}</p>
          ) : (
            <table className="lc-table">
              <thead>
                <tr>
                  <th scope="col">Wert</th>
                  <th scope="col">{short(c.a.date)}</th>
                  <th scope="col">{short(c.b.date)}</th>
                  <th scope="col"><span className="sr-only">Veränderung</span></th>
                </tr>
              </thead>
              {LAB_GROUPS.map((g) => {
                const list = rows.filter((r) => r.group === g);
                if (!list.length) return null;
                return (
                  <tbody key={g}>
                    <tr className="lc-group">
                      <th colSpan={4} scope="rowgroup">{g}</th>
                    </tr>
                    {list.map((r) => <Row key={r.key} r={r} onOpen={onOpen} />)}
                  </tbody>
                );
              })}
            </table>
          )}
          <p className="muted small">Pfeil = Wert gestiegen oder gefallen. Grün = näher am Referenzbereich des Labors, rot = weiter davon weg. Ein Hinweis für das Arztgespräch, keine Diagnose.</p>
        </>
      )}
    </section>
  );
}

function Cell({ v }: { v?: LabValue }) {
  if (!v) return <td className="muted">–</td>;
  const st = labStatus(v);
  // Einheit steht unter dem Namen – in der Zelle nur die Zahl, damit die Tabelle aufs Handy passt
  const shown = v.value !== undefined ? v.value.toLocaleString('de-DE', { maximumFractionDigits: 3 }) : labResultText(v);
  return <td className={`lc-v ${st === 'hoch' || st === 'niedrig' ? 'out' : ''}`}>{shown}{st === 'hoch' ? ' ↑' : st === 'niedrig' ? ' ↓' : ''}</td>;
}

function Row({ r, onOpen }: { r: CompareRow; onOpen: (key: string) => void }) {
  const ref = r.b ?? r.a!;
  const arrow = r.direction === 'up' ? '▲' : r.direction === 'down' ? '▼' : r.direction === 'same' ? '=' : '';
  return (
    <tr className={`lc-row ${r.change}`}>
      <th scope="row">
        <button type="button" className="linkish" onClick={() => onOpen(r.key)}>{r.name}</button>
        <small>
          {rangeText(ref.low, ref.high, ref.unit) ? `Ref. ${rangeText(ref.low, ref.high, ref.unit)}` : ref.unit ?? ''}
          {r.note ? ` · „${r.note}“` : ''}
        </small>
      </th>
      <Cell v={r.a} />
      <Cell v={r.b} />
      <td className="lc-change" title={CHANGE_TEXT[r.change]}>
        <span aria-hidden>{arrow}</span>
        {r.pct !== undefined && r.direction !== 'same' && <small>{r.pct > 0 ? '+' : ''}{r.pct} %</small>}
        <em>{CHANGE_TEXT[r.change]}</em>
      </td>
    </tr>
  );
}
