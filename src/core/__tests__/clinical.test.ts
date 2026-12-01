import { describe, expect, it } from 'vitest';
import { REGIONS } from '../body/regions';
import { provenanceOf } from '../clinical/provenance';
import { buildClinicalSummary, NOT_RECORDED } from '../clinical/summary';
import { demoPatient, DEMO_PATIENTS } from '../model/demoPatients';
import { normalize } from '../model/storage';
import type { AppData } from '../model/types';

/** Arztansicht – buildClinicalSummary: Dreizustand, Herkunft, Seiten, Widersprüche (nur synthetische Daten). */

const now = new Date(2026, 11, 1, 10);
const empty = (): AppData => ({ version: 1, trackers: [], entries: [], reminders: {} });
const summary = (d: AppData) => buildClinicalSummary(d, { now });

describe('Dreizustand: erfasst · keine bekannt · nicht erfasst', () => {
  it('ohne Angaben ist alles „nicht erfasst“ – nie „keine“', () => {
    const s = summary(empty());
    expect(s.cave.allergies.state).toBe('unrecorded');
    expect(s.cave.anticoagulants.state).toBe('unrecorded');
    expect(s.cave.implants.state).toBe('unrecorded');
    expect(s.cave.pregnancy).toBeNull();
    expect(s.cave.directives.map((d) => d.text)).toEqual([NOT_RECORDED, NOT_RECORDED, NOT_RECORDED]);
    expect(s.medications.state.state).toBe('unrecorded');
    expect(s.patient.name).toBe('Name nicht erfasst');
    expect(s.patient.identityComplete).toBe(false);
  });

  it('„keine bekannt“ trägt Datum und Herkunft (Anna)', () => {
    const s = summary(demoPatient('anna', now));
    expect(s.cave.allergies).toMatchObject({ state: 'none', atText: expect.stringMatching(/^\d{2}\.\d{2}\.\d{4}$/) });
    expect(s.cave.allergies.state === 'none' && s.cave.allergies.origin[0].text).toBe('Patientenangabe');
    expect(s.cave.pregnancy?.text).toMatch(/^nicht schwanger \(Angabe vom/);
  });

  it('Gerinnungshemmer: aus der Medikation; Medikation ohne Kennzeichen bleibt „nicht erfasst“', () => {
    expect(summary(demoPatient('lena', now)).cave.anticoagulants).toMatchObject({ state: 'recorded', items: [{ title: 'Apixaban 5 mg' }] });
    const d = demoPatient('anna', now);
    delete d.clinical!.anticoagulantsNone;
    expect(summary(d).cave.anticoagulants.state).toBe('unrecorded');
  });

  it('Implantate mit Körperstelle, Seite ausgeschrieben (Markus)', () => {
    const s = summary(demoPatient('markus', now));
    expect(s.cave.implants).toMatchObject({ state: 'recorded', items: [{ regionText: 'Knie links' }] });
    expect(s.patient).toMatchObject({ name: 'Markus Muster', birthText: '14.03.1974', age: 52, identityComplete: true });
  });

  it('Verfügung und Notfallkontakt nur als Verweis', () => {
    const s = summary(demoPatient('lena', now));
    expect(s.cave.directives.map((d) => d.label)).toEqual(['Patientenverfügung', 'Vorsorgevollmacht', 'Notfallkontakt']);
    expect(s.cave.directives[0].text).toMatch(/^vorhanden – liegt bei /);
  });
});

describe('Herkunft an jeder Angabe', () => {
  it('vier Arten mit Text, Gerät mit Name und Validierungshinweis', () => {
    expect(provenanceOf({ source: 'patient' })).toEqual([{ kind: 'patient', text: 'Patientenangabe' }]);
    expect(provenanceOf({ source: 'device', device: 'Fitnessuhr' })[0].text).toBe('Gerät gemessen: Fitnessuhr (nicht medizinisch validiert)');
    expect(provenanceOf({ source: 'device', device: 'Messgerät', deviceValidated: true })[0].text).toBe('Gerät gemessen: Messgerät');
    expect(provenanceOf({ source: 'document', docId: 'd', verified: true }, () => 'OP-Bericht').map((t) => t.text)).toEqual(['Dokument liegt vor: OP-Bericht', 'ärztlich bestätigt']);
  });
  it('alle Einträge aller Demo-Fälle haben eine Herkunft', () => {
    for (const p of DEMO_PATIENTS) for (const i of summary(demoPatient(p.id, now)).items) expect(i.origin.length, `${p.id}: ${i.title}`).toBeGreaterThan(0);
  });
});

describe('Seiten immer ausgeschrieben', () => {
  it('jede Region mit Seite heißt „… links“ oder „… rechts“', () => {
    for (const r of REGIONS.filter((x) => x.side !== 'm')) expect(r.label).toMatch(r.side === 'l' ? / links$/ : / rechts$/);
  });
  it('Markus: linkes Knie in Vorgeschichte, Implantat, Dokument, Therapie, Beschwerde', () => {
    const s = summary(demoPatient('markus', now));
    const knee = s.items.filter((i) => i.regions.includes('knie-l'));
    expect(new Set(knee.map((i) => i.kind))).toEqual(new Set(['injury', 'surgery', 'implant', 'document', 'therapy', 'complaint']));
    for (const i of knee) expect(i.regionText).toContain('Knie links');
    expect(s.items.some((i) => i.regions.includes('knie-r'))).toBe(false);
  });
});

describe('Fall „Unklar“: Widersprüche sichtbar, nichts still korrigiert', () => {
  const d = demoPatient('unklar', now);
  const s = summary(d);
  it('beide Angaben bleiben stehen und sind gekennzeichnet', () => {
    expect(s.cave.allergies).toMatchObject({ state: 'recorded', items: [{ title: 'Ibuprofen' }], alsoNone: { atText: '10.03.2026' } });
    expect(s.cave.anticoagulants).toMatchObject({ state: 'recorded', alsoNone: { atText: '10.03.2026' } });
    expect(s.history.surgeries.filter((x) => x.title === 'Leistenbruch-Operation').map((x) => x.regionText)).toEqual(['Leiste links', 'Leiste rechts']);
    expect(s.history.surgeries.filter((x) => x.title === 'Blinddarm-Operation').map((x) => x.whenText)).toEqual(['ca. 1992', 'Kindheit']);
    for (const i of s.history.surgeries) expect(i.flags.length).toBeGreaterThan(0);
  });
  it('Hinweise nennen Seite, Zeitpunkt, Reihenfolge und Einheiten', () => {
    const t = s.inconsistencies.map((i) => i.text).join('\n');
    expect(t).toContain('unterschiedlicher Seite: Leiste rechts und Leiste links');
    expect(t).toContain('unterschiedlichem Zeitpunkt: Kindheit und ca. 1992');
    expect(t).toContain('Ende (2018) liegt vor dem Beginn (2019)');
    expect(t).toContain('unterschiedlichen Einheiten');
  });
  it('ungenaue Angaben bleiben ungenau', () => {
    expect(s.history.conditions[0].whenText).toBe('Datum unbekannt');
    expect(s.medications.regular[0].detail).toContain('Dosis nicht erfasst');
    // Eingabedaten unverändert (nichts korrigiert)
    expect(normalize(JSON.parse(JSON.stringify(d))).history).toEqual(d.history);
  });
});

describe('Beschwerden und Bedarfsmedikation', () => {
  const s = summary(demoPatient('markus', now));
  it('Hauptbeschwerde strukturiert, mit Kurve und Lücken als null', () => {
    const knee = s.complaints.find((c) => c.key === 'knie-l|schmerz')!;
    expect(knee).toMatchObject({ regionText: 'Knie links', scale: 'score', qualities: ['stechend'], patternText: 'bei Belastung', worse: ['Treppen', 'Belastung'] });
    expect(knee.onsetText).toMatch(/^seit ca\. \d{2}\.\d{2}\.\d{4}, schleichend$/);
    expect(knee.series.length).toBe(90);
    expect(knee.series.some((p) => p.value === null)).toBe(true);
    expect(knee.flares).toBe(2);
  });
  it('zählt Schmerzmitteltage ohne Bewertung', () => {
    expect(s.medications.diaryUse[0]).toMatchObject({ name: 'Ibuprofen 400 mg' });
    expect(s.medications.diaryUse[0].days).toBeGreaterThan(5);
  });
  it('Medikation getrennt: Dauer, Bedarf, Ergänzung, früher', () => {
    expect(s.medications.regular.map((m) => m.title).sort()).toEqual(['Pantoprazol 20 mg', 'Ramipril 5 mg']);
    expect(s.medications.asNeeded.map((m) => m.title)).toEqual(['Ibuprofen 400 mg']);
    expect(s.medications.supplements.map((m) => m.title)).toEqual(['Magnesium 300 mg']);
    expect(s.medications.past[0]).toMatchObject({ title: 'Diclofenac-Gel', status: 'abgesetzt' });
  });
  it('Labor mit Referenz des Labors, Lage als Text', () => {
    const crp = s.findings.labs.find((l) => l.name === 'CRP')!;
    expect(crp.outside).toBe(true);
    expect(crp.values[0].position).toBe('über dem Referenzbereich');
    expect(crp.rangeText).toBe('< 5 mg/l');
  });
});
