import { describe, expect, it } from 'vitest';
import { SYMPTOM_LIBRARY, searchLibrary } from '../diary/library';

describe('Beschwerden-Bibliothek', () => {
  it('hat keine doppelten Namen', () => {
    const labels = SYMPTOM_LIBRARY.map((x) => x.label.toLocaleLowerCase('de-DE'));
    expect(new Set(labels).size).toBe(labels.length);
  });
  it('ist alphabetisch sortiert', () => {
    const labels = SYMPTOM_LIBRARY.map((x) => x.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'de-DE')));
  });
  it('findet Schmerzen auch über Körperstelle und englische Begriffe', () => {
    expect(searchLibrary('knie', SYMPTOM_LIBRARY)[0].label).toBe('Knieschmerz');
    expect(searchLibrary('migraine', SYMPTOM_LIBRARY).map((x) => x.label)).toContain('Migräne');
    expect(searchLibrary('sciatica', SYMPTOM_LIBRARY).map((x) => x.label)).toContain('Ischias');
  });
});
