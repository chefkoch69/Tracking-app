import { uid } from '../model/id';
import { scaleLevels, withLevels } from './fieldTypes';
import type { Entry, FieldDef, FieldValue, Tracker } from '../model/types';
import { fieldByLabel, normLabel } from './labels';

/**
 * Umbenannte Felder (gleiche ID, anderer Name) merken, damit der Vorlagen-Abgleich das Feld mit
 * dem alten Namen nicht als „fehlend“ wieder ergänzt. Nur beim Schnell-Check-in („Mein Befinden“),
 * nur gegen den gespeicherten Stand – Zwischenstände beim Tippen landen nicht im Speicher.
 */
export function withRenameSkips(before: Tracker, after: Tracker): Tracker {
  if (!after.quick) return after;
  const renamed = before.fields
    .filter((b) => after.fields.some((a) => a.id === b.id && normLabel(a.label) !== normLabel(b.label)))
    .map((b) => b.label.trim());
  if (!renamed.length) return after;
  const skip = after.templateSkip ?? [];
  const add = renamed.filter((l) => !skip.some((s) => normLabel(s) === normLabel(l)));
  return add.length ? { ...after, templateSkip: [...skip, ...add] } : after;
}

/**
 * Erkennt umbenannte Auswahloptionen (gleiche Position, alter Name verschwunden,
 * neuer Name vorher nicht vorhanden), damit bestehende Einträge mitwandern.
 */
export function optionRenames(before: Tracker, after: Tracker): { fieldId: string; from: string; to: string }[] {
  const out: { fieldId: string; from: string; to: string }[] = [];
  for (const f of after.fields) {
    if (f.type !== 'select' && f.type !== 'multiselect') continue;
    const old = before.fields.find((x) => x.id === f.id)?.config.options ?? [];
    const now = f.config.options ?? [];
    if (old.length !== now.length) continue;
    old.forEach((o, i) => {
      if (o !== now[i] && !now.includes(o) && !old.includes(now[i])) out.push({ fieldId: f.id, from: o, to: now[i] });
    });
  }
  return out;
}

/**
 * Neue Felder/Optionen einer Vorlage, die in einem bestehenden Tracker fehlen
 * (Vergleich über die Bezeichnung). Bestehende Felder und Daten bleiben unberührt.
 */
export interface Upgrades {
  fields: FieldDef[];
  options: { fieldId: string; label: string; add: string[] }[];
  /** Abschnitte aus der Vorlage für bestehende Felder (ohne oder mit einem Vorlagen-Abschnitt). */
  groups?: { fieldId: string; group: string }[];
  /** Bedingungen aus der Vorlage („Details erst bei Beschwerde“), Bezug als Feld-Bezeichnung. */
  conditions?: { fieldId: string; refLabel: string }[];
}

export function templateUpgrades(tracker: Tracker, template: Pick<Tracker, 'fields'>): Upgrades {
  const skip = (tracker.templateSkip ?? []).map(normLabel);
  const fields = template.fields.filter((tf) => !tracker.fields.some((f) => normLabel(f.label) === normLabel(tf.label)) && !skip.includes(normLabel(tf.label)));
  const options = tracker.fields.flatMap((f) => {
    const tf = template.fields.find((x) => normLabel(x.label) === normLabel(f.label) && x.type === f.type);
    if (!tf || (f.type !== 'select' && f.type !== 'multiselect')) return [];
    const have = (f.config.options ?? []).map(normLabel);
    const add = (tf.config.options ?? []).filter((o) => !have.includes(normLabel(o)));
    return add.length ? [{ fieldId: f.id, label: f.label, add }] : [];
  });
  // Abschnitt übernehmen, wenn das Feld keinen hat oder in einem Abschnitt der Vorlage steht
  // (also nicht selbst einsortiert wurde).
  const templateGroups = new Set(template.fields.map((x) => x.group).filter(Boolean));
  const groups = tracker.fields.flatMap((f) => {
    const tf = template.fields.find((x) => normLabel(x.label) === normLabel(f.label));
    return tf?.group && f.group !== tf.group && (!f.group || templateGroups.has(f.group)) ? [{ fieldId: f.id, group: tf.group }] : [];
  });
  const conditions = tracker.fields.flatMap((f) => {
    const tf = template.fields.find((x) => normLabel(x.label) === normLabel(f.label));
    const ref = tf?.showIf && template.fields.find((x) => x.id === tf.showIf!.fieldId);
    return ref && !f.showIf ? [{ fieldId: f.id, refLabel: ref.label }] : [];
  });
  const out: Upgrades = { fields, options };
  if (groups.length) out.groups = groups;
  if (conditions.length) out.conditions = conditions;
  return out;
}

