import type { DatePrecision, FuzzyDate, HistoryEvent, HistoryType } from '../model/types';

/**
 * K1b – Vorgeschichte: frühere Verletzungen, Operationen, Erkrankungen, Untersuchungen, Behandlungen.
 * Ungefähre Daten bleiben ungefähr („ca. 2018“). Patientenangabe, ärztlich bestätigt und
 * Dokument sind immer sichtbar getrennt (Masterplan). Keine Deutung, keine Diagnose (D-009).
 */

export const HISTORY_TYPES: { id: HistoryType; label: string; icon: string }[] = [
  { id: 'injury', label: 'Verletzung', icon: '🩹' },
  { id: 'surgery', label: 'Operation', icon: '🏥' },
  { id: 'illness', label: 'Erkrankung', icon: '🤒' },
  { id: 'exam', label: 'Untersuchung', icon: '🔍' },
  { id: 'treatment', label: 'Behandlung', icon: '💊' },
];
export const historyTypeLabel = (t: HistoryType) => HISTORY_TYPES.find((x) => x.id === t)?.label ?? t;

export const HISTORY_STATUS: { id: HistoryEvent['status']; label: string }[] = [
  { id: 'healed', label: 'abgeheilt' },
  { id: 'active', label: 'aktiv' },
  { id: 'chronic', label: 'chronisch' },
  { id: 'unknown', label: 'unbekannt' },
];
export const historyStatusLabel = (s: HistoryEvent['status']) => HISTORY_STATUS.find((x) => x.id === s)?.label ?? s;

/** Vorschlag „Stand heute“ für ein neues Ereignis: Untersuchung und Behandlung heilen nicht ab – dort „unbekannt“. */
export const defaultHistoryStatus = (t: HistoryType): HistoryEvent['status'] => (t === 'exam' || t === 'treatment' ? 'unknown' : 'healed');

/**
 * „aktiv“ oder „chronisch“, aber das Ende liegt schon zurück? Das passt nicht zusammen – das Formular weist darauf hin.
 * Ein Ende heute oder später (z. B. eine geplante Behandlung) ist in Ordnung. `today` = Tagebuch-Tag „JJJJ-MM-TT“.
 */
export function ongoingButEnded(e: Pick<HistoryEvent, 'status' | 'end'>, today: string): boolean {
  if (!e.end || (e.status !== 'active' && e.status !== 'chronic')) return false;
  return e.end.date < today.slice(0, e.end.date.length);
}

export const HISTORY_SOURCES: { id: HistoryEvent['source']; label: string }[] = [
  { id: 'patient', label: 'eigene Angabe' },
  { id: 'doctor', label: 'Ärztin/Arzt' },
  { id: 'document', label: 'Dokument' },
];

/** Kennzeichen, das an jedem Ereignis steht: woher die Angabe stammt und ob sie bestätigt ist. */
export function sourceText(e: Pick<HistoryEvent, 'source' | 'verified'>): string {
  const who = HISTORY_SOURCES.find((x) => x.id === e.source)?.label ?? e.source;
  return `${who} · ${e.verified ? 'ärztlich bestätigt' : 'nicht bestätigt'}`;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Ungefähres Datum aus Eingaben bilden. Monat/Tag fehlen → gröbere Genauigkeit. */
export function fuzzyDate(year: number, month?: number, day?: number, approx = false): FuzzyDate | null {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  const y = String(year);
  if (!month || month < 1 || month > 12) return { date: y, precision: 'year', ...(approx ? { approx } : {}) };
  const m = String(month).padStart(2, '0');
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!day || day < 1 || day > maxDay) return { date: `${y}-${m}`, precision: 'month', ...(approx ? { approx } : {}) };
  return { date: `${y}-${m}-${String(day).padStart(2, '0')}`, precision: 'day', ...(approx ? { approx } : {}) };
}

/**
 * Gibt es den eingetippten Tag in diesem Monat nicht (z. B. 31. Februar)? Dann würde aus dem Datum still
 * nur „Februar“ – das Formular zeigt stattdessen einen Hinweis. Leerer Tag oder kein Monat: kein Problem.
 * Ist das Jahr (noch) ungültig, zählt der 29. Februar als möglich.
 */
export function impossibleDay(year: number, month: number | undefined, day: string): boolean {
  const text = day.trim();
  if (!text || !month) return false;
  const n = Number(text);
  const y = Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : 2000;
  return !Number.isInteger(n) || n < 1 || n > new Date(Date.UTC(y, month, 0)).getUTCDate();
}

