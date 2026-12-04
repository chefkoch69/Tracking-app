import { entryDay } from '../model/dates';
import { allFeatures } from './features';
import { observationLevel, type Observation } from './observations';

/**
 * Smooth (Wunsch des Eigentümers: „unterteile zwischen Beschwerden, Kälte …“): Arten am Körper
 * in drei Gruppen. Kälte ist keine Beschwerde wie Schmerz und bekommt eine eigene Gruppe und Farbe.
 * Eigene Merkmale zählen zu den Beschwerden. Nur Anzeige – gespeichert wird weiter das Merkmal (D-003).
 */
export const KIND_GROUPS = [
  { id: 'beschwerden', label: 'Beschwerden', features: ['schmerz', 'kribbeln', 'verspannung', 'schwellung', 'jucken'] },
  { id: 'kaelte', label: 'Kälte', features: ['kaelte'] },
  { id: 'haut', label: 'Haut/Verletzung', features: ['haut', 'verletzung'] },
] as const;
export type KindGroup = (typeof KIND_GROUPS)[number]['id'];

/** Gruppe eines Merkmals; unbekannte (eigene) Merkmale sind Beschwerden. */
export function groupOf(feature: string): KindGroup {
  return KIND_GROUPS.find((g) => (g.features as readonly string[]).includes(feature))?.id ?? 'beschwerden';
}

export const groupLabel = (id: string) => KIND_GROUPS.find((g) => g.id === id)?.label;
export const isGroup = (id: string | null | undefined): id is KindGroup => KIND_GROUPS.some((g) => g.id === id);

/**
 * Passt ein Merkmal zur Auswahl? Auswahl leer/„alle“ = alles; eine Gruppe („beschwerden“, „kaelte“,
 * „haut“) = ihre Merkmale; sonst genau dieses Merkmal (z. B. „schmerz“ aus der 3D-Ansicht).
 */
export function matchesKind(feature: string, kind?: string | null): boolean {
  if (!kind || kind === 'alle') return true;
  if (isGroup(kind)) return groupOf(feature) === kind;
  return feature === kind;
}

/** Farbe eines Merkmals wie beim Eintragen (Kälte türkis, Schmerz rosa …). */
export function featureColor(feature: string, custom: { id: string; label: string }[] = []): string {
  return allFeatures(custom).find((f) => f.id === feature)?.color ?? '#7C93C9';
}

/** Deckkraft eines Flecks nach der stärksten Stufe (0,5 … 3): Stärke = Deckkraft/Größe, nie Farbe. */
export const strengthAlpha = (max: number) => 0.35 + 0.6 * Math.min(1, max / 3);

export interface RegionKindRow {
  region: string;
  feature: string;
  group: KindGroup;
  /** verschiedene Tagebuch-Tage mit diesem Merkmal an dieser Stelle */
  days: number;
  /** stärkste Stufe (0,5 … 3) */
  max: number;
  /** alles aus Tagebuch-Feldern abgeleitet (z. B. „Wo kalt?“), nichts direkt am Körper */
  onlyDerived: boolean;
}

/**
 * Je Stelle UND Merkmal eine Zeile: „Hand links · Kälte“ und „Hand links · Schmerz“ getrennt.
 * Tagebuch-Tage `from`/`to` einschließlich, Stärke 0 zählt nicht, optional nur eine Art/Gruppe.
 * Meiste Tage zuerst, dann stärker, dann Stelle. Nur gezählt – keine Ursachen (D-009).
 */
export function regionKindDays(obs: Observation[], from: string, to: string, kind?: string | null): RegionKindRow[] {
  const acc = new Map<string, { region: string; feature: string; days: Set<string>; max: number; direct: boolean }>();
  for (const o of obs) {
    if (!matchesKind(o.feature, kind)) continue;
    const level = observationLevel(o);
    if (level === undefined) continue;
    const day = entryDay(o.timestamp);
    if (day < from || day > to) continue;
    const key = `${o.region}|${o.feature}`;
    let a = acc.get(key);
    if (!a) acc.set(key, (a = { region: o.region, feature: o.feature, days: new Set(), max: 0, direct: false }));
    a.days.add(day);
    a.max = Math.max(a.max, level);
    if (!o.derived) a.direct = true;
  }
  return [...acc.values()]
    .map((a) => ({ region: a.region, feature: a.feature, group: groupOf(a.feature), days: a.days.size, max: a.max, onlyDerived: !a.direct }))
    .sort((a, b) => b.days - a.days || b.max - a.max || a.region.localeCompare(b.region) || a.feature.localeCompare(b.feature));
}

/**
 * Füllung je Stelle für die Figur (ein Fleck je Stelle): Farbe = häufigstes Merkmal dort (die
 * Zeilen sind schon so sortiert), Deckkraft = stärkste Stufe an dieser Stelle.
 */
export function kindFillsOf(rows: RegionKindRow[], custom: { id: string; label: string }[] = []): Record<string, { color: string; opacity: number }> {
  const out: Record<string, { color: string; opacity: number; max: number }> = {};
  for (const r of rows) {
    const f = out[r.region];
    if (!f) out[r.region] = { color: featureColor(r.feature, custom), opacity: strengthAlpha(r.max), max: r.max };
    else if (r.max > f.max) Object.assign(f, { opacity: strengthAlpha(r.max), max: r.max });
  }
  return Object.fromEntries(Object.entries(out).map(([k, { color, opacity }]) => [k, { color, opacity }]));
}

/** Gruppen mit Daten, in fester Reihenfolge (für die Auswahl über der Figur). */
export function groupsWithData(rows: RegionKindRow[]): KindGroup[] {
  return KIND_GROUPS.map((g) => g.id).filter((g) => rows.some((r) => r.group === g));
}
