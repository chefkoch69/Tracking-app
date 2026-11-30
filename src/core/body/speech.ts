import type { BodyObservation } from '../model/types';

/**
 * Körperstellen aus gesprochenem Text: Region + Seite + Merkmal + Stärke + Umstände.
 * Kopf, Bauch und kalte Hände/Füße erfasst schon das Tagebuch (sonst doppelt) – sie fehlen hier.
 * Keine Stärke wird erfunden: ohne Angabe bleibt sie leer.
 */

const REGION_WORDS: [RegExp, string, boolean][] = [
  // [Muster, Region (ohne Seite), paarig?]
  [/kniekehle/, 'kniekehle', true],
  [/\bknie/, 'knie', true],
  [/schienbein/, 'schienbein', true],
  [/\bwade/, 'wade', true],
  [/knöchel|sprunggelenk/, 'knoechel', true],
  [/fußsohle|fusssohle|\bsohle/, 'fusssohle', true],
  [/\bferse/, 'ferse', true],
  [/\bzehe/, 'zehen', true],
  [/\bfuß\b|\bfüße|\bfuss\b/, 'fuss', true],
  [/oberschenkel/, 'oberschenkel', true],
  [/hüfte|huefte/, 'huefte', true],
  [/leiste/, 'leiste', true],
  [/gesäß|\bpo\b|pobacke/, 'gesaess', true],
  [/steiß|kreuzbein/, 'kreuzbein', false],
  [/unter(?:e[nrs]?)? rücken|rücken unten|lendenwirbel|\bkreuz\b|\blws\b/, 'ruecken-unten', true],
  [/ober(?:e[nrs]?)? rücken|rücken oben|schulterblatt|\bbws\b/, 'ruecken-oben', true],
  [/mittler(?:e[nrs]?)? rücken|rücken mitte/, 'ruecken-mitte', true],
  [/\brücken/, 'ruecken-mitte', true],
  [/nacken/, 'nacken', false],
  [/\bhals\b/, 'hals', false],
  [/schulter(?!blatt)/, 'schulter', true],
  [/oberarm/, 'oberarm', true],
  [/ellenbogen|ellbogen/, 'ellenbogen', true],
  [/unterarm/, 'unterarm', true],
  [/handgelenk/, 'handgelenk', true],
  [/\bfinger/, 'finger', true],
  [/\bhand\b|\bhände/, 'hand', true],
  [/\bbrust/, 'brust', true],
];

const FEATURE_WORDS: [RegExp, string][] = [
  [/verriss|verdreht|verstaucht|gezerrt|zerrung|umgeknickt|verletzt|prellung|gestoßen|aufgeschürft/, 'verletzung'],
  [/kribbel|taub|eingeschlafen|ameisenlaufen/, 'kribbeln'],
  [/verspann|steif|hart\b|blockiert/, 'verspannung'],
  [/geschwollen|schwellung|angeschwollen/, 'schwellung'],
  [/juck/, 'jucken'],
  [/ausschlag|pickel|ekzem|hautausschlag|rötung|gerötet|\bhaut\b/, 'haut'],
  [/\bkalt|kälte|friere|eiskalt/, 'kaelte'],
  [/schmerz|weh\b|wehtut|tut weh|tat weh|wehgetan|stich|sticht|zieht|ziehen|brennt|pocht/, 'schmerz'],
];

const CONTEXT_WORDS: [RegExp, string][] = [
  [/nach dem (?:aufwachen|schlafen|aufstehen)|beim aufwachen|in der früh|seit dem aufwachen|heute morgen|morgens/, 'nach dem Aufwachen'],
  [/plötzlich|auf einmal/, 'plötzlich'],
  [/verriss|verdreht|umgeknickt|verstaucht/, 'verrissen / verdreht'],
  [/gestoßen|gefallen|angeschlagen/, 'gestoßen / gefallen'],
  [/sport|training|laufen gewesen|fitness/, 'nach Sport'],
  [/sitzen|gesessen/, 'nach langem Sitzen'],
  [/bei bewegung|beim gehen|beim laufen|beim bücken|beim heben|treppe/, 'bei Bewegung'],
  [/in ruhe|im liegen|beim liegen/, 'in Ruhe'],
  [/schon länger|seit tagen|seit wochen|häufiger|immer wieder|wieder\b/, 'schon länger'],
];

