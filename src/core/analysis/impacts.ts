import { fieldSpec, polarityOf } from '../fields/fieldTypes';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { DayNote, Entry, FieldDef, HealthDay, Tracker } from '../model/types';
import { entriesOf, trackedDays, withQuietDays } from './analytics';
import { foodGroupsOf, foodGroupsOfList, isFoodField } from './foodGroups';
import { normLabel } from '../fields/labels';
import { FIRST_FACTOR_PREFIX, FIRST_LABEL, lieByDay } from '../diary/getUp';
import { HELP_LABEL, HELPED_LABEL, TOILET_EVENT, TOILET_LABELS } from '../diary/extras';

/**
 * „Wirkungen“: Wie geht es dir an Tagen MIT einem Faktor im Vergleich zu Tagen OHNE ihn –
 * am selben Tag oder am nächsten Tag. Ergebnis in Prozent der Skala, mit Anzahl der Tage.
 * Das ist ein Zusammenhang, kein Beweis – die Oberfläche sagt das auch so.
 *
 * D-036: Behandlungen sind kein Einfluss. Medikamente und Maßnahmen („Was hilft“) nimmt man wegen einer
 * Beschwerde – sie stünden sonst als „geht mit mehr Bauchweh einher“ oben. Toilette und Stuhl gehören bei
 * Bauch-Zielen zur Beschwerde selbst. Beschwerden desselben Tages (Skalen und Begleitsymptome wie „Blut im Rachen /
 * Nasenbluten“) sind kein Faktor, Folgen wie „krank zu Hause“ auch nicht.
 */

/** Stempel auf jeder Karte (D-036). */
export const IMPACT_STAMP = 'Hinweis, kein Beweis';

/** „30 % schlechter“ / „12 % besser“ – das Wort sagt die Richtung, nicht das Vorzeichen. */
export const impactText = (i: Pick<Impact, 'pct'>) => `${Math.abs(i.pct)}\u00a0% ${i.pct > 0 ? 'besser' : 'schlechter'}`;

export interface Outcome {
  id: string;
  label: string;
  /** true: höher = besser (Stimmung); false: höher = schlechter (Beschwerden) */
  higherBetter: boolean;
  /** Bauch-Beschwerde (Gruppe „Bauch & Verdauung“ oder Name) – dann zählen Toilette und Stuhl nicht als Faktor (D-036). */
  belly?: boolean;
  /** Spannweite der Skala, für Prozent */
  range: number;
  byDay: Map<string, number>;
}

export interface Factor {
  id: string;
  label: string;
  group: string;
  days: Set<string>;
  /** Toilette/Stuhl: bei Bauch-Zielen kein Faktor (D-036). */
  bowel?: boolean;
}

export interface Impact {
  factor: Factor;
  outcome: Outcome;
  /** Veränderung in % der Skala; positiv = besser */
  pct: number;
  withDays: number;
  withoutDays: number;
  avgWith: number;
  avgWithout: number;
  /** genug Tage, um vorsichtig etwas zu sagen */
  solid: boolean;
}

export interface WeatherDayLike {
  tmax?: number;
  tmin?: number;
  pressure?: number;
  pressureDelta?: number;
  precip?: number;
  humidity?: number;
}

/** Check-in-Markierungen sind keine Einflüsse. */
const META_EVENTS = new Set(['aufgestanden', 'mittags-check', 'schlafen gegangen']);

/** Bauch-Ziele (Gruppe oder Name der Beschwerde). */
const BELLY = /bauch|verdau|darm|durchfall|verstopf|bläh|stuhl/i;
/** Medikamente (Feldname oder Ereignis „Medikament genommen“) – nie ein Einfluss (D-036). */
const MEDICATION = /medik/i;
/**
 * Auswahlfelder, die selbst eine Beschwerde beschreiben (Begleitsymptom, D-036): „Blut im Rachen / Nasenbluten“
 * ist dieselbe Beschwerde wie die Skala „Nasenbluten“ – als Einfluss stünde sie tautologisch auf Platz 1.
 * Die übrigen Auswahlfelder in Beschwerde-Gruppen (Nasenpflaster, Nachts aufgewacht, Nachts aufs Klo) bleiben Faktoren.
 */
