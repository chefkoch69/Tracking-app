/**
 * HEUTE-2/EINTRAG-8: Angefangenes beim Eintragen (Kacheln, Stufen, eigene Worte …) bleibt erhalten, wenn man
 * kurz woanders hintippt – anderer Moment-Reiter, „Aktivität“, Verlauf, ‹ › oder ein Eintrag in „Mein Tag“.
 * Ein Entwurf je Tag und Art („Abend“, „Beschwerde“ …), nur im Speicher dieser Sitzung (nicht gesichert,
 * nicht synchronisiert); nach dem Speichern oder Leeren ist er weg. Rein, ohne Browser-APIs.
 */
const drafts = new Map<string, unknown>();

/** Schlüssel eines Entwurfs: Formular, Tagebuch-Tag, Art und Tracker. */
export const draftKey = (form: string, day: string, kind: string, trackerId: string) => `${form}|${day}|${kind}|${trackerId}`;

export function readDraft<T>(key: string | null): T | undefined {
  return key ? (drafts.get(key) as T | undefined) : undefined;
}

/** Entwurf merken – oder vergessen, wenn nichts mehr darin steht (`undefined`). */
export function writeDraft(key: string | null, value: unknown) {
  if (!key) return;
  if (value === undefined) drafts.delete(key);
  else drafts.set(key, value);
}

/** Steht in einem Formular-Zustand etwas, das sich zu merken lohnt? (leere Texte, null, false, [] und {} nicht) */
export function hasContent(x: unknown): boolean {
  if (x === null || x === undefined || x === false) return false;
  if (typeof x === 'string') return x.trim().length > 0;
  if (typeof x === 'number') return true;
  if (Array.isArray(x)) return x.some(hasContent);
  if (typeof x === 'object') return Object.values(x as Record<string, unknown>).some(hasContent);
  return true;
}
