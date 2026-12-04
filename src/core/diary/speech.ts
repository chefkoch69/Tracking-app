import type { FieldValue } from '../model/types';

/**
 * Gesprochenen (oder getippten) Text direkt in der App auswerten – ohne Server, ohne KI.
 * Erkennt Beschwerden mit Stärke, Details (Art, Stelle, Ohr, Klang …), Aufstehen, Schlaf,
 * Wecker, Handy, Essen, Trinken und Medikamente. Ergebnis: Werte nach Feldbezeichnung.
 */

import { parseBodySpeech } from '../body/speech';
import type { BodyObservation } from '../model/types';

export interface SpeechResult {
  /** Körperstellen (Knie links: Schmerz …) für die Körperkarte. */
  body: BodyObservation[];
  /** Werte je Feldbezeichnung (z. B. „Bauchschmerz“ → 3). */
  values: Record<string, FieldValue>;
  /** Aufwachzeit „HH:MM“, falls genannt. */
  wake?: string;
  /** Ereignisse für „Was ist passiert?“. */
  events: string[];
}

const NUM: Record<string, number> = {
  null: 0, eins: 1, ein: 1, eine: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
  dreizehn: 13, vierzehn: 14, fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50,
};
const num = (w: string | undefined): number | null => {
  if (!w) return null;
  if (/^\d+$/.test(w)) return Number(w);
  return NUM[w] ?? null;
};
const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (h: number, m: number) => (h >= 0 && h < 24 && m >= 0 && m < 60 ? `${pad(h)}:${pad(m)}` : null);

/** Uhrzeit aus einem Satzteil: „um 7“, „7:30“, „halb acht“, „viertel nach sieben“, „um 7 Uhr 20“. */
export function findClock(s: string): string | null {
  let m = s.match(/\b(\d{1,2})[:.](\d{2})\b/);
  if (m) return hhmm(+m[1], +m[2]);
  m = s.match(/\bdreiviertel\s+(\w+)/);
  if (m && num(m[1]) !== null) return hhmm((num(m[1])! + 23) % 24, 45);
  m = s.match(/\bhalb\s+(\w+)/);
  if (m && num(m[1]) !== null) return hhmm((num(m[1])! + 23) % 24, 30);
  m = s.match(/\bviertel\s+nach\s+(\w+)/);
  if (m && num(m[1]) !== null) return hhmm(num(m[1])! % 24, 15);
  m = s.match(/\bviertel\s+vor\s+(\w+)/);
  if (m && num(m[1]) !== null) return hhmm((num(m[1])! + 23) % 24, 45);
  m = s.match(/\b(?:um|gegen|ab|auf)\s+(\w+)(?:\s+uhr)?(?:\s+(\w+))?/);
  if (m && num(m[1]) !== null) {
    const min = num(m[2]);
    return hhmm(num(m[1])!, min !== null && min < 60 && !/^(ein|eine|einem)$/.test(m[2] ?? '') ? min : 0);
  }
  m = s.match(/\b(\w+)\s+uhr\b/);
  if (m && num(m[1]) !== null) return hhmm(num(m[1])!, 0);
  return null;
}

// ---------------------------------------------------------------------------
// Beschwerden

interface Symptom {
  label: string;
  re: RegExp;
  /** Satzteile mit diesen Wörtern gehören zu etwas anderem. */
  not?: RegExp;
}

const SYMPTOMS: Symptom[] = [
  { label: 'Übelkeit', re: /übel|mir ist (?:so |ganz |etwas )?schlecht|brechreiz/ },
  { label: 'Würgen / Brechreiz', re: /würg|brechreiz/ },
  { label: 'Erbrechen', re: /erbroch|erbrechen|übergeben|gekotzt/ },
  { label: 'Sodbrennen', re: /sodbrennen|aufstoßen|saures aufstoßen/ },
  { label: 'Bauchschmerz', re: /bauch|magen/, not: /übel|aufgebläht.*getrunken/ },
  { label: 'Kopfschmerz', re: /kopf|migräne|schläfe|stirn|hinterkopf/, not: /erschöpf|konzentr|müde|im kopf erschöpft/ },
  { label: 'Tinnitus', re: /tinnitus|ohr|pfeif|piep|rauscht/ },
  { label: 'Müdigkeit', re: /müde|müdigkeit|schläfrig/ },
  { label: 'Erschöpfung', re: /erschöpf|kaputt|schlapp|ausgelaugt|k\.?\s?o\.?\b|energielos|keine energie|keine kraft/ },
  { label: 'Nase zu', re: /nase\b[^.,;]{0,30}\b(?:zu|verstopft|dicht|frei)\b|verstopfte nase|keine luft durch die nase/ },
  { label: 'Nasenbluten', re: /nasenbluten|nase (?:hat )?(?:ge)?blutet|blut aus der nase/ },
  { label: 'Mund trocken', re: /mund\b[^.,;]{0,30}(?:trocken|ausgetrocknet)|trocken(?:er|en) mund/ },
  { label: 'Halskratzen', re: /hals (?:kratzt|kratzig|wund|tut weh)|halskratzen|halsschmerz/ },
  { label: 'Kälteempfinden', re: /\bkalt|kälte|frier|fröstel/, not: /getrunken|gegessen|wasser|getränk/ },
];

