import type { CsvFile } from '../core/diary/zeppImport';

/**
 * Zip-Datei im Browser auspacken (auch mit Passwort, wie beim Zepp-Export).
 * Die Bibliothek wird erst geladen, wenn sie gebraucht wird.
 */
export async function readCsvFromZip(file: File, password?: string): Promise<CsvFile[]> {
  const zip = await import('@zip.js/zip.js');
  zip.configure({ useWebWorkers: false });
  const reader = new zip.ZipReader(new zip.BlobReader(file), password ? { password } : undefined);
  try {
    const entries = await reader.getEntries();
    const out: CsvFile[] = [];
    for (const e of entries) {
      if (e.directory || !/\.csv$/i.test(e.filename) || !e.getData) continue;
      out.push({ name: e.filename, text: await e.getData(new zip.TextWriter()) });
    }
    return out;
  } finally {
    await reader.close();
  }
}
