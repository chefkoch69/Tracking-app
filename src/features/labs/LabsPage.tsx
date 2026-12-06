import { useEffect, useMemo, useRef, useState } from 'react';
import { DayPick } from '../../components/DayPick';
import {
  COMMON_LABS,
  LABS_FILE_FORMAT,
  labDeviation,
  labReports,
  labResultText,
  labSeries,
  labStatus,
  mergeLabs,
  parseLabNumber,
  rangeText,
  readLabsFile,
  targetStatus,
  type LabSeries,
  type LabStatus,
} from '../../core/labs/labs';
import { dayKey, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { LabTarget, LabValue } from '../../core/model/types';
import { saveFile } from '../../platform/save';
import { askConfirm } from '../../components/confirm';
import { useStore } from '../../state/store';
import { Sheet } from '../../components/Sheet';
import { LabsCompare } from './LabsCompare';

/**
 * Befunde (Funktionsplan 2b): ganzen Befund auf einmal eintragen oder als Datei einlesen,
 * jeder Wert mit Ampel gegenüber dem Referenzbereich des Labors, Verlauf über alle Befunde
 * und weiteren Bereichen mit Quelle (Leitlinie, Land, Arzt). Nur Einordnung, keine Diagnose (D-009).
 */

const STATUS_COLOR: Record<LabStatus, string> = { niedrig: '#5E9FD8', normal: '#3aa79a', hoch: '#E06A78', 'ohne Referenz': '#9aa1b8' };
const fmtDate = (d: string) => parseDayKey(d).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric' });

type LabsTab = 'werte' | 'befunde' | 'vergleich';
const TAB_KEY = 'mb:befunde-ansicht';

/** Zuletzt gewählte Ansicht dieser Sitzung; sonst „Vergleich“ ab zwei Befunden, „Nach Wert“ davor. */
function initialTab(reports: number): LabsTab {
  let saved: string | null = null;
  try {
    saved = sessionStorage.getItem(TAB_KEY);
  } catch {
    saved = null;
  }
  if (saved === 'werte' || saved === 'befunde' || (saved === 'vergleich' && reports >= 2)) return saved;
  return reports >= 2 ? 'vergleich' : 'werte';
}

export function LabsPage() {
  const { data, dispatch } = useStore();
  const labs = data.labs ?? [];
  const series = useMemo(() => labSeries(labs), [labs]);
  const reports = useMemo(() => labReports(labs), [labs]);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // MEHR-9: die gewählte Ansicht bleibt für die Sitzung, auch nach „Zurück“
  const [tab, setTabState] = useState<LabsTab>(() => initialTab(labReports(labs).length));
  const setTab = (t: LabsTab) => {
    setTabState(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* Speicher gesperrt (z. B. privates Fenster): Ansicht gilt dann nur bis zum Verlassen */
    }
  };
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Aus „Außerhalb der Norm“ oder dem Vergleich geöffnet: zum Wert springen, sonst passiert es unsichtbar weiter unten.
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const [jump, setJump] = useState<string | null>(null);
  const openValue = (key: string) => {
    setTabState('werte');
    setOpen(key);
    setJump(key);
  };
  useEffect(() => {
    if (!jump || tab !== 'werte') return;
    rowRefs.current.get(jump)?.scrollIntoView({ block: 'start' });
    setJump(null);
  }, [jump, tab]);
  const flagged = series.filter((s) => s.status === 'hoch' || s.status === 'niedrig');
  const setLabs = (next: LabValue[]) => dispatch({ type: 'meta/patch', patch: { labs: next } });

  const onImport = async (file: File) => {
    try {
      const incoming = readLabsFile(JSON.parse(await file.text()), uid);
      const r = mergeLabs(labs, incoming);
      setLabs(r.labs);
      setMsg(`${r.added} Werte übernommen${r.skipped ? `, ${r.skipped} waren schon da` : ''}.`);
    } catch (e) {
      setMsg(`Die Datei ließ sich nicht einlesen: ${(e as Error).message}`);
    }
  };

  return (
    <div className="page labs-page">
      {/* Smooth (MEHR-4): Titel in der Leiste oben, hier nur eine kurze Zeile statt eines zweiten Kopfbands */}
      <header className="sub-intro">
        <h1 className="sr-only">Befunde</h1>
        <p>Laborwerte mit Ampel zum Referenzbereich des Labors und Verlauf über alle Befunde.</p>
      </header>

      <div className="labs-actions">
        <button type="button" className="btn primary big" onClick={() => setAdding(true)}>＋ Befund eintragen</button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Befund-Datei einlesen</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0])} />
      </div>
      {msg && <p className="info">{msg}</p>}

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
          <p className="muted">„Befund eintragen“ und die Werte vom Laborbefund abschreiben – Name, Ergebnis, Einheit und den Referenzbereich, der auf dem Befund steht. Oder eine Befund-Datei einlesen.</p>
        </section>
      ) : (
        <>
          {flagged.length > 0 && (
            <section className="card labs-flagged" aria-label="Außerhalb der Norm">
              <h2>Außerhalb der Norm</h2>
              <ul>
                {flagged.map((s) => (
                  <li key={s.key}>
                    <button type="button" className="linkish" onClick={() => openValue(s.key)}>
                      <b>{s.name}</b>
                    </button>
                    <StatusValue v={s.last} />
                  </li>
                ))}
              </ul>
              <small className="muted">Hinweis für das Arztgespräch – keine Diagnose.</small>
            </section>
          )}

          <div className="seg small" role="tablist" aria-label="Ansicht">
            <button role="tab" aria-selected={tab === 'werte'} className={tab === 'werte' ? 'active' : ''} onClick={() => setTab('werte')}>Nach Wert</button>
            <button role="tab" aria-selected={tab === 'befunde'} className={tab === 'befunde' ? 'active' : ''} onClick={() => setTab('befunde')}>Nach Befund</button>
            {reports.length >= 2 && (
              <button role="tab" aria-selected={tab === 'vergleich'} className={tab === 'vergleich' ? 'active' : ''} onClick={() => setTab('vergleich')}>Vergleich</button>
            )}
          </div>

          {tab === 'vergleich' && reports.length >= 2 ? (
            <LabsCompare labs={labs} onOpen={openValue} />
          ) : tab === 'werte' ? (
            <ul className="labs-series" aria-label="Laborwerte">
              {series.map((s) => (
                <SeriesRow
                  key={s.key}
                  s={s}
                  open={open === s.key}
                  rowRef={(el) => {
                    if (el) rowRefs.current.set(s.key, el);
                    else rowRefs.current.delete(s.key);
                  }}
                  onToggle={() => setOpen(open === s.key ? null : s.key)}
                  onRemove={(id) => setLabs(labs.filter((l) => l.id !== id))}
                  onTargets={(targets) => setLabs(labs.map((l) => (s.values.some((v) => v.id === l.id) ? { ...l, targets } : l)))}
                />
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
                        <span>
                          {v.name}
                          {v.material ? <small className="muted"> · {v.material}</small> : null}
                        </span>
                        <StatusValue v={v} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <button type="button" className="btn ghost small labs-export" onClick={() => void saveFile(`befunde-${dayKey(new Date())}.json`, JSON.stringify({ format: LABS_FILE_FORMAT, version: 1, labs }, null, 1), 'application/json')}>
            Befunde als Datei sichern
          </button>
          <p className="muted small labs-note">
            Maßgeblich ist der Referenzbereich des jeweiligen Labors – er hängt von Methode, Labor und Land ab. Weitere Bereiche (Leitlinie, Land, Ärztin/Arzt) lassen sich je Wert mit Quelle ergänzen. Ein Wert außerhalb ist ein Hinweis für das Arztgespräch, keine Diagnose.
          </p>
        </>
      )}

      {adding && <ReportSheet labs={labs} onClose={() => setAdding(false)} onSave={(vals) => setLabs(mergeLabs(labs, vals).labs)} />}
    </div>
  );
}

function StatusValue({ v }: { v: LabValue }) {
  const st = labStatus(v);
  const dev = labDeviation(v);
  return (
    <span className="labs-val" style={{ '--st': STATUS_COLOR[st] } as React.CSSProperties}>
      <b>{labResultText(v)}</b>
      {(st === 'hoch' || st === 'niedrig') && (
        <em>
          {st === 'hoch' ? '↑' : '↓'} {st}
          {dev ? ` (${dev} %)` : ''}
        </em>
      )}
    </span>
  );
}

function SeriesRow({ s, open, rowRef, onToggle, onRemove, onTargets }: { s: LabSeries; open: boolean; rowRef: (el: HTMLLIElement | null) => void; onToggle: () => void; onRemove: (id: string) => void; onTargets: (t: LabTarget[]) => void }) {
  const ref = rangeText(s.last.low, s.last.high, s.unit);
  const targets = s.last.targets ?? [];
  const [addT, setAddT] = useState(false);
  const [t, setT] = useState({ label: '', low: '', high: '', source: '' });
  return (
    <li ref={rowRef} className={`labs-row-item ${open ? 'open' : ''}`} style={{ '--st': STATUS_COLOR[s.status] } as React.CSSProperties}>
      <button type="button" className="labs-row-head" aria-expanded={open} onClick={onToggle}>
        <span className="labs-dot" aria-hidden />
        <span className="labs-name">
          <b>{s.name}</b>
          <small className="muted">
            {ref ? `Norm ${ref}` : s.last.value === undefined ? 'Text-Ergebnis' : 'ohne Referenzbereich'} · {s.values.length > 1 ? `${s.values.length} Befunde` : fmtDate(s.last.date)}
          </small>
        </span>
        <span className="labs-last">
          <StatusValue v={s.last} />
          {s.trend && <small className="muted">{s.trend === 'steigt' ? '↗ steigt' : s.trend === 'fällt' ? '↘ fällt' : '→ gleich'}</small>}
        </span>
      </button>
      {open && (
        <div className="labs-detail">
          {s.values.filter((v) => v.value !== undefined).length > 1 && <Spark s={s} />}
          <ul>
            {[...s.values].reverse().map((v) => (
              <li key={v.id}>
                <span>
                  {fmtDate(v.date)}
                  {v.lab || v.code ? <small className="muted labs-detail-lab">{[v.lab, v.code].filter(Boolean).join(' · ')}</small> : null}
                </span>
                <StatusValue v={v} />
                <button type="button" className="linkish labs-del" aria-label={`${s.name} vom ${fmtDate(v.date)} löschen`} onClick={async () => (await askConfirm(`${s.name} vom ${fmtDate(v.date)} löschen?`, { okLabel: 'Löschen' })) && onRemove(v.id)}>×</button>
              </li>
            ))}
          </ul>
          <div className="labs-targets">
            <b>Bewertung</b>
            <ul>
              <li>
                <span>Labor-Referenz{s.last.lab ? ` (${s.last.lab})` : ''}</span>
                <span>{ref || '–'}</span>
                <span className="labs-tag" style={{ '--st': STATUS_COLOR[s.status] } as React.CSSProperties}>{s.status}</span>
              </li>
              {targets.map((x, i) => {
                const st = targetStatus(s.last, x);
                return (
                  <li key={i}>
                    <span>
                      {x.label}
                      {x.source ? <small className="muted"> · {x.source}</small> : null}
                    </span>
                    <span>{rangeText(x.low, x.high, s.unit)}</span>
                    <span className="labs-tag" style={{ '--st': STATUS_COLOR[st] } as React.CSSProperties}>{st}</span>
                    <button type="button" className="linkish labs-del" aria-label={`Bereich ${x.label} entfernen`} onClick={async () => (await askConfirm(`Bereich „${x.label}“ entfernen?`, { okLabel: 'Entfernen' })) && onTargets(targets.filter((_, j) => j !== i))}>×</button>
                  </li>
                );
              })}
            </ul>
            {addT ? (
              <div className="labs-target-form">
                <input aria-label="Bezeichnung des Bereichs" placeholder="z. B. Zielwert laut Arzt" value={t.label} onChange={(e) => setT({ ...t, label: e.target.value })} />
                <span className="labs-range">
                  <input aria-label="Bereich von" inputMode="decimal" placeholder="von" value={t.low} onChange={(e) => setT({ ...t, low: e.target.value })} />
                  <input aria-label="Bereich bis" inputMode="decimal" placeholder="bis" value={t.high} onChange={(e) => setT({ ...t, high: e.target.value })} />
                </span>
                <input aria-label="Quelle" placeholder="Quelle, z. B. Leitlinie, Land, Ärztin" value={t.source} onChange={(e) => setT({ ...t, source: e.target.value })} />
                <button
                  type="button"
                  className="btn small primary"
                  disabled={!t.label.trim() || (parseLabNumber(t.low) === undefined && parseLabNumber(t.high) === undefined)}
                  onClick={() => {
                    onTargets([...targets, { label: t.label.trim(), low: parseLabNumber(t.low), high: parseLabNumber(t.high), source: t.source.trim() || undefined }]);
                    setT({ label: '', low: '', high: '', source: '' });
                    setAddT(false);
                  }}
                >
                  Bereich speichern
                </button>
              </div>
            ) : (
              <button type="button" className="btn ghost small" onClick={() => setAddT(true)}>＋ weiteren Bereich (Leitlinie, Land, Arzt)</button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** Kleiner Verlauf mit Normbereich als Band. */
function Spark({ s }: { s: LabSeries }) {
  const pts = s.values.filter((v) => v.value !== undefined) as (LabValue & { value: number })[];
  const W = 300;
  const H = 70;
  const vals = pts.map((v) => v.value);
  const lo = s.last.low;
  const hi = s.last.high;
  const min = Math.min(...vals, lo ?? Infinity);
  const max = Math.max(...vals, hi ?? -Infinity);
  const pad = (max - min || 1) * 0.15;
  const y = (n: number) => H - 6 - ((n - (min - pad)) / (max - min + 2 * pad)) * (H - 12);
  const x = (i: number) => 10 + (i / Math.max(1, vals.length - 1)) * (W - 20);
  const bandTop = hi !== undefined ? y(hi) : 0;
  const bandBottom = lo !== undefined ? y(lo) : H;
  return (
    <svg className="labs-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Verlauf ${s.name}`}>
      {(lo !== undefined || hi !== undefined) && <rect x={0} width={W} y={bandTop} height={Math.max(1, bandBottom - bandTop)} className="labs-band" />}
      <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="labs-line" />
      {pts.map((v, i) => (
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

/** Einen ganzen Befund eintragen: Datum, Labor, beliebig viele Werte (Zahl oder Text wie „negativ“). */
function ReportSheet({ labs, onClose, onSave }: { labs: LabValue[]; onClose: () => void; onSave: (v: LabValue[]) => void }) {
  // K5 (D-039): das Datum steht leer, bis man wählt – ein falsches Datum verschöbe Vorher/Nachher-Vergleiche
  const [date, setDate] = useState('');
  const today = dayKey(new Date());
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
    const k = name.trim().toLocaleLowerCase('de-DE');
    const prev = [...labs].reverse().find((l) => l.name.trim().toLocaleLowerCase('de-DE') === k);
    const common = COMMON_LABS.find((c) => c.name.toLocaleLowerCase('de-DE') === k);
    const r = rows[i];
    const de = (n?: number) => (n !== undefined ? String(n).replace('.', ',') : '');
    setRow(i, { name, unit: r.unit || prev?.unit || common?.unit || '', low: r.low || de(prev?.low), high: r.high || de(prev?.high) });
  };
  const ready = rows.filter((r) => r.name.trim() && r.value.trim());
  const save = () => {
    if (!ready.length || !date) return;
    onSave(
      ready.map((r) => {
        const n = parseLabNumber(r.value);
        return {
          id: uid(),
          date,
          lab: lab.trim() || undefined,
          name: r.name.trim(),
          ...(n !== undefined ? { value: n } : { text: r.value.trim() }),
          unit: r.unit.trim() || undefined,
          low: parseLabNumber(r.low),
          high: parseLabNumber(r.high),
        };
      }),
    );
    onClose();
  };
  return (
    <Sheet title="Befund eintragen" icon="stethoscope" onClose={onClose} hideFoot>
      <div className="labs-form2">
        <div className="labs-meta">
          <div className="labs-date">
            <span className="labs-date-label">Datum der Blutabnahme</span>
            <DayPick label="Datum der Blutabnahme" value={date} onChange={setDate} today={today} />
          </div>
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
              <input aria-label={`Ergebnis ${i + 1}`} value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} />
              <input aria-label={`Einheit ${i + 1}`} value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })} />
              <span className="labs-range">
                <input aria-label={`Norm von ${i + 1}`} inputMode="decimal" value={r.low} onChange={(e) => setRow(i, { low: e.target.value })} />
                <input aria-label={`Norm bis ${i + 1}`} inputMode="decimal" value={r.high} onChange={(e) => setRow(i, { high: e.target.value })} />
              </span>
            </div>
          ))}
        </div>
        <small className="muted">Referenzbereich so abschreiben, wie er auf dem Befund steht. „&lt; 150“ heißt: nur „bis“ ausfüllen. Ergebnisse wie „negativ“ gehen auch.</small>
        {ready.length > 0 && !date && (
          <small className="labs-date-hint" role="status">
            Bitte zuerst das Datum der Blutabnahme wählen.
          </small>
        )}
        <button type="button" className="btn primary big" disabled={!ready.length || !date} onClick={save}>
          {ready.length ? `${ready.length} ${ready.length === 1 ? 'Wert' : 'Werte'} speichern` : 'Werte eintragen'}
        </button>
      </div>
    </Sheet>
  );
}