/** Stärke aus einem Satzteil: 0 keine … 3 schwer; null = nichts gesagt. */
function intensity(s: string): number | null {
  if (/nicht (?:mehr |ganz )?(?:so |sehr )?(?:stark|schlimm|arg)/.test(s)) return 1;
  if (/\b(kein|keine|keinen|keiner|nicht|ohne|nichts)\b/.test(s) && !/keine energie|keine kraft/.test(s)) return 0;
  if (/\b(gut|passt|okay|ok|in ordnung|ruhig|weg|normal|fein|super|frei)\b/.test(s) && !/nicht gut/.test(s)) return 0;
  if (/\b(sehr stark|extrem\w*|heftig\w*|schlimm\w*|stark\w*|arg\w*|massiv\w*|unerträglich\w*|richtig|wahnsinnig|total)\b/.test(s)) return 3;
  if (/\b(kaum|minimal\w*|ganz leicht\w*|sehr leicht\w*|ein bisschen|ein bissl|ein wenig|bisschen|bissl)\b/.test(s)) return 0.5;
  if (/\b(mittel\w*|mittler\w*|mäßig\w*|ziemlich|deutlich\w*|einige|spürbar\w*|ganz schön|schon)\b/.test(s)) return 2;
  if (/\b(leicht\w*|etwas|wenig|besser)\b/.test(s)) return 1;
  return null;
}

type Detail = { label: string; options: [RegExp, string][]; multi?: boolean; region?: boolean };

