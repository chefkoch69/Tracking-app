import { Fragment } from 'react';
import { frequencies } from '../../../core/analysis/analytics';
import { BODY_MAPS } from '../../../core/fields/bodyMaps';
import { fmtLevel, isEmptyValue, polarityOf, scaleLevels } from '../../../core/fields/fieldTypes';
import { dayColumns, entryColumns, type ReportColumn } from '../../../core/analysis/report';
import type { Entry, FieldDef, Tracker } from '../../../core/model/types';
import { BodyMapSvg } from '../../../components/BodyMap';

const COLS = 7;
/** Ab dieser Länge wird ein einzeiliger Freitext in der schmalen Tagesspalte zur Wortsäule – dann steht er als Notiz unter der Tabelle. */
const LONG_TEXT = 40;

/**
 * Tabellen im Stil eines Papiertagebuchs: Felder als Zeilen, Einträge oder
 * Tage als Spalten (je 7), darunter Legenden und die Körperkarte.
 */
export function ReportSheet({ tracker, entries, mode }: { tracker: Tracker; entries: Entry[]; mode: 'entries' | 'days' }) {
  const shown = tracker.fields.filter((f) => !f.hidden || entries.some((e) => !isEmptyValue(e.values[f.id])));
  const cols = mode === 'days' ? dayColumns(tracker, entries) : entryColumns(tracker, entries);
  // Notizen und lange Freitexte stehen als Liste unter jeder Wochentabelle statt in einer schmalen Spalte.
  const noteOf = (c: ReportColumn, f: FieldDef): string[] => c.notes[f.id] ?? (c.values[f.id] ? [c.values[f.id]] : []);
  const asNote = (f: FieldDef) => f.type === 'text' && (!!f.config.multiline || cols.some((c) => (c.values[f.id]?.length ?? 0) > LONG_TEXT));
  // Nur Zeilen, zu denen es im Zeitraum mindestens einen Wert gibt – das hält das Blatt kurz.
  const rows = shown.filter((f) => !asNote(f) && cols.some((c) => c.values[f.id]));
  const notes = shown.filter((f) => asNote(f) && cols.some((c) => noteOf(c, f).length));
  const chunks: ReportColumn[][] = [];
  for (let i = 0; i < cols.length; i += COLS) chunks.push(cols.slice(i, i + COLS));

  const legend = new Map<string, FieldDef>();
  for (const f of shown.filter((x) => x.type === 'scale' && scaleLevels(x.config).some((l) => l.label))) {
    const key = `${f.description ?? ''}|${scaleLevels(f.config).map((l) => `${l.value}=${l.label}`).join('|')}`;
    if (!legend.has(key)) legend.set(key, f);
  }
  const maps = shown.filter((f) => f.type === 'bodymap');

  if (!entries.length) return <p className="muted">Keine Einträge im gewählten Zeitraum.</p>;
  return (
    <>
      {chunks.map((chunk, ci) => {
        const chunkNotes = notes.filter((f) => chunk.some((c) => noteOf(c, f).length));
        return (
          <Fragment key={ci}>
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>{mode === 'days' ? 'Tag' : 'Datum'}</th>
                    {chunk.map((c) => (
                      <th key={c.key}>
                        {c.head}
                        {c.sub && <small>{c.sub}</small>}
                      </th>
                    ))}
                    {Array.from({ length: COLS - chunk.length }, (_, i) => <th key={`p${i}`} />)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => (
                    <tr key={f.id}>
                      <th>
                        {f.label}
                        {f.type === 'scale' && <small> ({fmtLevel(f.config.min ?? 0)}–{fmtLevel(f.config.max ?? 0)})</small>}
                        {f.config.unit && f.type !== 'timerange' && <small> ({f.config.unit})</small>}
                      </th>
                      {chunk.map((c) => (
                        <td key={c.key}>{c.values[f.id] || <span className="muted">–</span>}</td>
                      ))}
                      {Array.from({ length: COLS - chunk.length }, (_, i) => <td key={`p${i}`} />)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {chunkNotes.length > 0 && (
              <div className="report-notes-list">
                {chunkNotes.map((f) => (
                  <div key={f.id}>
                    <b>{f.label}</b>
                    <ul>
                      {chunk
                        .filter((c) => noteOf(c, f).length)
                        .map((c) => (
                          <li key={c.key}>
                            <span>{c.head}{mode === 'entries' && c.sub ? `, ${c.sub}` : ''}:</span> {noteOf(c, f).join(' / ')}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Fragment>
        );
      })}

      {mode === 'days' && <p className="muted small report-hint">Bewertungen: Höchstwert des Tages, bei mehreren Einträgen in Klammern die Spanne. Felder ohne Angaben im Zeitraum sind ausgeblendet.</p>}
      {(legend.size > 0 || maps.length > 0) && (
        <footer className="report-legend">
          {[...legend.values()].map((f) => (
            <div key={f.id}>
              <b>{f.description?.startsWith('Stärkegrade') ? 'Stärkegrade' : f.label}:</b>
              <ul>
                {f.description?.startsWith('Stärkegrade')
                  ? f.description.replace('Stärkegrade: ', '').split(' · ').map((l) => <li key={l}>{l}</li>)
                  : // D-035: gut zuerst (bei „höher = besser“ also von oben nach unten)
                    (polarityOf(f) === 'higher-better' ? [...scaleLevels(f.config)].reverse() : scaleLevels(f.config)).map((l) => <li key={l.value}>{fmtLevel(l.value)} = {l.label || '–'}</li>)}
              </ul>
            </div>
          ))}
          {maps.map((f) => {
            const kind = f.config.bodyMap ?? 'abdomen';
            const freq = frequencies(f, entries);
            const max = Math.max(1, ...freq.map((x) => x.count));
            const intensity = Object.fromEntries(BODY_MAPS[kind].regions.map((r) => [r.id, (freq.find((x) => x.label === r.label)?.count ?? 0) / max]));
            return (
              <div key={f.id} className="report-map">
                <b>{f.label} – Häufigkeit</b>
                <BodyMapSvg kind={kind} intensity={intensity} color={tracker.color} size="small" />
                <ul>{freq.map((x) => <li key={x.label}>{x.label}: {x.count}×</li>)}</ul>
              </div>
            );
          })}
        </footer>
      )}
    </>
  );
}
