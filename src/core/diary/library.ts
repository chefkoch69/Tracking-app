/**
 * Bibliothek zum Suchen: Beschwerden und Maßnahmen („Was hilft dir?“).
 * Alles hier ist nur ein Vorschlag – eigene Begriffe lassen sich jederzeit anlegen.
 */

export interface LibItem {
  label: string;
  /** Symbol (Doodle-Name) */
  icon?: string;
  /** weitere Suchwörter */
  alias?: string[];
}

export const SYMPTOM_LIBRARY: LibItem[] = [
  { label: 'Schwindel', icon: 'cloud', alias: ['schwindlig', 'gleichgewicht', 'vertigo'] },
  { label: 'Ohrenschmerz', icon: 'ear', alias: ['ohr'] },
  { label: 'Kieferschmerz', icon: 'mouth', alias: ['kiefer', 'zähne knirschen', 'cmd'] },
  { label: 'Nackenschmerz', icon: 'head', alias: ['nacken', 'hals'] },
  { label: 'Rückenschmerz', icon: 'walk', alias: ['rücken', 'kreuz', 'ischias'] },
  { label: 'Gelenkschmerz', icon: 'walk', alias: ['gelenk', 'knie', 'schulter', 'hüfte'] },
  { label: 'Muskelschmerz', icon: 'walk', alias: ['muskel', 'muskelkater'] },
  { label: 'Steifheit', icon: 'walk', alias: ['steif', 'morgensteifigkeit'] },
  { label: 'Halsschmerz', icon: 'mouth', alias: ['hals', 'schlucken'] },
  { label: 'Schluckbeschwerden', icon: 'mouth', alias: ['schlucken'] },
  { label: 'Husten', icon: 'mouth' },
  { label: 'Schnupfen', icon: 'nose', alias: ['laufende nase', 'niesen'] },
  { label: 'Atemnot', icon: 'nose', alias: ['luftnot', 'kurzatmig'] },
  { label: 'Herzklopfen', icon: 'heart', alias: ['herzrasen', 'herzstolpern', 'puls'] },
  { label: 'Brustschmerz', icon: 'heart', alias: ['brust', 'rippen'] },
  { label: 'Sodbrennen', icon: 'belly', alias: ['reflux', 'aufstoßen', 'magen'] },
  { label: 'Blähungen', icon: 'belly', alias: ['bauch', 'luft', 'gase'] },
  { label: 'Völlegefühl', icon: 'belly', alias: ['satt', 'aufgebläht'] },
  { label: 'Durchfall', icon: 'toilet', alias: ['dünn'] },
  { label: 'Verstopfung', icon: 'toilet', alias: ['hart'] },
  { label: 'Erbrechen', icon: 'nausea', alias: ['übergeben', 'brechen'] },
  { label: 'Appetitlosigkeit', icon: 'plate', alias: ['kein appetit', 'hunger'] },
  { label: 'Heißhunger', icon: 'plate', alias: ['hunger', 'süß'] },
  { label: 'Durst', icon: 'cup' },
  { label: 'Fieber', icon: 'zap', alias: ['temperatur', 'erhöht'] },
  { label: 'Schüttelfrost', icon: 'cold', alias: ['frieren'] },
  { label: 'Schwitzen', icon: 'zap', alias: ['nachtschweiß', 'schweiß'] },
  { label: 'Hitzewallungen', icon: 'zap', alias: ['hitze'] },
  { label: 'Hautausschlag', icon: 'puzzle', alias: ['ausschlag', 'rötung', 'ekzem', 'haut'] },
  { label: 'Juckreiz', icon: 'puzzle', alias: ['jucken'] },
  { label: 'Kribbeln / Taubheit', icon: 'zap', alias: ['kribbeln', 'taub', 'ameisenlaufen'] },
  { label: 'Zittern', icon: 'zap', alias: ['tremor'] },
  { label: 'Unruhige Beine', icon: 'walk', alias: ['restless legs', 'beine'] },
  { label: 'Lichtempfindlich', icon: 'sun', alias: ['licht', 'blendung'] },
  { label: 'Lärmempfindlich', icon: 'ear', alias: ['geräusch', 'laut'] },
  { label: 'Sehstörung', icon: 'puzzle', alias: ['doppelbilder', 'flimmern', 'verschwommen', 'augen'] },
  { label: 'Augen trocken', icon: 'puzzle', alias: ['augen'] },
  { label: 'Benommenheit', icon: 'cloud', alias: ['nebel im kopf', 'brain fog', 'konzentration'] },
  { label: 'Konzentrationsprobleme', icon: 'cloud', alias: ['konzentration', 'vergesslich'] },
  { label: 'Schlafprobleme', icon: 'bed', alias: ['einschlafen', 'durchschlafen', 'schlaflos'] },
  { label: 'Unruhe', icon: 'zap', alias: ['nervös', 'zappelig'] },
  { label: 'Angst', icon: 'cloud', alias: ['panik', 'sorgen'] },
  { label: 'Niedergeschlagen', icon: 'cloud', alias: ['traurig', 'depressiv', 'stimmung'] },
  { label: 'Gereiztheit', icon: 'zap', alias: ['gereizt', 'wut'] },
  { label: 'Stress', icon: 'zap' },
  { label: 'Blasenbeschwerden', icon: 'toilet', alias: ['harndrang', 'brennen beim wasserlassen'] },
  { label: 'Regelschmerz', icon: 'belly', alias: ['periode', 'menstruation'] },
  { label: 'Geschwollene Lymphknoten', icon: 'puzzle', alias: ['lymphknoten'] },
  { label: 'Mundtrockenheit', icon: 'mouth', alias: ['trockener mund'] },
];