const DETAILS: Record<string, Detail[]> = {
  Bauchschmerz: [
    {
      label: 'Art der Bauchschmerzen',
      multi: true,
      options: [
        [/krampf/, 'krampfartig'],
        [/stech|sticht/, 'stechend'],
        [/drück|drückt/, 'drückend'],
        [/brenn/, 'brennend'],
        [/dumpf/, 'dumpf'],
        [/puls|poch|klopf/, 'pulsierend'],
        [/bläh|völle|aufgebläht|voll\b/, 'Blähungen / Völlegefühl'],
      ],
    },
    {
      label: 'Lokalisation',
      multi: true,
      region: true,
      options: [
        [/oberbauch\s+(?:mitte|in der mitte)|magen/, '1'],
        [/oberbauch\s+rechts|rechts\s+oben/, '2'],
        [/oberbauch\s+links|links\s+oben/, '3'],
        [/unterbauch\s+rechts|rechts\s+unten/, '4'],
        [/unterbauch\s+links|links\s+unten/, '5'],
        [/nabel/, '6'],
      ],
    },
    {
      label: 'Bezug zu Mahlzeiten',
      options: [
        [/nach dem essen|nachdem ich gegessen|nach der mahlzeit/, 'nach der Mahlzeit'],
        [/beim essen|während des essens|während dem essen/, 'während der Mahlzeit'],
        [/vor dem essen|nüchtern|noch nichts gegessen/, 'vor der Mahlzeit (noch nichts gegessen)'],
        [/unabhängig vom essen|ohne bezug/, 'unabhängig'],
      ],
    },
  ],
  Kopfschmerz: [
    {
      label: 'Art der Kopfschmerzen',
      multi: true,
      options: [
        [/drück|drückt/, 'drückend'],
        [/poch|pulsier|hämmer|klopf/, 'pochend / pulsierend'],
        [/stech|sticht/, 'stechend'],
        [/zieh|zieht/, 'ziehend'],
        [/dumpf/, 'dumpf'],
      ],
    },
    // „Kopf – wo?“ wird unten mit Seiten ausgewertet (headRegions)
  ],
  Tinnitus: [
    {
      label: 'Tinnitus – Ohr',
      options: [
        [/beide|beiden/, 'beide'],
        [/links|linke/, 'links'],
        [/rechts|rechte/, 'rechts'],
        [/im kopf/, 'eher im Kopf'],
      ],
    },
    {
      label: 'Tinnitus – Klang',
      multi: true,
      options: [
        [/pfeif/, 'Pfeifen'],
        [/piep/, 'Piepen'],
        [/rausch/, 'Rauschen'],
        [/brumm/, 'Brummen'],
        [/summ/, 'Summen'],
        [/puls|klopf/, 'Pulsieren / Klopfen'],
        [/zisch/, 'Zischen'],
      ],
    },
    {
      label: 'Tinnitus – Verlauf',
      options: [
        [/kommt und geht|mal da mal weg|zwischendurch/, 'kommt und geht'],
        [/schwank|mal mehr mal weniger|mal lauter/, 'schwankend'],
        [/gleich ?bleibend|konstant|durchgehend|die ganze zeit/, 'gleichbleibend'],
      ],
    },
  ],
  Erschöpfung: [
    {
      label: 'Art der Erschöpfung',
      multi: true,
      options: [
        [/körperlich/, 'körperlich'],
        [/konzentr|im kopf|denken/, 'Kopf / Konzentration'],
        [/schwer(?!e)|schweregefühl|bleiern/, 'Schweregefühl'],
        [/schwach|schwäche/, 'Schwäche'],
      ],
    },
  ],
  'Nase zu': [
    {
      label: 'Nase – welche Seite?',
      options: [
        [/beide|beidseitig/, 'beide'],
        [/wechsel/, 'wechselnd'],
        [/links|linke/, 'links'],
        [/rechts|rechte/, 'rechts'],
      ],
    },
  ],
  Nasenbluten: [
    { label: 'Nasenbluten – Seite', options: [[/beide|beidseitig/, 'beide'], [/links|linke/, 'links'], [/rechts|rechte/, 'rechts']] },
    {
      label: 'Nasenbluten – Dauer',
      options: [
        [/hört nicht auf|hörte nicht auf|blutet noch/, 'hört nicht auf'],
        [/kurz|paar minuten|gleich (?:wieder )?aufgehört|schnell aufgehört/, 'unter 5 Min'],
        [/viertelstunde|15 min/, '10–20 Min'],
        [/lang|lange|ewig|halbe stunde/, 'über 20 Min'],
      ],
    },
    {
      label: 'Nasenbluten – was getan?',
      multi: true,
      options: [
        [/taschentuch|watte|eingeschoben|reingesteckt|tampon/, 'Taschentuch / Watte eingeschoben'],
        [/zugedrückt|zusammengedrückt|zugehalten/, 'Nase zugedrückt'],
        [/nach vorne|vorgebeugt/, 'Kopf nach vorne'],
        [/gekühlt|kühl|eis/, 'gekühlt'],
      ],
    },
    {
      label: 'Nasenbluten – Auslöser',
      multi: true,
      options: [
        [/finger|gebohrt|bohren|popel|gekratzt/, 'Finger in der Nase'],
        [/schnäuz|geschneuzt|nase geputzt/, 'Schnäuzen'],
        [/nies/, 'Niesen'],
        [/trocken|heizung/, 'trockene Luft / Heizung'],
        [/nasenspray/, 'Nasenspray'],
        [/anstreng|gebückt|bücken|sport/, 'Anstrengung / Bücken'],
        [/gestoßen|stoß|schlag/, 'Stoß / Verletzung'],
        [/einfach so|von selbst|ohne grund/, 'einfach so'],
      ],
    },
    {
      label: 'Finger in der Nase – warum?',
      multi: true,
      options: [
        [/keine luft|luft bekommen|schlecht luft|zu war|verstopft|atmen/, 'Nase zu / schlecht Luft bekommen'],
        [/kruste|borke|trocken/, 'Krusten / trocken'],
        [/juck/, 'Juckreiz'],
        [/automatisch|gewohnheit|ohne nachzudenken/, 'automatisch / Gewohnheit'],
        [/stress|langeweile|nervös/, 'Stress / Langeweile'],
        [/im schlaf|unbewusst|nachts/, 'im Schlaf / unbewusst'],
      ],
    },
  ],
  Kälteempfinden: [
    {
      label: 'Wo kalt?',
      multi: true,
      options: [
        [/händ|hand/, 'Hände'],
        [/finger/, 'Finger'],
        [/zehe/, 'Zehen'],
        [/füß|fuß|füße/, 'Füße'],
        [/ganze[nr]? körper|überall/, 'ganzer Körper'],
      ],
    },
    {
      label: 'Kälte – seit wann?',
      options: [
        [/mehrere stunden|seit stunden|den ganzen tag|seit dem morgen/, 'mehrere Stunden'],
        [/(?:einer|1) stunde|stunde schon/, 'ca. 1 Std'],
        [/halbe stunde|viertelstunde|20 min|30 min/, '15–30 Min'],
        [/gerade|eben|jetzt erst/, 'gerade eben'],
      ],
    },
    {
      label: 'Was machst du gerade?',
      multi: true,
      options: [
        [/zug|bus|bahn|büro|sofa|sitze|sitzen|im auto/, 'sitze (Zug, Büro, Sofa)'],
        [/liege|im bett/, 'liege'],
        [/stehe|warte/, 'stehe / warte'],
        [/gehe|spazier|unterwegs zu fuß/, 'gehe / bewege mich'],
        [/sport|training/, 'Sport'],
        [/draußen/, 'draußen'],
      ],
    },
    {
      label: 'Was hast du an?',
      multi: true,
      options: [
        [/socke/, 'Socken'],
        [/schuh/, 'Schuhe'],
        [/unterwäsche|skiunterwäsche|schiunterwäsche|thermo/, 'lange Unterwäsche'],
        [/haube|mütze/, 'Haube / Mütze'],
        [/handschuh/, 'Handschuhe'],
        [/jacke/, 'Jacke'],
        [/pulli|pullover/, 'Pullover'],
      ],
    },
    {
      label: 'Kälte – welche Seite?',
      options: [
        [/beide|gleich/, 'beide gleich'],
        [/rechts|rechte/, 'rechts kälter'],
        [/links|linke/, 'links kälter'],
      ],
    },
  ],
};

