import { fuzzyText, isVague } from '../body/history';
import { addDays, dayKey, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { trackedDays } from './complaints';
import { byNewest, clinicalItems, dayText, type ClinicalItem, type ItemKind } from './items';
import type { ProvenanceKind } from './provenance';

/**
 * HT-04 – eine Zeitachse für alles: Vorgeschichte, Implantate, Medikamente (Beginn und Absetzen),
 * Therapien, Termine, Dokumente, Laborbefunde. Ungenaue Daten bleiben ungenau und stehen als
 * Bereich („ca. 2006“, „Kindheit“). Zeiten ohne Einträge sind Lücken, keine Nullwerte.
 */

export type TimelineZoom = 'years' | 'months' | 'days';

export interface TimelineFilter {
  regions?: string[];
  kinds?: ItemKind[];
  origins?: ProvenanceKind[];
  /** YYYY-MM-DD; ungenaue Daten zählen, wenn ihr Zeitraum den Bereich berührt; ohne Jahr nur ohne Zeitfilter */
  from?: string;
  to?: string;
}

export function buildTimeline(data: AppData, extra: ClinicalItem[] = []): ClinicalItem[] {
  return timelineFromItems([...clinicalItems(data), ...extra]);
}

/** Zeitachse aus fertigen Einträgen (z. B. `ClinicalSummary.items` mit Widerspruchs-Kennzeichen). */
export function timelineFromItems(items: ClinicalItem[]): ClinicalItem[] {
  const out: ClinicalItem[] = [];
  for (const i of items) {
    if (i.kind === 'family') continue;
    out.push(i);
    // Absetzen eines Medikaments als eigener Punkt der Zeitachse
    if (i.kind === 'medication' && i.until)
      out.push({ ...i, id: `${i.id}:end`, title: `${i.title} abgesetzt`, when: i.until, until: undefined, whenText: fuzzyText(i.until), sortKey: sortKey(i.until), status: 'abgesetzt' });
  }
  return out.sort(byNewest);
}
const sortKey = (d: NonNullable<ClinicalItem['when']>) => (d.precision === 'day' ? d.date : d.precision === 'month' ? `${d.date}-00` : d.precision === 'year' ? `${d.date}-00-00` : '');

/** Zeitraum eines (ungenauen) Datums als [erster Tag, letzter Tag]; null ohne Jahr. */
export function spanOf(d: NonNullable<ClinicalItem['when']>): [string, string] | null {
  if (isVague(d)) return null;
  if (d.precision === 'day') return [d.date, d.date];
  if (d.precision === 'month') {
    const last = dayKey(addDays(parseDayKey(`${d.date}-01`), 40)).slice(0, 7);
    return [`${d.date}-01`, dayKey(addDays(parseDayKey(`${last}-01`), -1))];
  }
  // „ca.“ bei Jahresangaben: ein Jahr Spielraum nach beiden Seiten
  const y = Number(d.date);
  return d.approx ? [`${y - 1}-01-01`, `${y + 1}-12-31`] : [`${y}-01-01`, `${y}-12-31`];
}

export function filterTimeline(items: ClinicalItem[], f: TimelineFilter): ClinicalItem[] {
  return items.filter((i) => {
    if (f.kinds?.length && !f.kinds.includes(i.kind)) return false;
    if (f.regions?.length && !i.regions.some((r) => f.regions!.includes(r))) return false;
    if (f.origins?.length && !i.origin.some((o) => f.origins!.includes(o.kind))) return false;
    if (f.from || f.to) {
      if (!i.when) return false;
      const s = spanOf(i.when);
      if (!s) return false;
      const end = i.until ? (spanOf(i.until)?.[1] ?? s[1]) : i.status === 'aktuell' || i.status === 'laufend' || i.status === 'chronisch' || i.status === 'aktiv' ? '9999-12-31' : s[1];
      if (f.from && end < f.from) return false;
      if (f.to && s[0] > f.to) return false;
    }
    return true;
  });
}

export interface TimelineGroup {
  /** „2026“, „November 2026“, „ohne Jahresangabe“ */
  label: string;
  items: ClinicalItem[];
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Gruppen nach Jahr oder Monat (neueste zuerst); Monat nur für Angaben mit Monat – sonst bleibt das Jahr. */
export function groupTimeline(items: ClinicalItem[], zoom: Exclude<TimelineZoom, 'days'>): TimelineGroup[] {
  const groups = new Map<string, TimelineGroup>();
  for (const i of items) {
    let key: string;
    let label: string;
    if (!i.when || isVague(i.when)) {
      key = '0000';
      label = i.when ? 'ohne Jahresangabe' : 'ohne Zeitangabe';
    } else if (zoom === 'months' && i.when.precision !== 'year') {
      key = i.when.date.slice(0, 7);
      label = `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
    } else {
      key = i.when.date.slice(0, 4);
      label = i.when.approx && i.when.precision === 'year' && zoom === 'years' ? key : key;
    }
    const g = groups.get(key) ?? { label, items: [] };
    g.items.push(i);
    groups.set(key, g);
  }
  return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([, g]) => g);
}

export type DayRow =
  | { kind: 'day'; date: string; dateText: string; items: ClinicalItem[]; diary: boolean }
  | { kind: 'gap'; from: string; to: string; days: number; text: string };

/**
 * Tagesansicht: jeder Tag mit Tagebuch-Eintrag oder Ereignis; Tage ohne alles werden zu einer Lücke
 * zusammengefasst („12 Tage ohne Einträge“) – nie als 0 gezeigt.
 */
export function dayRows(data: AppData, items: ClinicalItem[], from: string, to: string): DayRow[] {
  const tracked = trackedDays(data);
  const byDay = new Map<string, ClinicalItem[]>();
  for (const i of items) if (i.when?.precision === 'day' && i.when.date >= from && i.when.date <= to) byDay.set(i.when.date, [...(byDay.get(i.when.date) ?? []), i]);
  const rows: DayRow[] = [];
  let gap: string[] = [];
  const flush = () => {
    if (!gap.length) return;
    rows.push({ kind: 'gap', from: gap[gap.length - 1], to: gap[0], days: gap.length, text: gap.length === 1 ? `${dayText(gap[0])}: keine Einträge` : `${dayText(gap[gap.length - 1])} – ${dayText(gap[0])}: ${gap.length} Tage ohne Einträge` });
    gap = [];
  };
  for (let d = parseDayKey(to); dayKey(d) >= from; d = addDays(d, -1)) {
    const k = dayKey(d);
    const its = byDay.get(k) ?? [];
    if (!its.length && !tracked.has(k)) {
      gap.push(k);
      continue;
    }
    flush();
    rows.push({ kind: 'day', date: k, dateText: dayText(k), items: its, diary: tracked.has(k) });
  }
  flush();
  return rows;
}
