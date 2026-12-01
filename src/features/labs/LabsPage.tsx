import { useMemo, useState } from 'react';
import { COMMON_LABS } from '../doctor/LabsCard';
import { labDeviation, labReports, labSeries, labStatus, parseLabNumber, type LabSeries, type LabStatus } from '../../core/labs/labs';
import { dayKey, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { LabValue } from '../../core/model/types';
import { useStore } from '../../state/store';
import { Sheet } from '../today/DayCards';

/**
 * Befunde (Funktionsplan 2b): ganzen Befund auf einmal eintragen, jeder Wert mit Ampel
 * gegenüber dem Referenzbereich des Labors und Verlauf über alle Befunde.
 * Nur Einordnung, keine Diagnose (D-009).
 */

const STATUS_COLOR: Record<LabStatus, string> = { niedrig: '#5E9FD8', normal: '#3aa79a', hoch: '#E06A78', 'ohne Referenz': '#9aa1b8' };
const fmtDate = (d: string, year: 'numeric' | '2-digit' = 'numeric') => parseDayKey(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year });
const fmtNum = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 3 });

export function LabsPage() {
  const { data, dispatch } = useStore();
  const labs = data.labs ?? [];
  const series = useMemo(() => labSeries(labs), [labs]);
  const reports = useMemo(() => labReports(labs), [labs]);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<'werte' | 'befunde'>('werte');
  const flagged = series.filter((s) => s.status === 'hoch' || s.status === 'niedrig');
  const remove = (id: string) => dispatch({ type: 'meta/patch', patch: { labs: labs.filter((l) => l.id !== id) } });

  return (
    <div className="page labs-page">
      <header className="page-head">
        <h1>Befunde</h1>
        <p>Laborwerte vom Befund abschreiben – die App zeigt, was außerhalb des Referenzbereichs liegt und wie sich Werte entwickeln.</p>
      </header>

      <button type="button" className="btn primary big labs-add" onClick={() => setAdding(true)}>＋ Befund eintragen</button>

      {labs.length > 0 && (
        <section className="card labs-summary" aria-label="Überblick">
          <div>
            <b>{series.length}</b>
            <small>Werte</small>
          </div>
          <div>
            <b>{reports.length}</b>
            <small>Befunde</small>
          </div>
          <div className={flagged.length ? 'warn' : ''}>
            <b>{flagged.length}</b>
            <small>außerhalb der Norm</small>
          </div>
        </section>
      )}

      {labs.length === 0 ? (
        <section className="card labs-empty">
          <h2>Noch keine Befunde</h2>
          <p className="muted">Tippe auf „Befund eintragen“ und schreib die Werte von deinem Laborbefund ab – Name, Ergebnis, Einheit und den Referenzbereich, der auf dem Befund steht.</p>
        </section>
      ) : (
        <>
          <div className="seg small" role="tablist" aria-label="Ansicht">
            <button role="tab" aria-selected={tab === 'werte'} className={tab === 'werte' ? 'active' : ''} onClick={() => setTab('werte')}>Nach Wert</button>
            <button role="tab" aria-selected={tab === 'befunde'} className={tab === 'befunde' ? 'active' : ''} onClick={() => setTab('befunde')}>Nach Befund</button>
          </div>

          {tab === 'werte' ? (
            <ul className="labs-series" aria-label="Laborwerte">
              {series.map((s) => (
                <SeriesRow key={s.key} s={s} open={open === s.key} onToggle={() => setOpen(open === s.key ? null : s.key)} onRemove={remove} />
              ))}
            </ul>
          ) : (
            <div className="labs-reports">
              {reports.map((r) => (
                <section key={r.id} className="card labs-report">
                  <header>
                    <b>{fmtDate(r.date)}</b>
                    {r.lab && <span className="muted"> · {r.lab}</span>}
                    <small className={r.outOfRange ? 'labs-warn' : 'muted'}>{r.outOfRange ? `${r.outOfRange} außerhalb` : 'alles im Bereich'}</small>
                  </header>
                  <ul>
                    {r.values.map((v) => (
                      <li key={v.id}>
                        <span>{v.name}</span>
                        <StatusValue v={v} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <p className="muted small labs-note">Der Referenzbereich gilt für das jeweilige Labor. Ein Wert außerhalb ist ein Hinweis für das Arztgespräch – keine Diagnose.</p>
        </>
      )}

      {adding && <ReportSheet labs={labs} onClose={() => setAdding(false)} onSave={(vals) => dispatch({ type: 'meta/patch', patch: { labs: [...labs, ...vals] } })} />}
    </div>
  );
}

function StatusValue({ v }: { v: LabValue }) {
  const st = labStatus(v);
  const dev = labDeviation(v);
  return (
    <span className="labs-val" style={{ '--st': STATUS_COLOR[st] } as React.CSSProperties}>
      <b>
        {fmtNum(v.value)} {v.unit ?? ''}
      </b>
      {(st === 'hoch' || st === 'niedrig') && (
        <em>
          {st === 'hoch' ? '↑' : '↓'} {st}
          {dev ? ` (${dev} %)` : ''}
        </em>
      )}
    </span>
  );
}

function SeriesRow({ s, open, onToggle, onRemove }: { s: LabSeries; open: boolean; onToggle: () => void; onRemove: (id: string) => void }) {
  const ref = s.last.low !== undefined || s.last.high !== undefined ? `Norm ${s.last.low !== undefined ? fmtNum(s.last.low) : '…'}–${s.last.high !== undefined ? fmtNum(s.last.high) : '…'} ${s.unit ?? ''}` : 'ohne Referenzbereich';
  return (
    <li className={`labs-row-item ${open ? 'open' : ''}`} style={{ '--st': STATUS_COLOR[s.status] } as React.CSSProperties}>
      <button type="button" className="labs-row-head" aria-expanded={open} onClick={onToggle}>
        <span className="labs-dot" aria-hidden />
        <span className="labs-name">
          <b>{s.name}</b>
          <small className="muted">
            {ref} · {s.values.length > 1 ? `${s.values.length} Befunde` : fmtDate(s.last.date)}
          </small>
        </span>
        <span className="labs-last">
          <StatusValue v={s.last} />
          {s.trend && <small className="muted">{s.trend === 'steigt' ? '↗ steigt' : s.trend === 'fällt' ? '↘ fällt' : '→ gleich'}</small>}
        </span>
      </button>
      {open && (
        <div className="labs-detail">
          {s.values.length > 1 && <Spark s={s} />}
          <ul>
            {[...s.values].reverse().map((v) => (
              <li key={v.id}>
                <span>
                  {fmtDate(v.date)}
                  {v.lab ? <small className="muted"> · {v.lab}</small> : null}
                </span>
                <StatusValue v={v} />
                <button type="button" className="linkish labs-del" aria-label={`${s.name} vom ${fmtDate(v.date)} löschen`} onClick={() => onRemove(v.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/** Kleiner Verlauf mit Normbereich als Band. */
function Spark({ s }: { s: LabSeries }) {
  const W = 300;
  const H = 70;
  const vals = s.values.map((v) => v.value);
  const lo = s.last.low;
  const hi = s.last.high;
  const min = Math.min(...vals, lo ?? Infinity);
  const max = Math.max(...vals, hi ?? -Infinity);
  const pad = (max - min || 1) * 0.15;
  const y = (n: number) => H - 6 - ((n - (min - pad)) / (max - min + 2 * pad)) * (H - 12);
  const x = (i: number) => 10 + (i / Math.max(1, vals.length - 1)) * (W - 20);
  return (
    <svg className="labs-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Verlauf ${s.name}`}>
      {lo !== undefined && hi !== undefined && <rect x={0} width={W} y={y(hi)} height={Math.max(1, y(lo) - y(hi))} className="labs-band" />}
      <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="labs-line" />
      {s.values.map((v, i) => (
        <circle key={v.id} cx={x(i)} cy={y(v.value)} r={4} fill={STATUS_COLOR[labStatus(v)]} />
      ))}
    </svg>
  );
}

interface Row {
  name: string;
  value: string;
  unit: string;
  low: string;
  high: string;
}
const emptyRow = (): Row => ({ name: '', value: '', unit: '', low: '', high: '' });

/** Einen ganzen Befund eintragen: Datum, Labor, beliebig viele Werte. */
function ReportSheet({ labs, onClose, onSave }: { labs: LabValue[]; onClose: () => void; onSave: (v: LabValue[]) => void }) {
  const [date, setDate] = useState(dayKey(new Date()));
  const [lab, setLab] = useState('');
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow(), emptyRow()]);
  const known = [...new Set([...labs.map((l) => l.name.trim()), ...COMMON_LABS.map((c) => c.name)])];
  const labsUsed = [...new Set(labs.map((l) => l.lab?.trim()).filter(Boolean))] as string[];
  const setRow = (i: number, patch: Partial<Row>) =>
    setRows((rs) => {
      const next = rs.map((r, j) => (j === i ? { ...r, ...patch } : r));
      if (i === rs.length - 1 && (patch.name || patch.value)) next.push(emptyRow());
      return next;
    });
  const pickName = (i: number, name: string) => {
    const prev = [...labs].reverse().find((l) => l.name.trim().toLocaleLowerCase('de-DE') === name.trim().toLocaleLowerCase('de-DE'));
    const common = COMMON_LABS.find((c) => c.name.toLocaleLowerCase('de-DE') === name.trim().toLocaleLowerCase('de-DE'));
    const r = rows[i];
    setRow(i, {
      name,
      unit: r.unit || prev?.unit || common?.unit || '',
      low: r.low || (prev?.low !== undefined ? String(prev.low).replace('.', ',') : ''),
      high: r.high || (prev?.high !== undefined ? String(prev.high).replace('.', ',') : ''),
    });
  };
  const ready = rows.filter((r) => r.name.trim() && parseLabNumber(r.value) !== undefined);
  const invalid = rows.filter((r) => r.name.trim() && r.value.trim() && parseLabNumber(r.value) === undefined);
  const save = () => {
    if (!ready.length || invalid.length) return;
    onSave(
      ready.map((r) => ({
        id: uid(),
        date,
        lab: lab.trim() || undefined,
        name: r.name.trim(),
        value: parseLabNumber(r.value)!,
        unit: r.unit.trim() || undefined,
        low: parseLabNumber(r.low),
        high: parseLabNumber(r.high),
      })),
    );
    onClose();
  };
  return (
    <Sheet title="Befund eintragen" icon="stethoscope" onClose={onClose} hideFoot>
      <div className="labs-form2">
        <div className="labs-meta">
          <label>
            Datum
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            Labor / Praxis <small className="muted">(optional)</small>
            <input list="labs-places" value={lab} onChange={(e) => setLab(e.target.value)} placeholder="z. B. Hausarzt" />
            <datalist id="labs-places">
              {labsUsed.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
        </div>
        <datalist id="labs-names">
          {known.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="labs-grid" role="table" aria-label="Werte des Befunds">
          <div className="labs-grid-head" role="row">
            <span>Wert</span>
            <span>Ergebnis</span>
            <span>Einheit</span>
            <span>Norm von–bis</span>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="labs-grid-row" role="row">
              <input aria-label={`Name ${i + 1}`} list="labs-names" value={r.name} placeholder="z. B. CRP" onChange={(e) => pickName(i, e.target.value)} />
              <input aria-label={`Ergebnis ${i + 1}`} inputMode="decimal" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} className={r.value.trim() && parseLabNumber(r.value) === undefined ? 'bad' : ''} />
              <input aria-label={`Einheit ${i + 1}`} value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })} />
              <span className="labs-range">
                <input aria-label={`Norm von ${i + 1}`} inputMode="decimal" value={r.low} onChange={(e) => setRow(i, { low: e.target.value })} />
                <input aria-label={`Norm bis ${i + 1}`} inputMode="decimal" value={r.high} onChange={(e) => setRow(i, { high: e.target.value })} />
              </span>
            </div>
          ))}
        </div>
        <small className="muted">Den Referenzbereich so abschreiben, wie er auf dem Befund steht – er ist je Labor verschieden. „&lt;0,5“ geht auch.</small>
        <button type="button" className="btn primary big" disabled={!ready.length || invalid.length > 0} onClick={save}>
          {ready.length ? `${ready.length} ${ready.length === 1 ? 'Wert' : 'Werte'} speichern` : 'Werte eintragen'}
        </button>
      </div>
    </Sheet>
  );
}
