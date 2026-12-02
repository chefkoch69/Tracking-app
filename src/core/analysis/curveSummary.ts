/**
 * Kurze Zusammenfassung über den Kurven im Verlauf (V2).
 * Kein Mittelwert, sondern was wirklich vorkam: bei Beschwerden „an wie vielen Tagen“ und die
 * häufigste Stufe dieser Tage, beim Befinden die häufigste Stufe. So nennt die Zeile nie eine
 * Stufe, die nie eingetragen wurde.
 */

// dieselben Wörter wie auf den Stimmungs-Tasten (MOODS)
const MOOD_WORDS = ['sehr schlecht', 'schlecht', 'okay', 'gut', 'sehr gut'];

/** Wort für eine Beschwerde-Stufe (Tageshöchstwert 0–3). */
export function complaintWord(v: number): string {
  if (v < 0.25) return 'keine';
  if (v < 0.75) return 'sehr leicht';
  if (v < 1.5) return 'leicht';
  if (v < 2.5) return 'mittel';
  return 'stark';
}

/** Wort für das Befinden 1–5. */
export function moodWord(v: number): string {
  return MOOD_WORDS[Math.max(0, Math.min(4, Math.round(v) - 1))];
}

/** Häufigster Wert; bei Gleichstand der, der näher am Durchschnitt liegt (dann der niedrigere). */
export function typicalValue(values: number[]): number | null {
  if (!values.length) return null;
  const count = new Map<number, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return [...count.entries()].sort((a, b) => b[1] - a[1] || Math.abs(a[0] - mean) - Math.abs(b[0] - mean) || a[0] - b[0])[0][0];
}

const present = (values: (number | null)[]) => values.filter((v): v is number => v !== null);

/** „an 7 von 26 Tagen · meist leicht“ – Tage mit Wert über 0 und die häufigste Stufe dieser Tage. */
export function complaintSummary(values: (number | null)[]): string {
  const xs = present(values);
  if (!xs.length) return 'noch keine Werte';
  const bad = xs.filter((v) => v > 0);
  if (!bad.length) return `keine an ${xs.length} ${xs.length === 1 ? 'Tag' : 'Tagen'}`;
  return `an ${bad.length} von ${xs.length} ${xs.length === 1 ? 'Tag' : 'Tagen'} · meist ${complaintWord(typicalValue(bad)!)}`;
}

/** „meist gut“ – die häufigste Stufe (gerundet auf ganze Gesichter). */
export function moodSummary(values: (number | null)[]): string {
  const xs = present(values).map((v) => Math.round(v));
  return xs.length ? `meist ${moodWord(typicalValue(xs)!)}` : 'noch keine Werte';
}

/**
 * Wie gut eine Beschwerde-Stufe ist (0 = schlecht … 1 = gut) – dieselben Stufen wie die Tasten
 * der Beschwerden (keine · sehr leicht · leicht · mittel · stark), damit „leicht“ überall gelb ist.
 */
export function complaintGoodness(v: number): number {
  if (v < 0.25) return 1;
  if (v < 0.75) return 0.75;
  if (v < 1.5) return 0.5;
  if (v < 2.5) return 0.25;
  return 0;
}
