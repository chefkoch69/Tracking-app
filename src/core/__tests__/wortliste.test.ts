import { describe, expect, it } from 'vitest';
import { IMPACT_STAMP, factorsOf, impactText } from '../analysis/impacts';
import { daySentence } from '../diary/daySentence';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { Entry, FieldValue } from '../model/types';

/**
 * D-009 (Wortliste, D-036/D-037): Textvorlagen der Auswertung nennen nie eine Ursache oder Diagnose.
 * Mit jedem PR kommen neue Vorlagen dazu.
 */
const CAUSE_WORDS = [
  /verursach/i,
  /löst\b.*\baus\b/i,
  /ausgelöst/i,
  /auslöser/i,
  /\bwegen\b/i,
  /schade[tn]/i,
  /hilft gegen/i,
  /\bwirk(t|en|ung)\b/i,
  /führt zu/i,
  /\bursache/i,
  /\bweil\b/i,
  /\bdeshalb\b/i,
  /\bdaher\b/i,
  /diagnos/i,
];
const clean = (text: string) => CAUSE_WORDS.filter((w) => w.test(text)).map(String);

const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (label: string) => t.fields.find((f) => f.label === label)!.id;
const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
let n = 0;
const entry = (ts: string, vals: Record<string, FieldValue>, extra: Partial<Entry> = {}): Entry => ({
  id: `w${++n}`,
  trackerId: t.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([k, v]) => [id(k), v])),
  ...extra,
});

describe('D-009: Wortliste für die Auswertung', () => {
  it('die Wortliste selbst schlägt an', () => {
    expect(clean('Kaffee verursacht Bauchweh')).not.toEqual([]);
    expect(clean('Das wirkt')).not.toEqual([]);
    expect(clean('schlechter wegen Stress')).not.toEqual([]);
    expect(clean('Gut geschlafen (7½ h)')).toEqual([]);
  });

  it('Wirkungen: Zahlentext und Stempel', () => {
    for (const pct of [-60, -12, 8, 45]) expect(clean(impactText({ pct }))).toEqual([]);
    expect(clean(IMPACT_STAMP)).toEqual([]);
  });

  it('Wirkungen: Kartentitel (Faktor-Namen aus Health, Wetter, Ereignissen, Essen)', () => {
    const es = [
      entry(at(1, 8), { 'Was ist passiert?': ['Stress', 'Bewegung', 'Pause / hingelegt'], 'Was gegessen?': 'Brot, Kaffee', Bauchschmerz: 1 }),
      entry(at(2, 8), { 'Was ist passiert?': ['Toilette'], 'Stuhl – Form (Bristol)': '4 – glatt, weich', Bauchschmerz: 0 }),
    ];
    const health = {
      '2026-12-01': { date: '2026-12-01', sleepHours: 5, sleepStart: '01:30', steps: 2000, hrv: 20, exerciseMin: 30, source: 'health' as const },
      '2026-12-02': { date: '2026-12-02', sleepHours: 8, sleepStart: '22:30', steps: 9000, source: 'health' as const },
    };
    const weather = { '2026-12-01': { pressureDelta: -6, tmax: 2, precip: 5, humidity: 90 }, '2026-12-02': { pressureDelta: 6, tmax: 28 } };
    const labels = factorsOf([t], es, health, weather).map((f) => f.label);
    expect(labels.length).toBeGreaterThan(10);
    for (const l of labels) expect(clean(l), l).toEqual([]);
  });

  it('Tagessatz: alle Teilsätze', () => {
    const es = [
      entry(at(3, 7), { Schlafqualität: 2, Kopfschmerz: 1 }),
      entry(at(3, 13), { Bauchschmerz: 2, Müdigkeit: 3 }),
      entry(at(3, 16), { Bauchschmerz: 3 }, { activity: { name: 'Spazieren', minutes: 40 } }),
      entry(at(3, 21), { Bauchschmerz: 1 }),
    ];
    const texts = [
      daySentence({ trackers: [t], entries: es, days: { '2026-12-03': { sleepHours: 5.5 } } }, '2026-12-03', '2026-12-04').text,
      daySentence({ trackers: [t], entries: [] }, '2026-12-03').text,
      daySentence({ trackers: [t], entries: [entry(at(5, 8), { Kopfschmerz: 0 })] }, '2026-12-05', '2026-12-06').text,
      daySentence({ trackers: [t], entries: [entry(at(6, 10), {}, { activity: { name: 'Skifahren', minutes: 150 } })] }, '2026-12-06').text,
    ];
    for (const s of texts) expect(clean(s), s).toEqual([]);
  });
});
