import { normLabel } from '../fields/labels';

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
  /** Hat eine Körperstelle → Körper öffnet sich (Merkmal-ID aus core/body/features) */
  body?: string;
}

export const SYMPTOM_LIBRARY: LibItem[] = [
  { label: 'Schwindel', icon: 'cloud', alias: ['dizziness', 'schwindlig', 'gleichgewicht', 'vertigo'] },
  { label: 'Ohrenschmerz', icon: 'ear', alias: ['ear ache', 'ohr'], body: 'schmerz' },
  { label: 'Kieferschmerz', icon: 'mouth', alias: ['kiefer', 'zähne knirschen', 'cmd'], body: 'schmerz' },
  { label: 'Nackenschmerz', icon: 'head', alias: ['nacken', 'hals'], body: 'schmerz' },
  { label: 'Rückenschmerz', icon: 'walk', alias: ['back pain', 'rücken', 'kreuz', 'ischias'], body: 'schmerz' },
  { label: 'Gelenkschmerz', icon: 'walk', alias: ['gelenk', 'knie', 'schulter', 'hüfte'], body: 'schmerz' },
  { label: 'Muskelschmerz', icon: 'walk', alias: ['muskel', 'muskelkater'], body: 'schmerz' },
  { label: 'Steifheit', icon: 'walk', alias: ['stiffness', 'steif', 'morgensteifigkeit'], body: 'verspannung' },
  { label: 'Halsschmerz', icon: 'mouth', alias: ['hals', 'schlucken'], body: 'schmerz' },
  { label: 'Schluckbeschwerden', icon: 'mouth', alias: ['schlucken'] },
  { label: 'Husten', icon: 'mouth', alias: ['cough'] },
  { label: 'Schnupfen', icon: 'nose', alias: ['laufende nase', 'niesen'] },
  { label: 'Atemnot', icon: 'nose', alias: ['breathlessness', 'luftnot', 'kurzatmig'] },
  { label: 'Herzklopfen', icon: 'heart', alias: ['palpitations', 'herzrasen', 'herzstolpern', 'puls'] },
  { label: 'Brustschmerz', icon: 'heart', alias: ['chest pain', 'brust', 'rippen'], body: 'schmerz' },
  { label: 'Sodbrennen', icon: 'belly', alias: ['heartburn', 'reflux', 'aufstoßen', 'magen'] },
  { label: 'Blähungen', icon: 'belly', alias: ['bloating', 'bauch', 'luft', 'gase'] },
  { label: 'Völlegefühl', icon: 'belly', alias: ['satt', 'aufgebläht'] },
  { label: 'Durchfall', icon: 'toilet', alias: ['diarrhoea', 'dünn'] },
  { label: 'Verstopfung', icon: 'toilet', alias: ['constipation', 'hart'] },
  { label: 'Erbrechen', icon: 'nausea', alias: ['vomiting', 'übergeben', 'brechen'] },
  { label: 'Appetitlosigkeit', icon: 'plate', alias: ['loss of appetite', 'kein appetit', 'hunger'] },
  { label: 'Heißhunger', icon: 'plate', alias: ['hunger', 'süß'] },
  { label: 'Durst', icon: 'cup' },
  { label: 'Fieber', icon: 'zap', alias: ['fever', 'temperatur', 'erhöht'] },
  { label: 'Schüttelfrost', icon: 'cold', alias: ['chills', 'frieren'] },
  { label: 'Schwitzen', icon: 'zap', alias: ['nachtschweiß', 'schweiß'] },
  { label: 'Hitzewallungen', icon: 'zap', alias: ['hot flush', 'hitze'] },
  { label: 'Hautausschlag', icon: 'puzzle', alias: ['rash', 'ausschlag', 'rötung', 'ekzem', 'haut'], body: 'haut' },
  { label: 'Juckreiz', icon: 'puzzle', alias: ['itching', 'jucken'], body: 'jucken' },
  { label: 'Kribbeln / Taubheit', icon: 'zap', alias: ['numbness', 'kribbeln', 'taub', 'ameisenlaufen'], body: 'kribbeln' },
  { label: 'Zittern', icon: 'zap', alias: ['tremor', 'tremor'] },
  { label: 'Unruhige Beine', icon: 'walk', alias: ['restless legs', 'restless legs', 'beine'] },
  { label: 'Lichtempfindlich', icon: 'sun', alias: ['photophobia', 'licht', 'blendung'] },
  { label: 'Lärmempfindlich', icon: 'ear', alias: ['geräusch', 'laut'] },
  { label: 'Sehstörung', icon: 'puzzle', alias: ['doppelbilder', 'flimmern', 'verschwommen', 'augen'] },
  { label: 'Augen trocken', icon: 'puzzle', alias: ['augen'] },
  { label: 'Benommenheit', icon: 'cloud', alias: ['brain fog', 'nebel im kopf', 'brain fog', 'konzentration'] },
  { label: 'Konzentrationsprobleme', icon: 'cloud', alias: ['konzentration', 'vergesslich'] },
  { label: 'Schlafprobleme', icon: 'bed', alias: ['insomnia', 'einschlafen', 'durchschlafen', 'schlaflos'] },
  { label: 'Unruhe', icon: 'zap', alias: ['restlessness', 'nervös', 'zappelig'] },
  { label: 'Angst', icon: 'cloud', alias: ['anxiety', 'panik', 'sorgen'] },
  { label: 'Niedergeschlagen', icon: 'cloud', alias: ['traurig', 'depressiv', 'stimmung'] },
  { label: 'Gereiztheit', icon: 'zap', alias: ['gereizt', 'wut'] },
  { label: 'Stress', icon: 'zap' },
  { label: 'Blasenbeschwerden', icon: 'toilet', alias: ['harndrang', 'brennen beim wasserlassen'] },
  { label: 'Regelschmerz', icon: 'belly', alias: ['periode', 'menstruation'], body: 'schmerz' },
  { label: 'Geschwollene Lymphknoten', icon: 'puzzle', alias: ['lymphknoten'] },
  { label: 'Mundtrockenheit', icon: 'mouth', alias: ['trockener mund', 'dry mouth'] },
  { label: 'Akuter Schmerz', icon: 'zap', alias: ['acute pain', 'stechend', 'plötzlich'], body: 'schmerz' },
  { label: 'Gliederschmerzen', icon: 'walk', alias: ['aches', 'gliederschmerz', 'alles tut weh', 'grippegefühl'], body: 'schmerz' },
  { label: 'Knöchelschmerz', icon: 'walk', alias: ['ankle pain', 'knöchel', 'sprunggelenk'], body: 'schmerz' },
  { label: 'Kopfschmerz', icon: 'head', alias: ['headache', 'kopfweh', 'kopf'], body: 'schmerz' },
  { label: 'Migräne', icon: 'head', alias: ['migraine', 'aura', 'halbseitig'], body: 'schmerz' },
  { label: 'Knieschmerz', icon: 'walk', alias: ['knee pain', 'knie'], body: 'schmerz' },
  { label: 'Beinschmerz', icon: 'walk', alias: ['leg pain', 'bein', 'oberschenkel', 'wade'], body: 'schmerz' },
  { label: 'Ellenbogenschmerz', icon: 'walk', alias: ['elbow pain', 'ellenbogen', 'tennisarm'], body: 'schmerz' },
  { label: 'Schulterschmerz', icon: 'walk', alias: ['shoulder pain', 'schulter'], body: 'schmerz' },
  { label: 'Hüftschmerz', icon: 'walk', alias: ['hip pain', 'hüfte'], body: 'schmerz' },
  { label: 'Handgelenkschmerz', icon: 'walk', alias: ['wrist pain', 'handgelenk', 'hand'], body: 'schmerz' },
  { label: 'Fußschmerz', icon: 'walk', alias: ['foot pain', 'fuß', 'ferse', 'fußsohle'], body: 'schmerz' },
  { label: 'Rippenschmerz', icon: 'heart', alias: ['ribcage pain', 'rippen', 'brustkorb'], body: 'schmerz' },
  { label: 'ISG-Schmerz', icon: 'walk', alias: ['si joint pain', 'iliosakralgelenk', 'kreuzbein', 'sacroiliac'], body: 'schmerz' },
  { label: 'Ischias', icon: 'walk', alias: ['sciatica', 'ischiasnerv', 'ausstrahlend ins bein'], body: 'schmerz' },
  { label: 'Bauchschmerz', icon: 'belly', alias: ['stomach ache', 'bauchweh', 'magenschmerz', 'krämpfe'], body: 'schmerz' },
  { label: 'Unterleibsschmerz', icon: 'belly', alias: ['pelvic pain', 'becken', 'unterleib'], body: 'schmerz' },
  { label: 'Zahnschmerz', icon: 'mouth', alias: ['toothache', 'zahn'], body: 'schmerz' },
  { label: 'Krämpfe', icon: 'zap', alias: ['cramps', 'muskelkrampf', 'wadenkrampf'], body: 'verspannung' },
  { label: 'Schwellung', icon: 'puzzle', alias: ['swelling', 'geschwollen', 'ödem', 'wassereinlagerung'], body: 'schwellung' },
  { label: 'Übelkeit', icon: 'nausea', alias: ['nausea', 'schlecht', 'flau'] },
  { label: 'Verdauungsbeschwerden', icon: 'belly', alias: ['indigestion', 'dyspepsie', 'magen drückt'] },
  { label: 'Inkontinenz', icon: 'toilet', alias: ['incontinence', 'blasenschwäche'] },
  { label: 'Müdigkeit / Erschöpfung', icon: 'tired', alias: ['fatigue', 'müde', 'erschöpft', 'kraftlos', 'low energy'] },
  { label: 'Schwäche', icon: 'battery', alias: ['weakness', 'schlapp', 'kraftlos'] },
  { label: 'Verlangsamung', icon: 'walk', alias: ['slow movement', 'langsam', 'träge'] },
  { label: 'Gleichgewichtsstörung', icon: 'cloud', alias: ['disequilibrium', 'wackelig', 'unsicher beim gehen'] },
  { label: 'Verschwommenes Sehen', icon: 'puzzle', alias: ['blurred vision', 'unscharf', 'augen'] },
  { label: 'Doppelbilder', icon: 'puzzle', alias: ['double vision', 'doppelt sehen', 'augen'] },
  { label: 'Ohrgeräusche (Tinnitus)', icon: 'ear', alias: ['tinnitus', 'pfeifen', 'rauschen'] },
  { label: 'Geschmacksverlust', icon: 'mouth', alias: ['loss of taste', 'schmeckt nichts'] },
  { label: 'Geruchsverlust', icon: 'nose', alias: ['loss of smell', 'riecht nichts'] },
  { label: 'Gedächtnisprobleme', icon: 'cloud', alias: ['memory loss', 'vergesslich', 'amnesie'] },
  { label: 'Sprechstörung', icon: 'mouth', alias: ['speech difficulties', 'dysarthrie', 'lallen', 'wortfindung'] },
  { label: 'Krampfanfall', icon: 'zap', alias: ['seizure', 'anfall', 'epilepsie'] },
  { label: 'Dissoziation', icon: 'cloud', alias: ['dissociation', 'neben mir', 'unwirklich'] },
  { label: 'Depression', icon: 'cloud', alias: ['depressiv', 'antriebslos'] },
  { label: 'Panikattacke', icon: 'heart', alias: ['panic attack', 'panik'] },
  { label: 'Stimmungsschwankungen', icon: 'cloud', alias: ['mood swings', 'launisch'] },
  { label: 'Körperbild-Sorgen', icon: 'cloud', alias: ['body dysmorphia', 'körperbild', 'dysmorphophobie'] },
  { label: 'Brustspannen', icon: 'heart', alias: ['breast tenderness', 'brust empfindlich'] },
  { label: 'Nesselsucht', icon: 'puzzle', alias: ['hives', 'urtikaria', 'quaddeln'], body: 'haut' },
  { label: 'Haarausfall', icon: 'head', alias: ['hair loss', 'haare'] },
  { label: 'Nachtschweiß', icon: 'moon', alias: ['night sweats', 'schwitzen nachts'] },
  { label: 'Nasenbluten', icon: 'nosebleed', alias: ['nosebleed'] },
  { label: 'Verstopfte Nase', icon: 'nose', alias: ['nase zu', 'blocked nose'] },
].sort((a, b) => a.label.localeCompare(b.label, 'de-DE'));

