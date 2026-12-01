import { describe, expect, it } from 'vitest';
import { findDiagnosisLanguage } from '../clinical/language';
import { buildClinicalSummary } from '../clinical/summary';
import { toPlainTextSummary } from '../clinical/text';
import { changesSince, courseText, lastVisitDate } from '../clinical/changes';
import { demoPatient, DEMO_PATIENTS } from '../model/demoPatients';

/** „Als Text kopieren“: gegliederter Text mit Kopfzeile; keine Diagnosesprache (D-009). */

const now = new Date(2026, 11, 1, 10);
const text = (id: (typeof DEMO_PATIENTS)[number]['id']) => toPlainTextSummary(buildClinicalSummary(demoPatient(id, now), { now }), { printedAt: '01.12.2026, 10:00 Uhr', demo: true });

describe('toPlainTextSummary', () => {
  it('Kopfzeile: vertraulich, Name, Geburtsdatum, Zeitpunkt, Demo', () => {
    const lines = text('markus').split('\n');
    expect(lines[0]).toBe('VERTRAULICH – DEMO, ERFUNDENE DATEN – Patientenakte (Auszug, nur lesen)');
    expect(lines[1]).toBe('Patient/in: Markus Muster · geb. 14.03.1974 (52 Jahre)');
    expect(lines[2]).toMatch(/^Erstellt: 01\.12\.2026, 10:00 Uhr/);
    expect(lines.at(-1)).toBe('VERTRAULICH – Markus Muster, geb. 14.03.1974');
  });

  it('gegliedert nach Anamnese-Abschnitten in fester Reihenfolge', () => {
    const t = text('markus');
    const heads = ['CAVE (sicherheitsrelevant)', '1. ANLASS UND FRAGEN', '2. JETZIGE BESCHWERDEN', '3. VORGESCHICHTE', '4. MEDIKATION', '5. BEFUNDE, LABOR, VITALWERTE', '6. THERAPIEN', '7. VEGETATIVE ANAMNESE', '8. SOZIAL- UND FAMILIENANAMNESE', '9. BEHANDELNDE'];
    const pos = heads.map((h) => t.indexOf(h));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it('„nicht erfasst“ und „keine bekannt“ sind im Text verschieden', () => {
    expect(text('anna')).toMatch(/Allergien\/Unverträglichkeiten: keine bekannt \(Angabe vom \d{2}\.\d{2}\.\d{4}\) \[P\] Patientenangabe/);
    expect(text('unklar')).toContain('Implantate: NICHT ERFASST');
    expect(text('markus')).toContain('Kreuzbandplastik (Sehnentransplantat) – Knie links – März 2007');
  });

  it('Widersprüche stehen als Hinweis, nicht korrigiert', () => {
    const t = text('unklar');
    expect(t).toContain('HINWEISE: WIDERSPRÜCHLICHE ANGABEN (nicht korrigiert)');
    expect(t).toContain('außerdem angegeben: keine bekannt (Angabe vom 10.03.2026)');
  });

  it('keine Diagnose-, Ursachen- oder Empfehlungssprache in erzeugten Texten', () => {
    for (const p of DEMO_PATIENTS) {
      const d = demoPatient(p.id, now);
      const ch = changesSince(d, lastVisitDate(d, now) ?? '2026-10-01', now);
      // Fragen des Patienten sind seine eigenen Worte, keine Aussage der App
      const own = text(p.id).split('\n').filter((l) => !/^- Frage \d+:/.test(l));
      const generated = [...own, ...ch.course.flatMap((c) => [courseText(c.before), courseText(c.after)])].join('\n');
      expect(findDiagnosisLanguage(generated), p.id).toEqual([]);
    }
  });

  it('der Prüfer erkennt Diagnosesprache', () => {
    expect(findDiagnosisLanguage('Verdacht auf Meniskusriss').length).toBe(1);
    expect(findDiagnosisLanguage('Wir empfehlen eine Kontrolle').length).toBe(1);
    expect(findDiagnosisLanguage('Schmerz Knie links an 12 Tagen').length).toBe(0);
    for (const bad of ['V. a. Meniskusläsion', 'Verdachtsdiagnose', 'erhöhtes Sturzrisiko', 'Wahrscheinlichkeit hoch', 'deutet auf eine Entzündung hin', 'kritischer Wert', 'Ursachen unklar', 'muss abgeklärt werden', 'Schmerz besser'])
      expect(findDiagnosisLanguage(bad).length, bad).toBeGreaterThan(0);
    for (const ok of ['Wirkung laut Patient: 3× besser, 1× schlechter', 'besser laut Patient', 'über dem Referenzbereich', 'dokumentierte Diagnose'])
      expect(findDiagnosisLanguage(ok), ok).toEqual([]);
  });
});