export const SYMPTOM_SELECT_LABELS = ['Blut im Rachen / Nasenbluten'];
/**
 * Auswahlen, die eine Folge der Beschwerde sind, kein Einfluss (D-036, D-009) – wie die Medikamente:
 * „krank zu Hause“ (Art des Tages) bleibt man wegen der Beschwerde.
 */
export const CONSEQUENCE_CATEGORIES = ['krank zu Hause'];
const isSymptomSelect = (f: FieldDef) => SYMPTOM_SELECT_LABELS.some((l) => normLabel(l) === normLabel(f.label));
const isConsequence = (c: string) => CONSEQUENCE_CATEGORIES.some((l) => normLabel(l) === normLabel(c));
/** Toilette und Stuhl: Feldnamen (Bristol, Auffälligkeiten) und das Ereignis „Toilette“. */
const isBowelField = (f: FieldDef) => TOILET_LABELS.some((l) => normLabel(l) === normLabel(f.label)) || /stuhl|bristol/i.test(f.label);

/** Tagesweise Ergebnisse: Stimmung + jede Beschwerde (Tageshöchstwert). */
export function outcomesOf(trackers: Tracker[], entries: Entry[], days: Record<string, DayNote> = {}): Outcome[] {
  const out: Outcome[] = [];
  const mood = new Map<string, number>();
  for (const [k, d] of Object.entries(days)) if (typeof d.mood === 'number') mood.set(k, d.mood);
  if (mood.size) out.push({ id: 'mood', label: 'Stimmung', higherBetter: true, range: 4, byDay: mood });
  for (const t of trackers.filter((x) => !x.archived && !x.demo)) {
    const es = entriesOf(t, entries);
    const tracked = trackedDays(es, days);
    for (const f of t.fields) {
      if (f.type !== 'scale' || f.showIf || f.hidden) continue;
      const pol = polarityOf(f);
      if (pol === 'neutral') continue;
      const byDay = new Map<string, number>();
      for (const e of es) {
        const v = e.values[f.id];
        if (typeof v !== 'number') continue;
        const k = entryDay(e.timestamp);
        byDay.set(k, pol === 'higher-worse' ? Math.max(byDay.get(k) ?? 0, v) : Math.max(byDay.get(k) ?? -Infinity, v));
      }
      if (byDay.size < 3) continue;
      const range = (f.config.max ?? 3) - (f.config.min ?? 0) || 3;
      // Beschwerden: an eingetragenen Tagen ohne Wert = keine Beschwerde (0), sonst fehlen die guten Tage in der Statistik.
      const filled = pol === 'higher-worse' ? withQuietDays(byDay, tracked, f.config.min ?? 0) : byDay;
      const belly = BELLY.test(f.group ?? '') || BELLY.test(f.label);
      out.push({ id: `${t.id}:${f.id}`, label: f.label, higherBetter: pol !== 'higher-worse', range, byDay: filled, ...(belly ? { belly } : {}) });
    }
  }
  return out;
}

/**
 * Tagesweise Faktoren: Ereignisse, Essen (+ Gruppen), Auswahlfelder, Gesundheit, Wetter.
 * Ohne Medikamente und Maßnahmen, ohne Begleitsymptome („Blut im Rachen / Nasenbluten“) und Folgen
 * („krank zu Hause“) (D-036); Toilette/Stuhl tragen `bowel` und fallen bei Bauch-Zielen weg.
 */
