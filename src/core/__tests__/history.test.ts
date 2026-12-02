import { describe, expect, it } from 'vitest';
import { cleanHistory, defaultHistoryStatus, endBeforeStart, fuzzyDate, fuzzyParts, fuzzyText, historyByRegion, historyStatusLabel, historyTypeLabel, historyTimeline, impossibleDay, ongoingButEnded, periodText, sourceText } from '../body/history';
import { fromCloud, toCloud } from '../model/cloudModel';
import { mergeData, baseOf } from '../model/syncMerge';
import { normalize } from '../model/storage';
import type { AppData, HistoryEvent } from '../model/types';

const ev = (p: Partial<HistoryEvent> & Pick<HistoryEvent, 'id' | 'start'>): HistoryEvent => ({
  type: 'injury',
  status: 'healed',
  source: 'patient',
  verified: false,
  title: 'Testereignis',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...p,
});
const empty = (): AppData => ({ version: 1, trackers: [], entries: [], reminders: {} });

describe('Vorgeschichte: ungefähre Daten', () => {
  it('bleibt so genau wie angegeben', () => {
    expect(fuzzyDate(2018, undefined, undefined, true)).toEqual({ date: '2018', precision: 'year', approx: true });
    expect(fuzzyDate(2018, 3)).toEqual({ date: '2018-03', precision: 'month' });
    expect(fuzzyDate(2018, 3, 12)).toEqual({ date: '2018-03-12', precision: 'day' });
    expect(fuzzyDate(2018, 2, 30)).toEqual({ date: '2018-02', precision: 'month' });
    expect(fuzzyDate(1800)).toBeNull();
  });
  it('schreibt ungefähre Daten als „ca.“', () => {
    expect(fuzzyText({ date: '2018', precision: 'year', approx: true })).toBe('ca. 2018');
    expect(fuzzyText({ date: '2018-03', precision: 'month' })).toBe('März 2018');
    expect(fuzzyText({ date: '2018-03-12', precision: 'day' })).toBe('12.03.2018');
    expect(fuzzyParts({ date: '2018-03', precision: 'month' })).toEqual({ year: 2018, month: 3, day: undefined });
  });
  it('Zeitraum: Ende, seit, einzeln', () => {
    expect(periodText({ start: { date: '2018', precision: 'year' }, end: { date: '2019', precision: 'year' }, status: 'healed' })).toBe('2018 – 2019');
    expect(periodText({ start: { date: '2020-03', precision: 'month' }, status: 'chronic' })).toBe('seit März 2020');
    expect(periodText({ start: { date: '2018', precision: 'year', approx: true }, status: 'healed' })).toBe('ca. 2018');
  });
  it('Durchsicht: gleiches Ende wie Beginn steht nur einmal da', () => {
    expect(periodText({ start: { date: '2021', precision: 'year' }, end: { date: '2021', precision: 'year' }, status: 'active' })).toBe('2021');
    expect(periodText({ start: { date: '2021-03', precision: 'month' }, end: { date: '2021-03', precision: 'month' }, status: 'healed' })).toBe('März 2021');
    // unterschiedlich genau oder „ca.“ nur auf einer Seite: beide Angaben bleiben sichtbar
    expect(periodText({ start: { date: '2021', precision: 'year' }, end: { date: '2021-03', precision: 'month' }, status: 'healed' })).toBe('2021 – März 2021');
    expect(periodText({ start: { date: '2021', precision: 'year', approx: true }, end: { date: '2021', precision: 'year' }, status: 'healed' })).toBe('ca. 2021 – 2021');
  });
  it('Durchsicht: einen Tag, den es im Monat nicht gibt, erkennen', () => {
    expect(impossibleDay(2019, 2, '31')).toBe(true);
    expect(impossibleDay(2019, 2, '29')).toBe(true);
    expect(impossibleDay(2020, 2, '29')).toBe(false);
    expect(impossibleDay(2019, 4, '31')).toBe(true);
    expect(impossibleDay(2019, 4, '30')).toBe(false);
    expect(impossibleDay(2019, 4, '0')).toBe(true);
    expect(impossibleDay(2019, 4, 'x')).toBe(true);
    // leerer Tag oder kein Monat: ungenaueres Datum, kein Fehler
    expect(impossibleDay(2019, 2, '')).toBe(false);
    expect(impossibleDay(2019, undefined, '31')).toBe(false);
    // Jahr noch nicht fertig getippt: 29. Februar gilt als möglich
    expect(impossibleDay(20, 2, '29')).toBe(false);
    expect(impossibleDay(20, 2, '30')).toBe(true);
  });
  it('Durchsicht: Vorschlag „Stand heute“ je Art', () => {
    expect(defaultHistoryStatus('injury')).toBe('healed');
    expect(defaultHistoryStatus('surgery')).toBe('healed');
    expect(defaultHistoryStatus('illness')).toBe('healed');
    expect(defaultHistoryStatus('exam')).toBe('unknown');
    expect(defaultHistoryStatus('treatment')).toBe('unknown');
  });
  it('Durchsicht: „aktiv“/„chronisch“ mit vergangenem Ende passt nicht zusammen', () => {
    const today = '2026-12-02';
    expect(ongoingButEnded({ status: 'active', end: { date: '2021', precision: 'year' } }, today)).toBe(true);
    expect(ongoingButEnded({ status: 'chronic', end: { date: '2026-11', precision: 'month' } }, today)).toBe(true);
    expect(ongoingButEnded({ status: 'active', end: { date: '2026-12-01', precision: 'day' } }, today)).toBe(true);
    // Ende heute, in diesem Monat/Jahr oder später (z. B. geplante Behandlung): in Ordnung
    expect(ongoingButEnded({ status: 'active', end: { date: '2026-12-02', precision: 'day' } }, today)).toBe(false);
    expect(ongoingButEnded({ status: 'active', end: { date: '2026', precision: 'year' } }, today)).toBe(false);
    expect(ongoingButEnded({ status: 'active', end: { date: '2027-03', precision: 'month' } }, today)).toBe(false);
    // ohne Ende oder abgeheilt/unbekannt: kein Hinweis
    expect(ongoingButEnded({ status: 'active' }, today)).toBe(false);
    expect(ongoingButEnded({ status: 'healed', end: { date: '2021', precision: 'year' } }, today)).toBe(false);
    expect(ongoingButEnded({ status: 'unknown', end: { date: '2021', precision: 'year' } }, today)).toBe(false);
  });
  it('Ende vor Beginn nur, wenn es sicher davor liegt', () => {
    expect(endBeforeStart({ date: '2018-05', precision: 'month' }, { date: '2018', precision: 'year' })).toBe(false);
    expect(endBeforeStart({ date: '2018-05', precision: 'month' }, { date: '2017', precision: 'year' })).toBe(true);
  });
});

