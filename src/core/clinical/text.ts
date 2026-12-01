import type { ClinicalItem } from './items';
import { PROVENANCE_LABEL, PROVENANCE_SHORT, provenanceText, type ProvenanceKind } from './provenance';
import type { ClinicalSummary, FactRow, TriState } from './summary';

/**
 * „Als Text kopieren“: strukturierte Kurzfassung als reiner Text, gegliedert nach Anamnese-Abschnitten –
 * zum Einfügen ins Krankenhaussystem (KIS) oder in einen Arztbrief. Kopfzeile mit Name, Geburtsdatum,
 * Zeitpunkt und „vertraulich“. Keine Bewertung, keine Diagnose der App.
 */

export interface TextOptions {
  /** Zeitpunkt der Erstellung (Text), z. B. „01.12.2026, 14:30 Uhr“ */
  printedAt: string;
  demo: boolean;
}

const tags = (i: ClinicalItem) => provenanceText(i.origin);
const line = (i: ClinicalItem) =>
  `- ${i.title}${i.regionText ? ` – ${i.regionText}` : ''}${i.whenText ? ` – ${i.whenText}` : ''}${i.status ? ` (${i.status})` : ''}${i.detail ? ` – ${i.detail}` : ''} ${tags(i)}${i.flags.length ? ' [WIDERSPRÜCHLICH, siehe Hinweise]' : ''}`;
const list = (title: string, items: ClinicalItem[], empty = 'nicht erfasst') => [`${title}:`, ...(items.length ? items.map(line) : [`- ${empty}`])];
const triText = (label: string, t: TriState<ClinicalItem>, noneText: string) =>
  t.state === 'recorded'
    ? [`${label}:`, ...t.items.map(line), ...(t.alsoNone ? [`- außerdem angegeben: ${noneText} (Angabe vom ${t.alsoNone.atText}) ${provenanceText(t.alsoNone.origin)} [WIDERSPRÜCHLICH]`] : [])]
    : t.state === 'none' ? [`${label}: ${noneText} (Angabe vom ${t.atText}) ${provenanceText(t.origin)}`] : [`${label}: NICHT ERFASST`];
const facts = (rows: FactRow[]) => rows.map((r) => `- ${r.label}: ${r.text}${r.recorded ? ` ${provenanceText(r.origin)}` : ''}`);

