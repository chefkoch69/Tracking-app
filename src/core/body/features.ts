/**
 * Merkmale, die man an einer Körperstelle beobachten kann. Ein Merkmal gilt für alle Regionen –
 * „Schmerz“ wird nicht je Knie neu angelegt. Eigene Merkmale legt der Nutzer selbst an.
 */

export interface Feature {
  id: string;
  label: string;
  /** Hat das Merkmal eine Stärke (4 Stufen)? Sonst nur „ja“. */
  graded: boolean;
  color: string;
  custom?: boolean;
}

export const FEATURES: Feature[] = [
  { id: 'schmerz', label: 'Schmerz', graded: true, color: '#E06A78' },
  { id: 'kaelte', label: 'Kälte', graded: true, color: '#4FB3C4' },
  { id: 'kribbeln', label: 'Kribbeln / taub', graded: true, color: '#A584D6' },
  { id: 'verspannung', label: 'Verspannt / steif', graded: true, color: '#E3A93B' },
  { id: 'schwellung', label: 'Schwellung', graded: true, color: '#E8835F' },
  { id: 'jucken', label: 'Jucken', graded: true, color: '#8DBA5E' },
  { id: 'verletzung', label: 'Verletzung', graded: false, color: '#C95A66' },
  { id: 'haut', label: 'Haut verändert', graded: false, color: '#B98D6A' },
];

/** Wann/warum – gilt für alle Merkmale. */
export const CONTEXTS = [
  'nach dem Aufwachen',
  'plötzlich',
  'verrissen / verdreht',
  'gestoßen / gefallen',
  'nach Sport',
  'nach langem Sitzen',
  'bei Bewegung',
  'in Ruhe',
  'bei Kälte',
  'schon länger',
];

export const LEVELS = [
  { value: 0.5, label: 'sehr leicht' },
  { value: 1, label: 'leicht' },
  { value: 2, label: 'mittel' },
  { value: 3, label: 'stark' },
];
export const levelName = (v?: number) => LEVELS.find((l) => l.value === v)?.label;

/**
 * Farben der Arten in der 3D-Ansicht (und der flachen Figur, Verlauf › Am Körper). Eigene Palette,
 * damit Art und Stärke nie verwechselt werden: Die Stärke-Farben rot → grün (D-021) bleiben den
 * Stufen vorbehalten; auf der Figur zeigt sich die Stärke als Größe und Deckkraft des Leuchtflecks.
 * Gemessen (CIE76 ΔE): ≥ 44 zu Stärke-Rot, ≥ 29 zu Stärke-Gelb, ≥ 40 untereinander (D-029).
 */
export const KIND_GLOW: Record<string, string> = {
  schmerz: '#FF4D9D',
  kaelte: '#38C6FF',
  kribbeln: '#F4F06A',
  verspannung: '#B57BFF',
  schwellung: '#4DF0B0',
};
/** Farbe für alle übrigen Arten (Jucken, Verletzung, Haut, eigene) – „Weitere“. */
export const OTHER_GLOW = '#E8E8F0';
/** Reihenfolge der Arten in der Auswahl „Alle · Schmerz · Kälte …“ */
export const KIND_ORDER = ['schmerz', 'kaelte', 'kribbeln', 'verspannung', 'schwellung', 'jucken', 'verletzung', 'haut'];
export const kindColor = (feature: string) => KIND_GLOW[feature] ?? OTHER_GLOW;
/** Kurzer Name einer Art für die Auswahl über der Figur */
export const KIND_SHORT: Record<string, string> = { kribbeln: 'Kribbeln/Taub', verspannung: 'Verspannt', haut: 'Haut' };

export function allFeatures(custom: { id: string; label: string }[] = []): Feature[] {
  return [...FEATURES, ...custom.map((c) => ({ id: c.id, label: c.label, graded: true, color: '#7C93C9', custom: true }))];
}
export const featureLabel = (id: string, custom: { id: string; label: string }[] = []) => allFeatures(custom).find((f) => f.id === id)?.label ?? id;

/** Wie fühlt sich der Schmerz an? */
export const QUALITIES = ['stechend', 'dumpf', 'brennend', 'pochend', 'einschießend', 'ziehend', 'drückend', 'krampfartig', 'kribbelnd', 'taub'];
/** Mögliche Auslöser (zusätzlich zu CONTEXTS). */
export const TRIGGERS = ['Stress', 'Wetter', 'Essen', 'wenig Schlaf', 'Sport', 'Medikament', 'Alkohol', 'unbekannt'];
/** Was gleichzeitig da sein kann. */
// „Kalte Hände/Füße“ entfernt (Wahl des Eigentümers 02.12.): Kälte erfasst das Tagebuch mit „Wo kalt?“ und Seite.
// Ältere Angaben bleiben als Text lesbar.
export const COMPANIONS = ['müde', 'übel', 'schwindelig', 'steif', 'benommen', 'kein Appetit', 'licht-/lärmempfindlich', 'schlecht geschlafen', 'gereizt', 'niedergeschlagen', 'Mir ist allgemein kalt'];
