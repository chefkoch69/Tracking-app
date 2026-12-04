import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { applyUpgrades, hasUpgrades, templateUpgrades } from '../fields/trackerEdit';
import { conditionMet } from '../fields/fieldTypes';
import { DAY_LABELS, FIRST_LABEL, FIRST_OPTIONS, UP_LABEL, addMinutes, asksUpTime, lieByDay, lieMinutes, lieText, minutesText } from '../diary/getUp';
import { momentByKey } from '../diary/moments';
import { EVENING_EXTRAS, CHECKIN_EXTRAS, extraFields, extraFilled, mergeExtras, openExtras } from '../diary/extras';
import { entryStory } from '../diary/story';
import { factorsOf } from '../analysis/impacts';
import { dailyCurves } from '../analysis/curves';
import type { AppData, Entry, FieldValue, HealthDay } from '../model/types';

/** D-026 – Aufstehen und „Dein Tag“ (Rückmeldung 04.12.). Nur synthetische Werte. */
const tpl = () => TEMPLATES.find((x) => x.key === 'now')!;
const t = trackerFromTemplate(tpl());
const f = (l: string) => t.fields.find((x) => x.label === l)!;
let n = 0;
const entry = (ts: string, vals: Record<string, FieldValue>): Entry => ({
  id: `m${n++}`,
  trackerId: t.id,
  timestamp: new Date(ts).toISOString(),
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [f(l).id, v])),
});
const wake = (date: string, w: string): HealthDay => ({ date, wake: w, source: 'manual' });

describe('Liegedauer: Aufwachzeit bis „Aufgestanden um“', () => {
  it('rechnet Minuten aus zwei Uhrzeiten', () => {
    expect(lieMinutes('06:00', '06:30')).toBe(30);
    expect(lieMinutes('06:40', '07:25')).toBe(45);
    expect(lieMinutes('07:00', '07:00')).toBe(0);
  });
  it('über Mitternacht (der Tagebuch-Tag beginnt um 4 Uhr)', () => {
    expect(lieMinutes('23:50', '00:20')).toBe(30);
    expect(lieMinutes('03:30', '04:10')).toBe(40);
  });
  it('fehlende oder ungültige Angaben → keine Dauer', () => {
    expect(lieMinutes(undefined, '07:00')).toBeNull();
    expect(lieMinutes('06:00', undefined)).toBeNull();
    expect(lieMinutes('06:00', '')).toBeNull();
    expect(lieMinutes('6 Uhr', '07:00')).toBeNull();
  });
  it('Aufstehen vor dem Aufwachen wird ignoriert (kein „23 Std 30 Min“)', () => {
    expect(lieMinutes('07:00', '06:30')).toBeNull();
    expect(lieMinutes('06:00', '05:59')).toBeNull();
  });
  it('Schnellwahl +10/+20/+30 Min/+1 Std, auch über Mitternacht', () => {
    expect(addMinutes('06:00', 30)).toBe('06:30');
    expect(addMinutes('06:50', 60)).toBe('07:50');
    expect(addMinutes('23:50', 20)).toBe('00:10');
    expect(addMinutes('kaputt', 10)).toBeNull();
  });
  it('Dauer in Worten', () => {
    expect(lieText(30)).toBe('30 Min liegen geblieben');
    expect(lieText(75)).toBe('1 Std 15 Min liegen geblieben');
    expect(minutesText(60)).toBe('1 Std');
    expect(lieText(0)).toBe('gleich aufgestanden');
  });
  it('„Wann aufgestanden?“ nur, wenn nicht „ja, sofort“', () => {
    expect(asksUpTime('ja, sofort')).toBe(false);
    expect(asksUpTime('nach Schlummern')).toBe(true);
    expect(asksUpTime('blieb länger liegen')).toBe(true);
    expect(asksUpTime(null)).toBe(false);
    expect(asksUpTime(undefined)).toBe(false);
  });
});

