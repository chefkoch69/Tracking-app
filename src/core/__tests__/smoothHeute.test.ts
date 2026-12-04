import { describe, expect, it } from 'vitest';
import { normLabel } from '../fields/labels';
import { TEMPLATES } from '../fields/templates';
import { setupState, templateUpgrades } from '../fields/trackerEdit';
import type { Entry, Tracker } from '../model/types';
import { dayWord, valueWord, whenText } from '../diary/whenText';

const tpl = () => TEMPLATES.find((t) => t.key === 'now')!.build();

describe('Smooth Heute: Vorlagen-Abgleich schnell und unverändert (HEUTE-5)', () => {
  it('normLabel bleibt gleich, auch aus dem Zwischenspeicher', () => {
    expect(normLabel(' Übelkeit ')).toBe('übelkeit');
    expect(normLabel(' Übelkeit ')).toBe('übelkeit');
    expect(normLabel('KÄLTE')).toBe('kälte');
  });

  it('eine vollständige Vorlage hat nichts zu ergänzen; ein fehlendes Feld und eine fehlende Option werden erkannt', () => {
    const full: Tracker = { id: 't', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const up = templateUpgrades(full, tpl());
    expect(up.fields).toEqual([]);
    expect(up.options).toEqual([]);
    const sel = full.fields.find((f) => f.type === 'multiselect' && (f.config.options?.length ?? 0) > 1)!;
    const missing = full.fields.find((f) => f.type === 'scale')!;
    const less: Tracker = {
      ...full,
      fields: full.fields.filter((f) => f.id !== missing.id).map((f) => (f.id === sel.id ? { ...f, config: { ...f.config, options: f.config.options!.slice(1).map((o) => o.toUpperCase()) } } : f)),
    };
    const up2 = templateUpgrades(less, tpl());
    expect(up2.fields.map((f) => f.label)).toEqual([missing.label]);
    expect(up2.options).toEqual([{ fieldId: sel.id, label: sel.label, add: [sel.config.options![0]] }]);
  });

  it('setupState zählt Einträge je Tracker richtig (leer, zusammenführbar)', () => {
    const quick: Tracker = { id: 'q', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const other: Tracker = { id: 'o', name: 'Kopf', icon: '🧠', color: '#000', fields: [quick.fields.find((f) => f.label === 'Kopfschmerz')!] } as unknown as Tracker;
    const empty: Tracker = { id: 'e', name: 'Leer', icon: '·', color: '#000', fields: [] } as unknown as Tracker;
    const entries: Entry[] = [{ id: '1', trackerId: 'o', timestamp: '2026-12-01T10:00:00Z', values: {} }];
    const s = setupState([quick, other, empty], entries, tpl());
    expect(s.mergeable.map((t) => t.id)).toEqual(['o']);
    expect(s.empty.map((t) => t.id)).toEqual(['e']);
  });

  it('der Abgleich mit der ganzen Vorlage bleibt schnell (O(n) statt O(n²))', () => {
    const quick: Tracker = { id: 'q', name: 'Mein Befinden', icon: '💙', color: '#000', quick: true, ...tpl() } as Tracker;
    const template = tpl();
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) setupState([quick], [], template);
    expect((performance.now() - t0) / 50).toBeLessThan(25);
  });
});

describe('Smooth Heute: „zuletzt …“ mit Wort und Tag (HEUTE-9)', () => {
  const t = { ...tpl(), id: 't' } as unknown as Tracker;
  const f = (l: string) => t.fields.find((x) => x.label === l)!;

  it('gleicher Tagebuch-Tag: nur die Uhrzeit; Vortag: „gestern“; früher: Wochentag und Datum', () => {
    expect(whenText(new Date(2026, 11, 2, 12, 30), '2026-12-02')).toBe('12:30');
    expect(whenText(new Date(2026, 11, 1, 12, 30), '2026-12-02')).toBe('gestern 12:30');
    // 1 Uhr nachts zählt noch zum Vortag (Tag beginnt um 4 Uhr)
    expect(dayWord(new Date(2026, 11, 2, 1, 0), '2026-12-02')).toBe('gestern');
    expect(dayWord(new Date(2026, 10, 30, 9, 0), '2026-12-02')).toMatch(/^Mo\., 30\.11\.?$/);
  });

  it('Werte als Wort wie auf den Tasten, keine rohen Zahlen', () => {
    expect(valueWord(f('Bauchschmerz'), 0)).toBe('keine');
    expect(valueWord(f('Müdigkeit'), 0.5)).toBe('sehr leicht');
    expect(valueWord(f('Kopfschmerz'), 2)).toBe('mittel');
    expect(valueWord(f('Schlafqualität'), 1)).not.toMatch(/\d/);
  });
});

describe('Smooth Heute: Tagesverlauf zeigt Toilette mit eigenem Symbol (HEUTE-11)', () => {
  it('Toilette ist ein eigenes Ereignis, nicht „sonstiges“', async () => {
    const { dayRhythm } = await import('../diary/feedback');
    const t = { ...tpl(), id: 't' } as unknown as Tracker;
    const ev = t.fields.find((f) => f.label === 'Was ist passiert?')!.id;
    const bauch = t.fields.find((f) => f.label === 'Bauchschmerz')!.id;
    const entries: Entry[] = [
      { id: 'a', trackerId: 't', timestamp: new Date(2026, 11, 2, 9, 0).toISOString(), values: { [bauch]: 1 } },
      { id: 'b', trackerId: 't', timestamp: new Date(2026, 11, 2, 10, 0).toISOString(), values: { [ev]: ['Toilette'] } },
      { id: 'c', trackerId: 't', timestamp: new Date(2026, 11, 2, 11, 0).toISOString(), values: { [bauch]: 2 } },
    ];
    const r = dayRhythm(t, entries, new Date(2026, 11, 2));
    expect(r.events.map((e) => e.kind)).toContain('toilet');
  });
});

describe('Smooth Heute: Beschwerden nach Art getrennt (HEUTE-14)', () => {
  it('Schmerzen, Kälte und Allgemeines getrennt; Kälte aus Tagebuch und Körperkarte in einer Zeile', async () => {
    const { groupComplaints, complaintKind } = await import('../diary/complaintGroups');
    const lines = [
      { fieldId: 'f-bauch', label: 'Bauchschmerz', level: 2 },
      { fieldId: 'f-kalt', label: 'Kälteempfinden', level: 2 },
      { fieldId: 'body:hand-r:kaelte', label: 'Hand rechts · Kälte', level: 1 },
      { fieldId: 'f-muede', label: 'Müdigkeit', level: 1 },
      { fieldId: 'body:knie-r:schmerz', label: 'Knie rechts · Schmerz', level: 1 },
      { fieldId: 'body:nacken:verspannung', label: 'Nacken · Verspannt / steif', level: 0.5 },
    ];
    expect(complaintKind(lines[2])).toBe('cold');
    const g = groupComplaints(lines, { coldPlaces: ['Hände', 'Füße'] });
    expect(g.map((x) => x.title)).toEqual(['Schmerzen', 'Kälte', 'Allgemein', 'Am Körper']);
    expect(g[0].items.map((x) => x.label)).toEqual(['Bauchschmerz', 'Knie rechts · Schmerz']);
    expect(g[1].items).toEqual([{ fieldId: 'kind:cold', label: 'Kälte · Hände, Füße, Hand rechts', level: 2 }]);
    expect(g[2].items.map((x) => x.label)).toEqual(['Müdigkeit']);
  });

  it('nur eine Kälte-Zeile behält ihr Feld; ohne Kälte keine Kälte-Gruppe', async () => {
    const { groupComplaints } = await import('../diary/complaintGroups');
    const one = groupComplaints([{ fieldId: 'f-kalt', label: 'Kälteempfinden', level: 1 }], { coldPlaces: ['Füße'] });
    expect(one).toEqual([{ kind: 'cold', title: 'Kälte', items: [{ fieldId: 'f-kalt', label: 'Kälte · Füße', level: 1 }] }]);
    expect(groupComplaints([{ fieldId: 'f', label: 'Übelkeit', level: 1 }]).map((x) => x.kind)).toEqual(['general']);
  });
});
