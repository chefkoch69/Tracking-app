import { observationLabel, observationText } from '../body/complaints';
import { MOOD_WORD, moodScoreOf } from '../diary/mood';
import { activityText } from '../diary/activities';
import { fmtLevel, formatValue, isEmptyValue } from '../fields/fieldTypes';
import type { DayNote, Entry, Tracker } from '../model/types';

/**
 * „Alle Einträge als Tabelle & Export“ (Verlauf): was in Tabelle, Suche und CSV steht.
 * Neben den Feldern auch die Körperkarte und die Tageswerte (Stimmung, Gefühle, Energie,
 * Schlaf von Hand, Notizen) – damit ein Export für den Arzt nichts stillschweigend weglässt.
 * Datum und Uhrzeit immer in Ortszeit.
 */

type CustomFeatures = { id: string; label: string }[];

export interface LabeledValue {
  field: string;
  value: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Datum und Uhrzeit in Ortszeit, z. B. „02.12.2026“ und „21:00“. */
export function localDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return { date: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** „2026-12-02“ → „02.12.2026“ */
export function localDate(dayKey: string): string {
  const [y, m, d] = dayKey.split('-');
  return `${d}.${m}.${y}`;
}

/** Angaben auf der Körperkarte: „Knie links · Schmerz“ → „stark · 7/10“. */
export function bodyValues(e: Entry, custom: CustomFeatures = []): LabeledValue[] {
  return (e.body ?? []).map((o) => ({ field: observationLabel(o, custom), value: observationText(o) }));
}

/** Tageswerte eines Tages (aus „Heute“): Stimmung, Gefühle, Energie, Schlaf von Hand, Notizen. */
export function dayValues(d: DayNote | undefined): LabeledValue[] {
  if (!d) return [];
  const out: LabeledValue[] = [];
  const score = moodScoreOf(d);
  if (score !== undefined) out.push({ field: 'Stimmung', value: typeof d.moodScore === 'number' ? `${MOOD_WORD(score)} (${fmtLevel(score)}/10)` : MOOD_WORD(score) });
  // D-038: alte Tagesliste unverändert als „Gefühle“ – ihr wird beim Export keine Tageszeit erfunden
  if (d.feelings?.length) out.push({ field: 'Gefühle', value: d.feelings.join(', ') });
  if (d.feelingsMidday?.length) out.push({ field: 'Gefühle Mittag', value: d.feelingsMidday.join(', ') });
  if (d.feelingsEvening?.length) out.push({ field: 'Gefühle Abend', value: d.feelingsEvening.join(', ') });
  if (d.moodNote?.trim()) out.push({ field: 'Notiz zur Stimmung', value: d.moodNote.trim() });
  if (typeof d.energy === 'number') out.push({ field: 'Energie', value: `${fmtLevel(d.energy)} von 5` });
  if (typeof d.sleepHours === 'number') out.push({ field: 'Schlaf (von Hand)', value: `${fmtLevel(d.sleepHours)} h` });
  if (d.note?.trim()) out.push({ field: 'Notiz', value: d.note.trim() });
  return out;
}

/** Felder eines Eintrags mit Wert (ohne leere). */
export function fieldValues(t: Tracker, e: Entry): LabeledValue[] {
  return t.fields.filter((f) => !isEmptyValue(e.values[f.id])).map((f) => ({ field: f.label, value: formatValue(f, e.values[f.id]) }));
}

/** D-030: Aktivität eines Eintrags, z. B. „Aktivität“ → „Skifahren · 3 Std · draußen · „Notiz““. */
export function activityValues(e: Entry): LabeledValue[] {
  return e.activity?.name?.trim() ? [{ field: 'Aktivität', value: activityText(e.activity, { withNote: true }) }] : [];
}

/** D-031: Notizen zu Beschwerden („Kopfschmerz · Notiz“) – nur, solange die Beschwerde einen Wert hat. */
export function symptomNoteValues(t: Tracker, e: Entry): LabeledValue[] {
  const out: LabeledValue[] = [];
  for (const f of t.fields) {
    const note = e.symptomDetails?.[f.id]?.note?.trim();
    if (note && !isEmptyValue(e.values[f.id])) out.push({ field: `${f.label} · Notiz`, value: note });
  }
  return out;
}

/** Zusätzliche Spalten der Ein-Tracker-CSV: „Aktivität“ und „Notizen“, nur wenn es solche Angaben gibt. */
export function extraColumns(tracker: Tracker, es: Entry[]): { header: string[]; cells: (e: Entry) => string[] } {
  const withActivity = es.some((e) => activityValues(e).length);
  const withNotes = es.some((e) => symptomNoteValues(tracker, e).length);
  return {
    header: [...(withActivity ? ['Aktivität'] : []), ...(withNotes ? ['Notizen'] : [])],
    cells: (e) => [
      ...(withActivity ? [activityValues(e).map((v) => v.value).join('; ')] : []),
      ...(withNotes ? [symptomNoteValues(tracker, e).map((v) => `${v.field.replace(/ · Notiz$/, '')}: ${v.value}`).join('; ')] : []),
    ],
  };
}

/** Text, in dem die Suche sucht: Tracker, Felder (wie bisher auch leere Feldnamen), Körperkarte, Aktivität und Notizen. */
export function entrySearchText(t: Tracker, e: Entry, custom: CustomFeatures = []): string {
  return [
    t.name,
    ...t.fields.map((f) => `${f.label} ${formatValue(f, e.values[f.id])}`),
    ...[...bodyValues(e, custom), ...activityValues(e), ...symptomNoteValues(t, e)].map((b) => `${b.field} ${b.value}`),
  ]
    .join(' ')
    .toLocaleLowerCase('de-DE');
}

export const searchText = (values: LabeledValue[]) => values.map((v) => `${v.field} ${v.value}`).join(' ').toLocaleLowerCase('de-DE');

function csvCell(s: string): string {
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV wie Excel/Numbers es auf Deutsch erwarten: Semikolon, BOM, Windows-Zeilenenden. */
export function toCsv(lines: string[][]): string {
  return '﻿' + lines.map((l) => l.map(csvCell).join(';')).join('\r\n');
}

/** Eine Zeile der Tabelle: ein Eintrag oder die Tageswerte eines Tages. */
export type ExportRow = { kind: 'entry'; entry: Entry; tracker: Tracker } | { kind: 'day'; date: string; values: LabeledValue[] };

/** Gemischt (alle Tracker): „langes“ Format – eine Zeile je Wert, Körperkarte und Tageswerte eingeschlossen. */
export function exportLongCsv(rows: ExportRow[], custom: CustomFeatures = []): string {
  const lines = [['Datum', 'Uhrzeit', 'Tracker', 'Feld', 'Wert']];
  for (const r of rows) {
    if (r.kind === 'day') {
      for (const v of r.values) lines.push([localDate(r.date), '', 'Tageswerte', v.field, v.value]);
      continue;
    }
    const { date, time } = localDateTime(r.entry.timestamp);
    const values = [...activityValues(r.entry), ...bodyValues(r.entry, custom), ...fieldValues(r.tracker, r.entry), ...symptomNoteValues(r.tracker, r.entry)];
    for (const v of values) lines.push([date, time, r.tracker.name, v.field, v.value]);
  }
  return toCsv(lines);
}

/** Ein Tracker: eine Spalte je Feld (Zahlen mit Komma), dazu „Körper“, „Aktivität“ und „Notizen“, wenn es solche Angaben gibt. */
export function exportTrackerCsv(tracker: Tracker, entries: Entry[], custom: CustomFeatures = []): string {
  const es = entries.filter((e) => e.trackerId === tracker.id).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const withBody = es.some((e) => e.body?.length);
  const extra = extraColumns(tracker, es);
  const header = ['Datum', 'Uhrzeit', ...tracker.fields.map((f) => (f.config.unit ? `${f.label} (${f.config.unit})` : f.label)), ...(withBody ? ['Körper'] : []), ...extra.header];
  const rows = es.map((e) => {
    const { date, time } = localDateTime(e.timestamp);
    const cells = tracker.fields.map((f) => {
      const v = e.values[f.id];
      if (v === null || v === undefined) return '';
      if (typeof v === 'number') return String(v).replace('.', ',');
      const text = formatValue(f, v);
      return text === '–' ? '' : text;
    });
    const body = withBody ? [bodyValues(e, custom).map((b) => `${b.field}: ${b.value}`).join('; ')] : [];
    return [date, time, ...cells, ...body, ...extra.cells(e)];
  });
  return toCsv([header, ...rows]);
}
