import { describe, expect, it } from 'vitest';
import { findClock, parseSpeech } from '../diary/speech';

describe('Erzählen auswerten', () => {
  it('erfasst ausdrücklich genannten Stress und respektiert Verneinungen', () => {
    expect(parseSpeech('Ich hatte heute Stress.').events).toContain('Stress');
    expect(parseSpeech('Heute Stress gehabt.').events).toContain('Stress');
    expect(parseSpeech('Ich hatte heute keinen Stress.').events).not.toContain('Stress');
  });
  it('Uhrzeiten', () => {
    expect(findClock('um halb acht aufgewacht')).toBe('07:30');
    expect(findClock('um 7 uhr 20')).toBe('07:20');
    expect(findClock('viertel nach sieben')).toBe('07:15');
    expect(findClock('um 6:45')).toBe('06:45');
  });
  it('Morgen', () => {
    const r = parseSpeech('Ich bin um halb acht aufgewacht und gleich aufgestanden. Wecker war auf 7 Uhr. Ich habe schlecht geschlafen.');
    expect(r.wake).toBe('07:30');
    expect(r.values['Gleich aufgestanden?']).toBe('ja, sofort');
    expect(r.values['Wecker gestellt auf']).toBe('07:00');
    expect(r.values['Schlafqualität']).toBe(2);
    expect(r.events).toContain('aufgestanden');
  });
  it('Beschwerden mit Stärke und Details', () => {
    const r = parseSpeech('Ich habe starke Bauchschmerzen, krampfartig im Unterbauch links, nach dem Essen. Kopf ist gut. Leichter Tinnitus links, eher ein Pfeifen. Ein bisschen müde.');
    expect(r.values['Bauchschmerz']).toBe(3);
    expect(r.values['Art der Bauchschmerzen']).toEqual(['krampfartig']);
    expect(r.values['Lokalisation']).toEqual(['5']);
    expect(r.values['Bezug zu Mahlzeiten']).toBe('nach der Mahlzeit');
    expect(r.values['Kopfschmerz']).toBe(0);
    expect(r.values['Tinnitus']).toBe(1);
    expect(r.values['Tinnitus – Ohr']).toBe('links');
    expect(r.values['Tinnitus – Klang']).toEqual(['Pfeifen']);
    expect(r.values['Müdigkeit']).toBe(0.5);
  });
  it('Keine Beschwerden', () => {
    const r = parseSpeech('Keine Übelkeit, kein Kopfweh.');
    expect(r.values['Übelkeit']).toBe(0);
    expect(r.values['Kopfschmerz']).toBe(0);
  });
  it('Essen, Trinken, Medikamente', () => {
    const r = parseSpeech('Zum Frühstück habe ich zwei Brote mit Käse und ein Ei gegessen und einen Kaffee getrunken. Dann habe ich eine Ibuprofen genommen.');
    expect(r.values['Was gegessen?']).toBe('Zwei Brote mit Käse, Ei');
    expect(r.values['Was getrunken?']).toBe('Kaffee');
    expect(r.values['Medikamente']).toBe('Ibuprofen');
    expect(r.events).toEqual(expect.arrayContaining(['gegessen', 'getrunken', 'Medikament genommen']));
  });
  it('Abend', () => {
    const r = parseSpeech('Handy habe ich um 11 weggelegt, mir ist kalt an den Füßen, ziemlich erschöpft.');
    expect(r.values['Handy weggelegt um']).toBe('23:00');
    expect(r.values['Kälteempfinden']).toBe(2);
    expect(r.values['Wo kalt?']).toEqual(['Füße']);
    expect(r.values['Erschöpfung']).toBe(2);
  });
});

describe('Nacht & Nase', () => {
  it('versteht Nase, Mund, Pflaster, Klo und Blut', () => {
    const r = parseSpeech('Mit Nasenpflaster geschlafen, aber es ist abgefallen. Die Nase war links ziemlich zu. Mund total trocken. In der Nacht zweimal aufs Klo. Etwas Blut im Rachen.');
    expect(r.values['Nasenpflaster']).toBe('ja, aber abgefallen');
    expect(r.values['Nase zu']).toBe(2);
    expect(r.values['Nase – welche Seite?']).toBe('links');
    expect(r.values['Mund trocken']).toBe(3);
    expect(r.values['Nachts aufs Klo']).toBe('2×');
    expect(r.values['Blut im Rachen / Nasenbluten']).toBe('etwas Blut im Rachen / Speichel');
  });
});

describe('Bauch pulsierend', () => {
  it('erkennt pulsierende Bauchschmerzen', () => {
    expect(parseSpeech('Bauchweh mittel, pulsierend').values['Art der Bauchschmerzen']).toEqual(['pulsierend']);
  });
});

describe('Nasenbluten', () => {
  it('versteht Seite, Dauer, was getan und Auslöser', () => {
    const r = parseSpeech('Hatte leichtes Nasenbluten rechts, Taschentuch eingeschoben, hat nach ein paar Minuten aufgehört. War vorher mit dem Finger in der Nase, automatisch aus Gewohnheit.');
    expect(r.values['Nasenbluten']).toBe(1);
    expect(r.values['Nasenbluten – Seite']).toBe('rechts');
    expect(r.values['Nasenbluten – was getan?']).toEqual(['Taschentuch / Watte eingeschoben']);
    expect(r.values['Nasenbluten – Dauer']).toBe('unter 5 Min');
    expect(r.values['Nasenbluten – Auslöser']).toEqual(['Finger in der Nase']);
    expect(r.values['Finger in der Nase – warum?']).toEqual(['automatisch / Gewohnheit']);
  });
});

