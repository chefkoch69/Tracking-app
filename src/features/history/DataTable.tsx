import { useMemo, useState } from 'react';
import { askConfirm } from '../../components/confirm';
import { saveFile } from '../../platform/save';
import { addDays, dayKey, diaryDay, entryDay, parseDayKey } from '../../core/model/dates';
import { fieldSpec, formatShort, formatValue, severity } from '../../core/fields/fieldTypes';
import { diaryDayEnd } from '../../core/body/anamnesis';
import { complaintLevel, observationLabel, observationText } from '../../core/body/complaints';
import { dayValues, entrySearchText, exportLongCsv, exportTrackerCsv, searchText, type ExportRow, type LabeledValue } from '../../core/analysis/dataExport';
import type { BodyObservation, Entry, FieldDef, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { severityColor } from '../../components/fieldInputs';
import { navigate } from '../../app/router';
import { ValuePills } from '../../components/entryViews';
import { scaleWord } from '../../core/fields/scaleWord';

// MEHR-5: 50 Zeilen, dann „Weitere anzeigen“ – keine hohe Tabelle mit eigenem Scrollbereich
const PAGE = 50;
const RANGES = [
  { days: 7, label: '7 Tage' },
  { days: 30, label: '30 Tage' },
  { days: 90, label: '90 Tage' },
  { days: 0, label: 'Alles' },
];

type SortKey = 'time' | 'tracker' | string;

/** Eine Tabellenzeile: Eintrag oder Tageswerte (Stimmung, Notiz … aus „Heute“); `at` zum Sortieren. */
type Row = ({ kind: 'entry'; entry: Entry; tracker: Tracker } | { kind: 'day'; date: string; values: LabeledValue[] }) & { key: string; at: string };

/** Tag antippen → „Heute“ an diesem Tag (wie im Verlauf). */
const openDay = (k: string) => navigate(k === diaryDay(new Date()) ? '/' : `/?d=${k}`);

/**
 * Rohdaten als Tabelle. Mit festem Tracker: eine Spalte je Feld (sortierbar), dazu „Körper“.
 * Ohne: alle Tracker gemischt, Werte als Pills – auch Körperkarte und Tageswerte, damit
 * Tabelle, Suche und CSV vollständig sind.
 */
export function DataTable({ fixedTracker }: { fixedTracker?: Tracker }) {
  const { data, dispatch } = useStore();
  const [trackerId, setTrackerId] = useState(fixedTracker?.id ?? 'all');
  const [query, setQuery] = useState('');
  const [range, setRange] = useState(fixedTracker ? 0 : 30);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'time', dir: -1 });
  const [limit, setLimit] = useState(PAGE);

  const tracker = fixedTracker ?? data.trackers.find((t) => t.id === trackerId);
  const byId = useMemo(() => new Map(data.trackers.map((t) => [t.id, t])), [data.trackers]);

  const custom = data.bodyFeatures;
  const rows = useMemo(() => {
    // Zeitraum in Tagebuch-Tagen (der Tag beginnt um 4 Uhr)
    const from = range ? dayKey(addDays(parseDayKey(diaryDay(new Date())), -(range - 1))) : '';
    const q = query.trim().toLocaleLowerCase('de-DE');
    let list: Row[] = data.entries.flatMap((e): Row[] => {
      const t = byId.get(e.trackerId);
      if (!t || (tracker && e.trackerId !== tracker.id)) return [];
      if (from && entryDay(e.timestamp) < from) return [];
      if (q && !entrySearchText(t, e, custom).includes(q)) return [];
      return [{ kind: 'entry', entry: e, tracker: t, key: e.id, at: e.timestamp }];
    });
    // Tageswerte nur in der gemischten Ansicht – sie gehören zu keinem Tracker
    if (!tracker) {
      for (const [date, note] of Object.entries(data.days ?? {})) {
        if (from && date < from) continue;
        const values = dayValues(note);
        if (!values.length || (q && !`tag tageswerte ${searchText(values)}`.includes(q))) continue;
        list.push({ kind: 'day', date, values, key: `day-${date}`, at: diaryDayEnd(date).toISOString() });
      }
    }
    const field = tracker?.fields.find((f) => f.id === sort.key);
    const val = (r: Row): number | string => {
      if (sort.key === 'time') return r.at;
      if (r.kind === 'day') return sort.key === 'tracker' ? 'Tageswerte' : '';
      const e = r.entry;
      if (sort.key === 'tracker') return r.tracker.name;
      if (sort.key === 'body') return Math.max(0, ...(e.body ?? []).map((o) => complaintLevel(o) ?? 0)) || '';
      if (!field) return '';
      const n = fieldSpec(field).toNumber(field, e.values[field.id] ?? null);
      return n ?? formatShort(field, e.values[field.id]);
    };
    list = [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      // Leere Werte immer ans Ende.
      if (x === '' && y !== '') return 1;
      if (y === '' && x !== '') return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de')) * sort.dir;
    });
    return list;
  }, [data.entries, data.days, byId, tracker, range, query, sort, custom]);
  const entryRows = rows.filter((r): r is Extract<Row, { kind: 'entry' }> => r.kind === 'entry');
  const dayCount = rows.length - entryRows.length;

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'time' ? -1 : 1 }));
  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : '');

  const exportFiltered = () => {
    if (tracker) {
      void saveFile(`${tracker.name}-daten.csv`, exportTrackerCsv(tracker, entryRows.map((r) => r.entry), custom), 'text/csv;charset=utf-8');
      return;
    }
    // Gemischt: „langes“ Format – eine Zeile je Wert, auch Körperkarte und Tageswerte.
    void saveFile('alle-daten.csv', exportLongCsv(rows as ExportRow[], custom), 'text/csv;charset=utf-8');
  };

  const shown = rows.slice(0, limit);
  const cols: FieldDef[] = tracker ? tracker.fields : [];
  // Tracker-Spalte nur, wenn wirklich mehrere Tracker in der Auswahl sind (sonst wiederholt sie nur den Namen)
  const multi = !tracker && new Set(entryRows.map((r) => r.tracker.id)).size > 1;
  const bodyCol = !!tracker && entryRows.some((r) => r.entry.body?.length);

  return (
    <div className="data-view">
      <div className="card data-controls">
        <div className="controls">
          {!fixedTracker && (
            <label className="cfg-row">
              <span>Tracker</span>
              <select value={trackerId} onChange={(e) => { setTrackerId(e.target.value); setSort({ key: 'time', dir: -1 }); }}>
                <option value="all">Alle Tracker</option>
                {data.trackers.map((t) => (
                  <option key={t.id} value={t.id}>{t.icon} {t.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="cfg-row">
            <span>Suchen</span>
            <input type="search" placeholder="z. B. Buscopan, Nabelregion, Stress …" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label className="cfg-row">
            <span>Zeitraum</span>
            <select value={range} onChange={(e) => setRange(Number(e.target.value))}>
              {RANGES.map((r) => (
                <option key={r.days} value={r.days}>{r.label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="actions" style={{ justifyContent: 'space-between' }}>
          <span className="muted small">
            {entryRows.length} {entryRows.length === 1 ? 'Eintrag' : 'Einträge'}
            {dayCount > 0 && ` · ${dayCount} ${dayCount === 1 ? 'Tag' : 'Tage'} mit Tageswerten`}
          </span>
          <button className="btn small" disabled={!rows.length} onClick={exportFiltered}>⤓ Auswahl als Tabelle (CSV)</button>
        </div>
      </div>

      {!rows.length ? (
        <div className="card empty"><p>Keine Einträge für diese Auswahl.</p></div>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table className={`data-table ${tracker ? '' : 'dt-mixed'}`}>
              <thead>
                <tr>
                  <th className="sticky-col sortable" onClick={() => toggleSort('time')}>Zeitpunkt{arrow('time')}</th>
                  {multi && <th className="sortable dt-col-tracker" onClick={() => toggleSort('tracker')}>Tracker{arrow('tracker')}</th>}
                  {!tracker && <th>Werte</th>}
                  {bodyCol && <th className="sortable" onClick={() => toggleSort('body')}>Körper{arrow('body')}</th>}
                  {cols.map((f) => (
                    <th key={f.id} className="sortable" onClick={() => toggleSort(f.id)} title={f.description}>
                      {f.label}
                      {f.config.unit && f.type !== 'timerange' ? ` (${f.config.unit})` : ''}
                      {arrow(f.id)}
                    </th>
                  ))}
                  <th aria-label="Aktionen" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  if (r.kind === 'day') {
                    return (
                      <tr key={r.key} className="dt-day" onClick={() => openDay(r.date)}>
                        <td className="sticky-col nowrap dt-when">
                          <b>{parseDayKey(r.date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</b>{' '}
                          <span className="muted">Tag</span>
                        </td>
                        {multi && <td className="dt-tracker muted">Tageswerte</td>}
                        <td>
                          <div className="pills">
                            {r.values.map((v) => (
                              <span key={v.field} className="value-pill" title={`${v.field}: ${v.value}`}>
                                <span className="vp-label">{v.field}</span>
                                <span className="vp-value">{v.value}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="row-actions" />
                      </tr>
                    );
                  }
                  const { entry: e, tracker: t } = r;
                  const d = new Date(e.timestamp);
                  return (
                    <tr key={r.key} onClick={() => navigate(`/t/${t.id}/entry/${e.id}`)}>
                      <td className="sticky-col nowrap dt-when">
                        <b>{d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</b>{' '}
                        <span className="muted">{d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
                      </td>
                      {multi && (
                        <td className="dt-tracker">{t.icon} {t.name}</td>
                      )}
                      {!tracker && (
                        <td>
                          <div className="dt-values">
                            {!!e.body?.length && <BodyPills body={e.body} custom={custom} />}
                            <ValuePills tracker={t} entry={e} limit={5} words />
                          </div>
                        </td>
                      )}
                      {bodyCol && (
                        <td>{e.body?.length ? <BodyPills body={e.body} custom={custom} /> : <span className="muted">–</span>}</td>
                      )}
                      {cols.map((f) => (
                        <td key={f.id} className={cellClass(f)}>
                          <Cell field={f} entry={e} />
                        </td>
                      ))}
                      <td className="row-actions" onClick={(ev) => ev.stopPropagation()}>
                        <button
                          className="btn ghost small danger"
                          aria-label="Eintrag löschen"
                          onClick={async () => (await askConfirm('Diesen Eintrag löschen?', { okLabel: 'Löschen' })) && dispatch({ type: 'entry/delete', id: e.id })}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > limit && (
            <button className="btn" onClick={() => setLimit(limit + PAGE)}>Weitere {Math.min(PAGE, rows.length - limit)} anzeigen</button>
          )}
        </div>
      )}
    </div>
  );
}

/** Angaben auf der Körperkarte als Pills: „Knie links · Schmerz“ · „stark · 7/10“. */
function BodyPills({ body, custom }: { body: BodyObservation[]; custom?: { id: string; label: string }[] }) {
  return (
    <div className="pills">
      {body.map((o, i) => {
        const lv = complaintLevel(o);
        const label = observationLabel(o, custom);
        const text = observationText(o);
        return (
          <span key={i} className="value-pill" title={`${label}: ${text}`}>
            <span className="vp-label">{label}</span>
            <span className="vp-value" style={lv !== undefined ? { background: severityColor(lv / 3), color: '#fff' } : undefined}>
              {text.split(' · ')[0]}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function cellClass(f: FieldDef) {
  if (f.type === 'text' && f.config.multiline) return 'wrap';
  return fieldSpec(f).numeric ? 'num' : '';
}

function Cell({ field, entry }: { field: FieldDef; entry: Entry }) {
  const v = entry.values[field.id];
  const text = formatShort(field, v);
  if (!text) return <span className="muted">–</span>;
  const sev = severity(field, v);
  if (sev !== null) {
    return <span className="sev-badge" style={{ background: severityColor(sev) }} title={formatValue(field, v)}>{scaleWord(field, v) || text}</span>;
  }
  // K4: „nein“ ist eine Antwort, „–“ heißt nicht beantwortet
  return <span title={formatValue(field, v)}>{field.type === 'checkbox' ? (v === true ? '✓' : 'nein') : text}</span>;
}