/** Einflüsse zum Suchen (FB-05) – was am Tag los war. */
export const INFLUENCE_LIBRARY: LibItem[] = [
  { label: 'Stress', icon: 'zap', alias: ['druck', 'hektik'] },
  { label: 'Streit', icon: 'zap', alias: ['ärger', 'konflikt'] },
  { label: 'Kaffee', icon: 'cup', alias: ['koffein', 'espresso'] },
  { label: 'Alkohol', icon: 'cup', alias: ['bier', 'wein'] },
  { label: 'Zucker / Süßes', icon: 'plate', alias: ['süß', 'schokolade', 'kuchen'] },
  { label: 'Spät gegessen', icon: 'plate', alias: ['abendessen spät'] },
  { label: 'Fettig gegessen', icon: 'plate', alias: ['fett', 'frittiert'] },
  { label: 'Wenig getrunken', icon: 'cup', alias: ['durst', 'wasser'] },
  { label: 'Sport', icon: 'walk', alias: ['training', 'fitness', 'laufen'] },
  { label: 'Viel gesessen', icon: 'walk', alias: ['büro', 'sitzen'] },
  { label: 'Schwer gehoben', icon: 'walk', alias: ['heben', 'tragen'] },
  { label: 'Spaziergang', icon: 'walk', alias: ['gehen', 'draußen'] },
  { label: 'Viel Bildschirm', icon: 'moon', alias: ['handy', 'pc', 'fernsehen'] },
  { label: 'Wenig Schlaf', icon: 'bed', alias: ['müde', 'kurz geschlafen'] },
  { label: 'Wetterwechsel', icon: 'cloud', alias: ['wetter', 'föhn', 'luftdruck'] },
  { label: 'Hitze', icon: 'sun', alias: ['warm', 'sommer'] },
  { label: 'Kälte', icon: 'cold', alias: ['kalt', 'frieren'] },
  { label: 'Reise', icon: 'walk', alias: ['zug', 'auto', 'flug'] },
  { label: 'Arbeit', icon: 'zap', alias: ['job', 'schicht'] },
  { label: 'Zeit mit Freunden', icon: 'heart', alias: ['familie', 'treffen'] },
  { label: 'Allein', icon: 'cloud', alias: ['einsam'] },
  { label: 'Periode', icon: 'belly', alias: ['menstruation', 'regel'] },
  { label: 'Rauchen', icon: 'cloud', alias: ['zigarette'] },
  { label: 'Medikament vergessen', icon: 'pill', alias: ['vergessen'] },
].sort((a, b) => a.label.localeCompare(b.label, 'de-DE'));

