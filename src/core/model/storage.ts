import { cleanHistory } from '../body/history';
import { cleanDocs } from '../docs/documents';
import { formatValue } from '../fields/fieldTypes';
import { defaultSchedule } from '../diary/schedule';
import { extraColumns } from '../analysis/dataExport';
import type { AppData, Entry, FieldDef, Tracker } from './types';

export function emptyData(): AppData {
  return { version: 1, trackers: [], entries: [], reminders: {} };
}

/**
 * Beschwerde-Stufe „schwer“ heißt überall „stark“ (Wahl des Eigentümers 02.12.).
 * Nur die Beschriftung ändert sich; Werte und IDs bleiben gleich.
 */
export function strongNotHeavy(f: FieldDef): FieldDef {
  if (f.type !== 'scale' || f.config?.polarity !== 'higher-worse') return f;
  const rename = (l: string) => (l === 'schwer' ? 'stark' : l);
  const c = f.config;
  if (!c.scaleLabels?.includes('schwer') && !c.levels?.some((l) => l.label === 'schwer')) return f;
  return { ...f, config: { ...c, ...(c.scaleLabels ? { scaleLabels: c.scaleLabels.map(rename) } : {}), ...(c.levels ? { levels: c.levels.map((l) => ({ ...l, label: rename(l.label) })) } : {}) } };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
/** Nur Listen-Einträge in Mindestform behalten (wie cleanHistory): Unvollständiges wird verworfen, nichts erfunden. */
const listOf = <T>(raw: unknown, ok: (x: Record<string, unknown>) => boolean): T[] => (Array.isArray(raw) ? (raw.filter((x) => isObj(x) && ok(x)) as T[]) : []);

/**
 * Validiert/ergänzt importierte oder gespeicherte Daten (tolerant).
 * Kaputte Teile (Tracker ohne ID, Einträge ohne ID oder mit unlesbarer Zeit, Befunde ohne Name …)
 * werden verworfen, damit sie die App später nicht zum Absturz bringen. Unbekannte Zusatzfelder bleiben.
 */
export function normalize(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Ungültige Datei.');
  const r = raw as Partial<AppData>;
  if (!Array.isArray(r.trackers) || !Array.isArray(r.entries)) {
    throw new Error('Die Datei enthält keine Tracker-Daten.');
  }
  const trackers: Tracker[] = listOf<Partial<Tracker>>(r.trackers, (t) => isStr(t.id)).map((t) => ({
    description: '',
    icon: '📈',
    color: '#4c6ef5',
    category: '',
    views: ['history', 'chart', 'calendar', 'stats'],
    createdAt: new Date().toISOString(),
    ...t,
    schedule: { ...defaultSchedule(), ...(isObj(t.schedule) ? t.schedule : {}) },
    fields: listOf<Partial<FieldDef>>(t.fields, (f) => isStr(f.id)).map((f) => strongNotHeavy({ required: false, ...f, config: isObj(f.config) ? f.config : {} } as FieldDef)),
  }) as Tracker);
  const ids = new Set(trackers.map((t) => t.id));
  const entries: Entry[] = listOf<Entry>(r.entries, (e) => isStr(e.id) && isStr(e.trackerId) && ids.has(e.trackerId) && isStr(e.timestamp) && !Number.isNaN(Date.parse(e.timestamp))).map((e) =>
    isObj(e.values) ? e : { ...e, values: {} },
  );
  const experiments = listOf<NonNullable<AppData['experiments']>[number]>(r.experiments, (x) => isStr(x.id) && isStr(x.title));
  return {
    version: 1,
    trackers,
    entries,
    reminders: isObj(r.reminders) ? r.reminders : {},
    profile: r.profile,
    health: isObj(r.health) ? r.health : {},
    experiments,
    days: isObj(r.days) ? r.days : {},
    bodyFavorites: listOf(r.bodyFavorites, (f) => isStr(f.region) && isStr(f.feature)),
    bodyFeatures: listOf(r.bodyFeatures, (f) => isStr(f.id) && isStr(f.label)),
    weather: isObj(r.weather) ? r.weather : {},
    weatherLoc: r.weatherLoc ?? null,
    labs: listOf(r.labs, (l) => isStr(l.id) && isStr(l.date) && isStr(l.name)),
    history: cleanHistory(r.history),
    docs: cleanDocs(r.docs),
  };
}

export function exportJson(data: AppData): string {
  return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
}

function csvCell(s: string): string {
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV (Semikolon-getrennt, Excel-freundlich für deutsche Locale). */
export function exportCsv(tracker: Tracker, entries: Entry[]): string {
  const es = entries.filter((e) => e.trackerId === tracker.id).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  // D-030/D-031: Aktivität und Notizen zu Beschwerden als eigene Spalten, nur wenn vorhanden
  const extra = extraColumns(tracker, es);
  const header = ['Zeitstempel', ...tracker.fields.map((f) => (f.config.unit ? `${f.label} (${f.config.unit})` : f.label)), ...extra.header];
  const rows = es
    .map((e) => [
      e.timestamp,
      ...tracker.fields.map((f) => {
        const v = e.values[f.id];
        if (v === null || v === undefined) return '';
        if (typeof v === 'number') return String(v).replace('.', ',');
        const text = formatValue(f, v);
        return text === '–' ? '' : text;
      }),
      ...extra.cells(e),
    ]);
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}
