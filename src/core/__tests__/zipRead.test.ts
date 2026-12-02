import { describe, expect, it } from 'vitest';
import { BlobWriter, TextReader, ZipWriter, configure } from '@zip.js/zip.js';
import { readCsvFromZip } from '../../platform/zipRead';
import { parseZeppExport } from '../diary/zeppImport';

/**
 * V-21: Zepp-Exporte sind passwortgeschützte Zip-Dateien. Nach jedem Update von zip.js muss das Einlesen
 * (mit Passwort, ohne Passwort, falsches Passwort) weiter funktionieren. Nur synthetische Daten.
 */
configure({ useWebWorkers: false });

const SLEEP = 'date,deepSleepTime,shallowSleepTime,wakeTime,start,stop,REMTime,naps\n2026-01-05,90,240,10,2026-01-04 23:10:00+0000,2026-01-05 06:40:00+0000,80,\n';

async function makeZip(files: Record<string, string>, opts: { password?: string; zipCrypto?: boolean } = {}): Promise<File> {
  const writer = new ZipWriter(new BlobWriter('application/zip'), opts.password ? { password: opts.password, zipCrypto: opts.zipCrypto } : undefined);
  for (const [name, text] of Object.entries(files)) await writer.add(name, new TextReader(text));
  const blob = await writer.close();
  return new File([blob], 'export.zip', { type: 'application/zip' });
}

/** Gleiche Erkennung wie in ZeppImport.tsx: Fehlertext mit „password“/„encrypted“ → Passwort-Hinweis. */
const looksLikePasswordError = (e: unknown) => /password|encrypted/i.test(String((e as Error)?.message ?? e));

describe('Zip einlesen (Zepp-Export)', () => {
  it('liest nur CSV-Dateien aus einer ungeschützten Zip', async () => {
    const file = await makeZip({ 'SLEEP/SLEEP_1.csv': SLEEP, 'readme.txt': 'x' });
    const out = await readCsvFromZip(file);
    expect(out).toEqual([{ name: 'SLEEP/SLEEP_1.csv', text: SLEEP }]);
  });

  it('liest eine AES-geschützte Zip mit Passwort, und der Zepp-Import erkennt die Nacht', async () => {
    const file = await makeZip({ 'SLEEP/SLEEP_1.csv': SLEEP }, { password: 'geheim-123' });
    const out = await readCsvFromZip(file, 'geheim-123');
    expect(out[0].text).toBe(SLEEP);
    expect(parseZeppExport(out).sleepNights).toBe(1);
  });

  it('liest eine ZipCrypto-geschützte Zip (älteres Verfahren) mit Passwort', async () => {
    const file = await makeZip({ 'SLEEP/SLEEP_1.csv': SLEEP }, { password: 'geheim-123', zipCrypto: true });
    expect((await readCsvFromZip(file, 'geheim-123'))[0].text).toBe(SLEEP);
  });

  it('ohne oder mit falschem Passwort kommt ein Fehler, den die Oberfläche als Passwort-Problem erkennt', async () => {
    const file = await makeZip({ 'SLEEP/SLEEP_1.csv': SLEEP }, { password: 'geheim-123' });
    const missing = await readCsvFromZip(file).catch((e: unknown) => e);
    const wrong = await readCsvFromZip(file, 'falsch').catch((e: unknown) => e);
    expect(looksLikePasswordError(missing)).toBe(true);
    expect(looksLikePasswordError(wrong)).toBe(true);
  });
});