export const HELPER_LIBRARY: LibItem[] = [
  { label: 'Wärmflasche', icon: 'sun', alias: ['wärme', 'heizkissen'] },
  { label: 'Kühlpack', icon: 'cold', alias: ['kühlen', 'eis'] },
  { label: 'Hingelegt', icon: 'bed', alias: ['pause', 'ausruhen'] },
  { label: 'Nickerchen', icon: 'bed', alias: ['schläfchen', 'mittagsschlaf'] },
  { label: 'Spaziergang', icon: 'walk', alias: ['gehen', 'draußen', 'frische luft'] },
  { label: 'Dehnen', icon: 'body', alias: ['stretching', 'yoga'] },
  { label: 'Sport', icon: 'walk', alias: ['training', 'radfahren', 'laufen'] },
  { label: 'Atemübung', icon: 'nose', alias: ['atmen', 'atemübungen'] },
  { label: 'Meditation', icon: 'sprout', alias: ['achtsamkeit', 'entspannung'] },
  { label: 'Bad / Dusche', icon: 'sprout', alias: ['baden', 'duschen', 'warm'] },
  { label: 'Massage', icon: 'body', alias: ['massieren', 'faszienrolle'] },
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


/** Sucht in einer Liste (Name und Suchwörter), eigene/bereits benutzte Begriffe zuerst. */
export function searchLibrary(query: string, lib: LibItem[], own: string[] = []): LibItem[] {
  const q = normLabel(query);
  const ownItems: LibItem[] = own.filter((o) => !lib.some((l) => normLabel(l.label) === normLabel(o))).map((label) => ({ label }));
  const all = [...ownItems, ...lib];
  if (!q) return all;
  const starts = all.filter((i) => normLabel(i.label).startsWith(q));
  const contains = all.filter((i) => !starts.includes(i) && (normLabel(i.label).includes(q) || i.alias?.some((a) => normLabel(a).includes(q))));
  return [...starts, ...contains];
}