export function factorsOf(
  trackers: Tracker[],
  entries: Entry[],
  health: Record<string, HealthDay> = {},
  weather: Record<string, WeatherDayLike> = {},
): Factor[] {
  const map = new Map<string, Factor>();
  // Gruppe → Faktoren der einzelnen Lebensmittel darin (für das Zusammenlegen am Ende)
  const members = new Map<string, Set<string>>();
  const add = (id: string, label: string, group: string, day: string, bowel = false) => {
    const f = map.get(id) ?? { id, label, group, days: new Set<string>(), ...(bowel ? { bowel } : {}) };
    f.days.add(day);
    map.set(id, f);
  };
  for (const t of trackers.filter((x) => !x.archived && !x.demo)) {
    const symptomGroups = new Set(t.fields.filter((f) => f.type === 'scale' && f.group).map((f) => f.group));
    const usable = (f: FieldDef) =>
      !f.hidden &&
      !f.showIf &&
      f.type !== 'scale' &&
      f.type !== 'bodymap' &&
      !(f.type === 'text' && !f.config.splitList) &&
      !isSymptomSelect(f) &&
      !((f.type === 'multiselect' || f.type === 'checkbox') && f.group && symptomGroups.has(f.group));
    const treatment = (f: FieldDef) => MEDICATION.test(f.label) || [HELP_LABEL, HELPED_LABEL].some((l) => normLabel(l) === normLabel(f.label));
    const fields = t.fields.filter((f) => usable(f) && !treatment(f));
    for (const e of entriesOf(t, entries)) {
      const k = entryDay(e.timestamp);
      for (const f of fields) {
        const cats = [...new Set(fieldSpec(f).categories(f, e.values[f.id] ?? null).map((c) => c.trim()).filter(Boolean))].filter((c) => !(f.type === 'checkbox' && c === 'Nein'));
        if (!cats.length) continue;
        const food = isFoodField(f);
        const groupName = food ? 'Essen & Trinken' : f.label.replace(/\?$/, '');
        const bowelField = isBowelField(f);
        // D-026: „Als Erstes gemacht“ teilt Auswahlen mit „Was ist passiert?“ (Toilette, Medikament genommen) –
        // ohne Vorsilbe stünden zwei gleichnamige Faktoren in der Liste
        const first = normLabel(f.label) === normLabel(FIRST_LABEL);
        for (const c of cats) {
          if (META_EVENTS.has(normLabel(c))) continue;
          // „Medikament genommen“ (Ereignis bzw. „Als Erstes gemacht“) ist eine Behandlung (D-036)
          if (MEDICATION.test(c)) continue;
          // „krank zu Hause“ ist eine Folge der Beschwerde, kein Einfluss (D-036)
          if (isConsequence(c)) continue;
          const label = f.type === 'checkbox' ? f.label : f.type === 'select' ? `${f.label.replace(/\?$/, '')}: ${c}` : first ? `${FIRST_FACTOR_PREFIX}${c}` : c;
          add(`${f.id}=${normLabel(c)}`, label, groupName, k, bowelField || normLabel(c) === normLabel(TOILET_EVENT));
        }
        if (food) {
          for (const g of foodGroupsOfList(cats)) add(`food:${g.key}`, g.label, 'Essen & Trinken', k);
          for (const c of cats) for (const g of foodGroupsOf(c)) members.set(`food:${g.key}`, (members.get(`food:${g.key}`) ?? new Set<string>()).add(`${f.id}=${normLabel(c)}`));
        }
      }
      // Beobachtungen an Körperstellen zählen nicht als Faktor (sie sind Ergebnis).
    }
  }
  // D-026: Liegedauer aus Aufwachzeit und „Aufgestanden um“ (berechnet, nicht gespeichert)
  for (const [k, min] of lieByDay(trackers, entries, health)) if (min >= 30) add('h:lie>=30', '30+ Min liegen geblieben', 'Schlaf & Bewegung', k);
  for (const [k, h] of Object.entries(health)) {
    if (h.sleepHours !== undefined) {
      if (h.sleepHours < 6) add('h:sleep<6', 'Weniger als 6 h Schlaf', 'Schlaf & Bewegung', k);
      if (h.sleepHours >= 7.5) add('h:sleep>=7.5', 'Mindestens 7½ h Schlaf', 'Schlaf & Bewegung', k);
    }
    if (h.sleepStart) {
      const [hh] = h.sleepStart.split(':').map(Number);
      if (hh >= 1 && hh < 12) add('h:late', 'Nach 1 Uhr eingeschlafen', 'Schlaf & Bewegung', k);
      else if (hh >= 21 && hh <= 23) add('h:early', 'Vor Mitternacht eingeschlafen', 'Schlaf & Bewegung', k);
    }
    if (h.steps !== undefined) {
      if (h.steps >= 8000) add('h:steps>=8k', 'Viel gegangen (8000+ Schritte)', 'Schlaf & Bewegung', k);
      if (h.steps < 3000) add('h:steps<3k', 'Wenig Bewegung (unter 3000 Schritte)', 'Schlaf & Bewegung', k);
    }
    if (h.hrv !== undefined && h.hrv < 30) add('h:hrv-low', 'Niedrige HRV (unter 30 ms)', 'Schlaf & Bewegung', k);
    if ((h.exerciseMin ?? 0) >= 20) add('h:sport', 'Training (20+ min)', 'Schlaf & Bewegung', k);
  }
  for (const [k, w] of Object.entries(weather)) {
    if (w.pressureDelta !== undefined && w.pressureDelta <= -4) add('w:pdrop', 'Luftdruck fällt stark', 'Wetter', k);
    if (w.pressureDelta !== undefined && w.pressureDelta >= 4) add('w:prise', 'Luftdruck steigt stark', 'Wetter', k);
    if (w.tmax !== undefined && w.tmax <= 3) add('w:cold', 'Kalter Tag (max. 3 °C)', 'Wetter', k);
    if (w.tmax !== undefined && w.tmax >= 26) add('w:hot', 'Heißer Tag (26 °C+)', 'Wetter', k);
    if ((w.precip ?? 0) >= 3) add('w:rain', 'Regen / Schnee', 'Wetter', k);
    if ((w.humidity ?? 0) >= 85) add('w:humid', 'Sehr feucht (85 %+)', 'Wetter', k);
  }
  // Smooth: eine Gruppe mit denselben Tagen wie eines ihrer Lebensmittel („Kaffee & Koffein“ = „Kaffee“)
  // sagt nichts Neues und stünde mit gleichen Zahlen doppelt da – das eingetragene Lebensmittel bleibt.
  for (const [gid, ids] of members) {
    const g = map.get(gid);
    if (g && [...ids].some((id) => map.get(id)?.days.size === g.days.size)) map.delete(gid);
  }
  return [...map.values()];
}

