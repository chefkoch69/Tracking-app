import { describe, expect, it } from 'vitest';
import { onePage, onePageText, reportDate, strengthText, talkPoints } from '../analysis/onePage';
import { reportText } from '../analysis/report';
import { complaintDetail } from '../analysis/verlauf';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { AppData, Entry } from '../model/types';

// Nur synthetische Testdaten.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
const at = (d: number) => new Date(2026, 10, d, 12).toISOString();
let n = 0;
const e = (d: number, values: Entry['values'], body?: Entry['body']): Entry => ({ id: `x${n++}`, trackerId: t.id, timestamp: at(d), values, body });

describe('C1: Arztbericht auf einer Seite', () => {
  const data = {
    version: 1,
    trackers: [t],
    entries: [
      e(10, { [id('Kopfschmerz')]: 2, [id('Medikamente')]: 'Ibuprofen 400 mg, Pfefferminztee' }),
      e(11, { [id('Kopfschmerz')]: 1, [id('Bauchschmerz')]: 3 }, [{ region: 'knie-r', feature: 'schmerz', level: 2 }]),
      e(12, { [id('Kopfschmerz')]: 0, [id('Medikamente')]: 'ibuprofen 400 mg' }, [{ region: 'knie-r', feature: 'schmerz', level: 1 }]),
      e(1, { [id('Kopfschmerz')]: 3 }),
    ],
    days: { '2026-11-12': { moodScore: 7 } },
    labs: [
      { id: 'l1', date: '2026-11-11', name: 'Ferritin', value: 12, low: 30, high: 400, unit: 'µg/l' },
      { id: 'l2', date: '2026-11-11', name: 'CRP', value: 2, low: 0, high: 5, unit: 'mg/l' },
    ],
  } as unknown as AppData;
  const p = onePage(data, [t], '2026-11-10', '2026-11-16');

  it('zählt Zeitraum und Tage mit Einträgen', () => {
    expect(p.days).toBe(7);
    expect(p.tracked).toBe(3);
    expect(p.curves.days).toHaveLength(7);
  });

  it('häufigste Beschwerden zuerst, typische Stärke nur an Tagen mit Beschwerde', () => {
    expect(p.complaints.map((c) => [c.label, c.daysWith, c.daysTracked, c.typical, c.max])).toEqual([
      ['Kopfschmerz', 2, 3, 1.5, 2],
      ['Bauchschmerz', 1, 3, 3, 3],
    ]);
  });

  it('gleicher Nenner für jede Beschwerde: Tag mit Eintrag ohne Angabe = keine Beschwerde', () => {
    // Quick-Check speichert nur angetippte Beschwerden: Bauchschmerz nur an 2 von 5 Tagen gespeichert
    const quick = {
      version: 1,
      trackers: [t],
      entries: [
        e(10, { [id('Kopfschmerz')]: 1 }),
        e(11, { [id('Kopfschmerz')]: 0, [id('Bauchschmerz')]: 3 }),
        e(12, { [id('Kopfschmerz')]: 2 }),
        e(13, { [id('Bauchschmerz')]: 2 }),
        e(25, { [id('Bauchschmerz')]: 3 }),
      ],
      // nur Befinden eingetragen: zählt als Tag mit Eintrag
      days: { '2026-11-14': { mood: 4 }, '2026-11-15': { note: 'nur Notiz' } },
    } as unknown as AppData;
    const q = onePage(quick, [t], '2026-11-10', '2026-11-16');
    expect(q.tracked).toBe(5);
    expect(q.complaints.map((c) => [c.label, c.daysWith, c.daysTracked, c.typical, c.max])).toEqual([
      ['Bauchschmerz', 2, 5, 2.5, 3],
      ['Kopfschmerz', 2, 5, 1.5, 2],
    ]);
  });

  it('Körperstellen mit Tagen und Höchstwert', () => {
    const knee = p.spots.find((s) => s.region === 'knie-r')!;
    expect(knee).toMatchObject({ feature: 'schmerz', days: 2, max: 2 });
  });

  it('Medikamente je Name zusammengefasst', () => {
    expect(p.meds).toEqual([
      { name: 'Ibuprofen 400 mg', days: 2 },
      { name: 'Pfefferminztee', days: 1 },
    ]);
  });

  it('nur auffällige Laborwerte (Referenz des Labors)', () => {
    expect(p.labs.map((l) => l.name)).toEqual(['Ferritin']);
    const later = onePage(data, [t], '2026-11-20', '2026-11-26');
    expect(later.labs.map((l) => l.name)).toEqual(['Ferritin']);
  });
});

