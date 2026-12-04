import { entryDay } from '../model/dates';
import type { Entry, FieldValue, HealthDay, Tracker } from '../model/types';
import { fieldByLabel } from '../fields/labels';

/**
 * D-026 – Aufstehen und Tag (Rückmeldung 04.12.): Morgens gleich nach der Aufwachzeit
 * „Gleich aufgestanden?“, wann aufgestanden und was als Erstes gemacht wurde; abends optional „Dein Tag“.
 *
 * Die Liegedauer wird NICHT gespeichert, sondern aus Aufwachzeit (Health oder selbst, `health[Tag].wake`)
 * und „Aufgestanden um“ berechnet – so passt sie immer zu beiden Angaben, auch wenn das Armband die
 * Aufwachzeit später nachliefert oder korrigiert.
 */

export const GETUP_LABEL = 'Gleich aufgestanden?';
export const GETUP_SOON = 'ja, sofort';
export const UP_LABEL = 'Aufgestanden um';
export const FIRST_LABEL = 'Als Erstes gemacht';

/** Was man morgens als Erstes macht – eigene Angaben kommen als weitere Optionen dazu. */
export const FIRST_OPTIONS = [
  'Toilette',
  'Wasser getrunken',
  'Kaffee / Tee',
  'aufs Handy geschaut',
  'gefrühstückt',
  'Zähne geputzt',
  'geduscht',
  'gelüftet / ans Fenster',
  'Bewegung / Dehnen',
  'Medikament genommen',
];

/** In „Wirkungen“ steht vor jeder Auswahl „Als Erstes: …“ – „Toilette“ allein hieße dort „Toilette“ aus „Was ist passiert?“. */
export const FIRST_FACTOR_PREFIX = 'Als Erstes: ';

/**
 * „Dein Tag“ im Abend: nur kurze Fragen, die es sonst nirgends gibt.
 * Bewegung fragt die App schon über „Was ist passiert?“ (Bewegung) und die Einflüsse (Sport, Spaziergang),
 * Reise und Arbeit als Einflüsse – „Art des Tages“ fragt deshalb nur, wo und wie der Tag verbracht wurde.
 */
export const DAY_GROUP = 'Tagesablauf';
export const DAY_LABELS = ['Art des Tages', 'Draußen / Tageslicht', 'Wasser (Gläser)'];
export const DAY_KIND_OPTIONS = ['außer Haus gearbeitet', 'Homeoffice', 'frei', 'krank zu Hause'];
export const DAY_HINT = 'Alles freiwillig – hilft später zu sehen, was an guten und schlechten Tagen anders war.';

/** Schnellwahl für „Aufgestanden um“ – relativ zur Aufwachzeit. */
export const UP_STEPS = [
  { label: '+10 Min', minutes: 10 },
  { label: '+20 Min', minutes: 20 },
  { label: '+30 Min', minutes: 30 },
  { label: '+1 Std', minutes: 60 },
];

/** Länger als so viele Minuten liegen zu bleiben, gilt als unplausibel (z. B. Aufstehen vor dem Aufwachen). */
export const MAX_LIE_MINUTES = 12 * 60;

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin = (t: string | undefined): number | null => {
  const m = typeof t === 'string' ? CLOCK.exec(t) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Wie lange nach dem Aufwachen aufgestanden wurde, in Minuten – oder `null`, wenn eine Angabe fehlt.
 * Über Mitternacht gerechnet (aufgewacht 23:50, aufgestanden 00:20 → 30; der Tagebuch-Tag beginnt um 4 Uhr,
 * beide Zeiten gehören zum selben Tag). „Aufgestanden“ vor dem Aufwachen ergäbe fast 24 Stunden –
 * alles über {@link MAX_LIE_MINUTES} gilt deshalb als Tippfehler und wird ignoriert.
 */
export function lieMinutes(wake: string | undefined, up: string | undefined): number | null {
  const w = toMin(wake);
  const u = toMin(up);
  if (w === null || u === null) return null;
  const d = (u - w + 1440) % 1440;
  return d <= MAX_LIE_MINUTES ? d : null;
}

/** Uhrzeit plus Minuten („06:50“ + 20 → „07:10“, über Mitternacht weiter). */
export function addMinutes(time: string, minutes: number): string | null {
  const t = toMin(time);
  if (t === null) return null;
  const x = (((t + minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
}

/** Dauer in Worten: „45 Min“, „1 Std“, „1 Std 15 Min“. */
export function minutesText(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h} Std ${m} Min` : `${h} Std`) : `${m} Min`;
}

/** „45 Min liegen geblieben“ – oder „gleich aufgestanden“ bei 0. */
export const lieText = (min: number): string => (min <= 0 ? 'gleich aufgestanden' : `${minutesText(min)} liegen geblieben`);

/** „Aufgestanden um“ nur fragen, wenn nicht „ja, sofort“ gewählt ist (und überhaupt etwas). */
export const asksUpTime = (getUp: FieldValue | undefined): boolean => typeof getUp === 'string' && getUp !== '' && getUp !== GETUP_SOON;

/** Die angegebene Aufstehzeit eines Eintrags („HH:MM“) – oder `null`. */
export function upTimeOf(t: Tracker, values: Record<string, FieldValue>): string | null {
  const up = fieldByLabel(t, UP_LABEL, { includeHidden: true });
  const v = up ? values[up.id] : undefined;
  return typeof v === 'string' && v ? v : null;
}

/**
 * Darf beim Speichern die Aufwachzeit aus der Speicherzeit geschätzt werden? Nur ohne Aufstehzeit –
 * sonst läge die geschätzte Aufwachzeit nach dem Aufstehen und die Liegedauer wäre ungültig (D-026).
 */
export const mayEstimateWake = (t: Tracker, values: Record<string, FieldValue>): boolean => upTimeOf(t, values) === null;

/**
 * Liegedauer je Tagebuch-Tag (Minuten) – aus „Aufgestanden um“ der Einträge und der Aufwachzeit des Tages.
 * „ja, sofort“ (ohne Aufstehzeit) zählt als 0 Minuten, wenn der Tag eine Aufwachzeit hat – sonst fehlten
 * genau die guten Tage und der Durchschnitt wäre zu hoch. Eine angegebene Aufstehzeit geht vor.
 * Für Verlauf (Kurve) und Wirkungen (Faktor „30+ Min liegen geblieben“). Liest auch ausgeblendete Felder.
 */
export function lieByDay(trackers: Tracker[], entries: Entry[], health: Record<string, HealthDay | undefined> = {}): Map<string, number> {
  const out = new Map<string, number>();
  const soonDays = new Set<string>();
  for (const t of trackers) {
    if (t.archived || t.demo) continue;
    const up = fieldByLabel(t, UP_LABEL, { includeHidden: true });
    const soon = fieldByLabel(t, GETUP_LABEL, { includeHidden: true });
    if (!up && !soon) continue;
    for (const e of entries) {
      if (e.trackerId !== t.id) continue;
      const k = entryDay(e.timestamp);
      const v = up ? e.values[up.id] : undefined;
      if (typeof v === 'string' && v) {
        const m = lieMinutes(health[k]?.wake, v);
        if (m !== null) out.set(k, m);
      } else if (soon && e.values[soon.id] === GETUP_SOON) soonDays.add(k);
    }
  }
  for (const k of soonDays) if (!out.has(k) && toMin(health[k]?.wake) !== null) out.set(k, 0);
  return out;
}
