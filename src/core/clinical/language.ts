/**
 * D-009 und Medizinprodukterecht: Die Arztansicht formuliert keine Diagnose, keine Ursache und keine
 * Empfehlung. Diese Liste prüft Texte der Ansicht (Unit- und Browser-Tests). Ein Treffer ist ein Fehler.
 * Begriffe aus Patientenangaben oder Dokumenten (z. B. eine dokumentierte Diagnose) sind keine
 * App-Aussage – darum wird nur gegen erzeugte Texte und die Oberfläche geprüft, nicht gegen Demo-Inhalte.
 */
export const DIAGNOSIS_LANGUAGE: { pattern: RegExp; why: string }[] = [
  { pattern: /verdacht|\bV\.\s?a\./i, why: 'Verdachtsdiagnose' },
  { pattern: /\bdiagnose:/i, why: 'App-Diagnose' },
  { pattern: /\b(deutet|hindeut\w*)\b|\bhinweis auf\b|\bspricht (für|gegen)\b|\bpasst zu\b|\btypisch für\b|\bam ehesten\b/i, why: 'Deutung' },
  { pattern: /wahrscheinlich|vermut/i, why: 'Vermutung' },
  { pattern: /ursach|verursach|ausgelöst durch|\bweil\b|\baufgrund\b|\binfolge\b|\bdurch \w+ bedingt\b/i, why: 'Kausalität' },
  { pattern: /risik/i, why: 'Risikobewertung' },
  { pattern: /\bred flags?\b|warn|alarm|\bachtung\b|\bvorsicht\b|gefahr|gefährlich|bedenklich|besorgnis|\bkritisch\w*|\bdringend\w*/i, why: 'Warnlogik / Bewertung' },
  { pattern: /empfehl|\bsollte\w*|\bmuss\b|\bmüssen\b|raten zu|abkl[äa]r|\bausschluss\b/i, why: 'Empfehlung' },
  { pattern: /auffällig|pathologisch|\b(erhöht|erniedrigt)\b|\b(verbessert|verschlechtert)\b/i, why: 'Bewertung' },
  // „besser/schlechter“ nur als Wirkung laut Patient
  { pattern: /(?<!laut Patient[^\n]{0,80})\b(besser|schlechter)\b(?![^\n]{0,20}laut Patient)/i, why: 'Bewertung ohne Zuordnung „laut Patient“' },
];

export function findDiagnosisLanguage(text: string): { match: string; why: string }[] {
  const out: { match: string; why: string }[] = [];
  for (const { pattern, why } of DIAGNOSIS_LANGUAGE) {
    const m = text.match(pattern);
    if (m) out.push({ match: m[0], why });
  }
  return out;
}