export function toPlainTextSummary(s: ClinicalSummary, o: TextOptions): string {
  const p = s.patient;
  const out: string[] = [
    `VERTRAULICH – ${o.demo ? 'DEMO, ERFUNDENE DATEN – ' : ''}Patientenakte (Auszug, nur lesen)`,
    `Patient/in: ${p.name} · geb. ${p.birthText}${p.age !== null ? ` (${p.age} Jahre)` : ''}`,
    `Erstellt: ${o.printedAt} · Zeitraum Beschwerden: ${s.from.split('-').reverse().join('.')} – ${s.to.split('-').reverse().join('.')}`,
    `Freigabe: ${s.share.areas.join(', ')} · gültig bis ${s.share.validUntil}`,
    `Herkunft: ${(Object.keys(PROVENANCE_SHORT) as ProvenanceKind[]).map((k) => `[${PROVENANCE_SHORT[k]}] ${PROVENANCE_LABEL[k]}`).join(' · ')}`,
    '',
    'CAVE (sicherheitsrelevant)',
    ...triText('Allergien/Unverträglichkeiten', s.cave.allergies, 'keine bekannt'),
    ...triText('Gerinnungshemmer', s.cave.anticoagulants, 'keine'),
    ...triText('Implantate', s.cave.implants, 'keine'),
    ...(s.cave.pregnancy ? facts([s.cave.pregnancy]) : []),
    ...facts(s.cave.directives),
    '',
    '1. ANLASS UND FRAGEN',
    `- Anlass: ${s.visit.reason ?? 'nicht erfasst'}`,
    ...(s.visit.questions.length ? s.visit.questions.map((q, i) => `- Frage ${i + 1}: ${q}`) : ['- Fragen: nicht erfasst']),
    ...(s.visit.lastVisit ? [`- Letzter Termin: ${s.visit.lastVisit.whenText} – ${s.visit.lastVisit.title}`] : []),
    '',
    '2. JETZIGE BESCHWERDEN (Patientenangabe, Tagebuch)',
    ...(s.complaints.length
      ? s.complaints.slice(0, 6).map((c) =>
          [
            `- ${c.featureText} ${c.regionText}: ${c.days} Tage mit Angabe, ${c.avgText}, höchstens ${c.maxText}`,
            c.onsetText,
            c.qualities.length ? `Charakter: ${c.qualities.join(', ')}` : '',
            c.patternText ? `Muster: ${c.patternText}` : '',
            c.daytime.length ? `Tageszeit: ${c.daytime.join(', ')}` : '',
            c.worse.length ? `stärker bei: ${c.worse.join(', ')}` : '',
            c.better.length ? `geringer bei: ${c.better.join(', ')}` : '',
            c.radiatesText ? `Ausstrahlung: ${c.radiatesText}` : '',
            c.companions.length ? `Begleitbeschwerden: ${c.companions.join(', ')}` : '',
            c.flares ? `Schübe: ${c.flares}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        )
      : [s.diaryDays ? '- keine Beschwerden im Zeitraum eingetragen' : '- Tagebuch im Zeitraum nicht geführt']),
    ...(s.medications.diaryUse.length ? [`- Bedarfsmedikation laut Tagebuch: ${s.medications.diaryUse.map((m) => `${m.name} an ${m.days} Tagen`).join(', ')}`] : []),
    '',
    '3. VORGESCHICHTE',
    ...list('Chronische Erkrankungen und Diagnosen (wie angegeben/dokumentiert)', s.history.conditions),
    ...list('Operationen und Eingriffe', s.history.surgeries),
    ...list('Unfälle, Brüche, Verletzungen', s.history.injuries),
    ...list('Krankenhaus, Reha', s.history.stays),
    ...(s.history.other.length ? list('Weitere Untersuchungen und Behandlungen', s.history.other) : []),
    '',
    '4. MEDIKATION',
    ...(s.medications.state.state === 'none'
      ? [`Aktuelle Medikation: keine (Angabe vom ${s.medications.state.atText}) ${provenanceText(s.medications.state.origin)}`]
      : s.medications.state.state === 'unrecorded'
        ? ['Aktuelle Medikation: NICHT ERFASST']
        : [...list('Dauermedikation', s.medications.regular, 'keine erfasst'), ...list('Bedarfsmedikation', s.medications.asNeeded, 'keine erfasst'), ...list('Nahrungsergänzung', s.medications.supplements, 'keine erfasst')]),
    ...(s.medications.past.length ? list('Frühere Medikation', s.medications.past) : []),
    '',
    '5. BEFUNDE, LABOR, VITALWERTE',
    ...(s.findings.labs.length
      ? s.findings.labs.map((l) => `- ${l.name}: ${l.values.slice(0, 3).map((v) => `${v.dateText} ${v.text} (${v.position})`).join('; ')} · Referenz des Labors: ${l.rangeText}`)
      : ['- Labor: nicht erfasst']),
    ...list('Dokumente (Verweise)', s.findings.documents),
    ...facts(s.findings.vitals),
    '',
    '6. THERAPIEN',
    ...(s.therapies.length
      ? s.therapies.map((t) => `${line(t.item)}${t.sessions.length ? ` · ${t.sessions.length} Termine erfasst; Wirkung laut Patient: ${t.effects.better}× besser, ${t.effects.same}× unverändert, ${t.effects.worse}× schlechter${t.effects.unclear ? `, ${t.effects.unclear}× unklar` : ''}` : ' · keine einzelnen Termine erfasst'}`)
      : ['- nicht erfasst']),
    '',
    '7. VEGETATIVE ANAMNESE',
    ...facts(s.vegetative),
    '',
    '8. SOZIAL- UND FAMILIENANAMNESE',
    ...facts(s.social),
    ...triText('Familienanamnese (Patientenangabe)', s.family, 'nichts bekannt'),
    '',
    '9. BEHANDELNDE',
    ...(s.careTeam.length ? s.careTeam.map((m) => `- ${m.role}: ${m.name}${m.place ? `, ${m.place}` : ''}${m.lastSeen ? ` – zuletzt ${m.lastSeen}` : ''} ${provenanceText(m.origin)}`) : ['- nicht erfasst']),
  ];
  if (s.inconsistencies.length) out.push('', 'HINWEISE: WIDERSPRÜCHLICHE ANGABEN (nicht korrigiert)', ...s.inconsistencies.map((i) => `- ${i.text}`));
  out.push('', 'Angaben wie erfasst, ohne Diagnose und ohne Bewertung durch die App. „Nicht erfasst“ heißt: keine Angabe, nicht „keine“.', `VERTRAULICH – ${p.name}, geb. ${p.birthText}`);
  return out.join('\n');
}
