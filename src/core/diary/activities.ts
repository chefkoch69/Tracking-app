import { isEmptyValue } from '../fields/fieldTypes';
import { fieldByLabel, normLabel } from '../fields/labels';
import { addDays, diaryDay, entryDay, formatClock } from '../model/dates';
import { uid } from '../model/id';
import type { Activity, ActivityEffort, ActivityPlace, Entry, FieldValue, Tracker } from '../model/types';
import { cleanNote } from '../body/anamnesis';
import { clockOnDiaryDay } from './entryTime';

/**
 * D-030: Aktivitäten (Skifahren, Spazieren, Arbeit …) als eigener Eintrag mit Beginn (Zeitpunkt des
 * Eintrags) und Dauer. Gespeichert als optionales `Entry.activity` im Haupt-Tagebuch – keine neuen
 * Tagebuch-Felder. Bewegung setzt zusätzlich das bekannte Ereignis „Bewegung“, damit Tagesrhythmus
 * und Wirkungen ohne neue Auswertung weiter funktionieren. Nur Beschreibung, keine Deutung (D-009).
 */

export interface ActivityPreset {
  label: string;
  /** Skizze (Doodle) */
  icon: string;
  /** Bewegung: setzt „Bewegung“ in „Was ist passiert?“ */
  move?: boolean;
}

/** Vorschläge in fester Reihenfolge – eigene Namen kommen davor (activityNames). */
export const ACTIVITY_PRESETS: ActivityPreset[] = [
  { label: 'Skifahren', icon: 'ski', move: true },
  { label: 'Spazieren', icon: 'walk', move: true },
  { label: 'Radfahren', icon: 'bike', move: true },
  { label: 'Wandern', icon: 'walk', move: true },
  { label: 'Laufen', icon: 'walk', move: true },
  { label: 'Schwimmen', icon: 'swim', move: true },
  { label: 'Fitness / Kraft', icon: 'dumbbell', move: true },
  { label: 'Yoga / Dehnen', icon: 'sprout', move: true },
  { label: 'Arbeit', icon: 'door' },
  { label: 'Einkaufen', icon: 'plate' },
  { label: 'Haushalt', icon: 'sprout' },
  { label: 'Autofahren', icon: 'zap' },
  { label: 'Treffen / Freunde', icon: 'face4' },
];

/** Farbe der Aktivität (Chip „Aktivität“, Zeile, Block in der Tagesansicht). */
export const ACTIVITY_COLOR = '#5BAE6A';

/** Dauer-Knöpfe in Minuten. */
export const DURATION_CHIPS = [15, 30, 45, 60, 90, 120, 180, 240];

/** Länger als so viele Stunden gilt als Versehen („Länger als 16 Std? Bitte prüfen“). */
export const MAX_ACTIVITY_HOURS = 16;
const MAX_MS = MAX_ACTIVITY_HOURS * 3600e3;

export const EFFORTS: { id: ActivityEffort; label: string }[] = [
  { id: 'light', label: 'leicht' },
  { id: 'moderate', label: 'mittel' },
  { id: 'hard', label: 'anstrengend' },
];
export const PLACES: { id: ActivityPlace; label: string }[] = [
  { id: 'outdoor', label: 'draußen' },
  { id: 'indoor', label: 'drinnen' },
];

