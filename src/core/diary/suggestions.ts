import { itemName, listItems } from '../fields/fieldTypes';
import type { Entry } from '../model/types';

/**
 * K3 (D-039 (8)) – Vorschläge in Listen-Feldern (Essen, Trinken, Medikamente): nur aus echten Eingaben,
 * zuerst, was man **um diese Uhrzeit** schon hatte (±3 Std der Eintragszeit, über Mitternacht gerechnet),
 * danach der Rest nach Häufigkeit. Nichts wird automatisch eingetragen – es sind nur Ein-Tipp-Chips.
 */

/** Eine frühere Eingabe: Wortlaut (inkl. Menge) und Zeitpunkt des Eintrags. */
export interface SuggestionUse {
  text: string;
  at: Date;
}

export interface Suggestion {
  /** Name ohne Menge, klein geschrieben – gleiche Dinge zählen zusammen („Kaffee“ = „2 Tassen Kaffee“) */
  key: string;
  /** zuletzt verwendeter Wortlaut */
  text: string;
  /** wie oft insgesamt */
  count: number;
  /** wie oft um diese Uhrzeit (±window) */
  near: number;
}

/** Wie weit „um diese Uhrzeit“ reicht: ±3 Std. */
export const SUGGEST_WINDOW_MIN = 180;

/** Frühere Eingaben eines Listen-Felds, je Eintrag einzeln („Brot, Kaffee“ → zwei). */
export function suggestionHistory(entries: Entry[], fieldId: string): SuggestionUse[] {
  const out: SuggestionUse[] = [];
  for (const e of entries) {
    const raw = e.values[fieldId];
    if (typeof raw !== 'string') continue;
    const at = new Date(e.timestamp);
    if (!Number.isFinite(at.getTime())) continue;
    for (const text of listItems(raw)) out.push({ text, at });
  }
  return out;
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();
/** Abstand zweier Uhrzeiten in Minuten, über Mitternacht (23:30 und 00:30 liegen 60 Min auseinander). */
const clockDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 1440;
  return Math.min(d, 1440 - d);
};

/** Liegt `at` (Uhrzeit) höchstens `window` Minuten von `clock` („HH:MM“) entfernt, über Mitternacht gerechnet? */
export function nearClock(at: Date, clock: string | undefined, window = SUGGEST_WINDOW_MIN): boolean {
  const m = clock ? CLOCK.exec(clock) : null;
  return !!m && clockDistance(minutesOfDay(at), Number(m[1]) * 60 + Number(m[2])) <= window;
}

/**
 * Vorschläge sortiert: zuerst alles, was es um `clock` („HH:MM“, ±{@link SUGGEST_WINDOW_MIN}) schon gab –
 * darin, was um diese Uhrzeit am häufigsten war –, danach der Rest nach Häufigkeit; bei Gleichstand das zuletzt
 * Verwendete zuerst. Ohne Uhrzeit (Nachtragen, Uhrzeit noch nicht gewählt) nur nach Häufigkeit.
 */
export function rankSuggestions(history: SuggestionUse[], clock?: string, opts: { window?: number; max?: number } = {}): Suggestion[] {
  const window = opts.window ?? SUGGEST_WINDOW_MIN;
  const m = clock ? CLOCK.exec(clock) : null;
  const ref = m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
  const seen = new Map<string, Suggestion & { last: number }>();
  for (const u of history) {
    const key = itemName(u.text).toLocaleLowerCase('de-DE');
    if (!key) continue;
    const t = u.at.getTime();
    const near = ref !== undefined && clockDistance(minutesOfDay(u.at), ref) <= window ? 1 : 0;
    const cur = seen.get(key);
    if (!cur) seen.set(key, { key, text: u.text, count: 1, near, last: t });
    else {
      cur.count++;
      cur.near += near;
      // den zuletzt verwendeten Wortlaut (inkl. Menge) anbieten
      if (t > cur.last) Object.assign(cur, { text: u.text, last: t });
    }
  }
  return [...seen.values()]
    .sort((a, b) => Math.sign(b.near) - Math.sign(a.near) || b.near - a.near || b.count - a.count || b.last - a.last)
    .slice(0, opts.max ?? 10)
    .map(({ key, text, count, near }) => ({ key, text, count, near }));
}
