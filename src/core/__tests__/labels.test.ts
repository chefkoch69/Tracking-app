import { describe, expect, it } from 'vitest';
import { fieldByLabel, normLabel, sameLabel } from '../fields/labels';
import { TEMPLATES, makeField } from '../fields/templates';
import { applyUpgrades, templateUpgrades, withRenameSkips } from '../fields/trackerEdit';
import type { Tracker } from '../model/types';

const tpl = () => TEMPLATES.find((t) => t.key === 'now')!.build();

describe('Feldbezug über den Namen (eine Regel)', () => {
  it('normLabel: Rand-Leerzeichen und Groß/Klein egal, Umlaute bleiben', () => {
    expect(normLabel('  Was gegessen? ')).toBe('was gegessen?');
    expect(sameLabel('ÜBELKEIT', 'Übelkeit')).toBe(true);
    expect(sameLabel('Kopfschmerz', 'Kopfschmerzen')).toBe(false);
  });

  it('fieldByLabel: standardmäßig nur sichtbare Felder, auf Wunsch auch ausgeblendete', () => {
    const shown = makeField('scale', 'Kopfschmerz');
    const hidden = { ...makeField('text', 'Notiz alt'), hidden: true };
    const t = { fields: [shown, hidden] };
    expect(fieldByLabel(t, 'kopfschmerz ')?.id).toBe(shown.id);
    expect(fieldByLabel(t, 'Notiz alt')).toBeUndefined();
    expect(fieldByLabel(t, 'Notiz alt', { includeHidden: true })?.id).toBe(hidden.id);
  });
});

describe('Umbenannte Vorlagenfelder kommen nicht als Dublette zurück', () => {
  it('nach dem Umbenennen ergänzt der Vorlagen-Abgleich das alte Feld nicht wieder', () => {
    const before = { ...tpl(), quick: true } as Tracker;
    const target = before.fields.find((f) => f.label === 'Was gegessen?')!;
    const after: Tracker = { ...before, fields: before.fields.map((f) => (f.id === target.id ? { ...f, label: 'Essen' } : f)) };
    // ohne Merken käme „Was gegessen?“ wieder dazu
    expect(templateUpgrades(after, tpl()).fields.map((f) => f.label)).toContain('Was gegessen?');
    const saved = withRenameSkips(before, after);
    expect(saved.templateSkip).toEqual(['Was gegessen?']);
    const up = templateUpgrades(saved, tpl());
    expect(up.fields.map((f) => f.label)).not.toContain('Was gegessen?');
    expect(applyUpgrades(saved, up, tpl()).fields.filter((f) => /gegessen|essen/i.test(f.label))).toHaveLength(1);
  });

  it('alter Tracker ohne Umbenennung bleibt unverändert; nur der Schnell-Check-in merkt sich Namen', () => {
    const t = { ...tpl(), quick: true } as Tracker;
    expect(withRenameSkips(t, t)).toBe(t);
    const habit = { ...tpl(), quick: false } as Tracker;
    const renamed = { ...habit, fields: habit.fields.map((f, i) => (i === 0 ? { ...f, label: 'Anders' } : f)) };
    expect(withRenameSkips(habit, renamed).templateSkip).toBeUndefined();
  });

  it('nur Groß/Klein geändert gilt nicht als Umbenennung, vorhandene Einträge in templateSkip bleiben', () => {
    const before = { ...tpl(), quick: true, templateSkip: ['Stuhlgang'] } as Tracker;
    const f0 = before.fields[0];
    const caseOnly = { ...before, fields: before.fields.map((f) => (f.id === f0.id ? { ...f, label: f0.label.toUpperCase() } : f)) };
    expect(withRenameSkips(before, caseOnly).templateSkip).toEqual(['Stuhlgang']);
  });
});