describe('Vorlage und Morgen', () => {
  it('neue Felder sind optional, ohne Bedingung und in einem Abschnitt ohne Beschwerden', () => {
    for (const l of [UP_LABEL, FIRST_LABEL, ...DAY_LABELS]) {
      expect(f(l).required).toBe(false);
      expect(f(l).showIf).toBeUndefined();
    }
    expect(f(UP_LABEL).type).toBe('time');
    expect(f(FIRST_LABEL).config.options).toEqual(FIRST_OPTIONS);
    expect(f('Wasser (Gläser)').config).toMatchObject({ min: 0, max: 12, step: 1 });
    // Abschnitt „Tagesablauf“ hat keine Skala – Mehrfachauswahl zählt so in „Wirkungen“
    expect(t.fields.filter((x) => x.group === f(FIRST_LABEL).group).every((x) => x.type !== 'scale')).toBe(true);
  });
  it('„Gleich aufgestanden?“ steht direkt im Morgen (nicht mehr unter „Mehr Angaben“), vor dem Schlaf', () => {
    const m = momentByKey('morning')!;
    const labels = m.fields.map((x) => x.label);
    expect(labels.slice(0, 3)).toEqual(['Gleich aufgestanden?', UP_LABEL, FIRST_LABEL]);
    expect(m.fields.filter((x) => x.getUp).every((x) => !x.extra)).toBe(true);
  });
});

describe('Bestehendes Tagebuch bekommt die neuen Fragen (Vorlagen-Abgleich)', () => {
  it('fügt sie an ihrem Platz ein, Einträge und andere Bedingungen bleiben', () => {
    const built = tpl().build();
    const newLabels = [UP_LABEL, FIRST_LABEL, ...DAY_LABELS];
    const old = { ...t, fields: t.fields.filter((x) => !newLabels.includes(x.label)) };
    const up = templateUpgrades(old, built);
    expect(up.fields.map((x) => x.label)).toEqual([UP_LABEL, FIRST_LABEL, ...DAY_LABELS]);
    const next = applyUpgrades(old, up, built);
    const idx = (l: string) => next.fields.findIndex((x) => x.label === l);
    expect(idx(UP_LABEL)).toBe(idx('Gleich aufgestanden?') + 1);
    expect(idx(FIRST_LABEL)).toBe(idx(UP_LABEL) + 1);
    expect(idx('Art des Tages')).toBe(idx('Handy weggelegt um') + 1);
    // neue IDs, keine Bedingung, Optionen dabei
    const added = next.fields.filter((x) => newLabels.includes(x.label));
    expect(added.every((x) => !old.fields.some((o) => o.id === x.id))).toBe(true);
    expect(added.every((x) => !x.showIf)).toBe(true);
    expect(next.fields.find((x) => x.label === FIRST_LABEL)!.config.options).toEqual(FIRST_OPTIONS);
    // vorhandene Bedingungen zeigen weiter auf die richtigen Felder (z. B. Gefühle nach dem Befinden)
    const feel = next.fields.find((x) => x.label === 'Gefühle beim Aufstehen')!;
    expect(feel.showIf?.fieldId).toBe(f('Befinden beim Aufstehen').id);
    const side = next.fields.find((x) => x.label === 'Tinnitus im Kopf – Seite')!;
    expect(conditionMet(side, next.fields, { [f('Tinnitus – Ohr').id]: 'eher im Kopf' })).toBe(true);
    // danach nichts mehr zu ergänzen
    expect(hasUpgrades(templateUpgrades(next, built))).toBe(false);
  });
  it('eigene Optionen bei „Als Erstes gemacht“ bleiben beim Abgleich', () => {
    const built = tpl().build();
    const own = { ...t, fields: t.fields.map((x) => (x.label === FIRST_LABEL ? { ...x, config: { ...x.config, options: [...FIRST_OPTIONS, 'Katze gefüttert'] } } : x)) };
    const up = templateUpgrades(own, built);
    expect(hasUpgrades(up)).toBe(false);
    expect(applyUpgrades(own, up, built).fields.find((x) => x.label === FIRST_LABEL)!.config.options).toContain('Katze gefüttert');
  });
});

describe('„Mein Tag“ zeigt die Liegedauer', () => {
  const e = entry('2026-12-04T07:10', {
    'Was ist passiert?': ['aufgestanden'],
    'Gleich aufgestanden?': 'blieb länger liegen',
    'Aufgestanden um': '06:30',
    'Als Erstes gemacht': ['Toilette', 'Kaffee / Tee'],
  });
  it('mit Aufwachzeit: „30 Min liegen geblieben“ gleich nach der Aufstehzeit', () => {
    const s = entryStory(t, e, { wake: '06:00' });
    expect(s.title).toBe('Morgen');
    expect(s.facts).toEqual(['Aufgestanden: blieb länger liegen', 'Aufgestanden um: 06:30 Uhr', '30 Min liegen geblieben', 'Als Erstes: Toilette, Kaffee / Tee']);
  });
  it('ohne Aufwachzeit nur die Uhrzeit (alte Aufrufe ohne Tageswerte gehen weiter)', () => {
    expect(entryStory(t, e).facts).not.toContain('30 Min liegen geblieben');
    expect(entryStory(t, e, { wake: '07:00' }).facts.some((x) => x.includes('liegen geblieben'))).toBe(false);
  });
});

