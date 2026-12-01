import { REGIONS } from '../body/regions';
import { kindLabel, type ClinicalItem } from './items';
import type { ClinicalSummary } from './summary';

/** Suche über alles (Strg+K): Ereignisse, Medikamente, Befunde, Körperstellen. */

export type SearchTarget = { tab: 'anamnese' | 'verlauf' | 'befunde' | 'therapien' | 'dokumente'; itemId?: string; region?: string };

export interface SearchHit {
  id: string;
  label: string;
  /** Art, z. B. „Operation“, „Laborwert“, „Körperstelle“ */
  kind: string;
  detail: string;
  target: SearchTarget;
}

const norm = (s: string) => s.toLocaleLowerCase('de-DE').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

const TAB_OF: Partial<Record<ClinicalItem['kind'], SearchTarget['tab']>> = { lab: 'befunde', document: 'dokumente', therapy: 'therapien', vital: 'befunde', complaint: 'verlauf' };

export function searchClinical(s: ClinicalSummary, query: string, limit = 12): SearchHit[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const match = (...texts: (string | undefined)[]) => {
    const hay = norm(texts.filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
  };
  const hits: SearchHit[] = [];
  for (const r of REGIONS)
    if (match(r.label, r.group) && s.items.some((i) => i.regions.includes(r.id)))
      hits.push({ id: `region:${r.id}`, label: r.label, kind: 'Körperstelle', detail: `${s.items.filter((i) => i.regions.includes(r.id)).length} Einträge`, target: { tab: 'anamnese', region: r.id } });
  for (const l of s.findings.labs)
    if (match(l.name, 'labor', l.lab))
      hits.push({ id: `labrow:${l.name}`, label: l.name, kind: 'Laborwert', detail: `${l.values[0]?.text ?? ''} am ${l.values[0]?.dateText ?? ''} (${l.values[0]?.position ?? ''})`, target: { tab: 'befunde' } });
  for (const i of s.items)
    if (match(i.title, i.detail, i.regionText, kindLabel(i.kind), i.whenText))
      hits.push({ id: i.id, label: i.title, kind: kindLabel(i.kind), detail: [i.regionText, i.whenText].filter(Boolean).join(' · '), target: { tab: TAB_OF[i.kind] ?? 'anamnese', itemId: i.id, region: i.regions[0] } });
  return hits.slice(0, limit);
}
