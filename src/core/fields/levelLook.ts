import type { Polarity, ScaleLevel } from '../model/types';

/**
 * Ein Skala-System für die ganze App (E1): Jede Bewertung wird als Reihe gleich großer Tasten gezeigt.
 *  - Farbe: immer dieselbe Leiter von rot (schlecht) über gelb nach grün (gut).
 *  - Befinden (höher = besser, z. B. Stimmung, Schlaf, Energie): Gesichter.
 *  - Beschwerden (höher = schlechter): Punkte für die Stärke, „keine“ = grün.
 *  - Neutral oder sehr viele Stufen: die Zahl.
 *  - Reihenfolge überall gleich (D-035, Rückmeldung 04.12., ersetzt D-021): links gut (grün), rechts schlecht (rot) –
 *    beim Befinden „sehr gut … sehr schlecht“, bei Beschwerden „keine … stark“. Neutrale Skalen bleiben aufsteigend.
 * Die gespeicherten Werte ändern sich nicht – nur die Darstellung.
 */

/** Farbleiter schlecht → gut (gleich wie die Stimmungs-Gesichter). Angezeigt wird sie gut → schlecht (D-035). */
export const LEVEL_COLORS = ['#E06A78', '#EE9A6B', '#E9C35A', '#8DBA5E', '#4FAF92'] as const;

export interface LevelLook {
  value: number;
  /** kurzes Wort unter der Taste */
  label: string;
  /** 0 = schlecht … 1 = gut */
  goodness: number | null;
  color: string;
  /** Gesicht 1–5 (nur Befinden) */
  face?: 1 | 2 | 3 | 4 | 5;
  /** Anzahl Punkte (nur Beschwerden) */
  dots?: number;
}

const NEUTRAL = '#7A86A8';

/** Übliche Wörter für Beschwerde-Stufen, falls das Feld keine eigenen hat. */
const SYMPTOM_WORDS: Record<string, string> = { '0': 'keine', '0.5': 'sehr leicht', '1': 'leicht', '2': 'mittel', '3': 'stark' };

/** Farbe für „wie gut“ 0 … 1 auf der gemeinsamen Leiter. */
export function levelColor(goodness: number): string {
  const g = Math.max(0, Math.min(1, goodness));
  return LEVEL_COLORS[Math.round(g * (LEVEL_COLORS.length - 1))];
}

export function levelLooks(levels: ScaleLevel[], polarity: Polarity): LevelLook[] {
  const sorted = [...levels].sort((a, b) => a.value - b.value);
  const n = sorted.length;
  const looks = sorted.map((l, i) => {
    const pos = n > 1 ? i / (n - 1) : 0;
    const base = { value: l.value, label: l.label || '' };
    if (polarity === 'neutral') return { ...base, label: base.label || String(l.value), goodness: null, color: NEUTRAL };
    const goodness = polarity === 'higher-better' ? pos : 1 - pos;
    const look: LevelLook = { ...base, goodness, color: levelColor(goodness) };
    if (polarity === 'higher-better' && n === 5) look.face = (i + 1) as LevelLook['face'];
    if (polarity === 'higher-worse' && n <= 6) look.dots = i;
    if (!look.label) look.label = polarity === 'higher-worse' ? SYMPTOM_WORDS[String(l.value)] ?? String(l.value) : String(l.value);
    return look;
  });
  // gut zuerst: keine/sehr gut links, stark/sehr schlecht rechts (D-035). Gesichter und Punkte sind oben
  // schon nach dem Wert gesetzt und bleiben beim Umdrehen richtig.
  return polarity === 'higher-better' ? looks.reverse() : looks;
}