describe('Verlauf und Wirkungen', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const health: Record<string, HealthDay> = Object.fromEntries(days.map((d) => [d, wake(d, '06:00')]));
  const es = [
    entry('2026-12-01T07:00', { 'Aufgestanden um': '06:45', 'Als Erstes gemacht': ['aufs Handy geschaut'] }),
    entry('2026-12-02T07:00', { 'Aufgestanden um': '06:10', 'Als Erstes gemacht': ['Wasser getrunken'] }),
    entry('2026-12-03T07:00', { 'Aufgestanden um': '07:00', 'Als Erstes gemacht': ['aufs Handy geschaut'] }),
    // Abend nach Mitternacht gehört noch zum 03.12.
    entry('2026-12-04T00:30', { 'Art des Tages': 'Homeoffice', 'Draußen / Tageslicht': 'kaum', 'Wasser (Gläser)': 4 }),
    entry('2026-12-04T22:00', { 'Art des Tages': 'Homeoffice', 'Bewegung heute': 'Spaziergang' }),
  ];
  it('Liegedauer je Tag – nur mit Aufwachzeit', () => {
    const m = lieByDay([t], es, health);
    expect([...m.entries()]).toEqual([['2026-12-01', 45], ['2026-12-02', 10], ['2026-12-03', 60]]);
    expect(lieByDay([t], es, {}).size).toBe(0);
    expect(lieByDay([{ ...t, archived: true }], es, health).size).toBe(0);
  });
  it('Kurve „Liegen geblieben“', () => {
    const data = { trackers: [t], entries: es, health, days: {} } as unknown as AppData;
    expect(dailyCurves(data, '2026-12-04', 4).lie).toEqual([45, 10, 60, null]);
  });
  it('Faktoren: 30+ Min liegen geblieben, was als Erstes, Art des Tages, draußen, Bewegung', () => {
    const fs = factorsOf([t], es, health);
    const days = (label: string) => [...(fs.find((x) => x.label === label)?.days ?? [])].sort();
    expect(days('30+ Min liegen geblieben')).toEqual(['2026-12-01', '2026-12-03']);
    expect(days('aufs Handy geschaut')).toEqual(['2026-12-01', '2026-12-03']);
    expect(days('Art des Tages: Homeoffice')).toEqual(['2026-12-03', '2026-12-04']);
    expect(days('Draußen / Tageslicht: kaum')).toEqual(['2026-12-03']);
    expect(days('Bewegung heute: Spaziergang')).toEqual(['2026-12-04']);
  });
});

describe('„Dein Tag“ im Abend', () => {
  const evening = momentByKey('evening')!;
  it('ist ein eigener Block nur abends, zu bis er Angaben hat', () => {
    expect(EVENING_EXTRAS[0]).toBe('day');
    expect(CHECKIN_EXTRAS).not.toContain('day');
    expect(extraFields(t, 'day', evening).map((x) => x.label)).toEqual(DAY_LABELS);
    const vals = { [f('Bewegung heute').id]: 'Sport' } as Record<string, FieldValue>;
    expect(openExtras(t, {}, EVENING_EXTRAS, evening)).toEqual([]);
    expect(openExtras(t, vals, EVENING_EXTRAS, evening)).toEqual(['day']);
    expect(extraFilled(t, 'day', { [f('Wasser (Gläser)').id]: 0 }, evening)).toBe(true);
  });
  it('setzt kein Ereignis – „schlafen gegangen“ bleibt allein', () => {
    const ev = f('Was ist passiert?');
    const vals = { [ev.id]: ['schlafen gegangen'], [f('Art des Tages').id]: 'frei' } as Record<string, FieldValue>;
    expect(mergeExtras(t, vals, { moment: evening })).toEqual(vals);
  });
});
