import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeInsights, correlationInsights, factorInsights, trendInsights } from '../analysis/insights';
import { curveWords, onePageText, strengthText } from '../analysis/onePage';
import { reportText } from '../analysis/report';
import { healthAsTracker } from '../diary/health';
import { addDays, dayKey } from '../model/dates';
import { generateDemo } from './fixtures/demo';
import type { AppData } from '../model/types';

/**
 * V-28 / D-009: Zusammenhänge werden nie als Ursache oder Diagnose dargestellt.
 * Geprüft werden die von der App ERZEUGTEN Texte auf synthetischen Daten. Freitexte der Nutzerin
 * (Notizen, Fragen, Titel) bleiben aus den Beispieldaten heraus – sie dürfen alles enthalten.
 * Verneinungen wie „keine Diagnose“ oder „kein Beweis für Ursache und Wirkung“ sind erlaubt.
 */
const FORBIDDEN = /verursach|ursache|führt zu|führen zu|\bwegen\b|\bschuld|diagnos/gi;
const NEGATION = /\bkein(e|en|er|es)?\b|\bnicht\b/i;

/** Verbotene Stellen ohne Verneinung kurz davor (im selben Satz). */
function violations(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(FORBIDDEN)) {
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const sentence = before.split(/[.!?\n]/).pop() ?? '';
    if (!NEGATION.test(sentence)) out.push(text.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' '));
  }
  return out;
}

describe('Wortliste selbst', () => {
  it('findet Ursachen-Sprache und lässt Verneinungen durch', () => {
    expect(violations('Milchkaffee verursacht Bauchschmerz')).toHaveLength(1);
    expect(violations('Bauchschmerz wegen Milchkaffee')).toHaveLength(1);
    expect(violations('Wenig Schlaf führt zu Müdigkeit')).toHaveLength(1);
    expect(violations('Diagnose: Reizdarm')).toHaveLength(1);
    expect(violations('Die App stellt keine Diagnose.')).toEqual([]);
    expect(violations('kein Beweis für Ursache und Wirkung')).toEqual([]);
    expect(violations('Beobachtungen, keine Ursachen')).toEqual([]);
    expect(violations('Bewegung und bewegen sind erlaubt')).toEqual([]);
  });
});

// Synthetische Daten: Demo-Tagebuch (60 Tage) plus Stimmung, Laborwerte und Vorgeschichte ohne Freitext.
const now = new Date(2026, 10, 24, 20);
const demo = generateDemo(60, now);
const days: AppData['days'] = {};
for (let i = 0; i < 60; i++) days[dayKey(addDays(now, -i))] = { mood: 1 + (i % 5), energy: 1 + ((i * 3) % 5) };
const data: AppData = {
  version: 1,
  trackers: demo.trackers,
  entries: demo.entries,
  reminders: {},
  health: demo.health,
  days,
  profile: { name: 'Test Person' },
  labs: [
    { id: 'l1', date: dayKey(addDays(now, -10)), name: 'Ferritin', value: 12, low: 30, high: 400, unit: 'µg/l' },
    { id: 'l2', date: dayKey(addDays(now, -10)), name: 'CRP', value: 9, low: 0, high: 5, unit: 'mg/l' },
  ],
  history: [
    { id: 'h1', type: 'injury', regions: ['knie-l'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, title: 'Beispiel', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  ],
};
const from = dayKey(addDays(now, -27));
const to = dayKey(now);

describe('D-009: erzeugte Texte nennen keine Ursache und keine Diagnose', () => {
  it('Erkenntnisse (Trends, Zusammenhänge, Einflussfaktoren)', () => {
    const h = healthAsTracker(data.health)!;
    const trackers = [...data.trackers, h.tracker];
    const entries = [...data.entries, ...h.entries];
    const all = [
      ...computeInsights(trackers, entries, now, 100),
      ...data.trackers.flatMap((t) => [...trendInsights(t, data.entries, now), ...factorInsights(t, data.entries)]),
      ...correlationInsights(trackers, entries),
    ];
    // die Beispieldaten müssen wirklich Aussagen erzeugen, sonst prüft der Test nichts
    expect(all.filter((i) => i.kind === 'factor').length).toBeGreaterThan(0);
    expect(all.filter((i) => i.kind === 'correlation').length).toBeGreaterThan(0);
    expect(all.filter((i) => i.kind === 'trend').length).toBeGreaterThan(0);
    expect(all.flatMap((i) => violations(`${i.title}\n${i.detail}\n${i.metric}`))).toEqual([]);
  });

  it('Textfassung des Berichts', () => {
    const text = reportText(data.trackers, data.entries, data.health, from, to, data.profile, data.labs);
    expect(text).toContain('ÜBERSICHT');
    expect(violations(text)).toEqual([]);
  });

  it('Bericht auf einer Seite, mit Vorgeschichte und Anhang', () => {
    const text = onePageText(data, data.trackers, from, to, { history: true, appendix: true, health: true });
    expect(text).toContain('VERLAUF');
    expect(violations(text)).toEqual([]);
  });

  it('Kurz-Wörter für Verlauf und Stärke', () => {
    const words = [0, 0.4, 1, 1.6, 2.4, 3].flatMap((v) => [
      ...Object.values(curveWords({ moodAvg: v + 1, symptomAvg: v, sleepAvg: 5 + v })),
      strengthText(v, Math.min(3, v + 1)),
    ]);
    expect(words.flatMap(violations)).toEqual([]);
  });
});

/**
 * Die Sätze zu Wirkungen und Wochenrückblick entstehen in der Oberfläche aus Zahlen. Deshalb hier
 * zusätzlich die Texte (ohne Kommentare) der Dateien, die Auswertungen anzeigen oder formulieren.
 */
const FILES = [
  'src/core/analysis/insights.ts',
  'src/core/analysis/impacts.ts',
  'src/core/analysis/onePage.ts',
  'src/core/analysis/report.ts',
  'src/core/diary/week.ts',
  'src/features/history/ImpactsPage.tsx',
  'src/features/history/Insights.tsx',
  'src/features/history/WeekReviewCard.tsx',
  'src/features/history/HistoryPage.tsx',
  'src/features/history/ComplaintSheet.tsx',
  'src/core/analysis/verlauf.ts',
  'src/features/doctor/OnePageSummary.tsx',
  'src/features/doctor/DoctorReport.tsx',
];
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\s*\}/g, '');

describe('D-009: Texte in den Auswertungs-Dateien', () => {
  for (const f of FILES) {
    it(f, () => {
      expect(violations(withoutComments(readFileSync(f, 'utf8')))).toEqual([]);
    });
  }
});