export const hasUpgrades = (u: Upgrades) =>
  u.fields.length > 0 || u.options.length > 0 || (u.groups?.length ?? 0) > 0 || (u.conditions?.length ?? 0) > 0;

/**
 * Wendet templateUpgrades an: neue Felder an ihren Platz aus der Vorlage
 * (hinter das Feld, das dort davor steht), sonst vor die Notiz; Optionen anhängen.
 */
export function applyUpgrades(tracker: Tracker, up: Upgrades, template?: Pick<Tracker, 'fields'>): Tracker {
  let fields = tracker.fields.map((f) => {
    const o = up.options.find((x) => x.fieldId === f.id);
    const g = up.groups?.find((x) => x.fieldId === f.id);
    const withOpts = o ? { ...f, config: { ...f.config, options: [...(f.config.options ?? []), ...o.add] } } : f;
    return g ? { ...withOpts, group: g.group } : withOpts;
  });
  for (const nf of up.fields) {
    const fresh = { ...structuredClone(nf), id: uid() };
    const tIdx = template?.fields.findIndex((f) => normLabel(f.label) === normLabel(nf.label)) ?? -1;
    const prevLabel = tIdx > 0 ? template!.fields[tIdx - 1].label : null;
    const after = prevLabel ? fields.findIndex((f) => normLabel(f.label) === normLabel(prevLabel)) : -1;
    const noteIdx = fields.findIndex((f) => f.type === 'text' && f.config.multiline);
    const at = after !== -1 ? after + 1 : noteIdx === -1 ? fields.length : noteIdx;
    fields = [...fields.slice(0, at), fresh, ...fields.slice(at)];
  }
  // Bedingungen auf die Felder DIESES Trackers beziehen (über die Bezeichnung).
  const byLabel = (label: string) => fieldByLabel({ fields }, label, { includeHidden: true });
  fields = fields.map((f) => {
    const c = up.conditions?.find((x) => x.fieldId === f.id);
    if (c) {
      const ref = byLabel(c.refLabel);
      return ref ? { ...f, showIf: { fieldId: ref.id } } : f;
    }
    if (f.showIf && !tracker.fields.some((x) => x.id === f.id)) {
      // neu aus der Vorlage: Bezug zeigt noch auf die Vorlagen-ID
      const tRef = template?.fields.find((x) => x.id === f.showIf!.fieldId);
      const ref = tRef && byLabel(tRef.label);
      return ref ? { ...f, showIf: { ...f.showIf, fieldId: ref.id } } : { ...f, showIf: undefined };
    }
    return f;
  });
  return { ...tracker, fields };
}

/**
 * Führt einen Tracker in einen anderen über. Felder mit gleicher Bezeichnung
 * und gleichem Typ werden zusammengelegt (Optionen und Skalenstufen vereinigt),
 * alle anderen werden als eigener Abschnitt angehängt. Einträge wandern mit.
 */