/** Kopf-Regionen mit Seite: „Stirn rechts“, „hinter dem linken Auge“, „Hinterkopf“ (= beide Seiten). */
function headRegions(c: string): string[] {
  const right = /\brechts\b|\brechte[nrs]?\b/.test(c);
  const left = /\blinks\b|\blinke[nrs]?\b/.test(c);
  const sides = (base: string, both = true) => (right && !left ? [`${base}-r`] : left && !right ? [`${base}-l`] : both ? [`${base}-r`, `${base}-l`] : []);
  const out: string[] = [];
  if (/ganze[nr]? kopf|ganzen kopf|überall/.test(c)) return ['ganz'];
  if (/stirn/.test(c)) out.push(...(right || left ? sides('stirn') : ['stirn-m']));
  if (/schläfe/.test(c)) out.push(...sides('schlaefe'));
  if (/nasenwurzel|zwischen den augen/.test(c)) out.push('nasenwurzel');
  if (/auge/.test(c)) out.push(...sides('auge'));
  if (/wange|nebenhöhle|kieferhöhle/.test(c)) out.push(...sides('wange'));
  if (/kiefer(?!höhle)/.test(c)) out.push(...sides('kiefer'));
  const top = /\boben\b|scheitel/.test(c);
  const back = /hinten|hinterkopf/.test(c);
  const one = (base: string) => (right && !left ? `${base}r` : left && !right ? `${base}l` : `${base}m`);
  if (/obere[nrs]? hinterkopf|hinterkopf oben|oben am hinterkopf/.test(c)) out.push(...sides('hinterkopf-o').map((x) => x.replace('-o-', '-o')));
  else if (top && back) out.push(one('top-h'));
  else if (top && /vorne/.test(c)) out.push(one('top-v'));
  else if (top && /seitlich|seite|schräg/.test(c) && (right || left)) out.push(right ? 'top-r' : 'top-l');
  else if (/scheitel|oben am kopf|oben auf dem kopf|\boben\b/.test(c)) out.push('scheitel');
  else if (/hinterkopf/.test(c)) out.push(...sides('hinterkopf'));
  if (/nacken/.test(c)) out.push(...sides('nacken'));
  if (!out.length && (right || left) && /seite|einseitig/.test(c)) out.push(right ? 'seite-r' : 'seite-l');
  return out;
}

