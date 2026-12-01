/**
 * D-009 und Medizinprodukterecht: Die Arztansicht formuliert keine Diagnose, keine Ursache und keine
 * Empfehlung. Diese Liste prüft Texte der Ansicht (Unit- und Browser-Tests). Ein Treffer ist ein Fehler.
 * Begriffe aus Patientenangaben oder Dokumenten (z. B. eine dokumentierte Diagnose) sind keine
 * App-Aussage – darum wird nur gegen erzeugte Texte und die Oberfläche geprüft, nicht gegen Demo-Inhalte.
 */
export const DIAGNOSIS_LANGUAGE: { pattern: RegExp; why: string }[] = [
  { pattern: /\bverdacht\b/i, why: 'Verdachtsdiagnose' },
  { pattern: /\bdeutet (auf|darauf)\b/i, why: 'Deutung' },
  { pattern: /\bspricht (für|gegen)\b/i, why: 'Deutung' },
  { pattern: /\bwahrscheinlich\b/i, why: 'Wahrscheinlichkeitsaussage' },
  { pattern: /\bvermutlich\b/i, why: 'Vermutung' },
  { pattern: /\b(ursache|ursächlich|verursacht|ausgelöst durch)\b/i, why: 'Kausalität' },
  { pattern: /\bweil\b/i, why: 'Kausalität' },
  { pattern: /\brisiko\b/i, why: 'Risikobewertung' },
  { pattern: /\bred flags?\b/i, why: 'Warnlogik' },
  { pattern: /\b(warnung|alarm|gefährlich|bedenklich|besorgniserregend)\b/i, why: 'Bewertung' },
  { pattern: /\b(empfehl\w*|sollte\w*|raten zu|abklären)\b/i, why: 'Empfehlung' },
  { pattern: /\b(auffällig\w*|pathologisch\w*|unauffällig\w*)\b/i, why: 'Bewertung' },
  { pattern: /\bdiagnose:/i, why: 'App-Diagnose' },
];

export function findDiagnosisLanguage(text: string): { match: string; why: string }[] {
  const out: { match: string; why: string }[] = [];
  for (const { pattern, why } of DIAGNOSIS_LANGUAGE) {
    const m = text.match(pattern);
    if (m) out.push({ match: m[0], why });
  }
  return out;
}
