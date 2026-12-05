import { describe, expect, it } from 'vitest';
import { answeredFields, conditionMet, FIELD_TYPES, fieldSpec, formatShort, formatValue, isAnswered, validateValues } from '../fields/fieldTypes';
import { TEMPLATES, makeField, trackerFromTemplate } from '../fields/templates';
import { entryStory } from '../diary/story';
import { dayValue, reportDetailLines } from '../analysis/report';
import { exportCsv, normalize } from '../model/storage';
import { emptyData } from '../model/storage';
import type { Entry, FieldValue } from '../model/types';

/**
 * K4 (D-039 (9)) – Kompatibilität alter Ja/Nein-Werte. Früher war ein unbeantworteter Schalter false („Nein“) und
 * false zählte nicht als ausgefüllt. Jetzt ist unbeantwortet leer (null) und ein angetipptes „nein“ (false) zählt.
 * Alte Daten (true, false, fehlend) werden unverändert gelesen: false bleibt im Formular „nein“, fehlend bleibt unbeantwortet.
 * Review: Das alte Formular „Alles“/Tracker speicherte jeden nicht angetippten Schalter als false – ein altes false heißt
 * deshalb meist „nicht beantwortet“. Zusammenfassungen (Tagessatz, Arztblatt, Verlauf, Tabelle) zeigen false deshalb wie
 * bisher nicht; ein neues „nein“ ist davon nicht zu unterscheiden und steht dort ebenfalls nicht. Nur synthetische Daten.
 */
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'sleep')!);
const woke = t.fields.find((f) => f.label === 'Nachts aufgewacht')!;
const entry = (id: string, v: FieldValue | undefined): Entry => ({
  id,
  trackerId: t.id,
  timestamp: new Date(2026, 11, 3, 7, 30).toISOString(),
  values: v === undefined ? {} : { [woke.id]: v },
});
const old = { yes: entry('ja', true), no: entry('nein', false), none: entry('ohne', undefined) };

describe('Ja/Nein: alte Werte lesen (K4)', () => {
  it('Laden ändert nichts: true, false und fehlend bleiben genau so gespeichert', () => {
    const raw = { ...emptyData(), trackers: [t], entries: [old.yes, old.no, old.none] };
    const data = normalize(JSON.parse(JSON.stringify(raw)));
    expect(data.entries.map((e) => e.values[woke.id])).toEqual([true, false, undefined]);
    expect('ohne' in data.entries[2].values).toBe(false);
  });

  it('Anzeige: true = „Ja“, false = „Nein“, fehlend = „–“ bzw. leer', () => {
    expect([true, false, undefined].map((v) => formatValue(woke, v as FieldValue))).toEqual(['Ja', 'Nein', '–']);
    expect([true, false, null].map((v) => formatShort(woke, v))).toEqual(['Ja', 'Nein', '']);
  });

  it('Zählen: „nein“ ist eine Antwort, fehlend nicht (Speichern (n), Moment-Karte)', () => {
    expect([true, false, null, undefined].map((v) => isAnswered(v as FieldValue))).toEqual([true, true, false, false]);
    expect(answeredFields([woke], { [woke.id]: false }).map((f) => f.label)).toEqual(['Nachts aufgewacht']);
    expect(answeredFields([woke], {})).toEqual([]);
  });

  it('neuer leerer Wert ist null (nicht false) – ohne Tipp wird nichts gespeichert', () => {
    expect(FIELD_TYPES.checkbox.emptyValue(woke)).toBeNull();
    expect(answeredFields([woke], { [woke.id]: FIELD_TYPES.checkbox.emptyValue(woke) })).toEqual([]);
    expect(validateValues([woke], { [woke.id]: null })).toEqual({});
    expect(validateValues([woke], { [woke.id]: false })).toEqual({});
  });

  it('Auswertung: Zahl und Kategorie nur bei Antwort – fehlend ist nicht „Nein“', () => {
    const spec = fieldSpec(woke);
    expect([true, false, null].map((v) => spec.toNumber(woke, v))).toEqual([1, 0, null]);
    expect([true, false, null].map((v) => spec.categories(woke, v))).toEqual([['Ja'], ['Nein'], []]);
  });

  it('Bedingung „nur wenn ja“ gilt nur bei true', () => {
    const detail = { ...makeField('text', 'Wie oft?'), showIf: { fieldId: woke.id } };
    expect(conditionMet(detail, [woke, detail], { [woke.id]: true })).toBe(true);
    expect(conditionMet(detail, [woke, detail], { [woke.id]: false })).toBe(false);
    expect(conditionMet(detail, [woke, detail], {})).toBe(false);
  });

  it('Tagessatz und Arztblatt lesen sich wie vor K4: „Ja“ steht da, false und fehlend nicht (kein „nein“ für Ungefragtes)', () => {
    expect(entryStory(t, old.yes).facts).toContain('Nachts wach: Ja');
    expect(entryStory(t, old.no).facts.join(' ')).not.toContain('Nachts wach');
    expect(entryStory(t, old.none).facts.join(' ')).not.toContain('Nachts wach');
    expect(dayValue(woke, [old.no])).toBe('');
    expect(dayValue(woke, [old.yes, old.no])).toBe('✓');
    expect(dayValue(woke, [old.none])).toBe('');
    const lines = (e: Entry) => reportDetailLines([t], [e], undefined, '2026-12-01', '2026-12-05').join('\n');
    expect(lines(old.yes)).toContain('Nachts aufgewacht');
    expect(lines(old.no)).not.toContain('Nachts aufgewacht');
    expect(lines(old.no)).not.toMatch(/nein/i);
  });

  it('Export (CSV): Ja · Nein · leer', () => {
    const rows = exportCsv(t, [old.yes, old.no, old.none]).split('\r\n').slice(1);
    const col = t.fields.indexOf(woke) + 1;
    expect(rows.map((r) => r.split(';')[col])).toEqual(['Ja', 'Nein', '']);
  });
});
