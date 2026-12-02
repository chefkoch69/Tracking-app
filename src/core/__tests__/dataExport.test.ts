import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { bodyValues, dayValues, entrySearchText, exportLongCsv, exportTrackerCsv, localDateTime } from '../analysis/dataExport';
import type { Entry, Tracker } from '../model/types';

// Nur synthetische Testdaten. Zeiten mit „Z“ = UTC; die Ausgabe muss Ortszeit sein.
const t: Tracker = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
const pad = (n: number) => String(n).padStart(2, '0');
const local = (iso: string) => {
  const d = new Date(iso);
  return [`${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`];
};

const knee: Entry = { id: 'a', trackerId: t.id, timestamp: '2026-11-22T15:00:00.000Z', values: {}, body: [{ region: 'knie-l', feature: 'schmerz', score: 8, level: 3, quality: ['stechend'] }] };
const head: Entry = { id: 'b', trackerId: t.id, timestamp: '2026-12-02T20:00:00.000Z', values: { [id('Kopfschmerz')]: 1.5 } };

describe('Tabelle & Export: Datum und Uhrzeit in Ortszeit (Durchsicht 30)', () => {
  it('nimmt die Ortszeit, nicht den UTC-Zeitstempel', () => {
    const [date, time] = local(head.timestamp);
    expect(localDateTime(head.timestamp)).toEqual({ date, time });
  });

  it('CSV hat Spalten Datum und Uhrzeit statt ISO-Zeitstempel', () => {
    const csv = exportLongCsv([{ kind: 'entry', entry: head, tracker: t }]);
    const [date, time] = local(head.timestamp);
    expect(csv.split('\r\n')[0]).toBe('﻿Datum;Uhrzeit;Tracker;Feld;Wert');
    expect(csv).toContain(`${date};${time};${t.name};Kopfschmerz;`);
    expect(csv).not.toContain('2026-12-02T');
    const wide = exportTrackerCsv(t, [head]);
    expect(wide.split('\r\n')[0].startsWith('﻿Datum;Uhrzeit;')).toBe(true);
    expect(wide.split('\r\n')[1].startsWith(`${date};${time};`)).toBe(true);
    expect(wide).toContain('1,5');
  });
});

describe('Tabelle & Export: Körperkarte und Tageswerte (Durchsicht 23)', () => {
  it('Körper-Angaben stehen in CSV und Suche', () => {
    expect(bodyValues(knee)).toEqual([{ field: 'Knie links · Schmerz', value: 'stark · 8/10 · stechend' }]);
    const [date, time] = local(knee.timestamp);
    expect(exportLongCsv([{ kind: 'entry', entry: knee, tracker: t }])).toContain(`${date};${time};${t.name};Knie links · Schmerz;stark · 8/10 · stechend`);
    expect(entrySearchText(t, knee)).toContain('knie links');
    const wide = exportTrackerCsv(t, [knee, head]);
    expect(wide.split('\r\n')[0].endsWith(';Körper')).toBe(true);
    expect(wide).toContain('Knie links · Schmerz: stark · 8/10 · stechend');
    // ohne Körper-Angaben keine leere Spalte
    expect(exportTrackerCsv(t, [head]).split('\r\n')[0].split(';')).not.toContain('Körper');
  });

  it('Tageswerte: Stimmung, Gefühle, Energie, Schlaf von Hand, Notizen', () => {
    const values = dayValues({ moodScore: 7, mood: 4, feelings: ['ruhig', 'müde'], moodNote: 'ok', energy: 3, sleepHours: 6.5, note: 'Spaziergang; „lang“' });
    expect(values).toEqual([
      { field: 'Stimmung', value: 'gut (7/10)' },
      { field: 'Gefühle', value: 'ruhig, müde' },
      { field: 'Notiz zur Stimmung', value: 'ok' },
      { field: 'Energie', value: '3 von 5' },
      { field: 'Schlaf (von Hand)', value: '6,5 h' },
      { field: 'Notiz', value: 'Spaziergang; „lang“' },
    ]);
    // ältere Tage mit Stimmung 1–5: nur das Wort, keine erfundene 1–10-Zahl
    expect(dayValues({ mood: 2 })).toEqual([{ field: 'Stimmung', value: 'eher schlecht' }]);
    expect(dayValues({ closed: true })).toEqual([]);
    const csv = exportLongCsv([{ kind: 'day', date: '2026-12-01', values }]);
    expect(csv).toContain('01.12.2026;;Tageswerte;Stimmung;gut (7/10)');
    // Semikolon im Text wird sauber in Anführungszeichen gesetzt
    expect(csv).toContain('01.12.2026;;Tageswerte;Notiz;"Spaziergang; „lang“"');
  });
});