/**
 * Wirkung jedes Faktors auf ein Ergebnis. lag 0 = selber Tag, 1 = nächster Tag.
 * Verglichen werden nur Tage, an denen das Ergebnis eingetragen ist
 * (fehlende Einträge heißen nicht „beschwerdefrei“).
 */
export function impacts(factors: Factor[], outcome: Outcome, lag: 0 | 1 = 0, minDays = 2): Impact[] {
  const shift = (k: string) => (lag ? dayKey(addDays(parseDayKey(k), 1)) : k);
  const tracked = new Set(outcome.byDay.keys());
  const res: Impact[] = [];
  for (const f of factors) {
    // D-036: bei Bauch-Zielen sind Toilette und Stuhl Teil der Beschwerde, kein Einfluss
    if (outcome.belly && f.bowel) continue;
    const withDays = new Set([...f.days].map(shift).filter((k) => tracked.has(k)));
    if (withDays.size < minDays) continue;
    const ys = (keys: Iterable<string>) => [...keys].map((k) => outcome.byDay.get(k)!);
    const yWith = ys(withDays);
    // „ohne“: eingetragene Tage, an denen (bzw. am Vortag) der Faktor nicht vorkam
    const factorTargets = new Set([...f.days].map(shift));
    const yWithout = ys([...tracked].filter((k) => !factorTargets.has(k)));
    if (yWithout.length < minDays) continue;
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const aW = avg(yWith);
    const aO = avg(yWithout);
    const raw = ((aW - aO) / outcome.range) * 100;
    const pct = Math.round(outcome.higherBetter ? raw : -raw);
    if (Math.abs(pct) < 5) continue;
    res.push({ factor: f, outcome, pct, withDays: yWith.length, withoutDays: yWithout.length, avgWith: aW, avgWithout: aO, solid: Math.min(yWith.length, yWithout.length) >= 5 });
  }
  return res.sort((a, b) => Math.abs(b.pct) * (b.solid ? 1.5 : 1) - Math.abs(a.pct) * (a.solid ? 1.5 : 1));
}
