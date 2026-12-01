import { describe, expect, it } from 'vitest';
import { changesSince, lastVisitDate } from '../clinical/changes';
import { searchClinical } from '../clinical/search';
import { filterBySpecialty, SPECIALTIES } from '../clinical/specialty';
import { buildClinicalSummary } from '../clinical/summary';
import { buildTimeline, dayRows, filterTimeline, groupTimeline, spanOf } from '../clinical/timeline';
import { demoPatient } from '../model/demoPatients';

/** HT-04 Zeitachse, „Seit letztem Termin“, Fachansicht, Suche. */

const now = new Date(2026, 11, 1, 10);
const markus = demoPatient('markus', now);

describe('buildTimeline (HT-04)', () => {
  const t = buildTimeline(markus);
  it('neueste zuerst; Absetzen eines Medikaments als eigener Punkt', () => {
    expect(t[0].sortKey >= t[1].sortKey).toBe(true);
    expect(t.some((i) => i.title === 'Diclofenac-Gel abgesetzt')).toBe(true);
  });
  it('ungenaue Daten als Bereich, ohne Jahr nicht im Zeitfilter', () => {
    expect(spanOf({ date: '2006', precision: 'year', approx: true })).toEqual(['2005-01-01', '2007-12-31']);
    expect(spanOf({ date: '2007-03', precision: 'month' })).toEqual(['2007-03-01', '2007-03-31']);
    expect(spanOf({ date: '', precision: 'phase', phase: 'childhood' })).toBeNull();
    const in2007 = filterTimeline(t, { from: '2007-01-01', to: '2007-12-31' }).map((i) => i.title);
    expect(in2007).toContain('Vorderer Kreuzbandriss'); // ca. 2006 berührt 2007
    expect(in2007).toContain('Kreuzbandplastik (Sehnentransplantat)');
    expect(in2007).not.toContain('Arthroskopie mit Teilentfernung Innenmeniskus');
  });
  it('Filter nach Region, Typ und Herkunft', () => {
    expect(filterTimeline(t, { regions: ['knie-l'], kinds: ['surgery'] }).map((i) => i.whenText)).toEqual(['12.06.2019', 'März 2007']);
    expect(filterTimeline(t, { origins: ['device'] })).toEqual([]);
    expect(filterTimeline(t, { origins: ['doctor'] }).length).toBeGreaterThan(2);
  });
  it('Gruppen nach Jahren; ohne Jahresangabe am Ende', () => {
    const g = groupTimeline(buildTimeline(demoPatient('unklar', now)), 'years');
    expect(g[0].label).toBe('2026');
    expect(g.at(-1)!.label).toBe('ohne Jahresangabe');
  });
  it('Tage ohne Einträge sind Lücken, nicht 0', () => {
    const rows = dayRows(demoPatient('unklar', now), [], '2026-10-01', '2026-11-30');
    const gaps = rows.filter((r) => r.kind === 'gap');
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps[0].kind === 'gap' && gaps[0].text).toMatch(/Tage? ohne Einträge|keine Einträge/);
    const days = rows.reduce((n, r) => n + (r.kind === 'gap' ? r.days : 1), 0);
    expect(days).toBe(61);
  });
});

describe('changesSince', () => {
  const since = lastVisitDate(markus, now)!;
  const ch = changesSince(markus, since, now);
  it('letzter Termin aus den Terminen', () => expect(since).toBe('2026-10-17'));
  it('neue Beschwerde, Verlauf der Hauptbeschwerde, neue Befunde, Medikamente, Therapie', () => {
    expect(ch.newComplaints.map((c) => c.title)).toEqual(['Schmerz unterer Rücken rechts']);
    const knee = ch.course.find((c) => c.key === 'knie-l|schmerz')!;
    expect(knee.before.days).toBeGreaterThan(0);
    expect(knee.after.days).toBeGreaterThan(0);
    expect(ch.newFindings.map((f) => f.title)).toEqual(['Laborbefund Labor Beispielstadt', 'MRT linkes Knie']);
    expect(ch.medicationChanges.map((m) => `${m.item.title}: ${m.change}`).sort()).toEqual(['Diclofenac-Gel: abgesetzt', 'Pantoprazol 20 mg: neu angesetzt']);
    expect(ch.therapies[0].sessions).toBe(11);
    expect(ch.therapies[0].effects.better).toBeGreaterThan(0);
  });
  it('ungenaue Daten zählen nur, wenn sie sicher danach liegen', () => {
    expect(ch.newHistory.map((h) => h.title)).toEqual([]);
  });
});

describe('filterBySpecialty', () => {
  const s = buildClinicalSummary(markus, { now });
  it('Orthopädie: Knie, Rücken, Sprunggelenk, Medikamente; ohne Bluthochdruck und Labor', () => {
    const ortho = filterBySpecialty(s.items, SPECIALTIES[0]).map((i) => i.title);
    expect(ortho).toContain('Kreuzbandplastik (Sehnentransplantat)');
    expect(ortho).toContain('Sprunggelenk umgeknickt');
    expect(ortho).toContain('Ibuprofen 400 mg');
    expect(ortho).not.toContain('Bluthochdruck (dokumentierte Diagnose)');
    expect(ortho.some((t) => t.startsWith('Laborbefund'))).toBe(false);
  });
  it('Konfiguration statt Code: eigener Filter nur für das Knie', () => {
    const knie = filterBySpecialty(s.items, { id: 'knie', label: 'Knie', regions: ['knie-l', 'knie-r'], kinds: ['surgery'], unlocalizedKinds: [] });
    expect(knie.map((i) => i.title)).toEqual(['Arthroskopie mit Teilentfernung Innenmeniskus', 'Kreuzbandplastik (Sehnentransplantat)']);
  });
  it('Innere: Labor und Bluthochdruck, kein Knie', () => {
    const inn = filterBySpecialty(s.items, SPECIALTIES[1]).map((i) => i.title);
    expect(inn).toContain('Bluthochdruck (dokumentierte Diagnose)');
    expect(inn.some((t) => t.startsWith('Laborbefund'))).toBe(true);
    expect(inn).not.toContain('Kreuzbandplastik (Sehnentransplantat)');
  });
});

describe('searchClinical', () => {
  const s = buildClinicalSummary(markus, { now });
  it('findet Körperstellen, Ereignisse, Medikamente und Laborwerte', () => {
    expect(searchClinical(s, 'knie links')[0]).toMatchObject({ kind: 'Körperstelle', label: 'Knie links' });
    expect(searchClinical(s, 'kreuzband').map((h) => h.label)).toContain('Kreuzbandplastik (Sehnentransplantat)');
    expect(searchClinical(s, 'ibuprofen')[0].kind).toBe('Medikament');
    expect(searchClinical(s, 'crp')[0]).toMatchObject({ kind: 'Laborwert', target: { tab: 'befunde' } });
    expect(searchClinical(s, 'Meniskus')[0].label).toContain('Innenmeniskus');
    expect(searchClinical(s, '')).toEqual([]);
  });
});