/** „15 Min“, „1 Std“, „1½ Std“, „2 Std 5 Min“ */
export function durationText(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} Min`;
  if (r === 0) return `${h} Std`;
  if (r === 30) return `${h}½ Std`;
  return `${h} Std ${r} Min`;
}

/** Vorschlag zu einem Namen (ohne Groß/Klein). */
export function presetOf(name: string | undefined): ActivityPreset | undefined {
  if (!name) return undefined;
  const k = normLabel(name);
  return ACTIVITY_PRESETS.find((p) => normLabel(p.label) === k);
}

/** Skizze für eine Aktivität – Unbekanntes bekommt das Gehen-Symbol. */
export function activityIcon(name: string | undefined): string {
  return presetOf(name)?.icon ?? 'walk';
}

/**
 * Namen zum Antippen: zuerst die in den letzten 180 Tagen benutzten (häufigste, bei Gleichstand die
 * zuletzt benutzte zuerst), dann die Vorschläge. Gemerkt wird nichts Neues – es steht in den Einträgen.
 */
export function activityNames(entries: Entry[], now: Date, max = 8): string[] {
  const since = new Date(now.getTime() - 180 * 86400e3).toISOString();
  const used = new Map<string, { name: string; n: number; last: string }>();
  for (const e of entries) {
    const name = e.activity?.name?.trim();
    if (!name || e.timestamp < since || e.timestamp > now.toISOString()) continue;
    const k = normLabel(name);
    const u = used.get(k);
    if (!u) used.set(k, { name, n: 1, last: e.timestamp });
    else {
      u.n++;
      // So geschrieben wie zuletzt
      if (e.timestamp > u.last) Object.assign(u, { name, last: e.timestamp });
    }
  }
  const own = [...used.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).map((u) => u.name);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const n of [...own, ...ACTIVITY_PRESETS.map((p) => p.label)]) {
    const k = normLabel(n);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(n);
    if (out.length >= max) break;
  }
  return out;
}

/** Aus einem Gesamtbestand aller Namen (für die Suche „＋ Eigenes“). */
export function allActivityNames(entries: Entry[], now: Date): string[] {
  return activityNames(entries, now, Number.MAX_SAFE_INTEGER);
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Minuten von `start` bis zur Uhrzeit `endClock`: am selben Tag, wenn später, sonst am nächsten Tag
 * („bis 01:00“ nach 22:00 = 180). Mehr als 16 Stunden: null (vermutlich vertippt).
 */
export function minutesBetween(start: Date, endClock: string): number | null {
  const m = CLOCK.exec(endClock);
  if (!m) return null;
  const end = new Date(start);
  end.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (end.getTime() <= start.getTime()) {
    const next = addDays(end, 1);
    next.setHours(Number(m[1]), Number(m[2]), 0, 0);
    end.setTime(next.getTime());
  }
  const diff = end.getTime() - start.getTime();
  if (diff > MAX_MS) return null;
  return Math.max(1, Math.round(diff / 60000));
}

/** Ende einer Aktivität. Läuft sie noch: jetzt (höchstens 16 Std nach dem Beginn, dann `capped`). */
export function activityEnd(entry: Entry, now: Date): { end: Date; ongoing: boolean; capped: boolean } {
  const start = new Date(entry.timestamp);
  const a = entry.activity;
  if (a?.minutes) return { end: new Date(start.getTime() + a.minutes * 60000), ongoing: false, capped: false };
  if (a?.ongoing) {
    const limit = start.getTime() + MAX_MS;
    const t = Math.max(start.getTime(), Math.min(now.getTime(), limit));
    return { end: new Date(t), ongoing: true, capped: now.getTime() > limit };
  }
  return { end: start, ongoing: false, capped: false };
}

/** Laufende Aktivitäten, die in den letzten 16 Stunden begonnen haben (neueste zuerst). */
export function runningActivities(entries: Entry[], now: Date): Entry[] {
  const from = now.getTime() - MAX_MS;
  return entries
    .filter((e) => {
      if (!e.activity?.ongoing || e.activity.minutes) return false;
      const t = new Date(e.timestamp).getTime();
      return t <= now.getTime() && t >= from;
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/** Beenden: Dauer aus Beginn und Ende (mindestens 1 Minute), „läuft noch“ wird entfernt (nicht false). */
export function endActivity(entry: Entry, end: Date): Entry {
  if (!entry.activity) return entry;
  const start = new Date(entry.timestamp).getTime();
  const minutes = Math.min(24 * 60, Math.max(1, Math.round((end.getTime() - start) / 60000)));
  const { ongoing: _ongoing, ...rest } = entry.activity;
  return { ...entry, activity: { ...rest, minutes } };
}

/**
 * „Beenden“ einer laufenden Aktivität (Leiste und Formular gleich): Ende = jetzt, aber höchstens
 * 16 Std nach dem Beginn (länger gilt als vergessen, D-030) und nie vor dem Beginn.
 */
export function finishActivity(entry: Entry, now: Date): Entry {
  const start = new Date(entry.timestamp).getTime();
  const end = Math.max(start, Math.min(now.getTime(), start + MAX_MS));
  return endActivity(entry, new Date(end));
}

const EFFORT_IDS = new Set<string>(EFFORTS.map((e) => e.id));
const PLACE_IDS = new Set<string>(PLACES.map((p) => p.id));

/**
 * Säubern vor dem Speichern: Name ohne Leerraum (leer → undefined), Dauer ganze Minuten 1–1440,
 * „läuft noch“ nur ohne Dauer, Anstrengung und Ort nur aus den festen Werten, Notiz höchstens 1000 Zeichen.
 */
export function cleanActivity(a: Partial<Activity> | undefined): Activity | undefined {
  const name = typeof a?.name === 'string' ? a.name.trim().replace(/\s+/g, ' ') : '';
  if (!a || !name) return undefined;
  const out: Activity = { name };
  if (typeof a.minutes === 'number' && Number.isFinite(a.minutes)) {
    const m = Math.round(a.minutes);
    if (m >= 1 && m <= 1440) out.minutes = m;
  }
  if (a.ongoing === true && out.minutes === undefined) out.ongoing = true;
  if (a.effort && EFFORT_IDS.has(a.effort)) out.effort = a.effort;
  if (a.place && PLACE_IDS.has(a.place)) out.place = a.place;
  const note = cleanNote(a.note);
  if (note) out.note = note;
  return out;
}

const eventField = (t: Tracker) => {
  const f = fieldByLabel(t, 'Was ist passiert?', { includeHidden: true });
  return f && f.type === 'multiselect' ? f : undefined;
};
const moveOption = (t: Tracker) => eventField(t)?.config.options?.find((o) => normLabel(o) === normLabel('Bewegung'));

/** „Bewegung“ setzen oder entfernen (nur dieses Ereignis, alles andere bleibt). */
function withMove(t: Tracker, values: Record<string, FieldValue>, on: boolean): Record<string, FieldValue> {
  const ev = eventField(t);
  const opt = moveOption(t);
  if (!ev || !opt) return values;
  const cur = Array.isArray(values[ev.id]) ? (values[ev.id] as string[]) : [];
  const has = cur.some((x) => normLabel(x) === normLabel(opt));
  if (on && !has) return { ...values, [ev.id]: [...cur, opt] };
  if (!on && has) {
    const next = cur.filter((x) => normLabel(x) !== normLabel(opt));
    const { [ev.id]: _drop, ...rest } = values;
    return next.length ? { ...values, [ev.id]: next } : rest;
  }
  return values;
}

/** Neuer Eintrag für eine Aktivität im Haupt-Tagebuch. Ohne gültigen Namen: undefined. */
export function activityEntry(tracker: Tracker, input: { timestamp: string; activity: Partial<Activity> }): Entry | undefined {
  const activity = cleanActivity(input.activity);
  if (!activity) return undefined;
  const values = withMove(tracker, {}, !!presetOf(activity.name)?.move);
  return { id: uid(), trackerId: tracker.id, timestamp: input.timestamp, values, activity };
}

/**
 * Aktivität ändern: übrige Angaben bleiben, „Bewegung“ wird neu bestimmt – entfernt nur, wenn
 * vorher eine Bewegung eingetragen war (die dieses Modul gesetzt hat) und jetzt keine mehr ist.
 */
export function withActivity(tracker: Tracker, entry: Entry, a: Partial<Activity>, timestamp?: string): Entry {
  const activity = cleanActivity(a);
  if (!activity) return entry;
  const wasMove = !!presetOf(entry.activity?.name)?.move;
  const isMove = !!presetOf(activity.name)?.move;
  let values = entry.values;
  if (isMove) values = withMove(tracker, values, true);
  else if (wasMove) values = withMove(tracker, values, false);
  return { ...entry, ...(timestamp ? { timestamp } : {}), values, activity };
}

/** HEUTE-5/6, R2-3: Dauer in einem Text ohne Umbruch („30 Min“, „1 Std 30 Min“, „2½ Std“ mit festen Leerzeichen). */
export const noBreakDuration = (text: string) => text.replace(/\d+½? Std(?: \d+ Min)?|\d+ Min/g, (d) => d.replace(/ /g, '\u00a0'));

/** „Skifahren · 3 Std · anstrengend · draußen“ – läuft sie noch: „Skifahren · läuft seit 10:15“. */
export function activityText(a: Activity, opts: { withNote?: boolean; start?: Date } = {}): string {
  const parts = [a.name];
  if (a.minutes) parts.push(durationText(a.minutes));
  else if (a.ongoing) parts.push(opts.start ? `läuft seit ${formatClock(opts.start)}` : 'läuft noch');
  const effort = EFFORTS.find((e) => e.id === a.effort)?.label;
  if (effort) parts.push(effort);
  const place = PLACES.find((p) => p.id === a.place)?.label;
  if (place) parts.push(place);
  if (opts.withNote && a.note?.trim()) parts.push(`„${a.note.trim()}“`);
  return parts.join(' · ');
}

/**
 * Nur eine Aktivität, sonst nichts (außer dem Ereignis „Bewegung“): zählt nicht als
 * „eingetragen ohne Beschwerden“ (Kalender, Verlauf, „keine Beschwerden – gut so“).
 */
export function isActivityOnly(e: Entry): boolean {
  if (!e.activity) return false;
  if (e.body?.length) return false;
  return Object.values(e.values ?? {}).every(
    (v) => v === false || isEmptyValue(v) || (Array.isArray(v) && v.every((x) => normLabel(x) === normLabel('Bewegung'))),
  );
}

/** Aktivitäten im Zeitraum (Tagebuch-Tage einschließlich), nach Minuten: für Arztblatt und Export. */
export function activitySummary(entries: Entry[], from: string, to: string): { name: string; count: number; minutes: number }[] {
  const out = new Map<string, { name: string; count: number; minutes: number; last: string }>();
  for (const e of entries) {
    const a = e.activity;
    if (!a?.name?.trim()) continue;
    const k = entryDay(e.timestamp);
    if (k < from || k > to) continue;
    const key = normLabel(a.name);
    const s = out.get(key) ?? { name: a.name.trim(), count: 0, minutes: 0, last: e.timestamp };
    s.count++;
    s.minutes += a.minutes ?? 0;
    if (e.timestamp >= s.last) Object.assign(s, { name: a.name.trim(), last: e.timestamp });
    out.set(key, s);
  }
  return [...out.values()]
    .sort((a, b) => b.minutes - a.minutes || b.count - a.count || a.name.localeCompare(b.name, 'de'))
    .map(({ name, count, minutes }) => ({ name, count, minutes }));
}

/** Kurz für die Tageszeile im Verlauf: „Skifahren 3 Std“ (Reihenfolge wie eingetragen). */
export function dayActivities(entries: Entry[]): string[] {
  return entries
    .filter((e) => e.activity?.name?.trim())
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((e) => {
      const a = e.activity!;
      return a.minutes ? `${a.name.trim()} ${durationText(a.minutes)}` : a.ongoing ? `${a.name.trim()} (läuft)` : a.name.trim();
    });
}

/**
 * Vorbelegter Beginn: heute ohne Uhrzeit = jetzt (auf 5 Minuten abgerundet), mit Uhrzeit (Tipp in der
 * Tagesansicht, „um …“) = diese Uhrzeit am Tagebuch-Tag; früherer Tag ohne Uhrzeit = null – D-039 (4): beim Nachtragen
 * wird keine Uhrzeit erfunden, das Rad startet erst beim Tipp bei {@link ACTIVITY_WHEEL_START} (sichtbar, mit ✕).
 */
export function defaultActivityStart(day: string, now: Date, clock?: string): Date | null {
  if (clock && CLOCK.test(clock)) return clockOnDiaryDay(day, clock);
  if (day === diaryDay(now)) {
    const d = new Date(now);
    d.setMinutes(Math.floor(d.getMinutes() / 5) * 5, 0, 0);
    return d;
  }
  return null;
}

/** Startwert des Rads „Wann ging es los?“ an einem früheren Tag (erst beim Tipp gesetzt). */
export const ACTIVITY_WHEEL_START = '12:00';

/**
 * T6: Beim Nachtragen „jetzt zurück“ – mit gewählter Dauer und unberührtem Beginn heißt das
 * „gerade zu Ende“: Beginn = jetzt − Dauer (auf 5 Minuten abgerundet). Läge der Beginn vor dem
 * Anfang des Tagebuch-Tags (04:00), bleibt es beim bisherigen Beginn (null).
 */
export function endedNowStart(day: string, now: Date, minutes: number): Date | null {
  const d = new Date(now.getTime() - minutes * 60000);
  d.setMinutes(Math.floor(d.getMinutes() / 5) * 5, 0, 0);
  return diaryDay(d) === day ? d : null;
}

/** K1: Dauer, mit der „bis …“ rechnet, wenn es von derselben Aktivität keine frühere Dauer gibt. */
export const UNTIL_DEFAULT_MINUTES = 30;

/**
 * K1: Dauer der letzten Aktivität mit demselben Namen (Groß/Klein egal) vor `before`, in Minuten –
 * nur abgeschlossene mit Dauer, keine laufenden. Ohne Namen oder ohne frühere Dauer: undefined.
 */
export function lastActivityMinutes(entries: Entry[], name: string | undefined, before: Date): number | undefined {
  const key = normLabel(name ?? '');
  if (!key) return undefined;
  const end = before.getTime();
  let best: { t: number; m: number } | undefined;
  for (const e of entries) {
    const a = e.activity;
    if (!a?.minutes || a.minutes <= 0 || normLabel(a.name ?? '') !== key) continue;
    const t = new Date(e.timestamp).getTime();
    if (!(t < end)) continue;
    if (!best || t > best.t) best = { t, m: a.minutes };
  }
  return best?.m;
}

/**
 * K1 (D-039 (2)): Startwerte für „bis …“ – dieselbe Rechnung wie bei den Dauer-Knöpfen (T6, {@link endedNowStart}).
 * - `auto` (heute, Beginn nicht angefasst, keine feste Uhrzeit): „bis …“ heißt „gerade zu Ende“ – Beginn = jetzt − Dauer
 *   (auf 5 Minuten abgerundet), Ende = Beginn + Dauer. So ist die Dauer genau die letzte Dauer (nicht „= 32 Min“) und das
 *   Ende liegt nie nach jetzt. Läge der Beginn vor 04:00, gilt der Fall ohne `auto`.
 * - sonst (gewählter Beginn, früherer Tag, Bearbeiten): kein neuer Beginn; das Rad „bis“ startet bei Beginn + Dauer.
 *   Heute nie nach jetzt (D-039 (7): Ereignisse liegen nicht in der Zukunft): dann jetzt – liegt der Beginn weniger als
 *   5 Minuten zurück oder in der Zukunft, gibt es keinen Startwert (null; „bis“ stünde sonst auf dem Beginn).
 * `minutes`: letzte Dauer derselben Aktivität ({@link lastActivityMinutes}), sonst {@link UNTIL_DEFAULT_MINUTES}.
 * Ergebnis `start` nur, wenn sich der Beginn ändern soll; `until` „HH:MM“ – oder null ohne Startwert.
 */
export function untilPreset(
  day: string,
  now: Date,
  opts: { start: Date | null; auto: boolean; minutes?: number },
): { start?: Date; until: string } | null {
  const m = opts.minutes && opts.minutes > 0 ? Math.min(opts.minutes, MAX_ACTIVITY_HOURS * 60) : UNTIL_DEFAULT_MINUTES;
  if (opts.auto) {
    const s = endedNowStart(day, now, m);
    if (s) return { start: s, until: formatClock(new Date(s.getTime() + m * 60000)) };
  }
  if (!opts.start || !Number.isFinite(opts.start.getTime())) return null;
  let end = new Date(opts.start.getTime() + m * 60000);
  if (day === diaryDay(now) && end.getTime() > now.getTime()) {
    if (now.getTime() - opts.start.getTime() < 5 * 60000) return null;
    end = now;
  }
  return { until: formatClock(end) };
}