export function mergeTrackers(target: Tracker, source: Tracker, entries: Entry[]): { tracker: Tracker; entries: Entry[] } {
  const map = new Map<string, string>();
  let fields = target.fields.slice();
  const noteIdx = () => fields.findIndex((f) => f.type === 'text' && f.config.multiline);
  for (const sf of source.fields) {
    let i = fields.findIndex((f) => normLabel(f.label) === normLabel(sf.label) && f.type === sf.type);
    // Freitext-Notizen (z. B. „Besonderheiten“) landen in der vorhandenen Notiz.
    if (i === -1 && sf.type === 'text' && sf.config.multiline) i = fields.findIndex((f) => f.type === 'text' && !!f.config.multiline);
    if (i !== -1) {
      const tf = fields[i];
      map.set(sf.id, tf.id);
      let config = tf.config;
      if (tf.type === 'select' || tf.type === 'multiselect') {
        const have = new Set((config.options ?? []).map(normLabel));
        config = { ...config, options: [...(config.options ?? []), ...(sf.config.options ?? []).filter((o) => !have.has(normLabel(o)))] };
      }
      if (tf.type === 'scale') {
        const levels = [...scaleLevels(config)];
        for (const l of scaleLevels(sf.config)) if (!levels.some((x) => x.value === l.value)) levels.push(l);
        config = { ...config, ...withLevels(levels) };
      }
      fields[i] = { ...tf, config };
    } else {
      const nf: FieldDef = { ...structuredClone(sf), id: uid(), group: sf.group ?? source.name.replace(/\s*\(Demo\)$/, '') };
      map.set(sf.id, nf.id);
      // Mehrzeilige Notizen gleichen Namens wurden oben schon zusammengelegt; sonst vor die Notiz.
      const at = noteIdx() === -1 ? fields.length : noteIdx();
      fields = [...fields.slice(0, at), nf, ...fields.slice(at)];
    }
  }
  const moved = entries.map((e) => {
    if (e.trackerId !== source.id) return e;
    const values: Record<string, FieldValue> = {};
    for (const [k, v] of Object.entries(e.values)) values[map.get(k) ?? k] = v;
    return { ...e, trackerId: target.id, values };
  });
  return { tracker: { ...target, fields }, entries: moved };
}

/**
 * Was zum Aufräumen ansteht – Grundlage der Karte „App startklar machen“.
 * Rein lesend; die Oberfläche bietet für jeden Punkt eine Ein-Tipp-Aktion.
 */
export interface SetupState {
  /** Eigener Check-in, der zu „Mein Befinden“ erweitert werden kann. */
  upgrade: { tracker: Tracker; next: Tracker } | null;
  /** Eigene Tracker, die thematisch in den Check-in gehören (gemeinsame Felder). */
  mergeable: Tracker[];
  /** Eigene Tracker ohne einen einzigen Eintrag (außer dem Check-in). */
  empty: Tracker[];
  /** Beispiel-Tracker, obwohl schon eigene Daten existieren. */
  demos: Tracker[];
}

export function setupState(trackers: Tracker[], entries: Entry[], template: Pick<Tracker, 'fields'>): SetupState {
  const own = trackers.filter((t) => !t.demo && !t.archived);
  const count = (t: Tracker) => entries.filter((e) => e.trackerId === t.id).length;
  const quick = own.find((t) => t.quick);
  let upgrade: SetupState['upgrade'] = null;
  if (quick) {
    const related = quick.fields.filter((f) => template.fields.some((tf) => normLabel(tf.label) === normLabel(f.label))).length >= 3;
    const up = templateUpgrades(quick, template);
    const rename = quick.name === 'Befinden jetzt';
    if (related && (hasUpgrades(up) || rename)) {
      const next = applyUpgrades(quick, up, template);
      upgrade = { tracker: quick, next: rename ? { ...next, name: 'Mein Befinden', icon: quick.icon === '⚡' ? '💙' : quick.icon, color: '#2f63f0' } : next };
    }
  }
  const mergeable = quick
    ? own.filter((t) => t.id !== quick.id && count(t) > 0 && t.fields.some((f) => quick.fields.some((q) => normLabel(q.label) === normLabel(f.label))))
    : [];
  const empty = own.filter((t) => !t.quick && count(t) === 0);
  const hasOwnData = own.some((t) => count(t) > 0);
  const demos = hasOwnData ? trackers.filter((t) => t.demo) : [];
  return { upgrade, mergeable, empty, demos };
}
