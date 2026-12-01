import { addDays, dayKey, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { bodyTrackedDays, complaintSummaries, diaryMedicationUse, type MedUse } from './complaints';
import { byNewest, clinicalItems, dayText, startsAfter, type ClinicalItem } from './items';

/**
 * Modus „Seit letztem Termin“: was sich seit einem Datum verändert hat.
 * Zahlen stehen nebeneinander (vorher · seither), ohne „besser/schlechter“ der App.
 */

export interface ComplaintCourse {
  key: string;
  title: string;
  region: string;
  /** Tage mit Angabe und Ø-Wert vor dem Datum (gleich langer Zeitraum, höchstens 30 Tage) und seither */
  before: { days: number; avgText: string; tracked: number };
  after: { days: number; avgText: string; tracked: number };
  scale: 'score' | 'level';
}

export interface Changes {
  since: string;
  sinceText: string;
  /** volle Tage seit dem Datum */
  days: number;
  newComplaints: { key: string; title: string; region: string; firstText: string; days: number }[];
  course: ComplaintCourse[];
  newFindings: ClinicalItem[];
  medicationChanges: { item: ClinicalItem; change: 'neu angesetzt' | 'abgesetzt' }[];
  therapies: { item: ClinicalItem; sessions: number; effects: Record<'better' | 'same' | 'worse' | 'unclear' | 'none', number> }[];
  newHistory: ClinicalItem[];
  visits: ClinicalItem[];
  diaryUse: { before: MedUse[]; after: MedUse[] };
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE');

/** Datum des letzten Termins (vor heute), falls erfasst. */
export function lastVisitDate(data: AppData, now: Date): string | undefined {
  const today = dayKey(now);
  return (data.clinical?.encounters ?? [])
    .filter((e) => e.kind === 'visit' && e.start.precision === 'day' && e.start.date < today)
    .map((e) => e.start.date)
    .sort()
    .pop();
}

export function changesSince(data: AppData, since: string, now: Date): Changes {
  const today = dayKey(now);
  const after = dayKey(addDays(parseDayKey(since), 1));
  const span = Math.max(1, Math.round((parseDayKey(today).getTime() - parseDayKey(since).getTime()) / 86400000));
  const beforeFrom = dayKey(addDays(parseDayKey(since), -Math.min(30, span)));
  const lookback = dayKey(addDays(parseDayKey(since), -90));

  const nowC = complaintSummaries(data, after, today);
  const beforeC = complaintSummaries(data, beforeFrom, since);
  const earlier = new Set(complaintSummaries(data, lookback, since).map((c) => c.key));
  const body = bodyTrackedDays(data);
  const trackedIn = (a: string, b: string) => [...body].filter((d) => d >= a && d <= b).length;
  const trackedBefore = trackedIn(beforeFrom, since);
  const trackedAfter = trackedIn(after, today);

  const newComplaints = nowC
    .filter((c) => !earlier.has(c.key))
    .map((c) => ({ key: c.key, title: `${c.featureText} ${c.regionText}`, region: c.region, firstText: dayText(c.firstAt), days: c.days }));
  const course: ComplaintCourse[] = nowC
    .filter((c) => earlier.has(c.key))
    .map((c) => {
      const b = beforeC.find((x) => x.key === c.key);
      return {
        key: c.key,
        title: `${c.featureText} ${c.regionText}`,
        region: c.region,
        scale: c.scale,
        before: { days: b?.days ?? 0, avgText: b ? b.avgText : 'keine Angabe zu dieser Stelle', tracked: trackedBefore },
        after: { days: c.days, avgText: c.avgText, tracked: trackedAfter },
      };
    });

  const items = clinicalItems(data);
  const fresh = (i: ClinicalItem) => startsAfter(i.when, since);
  const medicationChanges: Changes['medicationChanges'] = [];
  for (const i of items.filter((x) => x.kind === 'medication')) {
    if (fresh(i)) medicationChanges.push({ item: i, change: 'neu angesetzt' });
    if (startsAfter(i.until, since)) medicationChanges.push({ item: i, change: 'abgesetzt' });
  }
  const therapies: Changes['therapies'] = (data.clinical?.therapies ?? [])
    .map((t) => {
      const ss = (t.sessions ?? []).filter((s) => s.date > since);
      const effects = { better: 0, same: 0, worse: 0, unclear: 0, none: 0 };
      for (const s of ss) effects[s.effect ?? 'none']++;
      return { item: items.find((i) => i.id === `therapy:${t.id}`)!, sessions: ss.length, effects };
    })
    .filter((t) => t.sessions > 0 || fresh(t.item));

  return {
    since,
    sinceText: dayText(since),
    days: span,
    newComplaints,
    course,
    newFindings: items.filter((i) => (i.kind === 'lab' || i.kind === 'document') && fresh(i)).sort(byNewest),
    medicationChanges,
    therapies,
    newHistory: items.filter((i) => ['condition', 'surgery', 'injury', 'exam', 'treatment', 'implant', 'allergy', 'stay'].includes(i.kind) && fresh(i)).sort(byNewest),
    visits: items.filter((i) => i.kind === 'visit' && fresh(i)).sort(byNewest),
    diaryUse: { before: diaryMedicationUse(data, beforeFrom, since), after: diaryMedicationUse(data, after, today) },
  };
}

/** „Ø 6,1 an 12 von 28 Tagen“ – für Vergleich ohne Wertung. */
export const courseText = (x: ComplaintCourse['before']) =>
  x.days ? `${x.avgText} an ${x.days} von ${x.tracked} Tagen mit Körper-Angaben` : x.tracked ? `keine Angabe zu dieser Stelle (${x.tracked} Tage mit Körper-Angaben)` : 'Tagebuch mit Körper-Angaben in diesem Zeitraum nicht geführt';
export { fmt as formatNumber };