describe('Vorgeschichte: Zeitachse und Körper', () => {
  const list = [
    ev({ id: 'a', title: 'Schlüsselbein gebrochen', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true } }),
    ev({ id: 'b', title: 'Mandeln entfernt', type: 'surgery', start: { date: '2009-06', precision: 'month' }, source: 'doctor', verified: true }),
    ev({ id: 'c', title: 'Knie verdreht', regions: ['knie-l'], start: { date: '2018-08-02', precision: 'day' } }),
  ];
  it('ordnet nach Jahr, neueste zuerst – auch ohne Körperstelle', () => {
    const t = historyTimeline(list);
    expect(t.map((y) => y.year)).toEqual([2018, 2009]);
    expect(t[0].events.map((e) => e.id)).toEqual(['c', 'a']);
    expect(t[1].events[0].id).toBe('b');
  });
  it('am Körper nur Ereignisse mit Stelle', () => {
    const by = historyByRegion(list);
    expect(Object.keys(by).sort()).toEqual(['knie-l', 'schulter-r']);
    expect(Object.values(by).flat().some((e) => e.id === 'b')).toBe(false);
  });
  it('Quelle ist immer erkennbar', () => {
    expect(sourceText(list[0])).toBe('eigene Angabe · nicht bestätigt');
    expect(sourceText(list[1])).toBe('Ärztin/Arzt · ärztlich bestätigt');
  });
  it('verwirft Unvollständiges beim Einlesen', () => {
    expect(cleanHistory([list[0], { id: 'x', title: 'kaputt' }, null, { ...list[1], start: { date: '2009-6', precision: 'month' } }]).map((e) => e.id)).toEqual(['a']);
    expect(cleanHistory('quatsch')).toEqual([]);
  });
});

describe('Vorgeschichte: Speichern und Sync (Migration)', () => {
  it('alte Daten ohne Vorgeschichte bleiben lesbar', () => {
    const d = fromCloud({ v: 1, trackers: [], reminders: {}, profile: null, health: {} }, []);
    expect(d.history).toEqual([]);
    const imported = normalize({ version: 1, trackers: [], entries: [], reminders: {} });
    expect(imported.history).toEqual([]);
  });
  it('wird im Meta-Dokument gespeichert und wieder gelesen', () => {
    const d = { ...empty(), history: [ev({ id: 'a', start: { date: '2018', precision: 'year', approx: true } })] };
    const back = fromCloud(toCloud(d).meta, []);
    expect(back.history).toEqual(d.history);
  });
  it('zwei Geräte legen je ein Ereignis an → beide bleiben', () => {
    const base = { ...empty(), history: [] };
    const local = { ...base, history: [ev({ id: 'a', start: { date: '2018', precision: 'year' } })] };
    const remote = { ...base, history: [ev({ id: 'b', start: { date: '2009', precision: 'year' } })] };
    const r = mergeData(local, remote, baseOf(base));
    expect((r.merged.history ?? []).map((e) => e.id).sort()).toEqual(['a', 'b']);
    expect(r.conflicts).toEqual([]);
  });
});

describe('Vorgeschichte vorwärtskompatibel (V-32)', () => {
  it('unbekannte Art, Stand und Quelle bleiben erhalten, Beschriftung fällt auf den Rohwert zurück', () => {
    const neu = { ...ev({ id: 'z', start: { date: '2020', precision: 'year' } }), type: 'vaccination', status: 'planned', source: 'app' } as unknown as HistoryEvent;
    expect(cleanHistory([neu])).toEqual([neu]);
    expect(historyTypeLabel(neu.type)).toBe('vaccination');
    expect(historyStatusLabel(neu.status)).toBe('planned');
    expect(sourceText(neu)).toBe('app · nicht bestätigt');
  });
  it('überlebt den Weg über den Online-Speicher', () => {
    const neu = { ...ev({ id: 'z', start: { date: '2020', precision: 'year' } }), type: 'zukunft' } as unknown as HistoryEvent;
    const d = { ...empty(), history: [neu] };
    expect(fromCloud(toCloud(d).meta, []).history).toEqual([neu]);
  });
  it('Form wird weiter geprüft: leere Art, fehlende Bestätigung oder kaputtes Datum fallen weg', () => {
    const base = ev({ id: 'y', start: { date: '2020', precision: 'year' } });
    expect(cleanHistory([{ ...base, type: '' }, { ...base, verified: undefined }, { ...base, start: { date: '18', precision: 'year' } }, { ...base, status: 3 }])).toEqual([]);
  });
});