describe('A2: Arzt – seit wann, Angaben je Stelle, Vorgeschichte', () => {
  const data = {
    version: 1,
    trackers: [t],
    entries: [
      e(3, { [id('Kopfschmerz')]: 1 }),
      e(10, { [id('Kopfschmerz')]: 2 }, [{ region: 'nacken', feature: 'schmerz', score: 6, onset: { date: '2026-11-08', mode: 'sudden' }, worse: ['Bewegung'], radiates: ['schulter-r'] }]),
      e(12, { [id('Kopfschmerz')]: 3 }, [{ region: 'nacken', feature: 'schmerz', score: 4, quality: ['ziehend'], note: 'privat' }]),
    ],
    history: [
      { id: 'h1', type: 'injury', title: 'Testverletzung', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' },
      { id: 'h2', type: 'surgery', title: 'Mandeln entfernt', start: { date: '2009-06', precision: 'month' }, status: 'healed', source: 'doctor', verified: true, createdAt: '', updatedAt: '' },
    ],
  } as unknown as AppData;
  const p = onePage(data, [t], '2026-11-10', '2026-11-16');

  it('Beschwerde: erster Tag auch vor dem Zeitraum, letzter Tag im Zeitraum', () => {
    expect(p.complaints[0]).toMatchObject({ label: 'Kopfschmerz', first: '2026-11-03', last: '2026-11-12' });
  });
  it('Stelle: „seit“ aus dem angegebenen Beginn, Angaben der letzten Beobachtung ohne Notiz', () => {
    const neck = p.spots.find((s) => s.region === 'nacken')!;
    expect(neck.since).toBe('seit 8.11. (8 Tage), plötzlich');
    expect(neck.details).toEqual(['ziehend']);
    expect(neck.derived).toBe(false);
    // „Kopfschmerz“ aus dem Tagebuch erscheint als abgeleitete Stelle – nach den eigenen Angaben
    expect(p.spots.find((s) => s.region === 'kopf')?.derived).toBe(true);
    expect(p.spots.map((s) => s.region)).toEqual(['nacken', 'kopf']);
  });
  it('abgeleitete Stellen verdrängen keine eigenen Angaben', () => {
    const many = {
      ...data,
      entries: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((d) => e(d, { [id('Kopfschmerz')]: 2 }, d > 6 ? [{ region: ['knie-r', 'knie-l', 'nacken', 'hand-r', 'hand-l', 'fuss-r'][d - 7], feature: 'schmerz', level: 1 }] : undefined)),
    } as unknown as AppData;
    const q = onePage(many, [t], '2026-11-01', '2026-11-16');
    expect(q.spots.filter((s) => !s.derived)).toHaveLength(5);
  });
  it('Vorgeschichte neueste zuerst', () => {
    expect(p.history.map((h) => h.id)).toEqual(['h1', 'h2']);
  });
});

describe('Arzt: Textfassung wie die Vorschau', () => {
  const data = {
    version: 1,
    trackers: [t],
    entries: [
      e(10, { [id('Kopfschmerz')]: 2, [id('Medikamente')]: 'Ibuprofen 400 mg' }, [{ region: 'knie-r', feature: 'schmerz', level: 2 }]),
      e(11, { [id('Kopfschmerz')]: 1, [id('Bauchschmerz')]: 3 }),
      e(12, { [id('Kopfschmerz')]: 0 }),
    ],
    health: { '2026-11-11': { date: '2026-11-11', steps: 4321 } },
    labs: [
      { id: 'l1', date: '2026-11-11', name: 'Ferritin', value: 12, low: 30, high: 400, unit: 'µg/l' },
      { id: 'l2', date: '2026-11-11', name: 'CRP', value: 2, high: 5, unit: 'mg/l' },
    ],
    history: [{ id: 'h1', type: 'surgery', title: 'Mandeln entfernt', start: { date: '2009-06', precision: 'month' }, status: 'healed', source: 'doctor', verified: true, createdAt: '', updatedAt: '' }],
    profile: { name: 'Test Person', questions: 'Frage A?\nFrage B?\nFrage C?', questionsDone: ['Frage B?'] },
  } as unknown as AppData;

  it('nur offene Fragen, dieselben Abschnitte wie die Vorschau, ohne Tagesliste', () => {
    const txt = onePageText(data, [t], '2026-11-10', '2026-11-16', { history: true });
    expect(txt).toContain('MEINE FRAGEN\n1. Frage A?\n2. Frage C?');
    expect(txt).not.toContain('Frage B?');
    expect(txt).toContain('7 Tage, davon an 3 etwas eingetragen.');
    // Ø 1,5 und stärkste 2 sind beide „mittel“: kein „meist mittel, bis mittel“
    expect(txt).toContain('- Kopfschmerz: an 2 von 3 Tagen, meist mittel, zuerst 10.11.26');
    expect(txt).toContain('- Bauchschmerz: an 1 von 3 Tagen, meist stark, zuerst 11.11.26');
    expect(txt).toContain('KÖRPERSTELLEN\n- Knie rechts – Schmerz: 1 Tag, bis mittel');
    expect(txt).toContain('MEDIKAMENTE\n- Ibuprofen 400 mg: 1 Tag');
    // auffällige Werte wie im Bericht, mit „niedrig“/„hoch“ – unauffällige nicht
    expect(txt).toContain('AUFFÄLLIGE LABORWERTE\n- 11.11.26: Ferritin 12 µg/l – niedrig (Referenz des Labors 30–400)');
    expect(txt).not.toContain('CRP');
    expect(txt).toContain('VORGESCHICHTE\n- Juni 2009: Mandeln entfernt');
    expect(txt).toContain('keine Diagnose');
    // D-028: kein Name und kein Geburtsdatum im Blatt für den Arzt (die Angaben bleiben gespeichert)
    expect(txt).not.toContain('Test Person');
    expect(txt).not.toContain('Name:');
    expect(data.profile?.name).toBe('Test Person');
    // ohne Anhang keine Tagesliste und keine Gesundheitsdaten
    expect(txt).not.toMatch(/Dienstag|Mittwoch|Gesundheit:|ANHANG/);
  });

  it('Vorgeschichte nur auf ausdrücklichen Wunsch (D-028: in der App ausgeblendet), Anhang mit Tagesliste und Gesundheitsdaten nur auf Wunsch', () => {
    expect(onePageText(data, [t], '2026-11-10', '2026-11-16', { history: false })).not.toContain('VORGESCHICHTE');
    expect(onePageText(data, [t], '2026-11-10', '2026-11-16')).not.toContain('VORGESCHICHTE');
    expect(onePageText(data, [t], '2026-11-10', '2026-11-16', { appendix: true, health: true })).not.toContain('Mandeln');
    const full = onePageText(data, [t], '2026-11-10', '2026-11-16', { appendix: true, health: true });
    expect(full).toContain('ANHANG');
    expect(full).toContain('Mittwoch, 11.11.2026\n  Gesundheit: 4321 Schritte');
    expect(full).toContain('- 11.11.2026: Ferritin 12 µg/l (Norm 30–400) – niedrig');
    expect(onePageText(data, [t], '2026-11-10', '2026-11-16', { appendix: true, health: false })).not.toContain('Gesundheit:');
  });

  it('auch die einfache Textfassung lässt abgehakte Fragen weg', () => {
    const txt = reportText([t], data.entries, undefined, '2026-11-10', '2026-11-16', data.profile);
    expect(txt).toContain('MEINE FRAGEN\n1. Frage A?\n2. Frage C?');
  });

  it('Stärke ohne doppeltes „bis“, Datum überall gleich', () => {
    expect(strengthText(1, 1.2)).toBe('meist leicht');
    expect(strengthText(1, 3)).toBe('meist leicht, bis stark');
    expect(reportDate('2026-11-03')).toBe('3.11.26');
  });
});

describe('D-028: „Das sage ich“ auf der Seite Arzttermin', () => {
  const c = (label: string, daysWith: number, trend: 'better' | 'worse' | 'same' | null = null) => ({ label, daysWith, daysTracked: 30, typical: 2, max: 3, trend });
  const s = (region: string, days: number, derived = false) => ({ region, feature: 'schmerz', days, since: 'seit 10.11.', details: ['stechend', 'schlimmer: Treppe', 'dritte Angabe'], derived });

  it('zwei Beschwerden, eine Stelle, das häufigste Medikament – höchstens 4 Zeilen', () => {
    const lines = talkPoints({
      complaints: [c('Bauchschmerz', 11, 'worse'), c('Kopfschmerz', 8), c('Übelkeit', 3, 'better')],
      spots: [s('kopf', 9, true), s('knie-r', 6)],
      meds: [{ name: 'Ibuprofen 400', days: 6 }, { name: 'Tee', days: 2 }],
    });
    expect(lines).toEqual([
      { label: 'Bauchschmerz', text: 'an 11 von 30 Tagen, meist mittel, bis stark – mehr als davor' },
      { label: 'Kopfschmerz', text: 'an 8 von 30 Tagen, meist mittel, bis stark' },
      { label: 'Knie rechts · Schmerz', text: 'an 6 Tagen · seit 10.11. · stechend · schlimmer: Treppe' },
      { label: 'Ibuprofen 400', text: 'an 6 Tagen genommen' },
    ]);
  });

  it('ohne Medikament und ohne Stelle: bis zu 4 Beschwerden; nichts eingetragen: leer', () => {
    const lines = talkPoints({ complaints: [c('A', 5), c('B', 4), c('C', 3, 'better'), c('D', 2), c('E', 1)], spots: [], meds: [] });
    expect(lines.map((l) => l.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(lines[2].text).toContain('weniger als davor');
    expect(talkPoints({ complaints: [], spots: [], meds: [] })).toEqual([]);
    expect(talkPoints({ complaints: [], spots: [], meds: [{ name: 'Tee', days: 1 }] })).toEqual([{ label: 'Tee', text: 'an 1 Tag genommen' }]);
  });

  it('zählt nur, nennt keine Ursache (D-009)', () => {
    const txt = talkPoints({ complaints: [c('Bauchschmerz', 11, 'worse')], spots: [s('knie-r', 6)], meds: [{ name: 'Ibuprofen 400', days: 6 }] })
      .map((l) => `${l.label} ${l.text}`)
      .join(' ');
    expect(txt).not.toMatch(/wegen|weil|verursach|durch|liegt an|Diagnose/i);
  });
});

describe('Durchsicht D-028: „zuerst am“ in „Das sage ich“ wie im Verlauf', () => {
  // Knie-Schmerz jeden zweiten Tag seit 14.10., heute 02.12. – nur synthetische Daten
  const day = (m: number, d: number) => new Date(2026, m, d, 12).toISOString();
  const entries: Entry[] = [];
  for (let x = new Date(2026, 9, 14, 12); x <= new Date(2026, 11, 2, 12); x.setDate(x.getDate() + 2)) {
    entries.push({ id: `kn${entries.length}`, trackerId: t.id, timestamp: x.toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
  }
  const data = { version: 1, trackers: [t], entries } as unknown as AppData;

  it('erster Tag überhaupt, nicht der erste Tag im 30-Tage-Zeitraum', () => {
    const p = onePage(data, [t], '2026-11-03', '2026-12-02');
    const knee = p.spots.find((s) => s.region === 'knie-r')!;
    expect(knee.since).toBe('zuerst am 14.10.');
    expect(talkPoints(p)[0].text).toContain('zuerst am 14.10.');
    // derselbe Tag wie in den Einzelheiten im Verlauf
    expect(complaintDetail(data, 'b:knie-r|schmerz', '2026-12-02', 28)?.firstDay).toBe('2026-10-14');
    // und wie im 90-Tage-Blatt
    expect(onePage(data, [t], '2026-09-04', '2026-12-02').spots.find((s) => s.region === 'knie-r')!.since).toBe('zuerst am 14.10.');
  });

  it('nichts nach dem Ende des Zeitraums; anderes Jahr mit Jahreszahl; ohne Stärke zählt nicht', () => {
    const more = {
      ...data,
      entries: [
        ...entries,
        { id: 'alt', trackerId: t.id, timestamp: day(11, 20 - 365), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 1 }] },
        { id: 'null', trackerId: t.id, timestamp: day(11, 10 - 365), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 0 }] },
      ],
    } as unknown as AppData;
    // „alt“ ist der 20.12.2025 – anderes Jahr als das Zeitraum-Ende; „null“ (10.12.2025, Stärke 0) zählt nicht
    expect(onePage(more, [t], '2026-11-03', '2026-12-02').spots.find((s) => s.region === 'knie-r')!.since).toBe('zuerst am 20.12.2025');
    // Zeitraum endet am 10.11.: spätere Tage zählen nicht, frühere schon
    expect(onePage(data, [t], '2026-10-20', '2026-11-10').spots.find((s) => s.region === 'knie-r')!.since).toBe('zuerst am 14.10.');
  });
});