// ---------------------------------------------------------------------------
// Essen, Trinken, Medikamente

const FILLER = new Set(
  (
    'ich hab habe hatte heute gerade eben vorhin grad zum zur zu frühstück frühstücken mittagessen mittag abendessen abend gegessen gefrühstückt ' +
    'getrunken trinke trank esse aß es gab gibt dann noch auch nur morgens mittags abends danach später einen eine ein einem paar genommen eingenommen ' +
    'tablette tabletten mir mich um uhr gegen so also halt jetzt etwa ungefähr was wieder bisher schon vorher ist war es'
  ).split(' '),
);

function cleanItem(s: string): string {
  const words = s
    .replace(/\b(?:um|gegen)\s+\S+(?:\s+uhr)?(?:\s+\d+)?/gi, ' ')
    .replace(/\b\d{1,2}[:.]\d{2}\b(?:\s*uhr)?/gi, ' ')
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w.toLocaleLowerCase('de-DE')));
  return words.join(' ').trim();
}

function items(chunks: string[]): string[] {
  return chunks.map(cleanItem).filter((x) => x.length > 1);
}

const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('de-DE'));

// ---------------------------------------------------------------------------

export function parseSpeech(input: string): SpeechResult {
  const values: Record<string, FieldValue> = {};
  const events = new Set<string>();
  let wake: string | undefined;
  const text = ` ${input.replace(/[„“"]/g, ' ')} `;
  const multi = (label: string, v: string) => {
    const cur = Array.isArray(values[label]) ? (values[label] as string[]) : [];
    if (!cur.includes(v)) values[label] = [...cur, v];
  };
  const food: string[] = [];
  const drinks: string[] = [];
  const meds: string[] = [];
  const measures: string[] = [];

  const sentences = text.split(/[.!?\n]+/);
  let lastSymptom: string | null = null;
  for (const sentence of sentences) {
    const raw = sentence.split(/,|;|\s+und\s+|\s+aber\s+|\s+außerdem\s+|\s+sonst\s+/i).map((c) => c.trim()).filter(Boolean);
    let pending: string[] = [];
    let lastList: string[] | null = null;
    for (const orig of raw) {
      const c = orig.toLocaleLowerCase('de-DE');
      if (/^(?:ich\s+)?hatte\s+(?:heute\s+)?(?:viel\s+)?stress\s*$|^(?:heute\s+)?stress\s+gehabt\s*$/.test(c)) {
        events.add('Stress');
        continue;
      }
      // --- Listen: Essen, Trinken, Medikamente
      const isFood = /gegessen|gefrühstückt|\besse\b|\baß\b|zum frühstück|zu mittag|zum mittagessen|zu abend|zum abendessen/.test(c);
      const isDrink = /getrunken|\btrinke\b|\btrank\b/.test(c);
      const isMed = /genommen|eingenommen|tablette/.test(c) && !/wärmflasche/.test(c);
      if (isFood || isDrink || isMed) {
        const list = isMed ? meds : isDrink && !isFood ? drinks : food;
        list.push(...items([...pending, orig]));
        pending = [];
        lastList = /^(gegessen|getrunken|genommen|gefrühstückt|zum|zu)\b/.test(c) ? list : null;
        events.add(isMed ? 'Medikament genommen' : isDrink && !isFood ? 'getrunken' : 'gegessen');
        continue;
      }
      if (/wärmflasche|hingelegt|spazier|tee getrunken|massiert|entspann|atemübung/.test(c)) {
        const m = c.match(/wärmflasche|hingelegt|spaziergang|spazieren|massiert|entspannt|atemübung/);
        if (m) measures.push(m[0] === 'spazieren' ? 'Spaziergang' : cap(m[0]));
      }

      if (/abgefallen|runtergefallen/.test(c) && values['Nasenpflaster'] && !/pflaster/.test(c)) {
        values['Nasenpflaster'] = 'ja, aber abgefallen';
        continue;
      }
      if (/pflaster/.test(c)) {
        values['Nasenpflaster'] = /ohne|kein/.test(c) ? 'nein' : /abgefallen|runter|weg|verloren/.test(c) ? 'ja, aber abgefallen' : 'ja, noch drauf';
        continue;
      }
      // --- Aufstehen, Schlaf, Wecker, Handy
      if (/aufgestanden|aufgewacht|wach geworden|aufstehen|raus aus dem bett/.test(c)) {
        const t = findClock(c);
        // D-026: Aufwachen und Aufstehen sind zwei Angaben – „um halb 7 aufgestanden“ ist die Aufstehzeit, nicht die Aufwachzeit
        if (t && /aufgewacht|wach geworden/.test(c)) wake = t;
        // „um 7 gleich aufgestanden“: aufgewacht und aufgestanden zur selben Zeit – das ist die Aufwachzeit
        else if (t && /aufgestanden/.test(c)) {
          if (/sofort|gleich|direkt/.test(c)) wake = t;
          else values['Aufgestanden um'] = t;
        }
        if (/aufgestanden|aufgewacht|wach geworden/.test(c)) events.add('aufgestanden');
        if (/sofort|gleich|direkt/.test(c)) values['Gleich aufgestanden?'] = 'ja, sofort';
        else if (/schlummer|snooze|noch.*liegen|liegen (?:ge)?blieben|länger liegen|im bett geblieben/.test(c)) values['Gleich aufgestanden?'] = /schlummer|snooze/.test(c) ? 'nach Schlummern' : 'blieb länger liegen';
        lastList = null;
        continue;
      }
      if (/schlummer|snooze/.test(c)) values['Gleich aufgestanden?'] = 'nach Schlummern';
      if (/geschlafen|schlaf\b|nacht war/.test(c)) {
        const q = /sehr schlecht|kaum|miserabel|furchtbar|katastrophal|gar nicht/.test(c)
          ? 1
          : /sehr gut|super|toll|wunderbar|richtig gut|perfekt/.test(c)
            ? 5
            : /nicht so gut|nicht gut|schlecht|unruhig|oft aufgewacht/.test(c)
              ? 2
              : /\bgut\b/.test(c)
                ? 4
                : /okay|ok\b|geht so|mittel|mittelmäßig|passabel/.test(c)
                  ? 3
                  : null;
        if (q !== null) values['Schlafqualität'] = q;
        lastList = null;
        continue;
      }
      if (/wecker/.test(c)) {
        const t = findClock(c);
        if (t) values['Wecker gestellt auf'] = t;
        continue;
      }
      if (/handy|telefon/.test(c) && /weg|aus|beiseite/.test(c)) {
        const t = findClock(c);
        if (t) {
          const [h, m] = t.split(':').map(Number);
          values['Handy weggelegt um'] = h >= 6 && h <= 11 ? hhmm(h + 12, m)! : t;
        }
        continue;
      }
      if (/schlafen gehe|ins bett|gehe schlafen|schlafen gegangen/.test(c)) events.add('schlafen gegangen');

      // --- Nacht & Nase
      const times = (x: string) => (/drei ?mal|dreimal|öfter|oft|mehrmals|vier|fünf/.test(x) ? '3× oder öfter' : /zwei ?mal|zweimal|2 ?mal|2x/.test(x) ? '2×' : /ein ?mal|einmal|1 ?mal|1x/.test(x) ? '1×' : null);
      if (/klo|toilette|pinkeln|pipi|wc/.test(c) && /nacht|nachts/.test(sentence.toLocaleLowerCase("de-DE"))) {
        values['Nachts aufs Klo'] = /nicht|kein|nie/.test(c) ? 'nein' : (times(c) ?? '1×');
        continue;
      }
      if (/nachts|in der nacht/.test(c) && /aufgewacht|wach geworden|wach gelegen/.test(c)) {
        values['Nachts aufgewacht'] = /nicht|durchgeschlafen/.test(c) ? 'durchgeschlafen' : (times(c) ?? '1×');
        continue;
      }
      if (/durchgeschlafen/.test(c)) values['Nachts aufgewacht'] = 'durchgeschlafen';
      if (/nasenbluten/.test(c) && /nacht|nachts|aufgewacht|morgen/.test(sentence.toLocaleLowerCase('de-DE'))) values['Blut im Rachen / Nasenbluten'] = /kein|nicht/.test(c) ? 'nein' : 'Nasenbluten';
      else if (/blut/.test(c) && /rachen|hals|speichel|spucke|mund|geschluckt/.test(c)) values['Blut im Rachen / Nasenbluten'] = /kein|nicht/.test(c) ? 'nein' : 'etwas Blut im Rachen / Speichel';

      // --- Beschwerden
      let found = false;
      for (const s of SYMPTOMS) {
        if (!s.re.test(c) || s.not?.test(c)) continue;
        if (s.label === 'Übelkeit' && /würg/.test(c) && !/übel/.test(c)) continue;
        if (s.label === 'Bauchschmerz' && /\bnach dem essen\b/.test(c) && !/bauch|magen/.test(c.replace('nach dem essen', ''))) continue;
        const v = intensity(c) ?? (typeof values[s.label] === 'number' ? (values[s.label] as number) : 2);
        values[s.label] = v;
        found = true;
        lastSymptom = s.label;
      }
      // Details zur zuletzt genannten Beschwerde – auch im nächsten Satzteil („es ist krampfartig“).
      const targets = found ? Object.keys(DETAILS).filter((k) => values[k] !== undefined && SYMPTOMS.find((x) => x.label === k)!.re.test(c)) : lastSymptom ? [lastSymptom] : [];
      // Auch was im selben Satz davor stand („Ich sitze im Zug und habe kalte Zehen“)
      const ctx = found && pending.length ? `${pending.join(' ').toLocaleLowerCase('de-DE')} ${c}` : c;
      for (const k of targets) {
        if ((values[k] as number) === 0) continue;
        for (const d of DETAILS[k] ?? []) {
          for (const [re, opt] of d.options) {
            if (!re.test(ctx)) continue;
            if (d.multi) multi(d.label, opt);
            else values[d.label] = opt;
            if (!d.multi) break;
          }
        }
      }
      if (targets.includes('Kopfschmerz') && (values['Kopfschmerz'] as number) > 0) for (const id of headRegions(c)) multi('Kopf – wo?', id);
      if (!found && lastList && !/\b(ist|war|bin|habe|hab|tut|fühl)\b/.test(c)) {
        lastList.push(...items([orig]));
        continue;
      }
      if (!found) pending = [orig];
      else pending = [];
    }
  }

  const join = (xs: string[]) => [...new Set(xs.map(cap))].join(', ');
  if (food.length) values['Was gegessen?'] = join(food);
  if (drinks.length) values['Was getrunken?'] = join(drinks);
  if (meds.length) values['Medikamente'] = join(meds);
  if (measures.length) values['Maßnahmen'] = join(measures);
  if (wake) events.add('aufgestanden');
  // wie im Formular: „ja, sofort“ und eine eigene Aufstehzeit widersprächen sich
  if (values['Gleich aufgestanden?'] === 'ja, sofort') delete values['Aufgestanden um'];
  Object.assign(values, parseMeasurements(input));
  return { values, wake, events: [...events], body: parseBodySpeech(input) };
}

