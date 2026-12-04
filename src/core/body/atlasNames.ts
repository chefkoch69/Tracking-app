/**
 * Deutsche Namen für die Strukturen der Anatomie-Ebenen (Knochen und Muskeln aus BodyParts3D,
 * englische Namen). Nur zur Anzeige im Namensschild der 3D-Figur – gespeichert wird weiter die
 * Region (D-003). Unbekannte Strukturen liefern `undefined`, dann zeigt die App nur die Region.
 */

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** Genaue Namen (ohne Seite, klein geschrieben) */
const EXACT: Record<string, string> = {
  // Knochen
  atlas: 'Atlas (1. Halswirbel)',
  axis: 'Axis (2. Halswirbel)',
  'body of sternum': 'Brustbein',
  manubrium: 'Brustbein',
  'xiphoid process': 'Brustbein',
  sacrum: 'Kreuzbein',
  clavicle: 'Schlüsselbein',
  scapula: 'Schulterblatt',
  humerus: 'Oberarmknochen',
  radius: 'Speiche',
  ulna: 'Elle',
  scaphoid: 'Kahnbein',
  lunate: 'Mondbein',
  triquetral: 'Dreiecksbein',
  pisiform: 'Erbsenbein',
  trapezium: 'Großes Vieleckbein',
  trapezoid: 'Kleines Vieleckbein',
  capitate: 'Kopfbein',
  hamate: 'Hakenbein',
  'hip bone': 'Hüftbein',
  femur: 'Oberschenkelknochen',
  patella: 'Kniescheibe',
  tibia: 'Schienbein',
  fibula: 'Wadenbein',
  talus: 'Sprungbein',
  calcaneus: 'Fersenbein',
  'cuboid bone': 'Würfelbein',
  'navicular bone of foot': 'Kahnbein',
  mandible: 'Unterkiefer',
  maxilla: 'Oberkiefer',
  'frontal bone': 'Stirnbein',
  'parietal bone': 'Scheitelbein',
  'occipital bone': 'Hinterhauptbein',
  'temporal bone': 'Schläfenbein',
  'zygomatic bone': 'Jochbein',
  'nasal bone': 'Nasenbein',
  'external ear': 'Ohrmuschel',
  // Muskeln
  'pectoralis major': 'Großer Brustmuskel',
  'pectoralis minor': 'Kleiner Brustmuskel',
  deltoid: 'Deltamuskel',
  trapezius: 'Trapezmuskel',
  'biceps brachii': 'Bizeps',
  'triceps brachii': 'Trizeps',
  brachialis: 'Oberarmmuskel',
  brachioradialis: 'Oberarm-Speichen-Muskel',
  coracobrachialis: 'Rabenschnabel-Oberarmmuskel',
  'biceps femoris': 'Zweiköpfiger Oberschenkelmuskel',
  semitendinosus: 'Halbsehnenmuskel',
  semimembranosus: 'Plattsehnenmuskel',
  sartorius: 'Schneidermuskel',
  'rectus femoris': 'Gerader Oberschenkelmuskel',
  'vastus lateralis': 'Äußerer Oberschenkelmuskel',
  'vastus medialis': 'Innerer Oberschenkelmuskel',
  'vastus intermedius': 'Mittlerer Oberschenkelmuskel',
  gracilis: 'Schlanker Muskel',
  'adductor longus': 'Langer Adduktor',
  'adductor brevis': 'Kurzer Adduktor',
  'adductor magnus': 'Großer Adduktor',
  'adductor minimus': 'Kleinster Adduktor',
  pectineus: 'Kammmuskel',
  'gluteus maximus': 'Großer Gesäßmuskel',
  'gluteus medius': 'Mittlerer Gesäßmuskel',
  'gluteus minimus': 'Kleiner Gesäßmuskel',
  piriformis: 'Birnenförmiger Muskel',
  'tensor fasciae latae': 'Schenkelbindenspanner',
  'iliotibial tract': 'Iliotibialband',
  gastrocnemius: 'Zwillingswadenmuskel',
  soleus: 'Schollenmuskel',
  plantaris: 'Fußsohlenspanner',
  popliteus: 'Kniekehlenmuskel',
  'calcaneal tendon': 'Achillessehne',
  'tibialis anterior': 'Vorderer Schienbeinmuskel',
  'tibialis posterior': 'Hinterer Schienbeinmuskel',
  'fibularis longus': 'Langer Wadenbeinmuskel',
  'fibularis brevis': 'Kurzer Wadenbeinmuskel',
  'fibularis tertius': 'Dritter Wadenbeinmuskel',
  'latissimus dorsi': 'Breiter Rückenmuskel',
  'rhomboid major': 'Großer Rautenmuskel',
  'rhomboid minor': 'Kleiner Rautenmuskel',
  'levator scapulae': 'Schulterblattheber',
  'infraspinatus muscle': 'Untergrätenmuskel',
  supraspinatus: 'Obergrätenmuskel',
  subscapularis: 'Unterschulterblattmuskel',
  'teres major': 'Großer Rundmuskel',
  'teres minor': 'Kleiner Rundmuskel',
  'serratus anterior': 'Vorderer Sägemuskel',
  'rectus abdominis': 'Gerader Bauchmuskel',
  'external oblique': 'Äußerer schräger Bauchmuskel',
  'internal oblique': 'Innerer schräger Bauchmuskel',
  'transversus abdominis': 'Querer Bauchmuskel',
  'linea alba': 'Weiße Bauchlinie',
  'quadratus lumborum': 'Quadratischer Lendenmuskel',
  'psoas major': 'Großer Lendenmuskel',
  iliacus: 'Darmbeinmuskel',
  sternocleidomastoid: 'Kopfwender',
  'splenius capitis': 'Riemenmuskel',
  'splenius cervicis': 'Riemenmuskel',
  temporalis: 'Schläfenmuskel',
  frontalis: 'Stirnmuskel',
  'pronator teres': 'Runder Einwärtsdreher',
  'pronator quadratus': 'Viereckiger Einwärtsdreher',
  supinator: 'Auswärtsdreher',
  'palmaris longus': 'Langer Hohlhandmuskel',
  anconeus: 'Ellenbogenmuskel',
  'orbicularis oris': 'Mundringmuskel',
  'external intercostal muscle': 'Zwischenrippenmuskel',
};

