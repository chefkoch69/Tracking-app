import { endBeforeStart, fuzzyText } from '../body/history';
import { mirrorRegion, regionName } from '../body/regions';
import type { AppData, FuzzyDate } from '../model/types';
import { dayText } from './items';

/**
 * Widersprüchliche Angaben sichtbar machen – nie still korrigieren.
 * Beide Angaben bleiben stehen; die Ansicht sagt nur, dass sie sich widersprechen.
 */

export interface Inconsistency {
  id: string;
  /** sachliche Beschreibung, z. B. „Allergien: „keine bekannt“ (Angabe vom …) und erfasste Allergie Ibuprofen“ */
  text: string;
  /** betroffene Einträge (ClinicalItem.id) */
  refs: string[];
}

const norm = (s: string) => s.toLocaleLowerCase('de-DE').replace(/[^a-zäöüß]/g, '');
const fuzzyEq = (a: FuzzyDate, b: FuzzyDate) => a.precision === b.precision && a.date === b.date && a.phase === b.phase;

export function findInconsistencies(data: AppData): Inconsistency[] {
  const out: Inconsistency[] = [];
  const c = data.clinical ?? {};
  const add = (id: string, text: string, refs: string[]) => out.push({ id, text, refs });

  if (c.allergiesNone && c.allergies?.length)
    add('allergies-none', `Allergien: „keine bekannt“ (Angabe vom ${dayText(c.allergiesNone.at)}) und gleichzeitig erfasst: ${c.allergies.map((a) => a.substance).join(', ')}`, c.allergies.map((a) => `allergy:${a.id}`));
  if (c.implantsNone && c.implants?.length)
    add('implants-none', `Implantate: „keine“ (Angabe vom ${dayText(c.implantsNone.at)}) und gleichzeitig erfasst: ${c.implants.map((i) => i.title).join(', ')}`, c.implants.map((i) => `implant:${i.id}`));
  const current = (c.medications ?? []).filter((m) => !m.end);
  if (c.medicationsNone && current.length)
    add('medications-none', `Medikation: „keine“ (Angabe vom ${dayText(c.medicationsNone.at)}) und gleichzeitig aktuelle Medikamente: ${current.map((m) => m.name).join(', ')}`, current.map((m) => `medication:${m.id}`));
  const anti = current.filter((m) => m.anticoagulant);
  if (c.anticoagulantsNone && anti.length)
    add('anticoagulants-none', `Gerinnungshemmer: „keine“ (Angabe vom ${dayText(c.anticoagulantsNone.at)}) und gleichzeitig in der Medikation: ${anti.map((m) => m.name).join(', ')}`, anti.map((m) => `medication:${m.id}`));
  if (c.familyNone && c.family?.length) add('family-none', `Familienanamnese: „nichts bekannt“ und gleichzeitig Angaben erfasst`, c.family.map((f) => `family:${f.id}`));

  // Gleiches Ereignis mehrfach: unterschiedliche Seite oder unterschiedlicher Zeitpunkt
  const hist = data.history ?? [];
  for (let i = 0; i < hist.length; i++)
    for (let j = i + 1; j < hist.length; j++) {
      const a = hist[i];
      const b = hist[j];
      if (a.type !== b.type || norm(a.title) !== norm(b.title)) continue;
      const refs = [`history:${a.id}`, `history:${b.id}`];
      const ra = a.regions ?? [];
      const rb = b.regions ?? [];
      const mirrored = ra.some((r) => r !== mirrorRegion(r) && rb.includes(mirrorRegion(r)) && !rb.includes(r));
      if (mirrored)
        add(`side:${a.id}:${b.id}`, `„${a.title}“ ist zweimal erfasst, mit unterschiedlicher Seite: ${ra.map(regionName).join(', ')} und ${rb.map(regionName).join(', ')}`, refs);
      if (!fuzzyEq(a.start, b.start))
        add(`date:${a.id}:${b.id}`, `„${a.title}“ ist zweimal erfasst, mit unterschiedlichem Zeitpunkt: ${fuzzyText(a.start)} und ${fuzzyText(b.start)}`, refs);
    }

  // Ende vor Beginn
  for (const e of hist) if (endBeforeStart(e.start, e.end)) add(`order:${e.id}`, `„${e.title}“: Ende (${fuzzyText(e.end!)}) liegt vor dem Beginn (${fuzzyText(e.start)})`, [`history:${e.id}`]);
  for (const m of c.medications ?? []) if (m.start && endBeforeStart(m.start, m.end)) add(`order:${m.id}`, `„${m.name}“: abgesetzt (${fuzzyText(m.end!)}) vor dem Beginn (${fuzzyText(m.start)})`, [`medication:${m.id}`]);
  for (const t of c.therapies ?? []) if (endBeforeStart(t.start, t.end)) add(`order:${t.id}`, `„${t.title}“: Ende (${fuzzyText(t.end!)}) liegt vor dem Beginn (${fuzzyText(t.start)})`, [`therapy:${t.id}`]);

  // Laborwerte gleichen Namens in unterschiedlichen Einheiten – werden nicht umgerechnet
  const units = new Map<string, { name: string; units: Set<string>; ids: string[] }>();
  for (const l of data.labs ?? []) {
    const k = norm(l.name);
    const u = units.get(k) ?? { name: l.name, units: new Set<string>(), ids: [] };
    if (l.unit) u.units.add(l.unit);
    u.ids.push(l.id);
    units.set(k, u);
  }
  for (const [k, u] of units) if (u.units.size > 1) add(`unit:${k}`, `${u.name}: Werte in unterschiedlichen Einheiten (${[...u.units].join(', ')}) – nicht umgerechnet, nicht direkt vergleichbar`, []);

  // Geburtsdatum nach einem Ereignis
  const birth = data.profile?.birthdate;
  if (birth)
    for (const e of hist)
      if (e.start.precision !== 'unknown' && e.start.precision !== 'phase' && e.start.date.slice(0, 4) < birth.slice(0, 4))
        add(`birth:${e.id}`, `„${e.title}“ (${fuzzyText(e.start)}) liegt vor dem Geburtsdatum (${dayText(birth)})`, [`history:${e.id}`]);
  return out;
}