/** Messwerte aus gesprochenem Text: „Blutdruck 130 zu 85“, „Fieber 38,2“, „Puls 72“, „wiege 74,5 Kilo“. */
export function parseMeasurements(input: string): Record<string, number> {
  const t = input.toLocaleLowerCase('de-DE');
  const n = (x: string) => Number(x.replace(',', '.'));
  const out: Record<string, number> = {};
  const bp = t.match(/blutdruck\D{0,12}(\d{2,3})\s*(?:zu|\/|über|auf|:)\s*(\d{2,3})/);
  if (bp) {
    out['Blutdruck oben'] = n(bp[1]);
    out['Blutdruck unten'] = n(bp[2]);
  }
  const temp = t.match(/(?:temperatur|fieber|grad)\D{0,12}(3[4-9](?:[,.]\d)?|4[0-2](?:[,.]\d)?)/) ?? t.match(/(3[5-9](?:[,.]\d)?|4[0-2](?:[,.]\d)?)\s*(?:grad|°)\s*(?:fieber|temperatur)/);
  if (temp) out['Körpertemperatur'] = n(temp[1]);
  const pulse = t.match(/puls\D{0,10}(\d{2,3})/);
  if (pulse && !/ruhepuls/.test(t)) out['Puls'] = n(pulse[1]);
  const weight = t.match(/(?:gewicht|wiege|gewogen)\D{0,12}(\d{2,3}(?:[,.]\d)?)/) ?? t.match(/(\d{2,3}(?:[,.]\d)?)\s*(?:kilo|kg)\b/);
  if (weight && /gewicht|wiege|gewogen|kilo|kg/.test(t)) out['Gewicht'] = n(weight[1]);
  const spo2 = t.match(/(?:sauerstoff|sättigung|spo2)\D{0,12}(\d{2,3})/);
  if (spo2) out['Sauerstoff'] = n(spo2[1]);
  return out;
}