/** Muster für Gruppen mit vielen Einzelnamen */
const RULES: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
  [/^(extensor|flexor) (digitorum|hallucis) longus$/, 'Unterschenkelmuskel'],
  [/^intervertebral disk of /, 'Bandscheibe'],
  [/^(\w+) cervical vertebra$/, (m) => `${ORDINAL.indexOf(m[1]) + 1}. Halswirbel`],
  [/^(\w+) thoracic vertebra$/, (m) => `${ORDINAL.indexOf(m[1]) + 1}. Brustwirbel`],
  [/^(\w+) lumbar vertebra$/, (m) => `${ORDINAL.indexOf(m[1]) + 1}. Lendenwirbel`],
  [/^(\w+) rib$/, (m) => `${ORDINAL.indexOf(m[1]) + 1}. Rippe`],
  [/costal cartilage$/, 'Rippenknorpel'],
  [/metacarpal bone$/, 'Mittelhandknochen'],
  [/metatarsal bone$/, 'Mittelfußknochen'],
  [/cuneiform bone$/, 'Keilbein'],
  [/phalanx of (big|second|third|fourth|little) toe$/, 'Zehenknochen'],
  [/phalanx of thumb$/, 'Daumenknochen'],
  [/phalanx of \w+ finger$/, 'Fingerknochen'],
  [/tooth$/, 'Zahn'],
  [/^(cornea|sclera)$/, 'Auge'],
  [/(nasal|alar) cartilage$|nasal concha$|^vomer$|^ethmoid$|^sphenoid bone$|^lacrimal bone$|^palatine bone$/, 'Nase'],
  [/^(iliocostalis|longissimus|spinalis|multifidus|rotatores|semispinalis)\b/, 'Rückenstrecker'],
  [/^scalenus /, 'Treppenmuskel'],
  [/^(rectus capitis|obliquus capitis)/, 'Tiefer Nackenmuskel'],
  [/^(gemellus|obturator|quadratus femoris)/, 'Tiefer Hüftmuskel'],
  [/masseter$/, 'Kaumuskel'],
  [/pterygoid$/, 'Kaumuskel'],
  [/orbicularis oculi$/, 'Augenringmuskel'],
  [/^zygomaticus /, 'Jochbeinmuskel'],
  [/hyoid$|thyroid$/, 'Zungenbeinmuskel'],
  [/serratus posterior/, 'Hinterer Sägemuskel'],
  [/thoracolumbar fascia$/, 'Rückenfaszie'],
  [/ of (left |right )?foot$|hallucis|^flexor digitorum brevis$/, 'Fußmuskel'],
  [/ of (left |right )?hand$|pollicis|interossei|lumbricals|retinaculum/, 'Handmuskel'],
  [/^(extensor|flexor) (carpi|digit|indicis)/, 'Unterarmmuskel'],
];

/** Teile eines Muskels („Clavicular part of …“, „Long head of …“) → Name des ganzen Muskels */
const PART = /^(?:\w+ (?:part|head)) of /;

/**
 * Deutscher Name einer Atlas-Struktur (Knochen oder Muskel), z. B. „Body of sternum“ → „Brustbein“,
 * „Sartorius“ → „Schneidermuskel“. Seite („left“/„right“) und Nummer-Zusätze werden ignoriert.
 */
export function atlasStructureName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const clean = name
    .toLowerCase()
    .replace(/\s*\(\d+\)$/, '')
    .replace(/\b(left|right) /g, '')
    .trim();
  const whole = clean.replace(PART, '');
  if (EXACT[whole]) return EXACT[whole];
  for (const [re, out] of RULES) {
    const m = re.exec(whole);
    if (m) return typeof out === 'string' ? out : out(m);
  }
  return undefined;
}

/** Namensschild: „Brustbein · Brust links“; ohne bekannte Struktur nur die Region. */
export function structureLabel(structure: string | undefined, region: string): string {
  return structure && structure !== region ? `${structure} · ${region}` : region;
}