/** Stärke: „vier von zehn“, „stark“, „leicht“ … – sonst leer. */
const NUM: Record<string, number> = { eins: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
function level(c: string): number | undefined {
  const m = c.match(/\b(\d{1,2}|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\s*(?:von|\/|aus)\s*(?:10|zehn)\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
    return n <= 2 ? 0.5 : n <= 4 ? 1 : n <= 6 ? 2 : 3;
  }
  if (/\b(sehr stark|extrem\w*|heftig\w*|schlimm\w*|stark\w*|massiv\w*|unerträglich\w*|richtig)\b/.test(c)) return 3;
  if (/\b(kaum|minimal\w*|ganz leicht\w*|sehr leicht\w*|ein bisschen|bisschen)\b/.test(c)) return 0.5;
  if (/\b(mittel\w*|ziemlich|deutlich\w*|spürbar\w*)\b/.test(c)) return 2;
  if (/\b(leicht\w*|etwas)\b/.test(c)) return 1;
  return undefined;
}

export function parseBodySpeech(input: string): BodyObservation[] {
  const out: BodyObservation[] = [];
  const text = input.toLocaleLowerCase('de-DE');
  for (const sentence of text.split(/[.!?\n]+/)) {
    // Satzteile: „und“ trennt nur, wenn danach eine neue Körperstelle kommt
    const chunks = sentence.split(/,|;|\s+aber\s+|\s+außerdem\s+/).map((c) => c.trim()).filter(Boolean);
    let carry: { regions: string[]; context: string[] } | null = null;
    for (const c of chunks) {
      const regions: string[] = [];
      const right = /\brechts\b|\brechte[nrs]?\b/.test(c);
      const left = /\blinks\b|\blinke[nrs]?\b/.test(c);
      const both = /\bbeide[nrs]?\b|beidseitig/.test(c);
      for (const [re, base, paired] of REGION_WORDS) {
        if (!re.test(c)) continue;
        if (regions.some((r) => r.startsWith(base))) continue;
        // „unterer Rücken“ nicht zusätzlich als „Rücken“
        if (base === 'ruecken-mitte' && regions.some((r) => r.startsWith('ruecken'))) continue;
        if (!paired) regions.push(base);
        else if (right && !left && !both) regions.push(`${base}-r`);
        else if (left && !right && !both) regions.push(`${base}-l`);
        else regions.push(`${base}-r`, `${base}-l`);
      }
      const features = FEATURE_WORDS.filter(([re]) => re.test(c)).map(([, f]) => f);
      const context = CONTEXT_WORDS.filter(([re]) => re.test(c)).map(([, x]) => x);
      const lv = level(c);
      const regs = regions.length ? regions : carry?.regions ?? [];
      if (!regs.length || !features.length) {
        // „…, ungefähr vier von zehn“: Stärke im nächsten Satzteil gehört zur eben genannten Stelle
        if (!features.length && lv !== undefined && carry)
          for (const o of out) if (carry.regions.includes(o.region) && o.level === undefined && o.feature !== 'verletzung' && o.feature !== 'haut') o.level = lv;
        // „…, seit dem Aufwachen“: Umstand im nächsten Satzteil gehört ebenfalls zur eben genannten Stelle
        if (!features.length && !regions.length && context.length && carry)
          for (const o of out) if (carry.regions.includes(o.region)) o.context = [...new Set([...(o.context ?? []), ...context])];
        if (regions.length) carry = { regions, context };
        continue;
      }
      for (const region of regs)
        for (const feature of new Set(features)) {
          // Kalte Hände/Füße erfasst das Tagebuch (Kälte + „Wo kalt?“)
          if (feature === 'kaelte' && /^(hand|finger|fuss|zehen)-/.test(region)) continue;
          const o: BodyObservation = { region, feature };
          const lvl = feature === 'verletzung' || feature === 'haut' ? undefined : lv;
          if (lvl !== undefined) o.level = lvl;
          const ctx = [...new Set([...(regions.length ? [] : carry?.context ?? []), ...context])];
          if (ctx.length) o.context = ctx;
          if (!out.some((x) => x.region === o.region && x.feature === o.feature)) out.push(o);
        }
      carry = { regions: regs, context };
    }
  }
  return out;
}
