import { cleanTrash, docFromTrash, docProblem, guessKind, type TrashFile } from '../core/docs/documents';
import type { DocFile } from '../core/model/types';

/**
 * K1c – Dateien in den Online-Speicher (nur nach der Anmeldung). Fotos werden vorher verkleinert
 * (längste Seite 2000 px, JPEG), damit sie schnell laden und wenig Platz brauchen.
 */

const MAX_SIDE = 2000;

async function shrinkImage(file: File): Promise<Blob | null> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return null;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? blob : null;
  } catch {
    return null; // z. B. HEIC in Browsern, die es nicht lesen können – dann das Original
  }
}

export class UploadError extends Error {}

/** Datei hochladen; liefert die Angaben fürs Dokument (ohne Art/Datum – setzt der Aufrufer). */
export async function uploadDoc(file: File): Promise<Omit<DocFile, 'kind' | 'date'> & { kind: DocFile['kind'] }> {
  const small = await shrinkImage(file);
  const body: Blob = small ?? file;
  const type = small ? 'image/jpeg' : file.type || 'application/octet-stream';
  const name = small ? file.name.replace(/\.(heic|heif|png|webp|jpe?g)$/i, '') + '.jpg' : file.name;
  const problem = docProblem(type, body.size);
  if (problem) throw new UploadError(problem);
  let res: Response;
  try {
    res = await fetch('/api/file', { method: 'POST', body, credentials: 'same-origin', headers: { 'content-type': type, 'x-file-name': encodeURIComponent(name) } });
  } catch {
    throw new UploadError('Keine Verbindung – bitte später nochmal.');
  }
  if (res.status === 401) throw new UploadError('Bitte erst anmelden.');
  if (res.status === 404 || res.status === 405) throw new UploadError('Dokumente gehen nur in der Online-Version (nach der Anmeldung).');
  const data = (await res.json().catch(() => ({}))) as { id?: string; size?: number; type?: string; name?: string; error?: string };
  if (!res.ok || !data.id) throw new UploadError(data.error || 'Hochladen fehlgeschlagen.');
  return { id: data.id, name: data.name ?? name, type: data.type ?? type, size: data.size ?? body.size, kind: guessKind(type, name), addedAt: new Date().toISOString() };
}

/** Datei als Blob holen (zum Anzeigen oder Speichern). */
export async function fetchDoc(id: string): Promise<Blob> {
  const res = await fetch(`/api/file/${id}`, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) throw new UploadError(res.status === 404 ? 'Diese Datei gibt es nicht mehr.' : 'Die Datei ließ sich nicht laden.');
  return res.blob();
}

/**
 * Datei im Online-Speicher löschen (Fehler werden ignoriert – die Angaben verschwinden trotzdem).
 * Der Worker legt sie 30 Tage in den Papierkorb (V-15).
 */
export async function deleteDoc(id: string): Promise<void> {
  try {
    await fetch(`/api/file/${id}`, { method: 'DELETE', credentials: 'same-origin' });
  } catch {
    /* offline – Datei bleibt liegen, ist aber nirgends mehr verknüpft */
  }
}

/** V-15: Papierkorb (gelöschte Dateien, 30 Tage). Wirft UploadError mit einem verständlichen Satz. */
export async function listTrash(): Promise<TrashFile[]> {
  let res: Response;
  try {
    res = await fetch('/api/trash', { credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new UploadError('Keine Verbindung – bitte später nochmal.');
  }
  if (res.status === 401) throw new UploadError('Bitte erst anmelden.');
  if (res.status === 404 || res.status === 405) throw new UploadError('Den Papierkorb gibt es nur in der Online-Version (nach der Anmeldung).');
  if (!res.ok) throw new UploadError('Der Papierkorb ließ sich nicht laden.');
  return cleanTrash(await res.json().catch(() => null));
}

/** Datei aus dem Papierkorb zurückholen; liefert die Angaben fürs Tagebuch. */
export async function restoreDoc(t: TrashFile): Promise<DocFile> {
  let res: Response;
  try {
    res = await fetch(`/api/file/${t.id}/restore`, { method: 'POST', credentials: 'same-origin' });
  } catch {
    throw new UploadError('Keine Verbindung – bitte später nochmal.');
  }
  if (res.status === 401) throw new UploadError('Bitte erst anmelden.');
  if (res.status === 404) throw new UploadError('Diese Datei ist nicht mehr im Papierkorb.');
  if (!res.ok) throw new UploadError('Wiederherstellen fehlgeschlagen.');
  const data = (await res.json().catch(() => ({}))) as Partial<TrashFile>;
  return docFromTrash({ ...t, ...(typeof data.name === 'string' ? { name: data.name } : {}), ...(typeof data.type === 'string' ? { type: data.type } : {}), ...(typeof data.size === 'number' ? { size: data.size } : {}) }, new Date());
}