export const HELPER_LIBRARY: LibItem[] = [
  { label: 'Wärmflasche', icon: 'cup', alias: ['wärme', 'heizkissen'] },
  { label: 'Kühlpack', icon: 'cold', alias: ['kühlen', 'eis'] },
  { label: 'Hingelegt', icon: 'bed', alias: ['pause', 'ausruhen'] },
  { label: 'Nickerchen', icon: 'bed', alias: ['schläfchen', 'mittagsschlaf'] },
  { label: 'Spaziergang', icon: 'walk', alias: ['gehen', 'draußen', 'frische luft'] },
  { label: 'Dehnen', icon: 'walk', alias: ['stretching', 'yoga'] },
  { label: 'Sport', icon: 'walk', alias: ['training', 'radfahren', 'laufen'] },
  { label: 'Atemübung', icon: 'nose', alias: ['atmen', 'atemübungen'] },
  { label: 'Meditation', icon: 'sprout', alias: ['achtsamkeit', 'entspannung'] },
  { label: 'Bad / Dusche', icon: 'cup', alias: ['baden', 'duschen', 'warm'] },
  { label: 'Massage', icon: 'walk', alias: ['massieren', 'faszienrolle'] },
  { label: 'Tee', icon: 'cup', alias: ['kamille', 'fenchel', 'pfefferminz', 'ingwer'] },
  { label: 'Wasser getrunken', icon: 'cup', alias: ['trinken', 'viel getrunken'] },
  { label: 'Nasenspülung', icon: 'nose', alias: ['nase spülen', 'salzwasser'] },
  { label: 'Nasenpflaster', icon: 'nose' },
  { label: 'Musik', icon: 'ear', alias: ['hören'] },
  { label: 'Handy weggelegt', icon: 'moon', alias: ['bildschirm', 'pause vom handy'] },
  { label: 'Früh ins Bett', icon: 'moon', alias: ['schlafen'] },
  { label: 'Kleine Mahlzeit', icon: 'plate', alias: ['wenig gegessen', 'leicht gegessen'] },
  { label: 'Laktosefrei gegessen', icon: 'plate', alias: ['ohne milch'] },
  { label: 'Glutenfrei gegessen', icon: 'plate', alias: ['ohne weizen'] },
  { label: 'Frische Luft', icon: 'sun', alias: ['lüften', 'fenster'] },
  { label: 'Mit jemandem geredet', icon: 'heart', alias: ['freund', 'familie', 'telefoniert'] },
  { label: 'Physiotherapie', icon: 'stethoscope', alias: ['physio'] },
  { label: 'Akupressur', icon: 'stethoscope' },
];

const norm = (s: string) => s.trim().toLocaleLowerCase('de-DE');

/** Sucht in einer Liste (Name und Suchwörter), eigene/bereits benutzte Begriffe zuerst. */
export function searchLibrary(query: string, lib: LibItem[], own: string[] = []): LibItem[] {
  const q = norm(query);
  const ownItems: LibItem[] = own.filter((o) => !lib.some((l) => norm(l.label) === norm(o))).map((label) => ({ label }));
  const all = [...ownItems, ...lib];
  if (!q) return all;
  const starts = all.filter((i) => norm(i.label).startsWith(q));
  const contains = all.filter((i) => !starts.includes(i) && (norm(i.label).includes(q) || i.alias?.some((a) => norm(a).includes(q))));
  return [...starts, ...contains];
}
