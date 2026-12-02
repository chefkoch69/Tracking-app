import type { DocFile } from '../model/types';

/**
 * K1c – Dokumente an Ereignissen der Vorgeschichte (Fotos, PDF). Hier nur Angaben und Regeln;
 * die Datei selbst liegt im Online-Speicher hinter der Anmeldung (Entscheidung des Eigentümers: KV).
 */

export const DOC_MAX_BYTES = 10 * 1024 * 1024;
export const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const DOC_ACCEPT = 'image/*,application/pdf';

export const DOC_KINDS: { id: DocFile['kind']; label: string }[] = [
  { id: 'letter', label: 'Arztbrief' },
  { id: 'report', label: 'Befund' },
  { id: 'imaging', label: 'MRT / Röntgen' },
  { id: 'photo', label: 'Foto' },
  { id: 'other', label: 'Sonstiges' },
];
export const docKindLabel = (k: DocFile['kind']) => DOC_KINDS.find((x) => x.id === k)?.label ?? 'Dokument';

/** Vorschlag für die Art aus Typ und Name. */
export function guessKind(type: string, name: string): DocFile['kind'] {
  const n = name.toLocaleLowerCase('de-DE');
  if (/mrt|mri|röntgen|roentgen|ct\b|ultraschall|sono/.test(n)) return 'imaging';
  if (/brief|entlass|bericht/.test(n)) return 'letter';
  if (/befund|labor/.test(n)) return 'report';
  return type.startsWith('image/') ? 'photo' : 'other';
}

/** „840 KB“ · „2,4 MB“ (0 = unbekannt) */
export function sizeText(bytes: number): string {
  if (!bytes) return 'Größe unbekannt';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

/** Warum eine Datei nicht passt – oder null. */
export function docProblem(type: string, size: number): string | null {
  if (!DOC_TYPES.includes(type)) return 'Nur Fotos (JPEG, PNG, WebP, HEIC) und PDF.';
  if (size <= 0) return 'Die Datei ist leer.';
  if (size > DOC_MAX_BYTES) return 'Die Datei ist größer als 10 MB.';
  return null;
}

/**
 * Eingelesene/synchronisierte Angaben prüfen – Unvollständiges wird verworfen. Eine unbekannte Art
 * (z. B. von einer neueren App-Version) bleibt erhalten und heißt in der Anzeige „Dokument“ (V-32).
 */
export function cleanDocs(raw: unknown): DocFile[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((d): d is DocFile => {
    const x = d as DocFile;
    return !!x && typeof x.id === 'string' && /^[0-9a-f]{32}$/.test(x.id) && typeof x.name === 'string' && typeof x.type === 'string' && typeof x.size === 'number' && typeof x.kind === 'string' && x.kind.trim() !== '' && typeof x.addedAt === 'string' && (x.date === undefined || /^\d{4}-\d{2}-\d{2}$/.test(x.date));
  });
}

/**
 * Dokumente eines Ereignisses in der gespeicherten Reihenfolge. Fehlen die Angaben zu einer ID
 * (z. B. weil ein älterer App-Stand auf einem anderen Gerät sie beim Abgleich nicht kannte),
 * bleibt die Datei trotzdem erreichbar – als „Dokument“ ohne Typ.
 */
export function docsOf(all: DocFile[] | undefined, ids: string[] | undefined): DocFile[] {
  const by = new Map((all ?? []).map((d) => [d.id, d]));
  return (ids ?? [])
    .filter((id) => /^[0-9a-f]{32}$/.test(id))
    .map((id) => by.get(id) ?? { id, name: 'Dokument', type: 'application/octet-stream', size: 0, kind: 'other' as const, addedAt: '' });
}
