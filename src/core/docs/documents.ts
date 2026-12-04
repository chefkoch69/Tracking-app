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

/** V-15: gelöschte Datei im Papierkorb (30 Tage wiederherstellbar), wie der Worker sie unter /api/trash meldet. */
export interface TrashFile {
  id: string;
  name: string;
  type: string;
  size: number;
  /** ursprünglich hochgeladen (ISO) */
  at?: string;
  deletedAt: string | null;
  /** wann der Papierkorb sie endgültig löscht (ISO) */
  expiresAt: string | null;
}

/** Antwort von /api/trash prüfen – Unvollständiges wird verworfen, neueste zuerst. */
export function cleanTrash(raw: unknown): TrashFile[] {
  const list = (raw as { files?: unknown } | null)?.files;
  if (!Array.isArray(list)) return [];
  const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
  return list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && /^[0-9a-f]{32}$/.test((x as { id: string }).id))
    .map((x) => ({
      id: x.id as string,
      name: typeof x.name === 'string' && x.name.trim() ? x.name : 'Dokument',
      type: typeof x.type === 'string' ? x.type : 'application/octet-stream',
      size: typeof x.size === 'number' && x.size > 0 ? x.size : 0,
      ...(iso(x.at) ? { at: iso(x.at)! } : {}),
      deletedAt: iso(x.deletedAt),
      expiresAt: iso(x.expiresAt),
    }))
    .sort((a, b) => String(b.deletedAt ?? '').localeCompare(String(a.deletedAt ?? '')));
}

/** „noch 12 Tage“ · „noch 1 Tag“ · „läuft heute ab“ (ohne Ablaufdatum: leer). */
export function trashLeftText(expiresAt: string | null, now: Date): string {
  if (!expiresAt) return '';
  const days = Math.ceil((Date.parse(expiresAt) - now.getTime()) / 86_400_000);
  if (days <= 0) return 'läuft heute ab';
  return days === 1 ? 'noch 1 Tag' : `noch ${days} Tage`;
}

/** Angaben fürs Tagebuch nach dem Wiederherstellen (die frühere Art ist nicht gespeichert – wird neu vorgeschlagen). */
export function docFromTrash(t: Pick<TrashFile, 'id' | 'name' | 'type' | 'size' | 'at'>, now: Date): DocFile {
  return { id: t.id, name: t.name, type: t.type, size: t.size, kind: guessKind(t.type, t.name), addedAt: t.at ?? now.toISOString() };
}

/** Ein Dokument in „Mehr › Daten & Sicherung › Dokumente“ mit den Ereignissen, an denen es hängt. */
export interface DocListItem {
  doc: DocFile;
  /** Titel der Ereignisse der (ausgeblendeten) Vorgeschichte, an denen die Datei hängt */
  events: string[];
}

/**
 * D-028 Durchsicht: alle Dateien bleiben erreichbar, auch ohne die Vorgeschichte in der App –
 * die gespeicherten Angaben plus jede ID, die nur an einem Ereignis steht (wie `docsOf`).
 * Neueste zuerst (Datum des Dokuments, sonst hochgeladen am).
 */
export function docList(all: DocFile[] | undefined, history: { title: string; docIds?: string[] }[] | undefined): DocListItem[] {
  const by = new Map<string, DocListItem>();
  for (const d of all ?? []) if (/^[0-9a-f]{32}$/.test(d.id) && !by.has(d.id)) by.set(d.id, { doc: d, events: [] });
  for (const h of history ?? []) {
    for (const d of docsOf(all, h.docIds)) {
      const item = by.get(d.id) ?? { doc: d, events: [] };
      if (!item.events.includes(h.title)) item.events.push(h.title);
      by.set(d.id, item);
    }
  }
  const when = (d: DocFile) => d.date ?? d.addedAt.slice(0, 10);
  return [...by.values()].sort((a, b) => when(b.doc).localeCompare(when(a.doc)) || a.doc.name.localeCompare(b.doc.name, 'de'));
}