describe('Kopf – feinere Regionen', () => {
  it('erkennt Seite und Bereich', () => {
    expect(parseSpeech('Kopfweh an der Stirn rechts').values['Kopf – wo?']).toEqual(['stirn-r']);
    expect(parseSpeech('Kopfschmerzen hinter dem linken Auge').values['Kopf – wo?']).toEqual(['auge-l']);
    expect(parseSpeech('Kopfweh am Hinterkopf und Nacken').values['Kopf – wo?']).toEqual(['hinterkopf-r', 'hinterkopf-l', 'nacken-r', 'nacken-l']);
    expect(parseSpeech('leichtes Kopfweh an der Stirn').values['Kopf – wo?']).toEqual(['stirn-m']);
  });
});

describe('Kopf – von oben und hinten oben', () => {
  it('versteht schräg oben und hinten oben', () => {
    expect(parseSpeech('Kopfweh schräg hinten oben rechts').values['Kopf – wo?']).toEqual(['top-hr']);
    expect(parseSpeech('Kopfweh oben hinten').values['Kopf – wo?']).toEqual(['top-hm']);
    expect(parseSpeech('Kopfweh schräg oben links').values['Kopf – wo?']).toEqual(['top-l']);
    expect(parseSpeech('Kopfweh am oberen Hinterkopf links').values['Kopf – wo?']).toEqual(['hinterkopf-ol']);
    expect(parseSpeech('Kopfweh oben am Kopf').values['Kopf – wo?']).toEqual(['scheitel']);
  });
});

describe('Kälte mit Situation', () => {
  it('versteht Zehen, seit wann, Zug und Kleidung', () => {
    const r = parseSpeech('Ich sitze im Zug und habe seit einer Stunde kalte Zehen trotz Schuhe, Socken, Skiunterwäsche und Haube.');
    expect(r.values['Kälteempfinden']).toBe(2);
    expect(r.values['Wo kalt?']).toEqual(['Zehen']);
    expect(r.values['Kälte – seit wann?']).toBe('ca. 1 Std');
    expect(r.values['Was machst du gerade?']).toEqual(['sitze (Zug, Büro, Sofa)']);
    expect(r.values['Was hast du an?']).toEqual(expect.arrayContaining(['Schuhe', 'Socken', 'lange Unterwäsche', 'Haube / Mütze']));
  });
});

import { parseBodySpeech } from '../body/speech';
describe('Körperstellen aus Sprache', () => {
  it('erkennt Region, Seite, Merkmal, Stärke und Umstände – erfindet keine Stärke', () => {
    const r = parseBodySpeech('Heute Morgen bin ich aufgewacht und mein unterer Rücken hat auf der linken Seite wehgetan, ungefähr vier von zehn. Das linke Knie ist geschwollen. Ich habe mir den Nacken verrissen.');
    expect(r).toEqual(expect.arrayContaining([
      { region: 'ruecken-unten-l', feature: 'schmerz', level: 1, context: ['nach dem Aufwachen'] },
      { region: 'knie-l', feature: 'schwellung' },
      { region: 'nacken', feature: 'verletzung', context: ['verrissen / verdreht'] },
    ]));
  });
  it('lässt kalte Hände dem Tagebuch und erkennt Kribbeln in beiden Füßen', () => {
    const r = parseBodySpeech('Meine Hände waren eiskalt. Beide Füße kribbeln.');
    expect(r).toEqual([{ region: 'fuss-r', feature: 'kribbeln' }, { region: 'fuss-l', feature: 'kribbeln' }]);
  });
});

describe('Körper-Sprache: Umstände', () => {
  it('Umstand gehört nur zur eigenen Stelle', () => {
    const r = parseBodySpeech('Mein linkes Knie tut weh seit dem Aufwachen, sieben von zehn, und der untere Rücken ist verspannt');
    expect(r.find((o) => o.region === 'knie-l')).toMatchObject({ feature: 'schmerz', level: 3, context: ['nach dem Aufwachen'] });
    expect(r.find((o) => o.region === 'ruecken-unten-l')?.context).toBeUndefined();
  });
  it('nachgestellter Umstand', () => {
    const r = parseBodySpeech('rechte Schulter tut weh, nach Sport');
    expect(r[0]).toMatchObject({ region: 'schulter-r', context: ['nach Sport'] });
  });
});

import { parseMeasurements } from '../diary/speech';
describe('Messwerte per Sprache', () => {
  it('erkennt Blutdruck, Fieber, Puls, Gewicht', () => {
    expect(parseMeasurements('Blutdruck war 135 zu 85, Puls 72 und Fieber 38,2. Ich wiege 74,5 Kilo')).toEqual({
      'Blutdruck oben': 135,
      'Blutdruck unten': 85,
      Puls: 72,
      Körpertemperatur: 38.2,
      Gewicht: 74.5,
    });
  });
  it('nichts erfinden', () => {
    expect(parseMeasurements('Mir ist kalt, 2 Grad draußen')).toEqual({});
  });
});