/** Teile eines ungefähren Datums (für Formulare). */
export function fuzzyParts(d: FuzzyDate): { year: number; month?: number; day?: number } {
  const [y, m, dd] = d.date.split('-').map(Number);
  return { year: y, month: d.precision !== 'year' ? m : undefined, day: d.precision === 'day' ? dd : undefined };
}

/** „ca. 2018“ · „März 2018“ · „12.03.2018“ */
export function fuzzyText(d: FuzzyDate): string {
  const p = fuzzyParts(d);
  const core = d.precision === 'year' ? String(p.year) : d.precision === 'month' ? `${MONTHS[(p.month ?? 1) - 1]} ${p.year}` : `${String(p.day).padStart(2, '0')}.${String(p.month).padStart(2, '0')}.${p.year}`;
  return d.approx ? `ca. ${core}` : core;
}

/** Zeitraum als Text: „ca. 2018“, „2018 – 2019“, „seit März 2020“ (aktiv/chronisch ohne Ende). Gleiches Ende wie Beginn: einmal. */
export function periodText(e: Pick<HistoryEvent, 'start' | 'end' | 'status'>): string {
  if (e.end) return fuzzyText(e.end) === fuzzyText(e.start) ? fuzzyText(e.start) : `${fuzzyText(e.start)} – ${fuzzyText(e.end)}`;
  if (e.status === 'active' || e.status === 'chronic') return `seit ${fuzzyText(e.start)}`;
  return fuzzyText(e.start);
}

/** Sortierschlüssel: ungenaue Daten zählen zum Anfang ihres Zeitraums. */
export const fuzzyKey = (d: FuzzyDate) => (d.precision === 'year' ? `${d.date}-00-00` : d.precision === 'month' ? `${d.date}-00` : d.date);
export const fuzzyYear = (d: FuzzyDate) => Number(d.date.slice(0, 4));

/** Zeitachse: Jahre absteigend, darin neueste zuerst. Auch Ereignisse ohne Körperstelle. */
export function historyTimeline(events: HistoryEvent[]): { year: number; events: HistoryEvent[] }[] {
  const by = new Map<number, HistoryEvent[]>();
  for (const e of events) by.set(fuzzyYear(e.start), [...(by.get(fuzzyYear(e.start)) ?? []), e]);
  return [...by.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, list]) => ({ year, events: list.sort((a, b) => fuzzyKey(b.start).localeCompare(fuzzyKey(a.start)) || a.title.localeCompare(b.title, 'de')) }));
}

/** Ereignisse je Körperstelle (nur solche mit Stelle) – für die Markierungen am Körper. */
export function historyByRegion(events: HistoryEvent[]): Record<string, HistoryEvent[]> {
  const out: Record<string, HistoryEvent[]> = {};
  for (const e of events) for (const r of e.regions ?? []) (out[r] ??= []).push(e);
  return out;
}

const word = (x: unknown) => typeof x === 'string' && x.trim() !== '';
const PRECISION: Record<DatePrecision, RegExp> = { year: /^\d{4}$/, month: /^\d{4}-\d{2}$/, day: /^\d{4}-\d{2}-\d{2}$/ };
const isFuzzy = (d: unknown): d is FuzzyDate => {
  const x = d as FuzzyDate;
  return !!x && typeof x.date === 'string' && x.precision in PRECISION && PRECISION[x.precision].test(x.date);
};

/**
 * Eingelesene/synchronisierte Ereignisse prüfen: Unvollständiges wird verworfen, nichts erfunden.
 * Geprüft wird nur die Form. Unbekannte Art, Stand oder Quelle (z. B. von einer neueren App-Version
 * auf einem anderen Gerät) bleiben unverändert erhalten – sonst würde der nächste Abgleich sie online
 * löschen. Angezeigt werden sie über die Rückfälle der Beschriftungen (V-32).
 */
export function cleanHistory(raw: unknown): HistoryEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is HistoryEvent => {
    const x = e as HistoryEvent;
    return !!x && typeof x.id === 'string' && typeof x.title === 'string' && word(x.type) && word(x.status) && word(x.source) && typeof x.verified === 'boolean' && isFuzzy(x.start) && (x.end === undefined || isFuzzy(x.end));
  });
}

/** Liegt das Ende sicher vor dem Beginn? Verglichen wird nur so genau, wie beide Angaben sind. */
export function endBeforeStart(start: FuzzyDate, end?: FuzzyDate): boolean {
  if (!end) return false;
  const n = Math.min(start.date.length, end.date.length);
  return end.date.slice(0, n) < start.date.slice(0, n);
}
