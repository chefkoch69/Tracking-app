import { describe, expect, it } from 'vitest';
import { dayViewPath, parseRoute } from '../../app/router';

/**
 * V-29: Adressen der App, auch alte Links aus Benachrichtigungen, Lesezeichen und Kurzbefehlen.
 * Eine Adresse, die heute funktioniert, muss weiter auf dieselbe Seite führen.
 */
describe('parseRoute', () => {
  it('leerer Hash und Startseite führen zu „Heute“', () => {
    expect(parseRoute('')).toEqual({ name: 'dashboard', day: undefined });
    expect(parseRoute('#')).toEqual({ name: 'dashboard', day: undefined });
    expect(parseRoute('#/')).toEqual({ name: 'dashboard', day: undefined });
    expect(parseRoute('#/gibt-es-nicht')).toEqual({ name: 'dashboard', day: undefined });
  });

  it('„Heute“ an einem Tag: nur gültige Tagesangaben werden übernommen', () => {
    expect(parseRoute('#/?d=2026-03-28')).toEqual({ name: 'dashboard', day: '2026-03-28' });
    expect(parseRoute('#/?d=Unsinn')).toEqual({ name: 'dashboard', day: undefined });
    expect(parseRoute('#/?d=2026-3-28')).toEqual({ name: 'dashboard', day: undefined });
  });

  it('Verlauf und alte Links /data?d= sowie /trends', () => {
    expect(parseRoute('#/data')).toEqual({ name: 'data' });
    expect(parseRoute('#/data?d=2026-03-28')).toEqual({ name: 'dashboard', day: '2026-03-28' });
    expect(parseRoute('#/trends')).toEqual({ name: 'data' });
    // D-028: „Alle Tage“ als Unterseite des Verlaufs
    expect(parseRoute('#/data/tage')).toEqual({ name: 'data', sub: 'tage' });
    expect(parseRoute('#/data/unsinn')).toEqual({ name: 'data' });
    // D-028: lesbarer Name für den Reiter „Verlauf“
    expect(parseRoute('#/verlauf')).toEqual({ name: 'data' });
    expect(parseRoute('#/verlauf/tage')).toEqual({ name: 'data', sub: 'tage' });
    // D-032: 24-Stunden-Ansicht – vor der alten ?d=-Regel
    expect(parseRoute('#/verlauf/tag?d=2026-12-01&e=x')).toEqual({ name: 'data', sub: 'tag', day: '2026-12-01', entry: 'x' });
    expect(parseRoute('#/data/tag?d=2026-12-01')).toEqual({ name: 'data', sub: 'tag', day: '2026-12-01' });
    expect(parseRoute('#/verlauf/tag')).toEqual({ name: 'data', sub: 'tag' });
    expect(parseRoute('#/verlauf/tag?d=Unsinn')).toEqual({ name: 'data', sub: 'tag' });
    expect(parseRoute('#/verlauf?d=2026-12-01')).toEqual({ name: 'dashboard', day: '2026-12-01' });
    expect(dayViewPath('2026-12-01', 'a b')).toBe('/verlauf/tag?d=2026-12-01&e=a%20b');
  });

  it('festgehalten: /data?d= prüft das Datum NICHT (anders als die Startseite)', () => {
    // Bekannte Abweichung (V-29): ein unsinniger Tag wird unverändert an „Heute“ weitergereicht.
    // Wird router.ts angeglichen, hier auf { name: 'dashboard', day: undefined } ändern.
    expect(parseRoute('#/data?d=Unsinn')).toEqual({ name: 'dashboard', day: 'Unsinn' });
    expect(parseRoute('#/data?d=')).toEqual({ name: 'data' });
  });

  it('Eintragen (now) mit Erzählen, Moment und Uhrzeit', () => {
    expect(parseRoute('#/now')).toEqual({ name: 'now', talk: false, moment: undefined, at: undefined });
    expect(parseRoute('#/now/talk')).toEqual({ name: 'now', talk: true, moment: undefined, at: undefined });
    expect(parseRoute('#/now?m=essen&at=12:30')).toEqual({ name: 'now', talk: false, moment: 'essen', at: '12:30' });
  });

  it('Körper mit Stelle, Merkmal und Vorgeschichte', () => {
    expect(parseRoute('#/body')).toEqual({ name: 'body', region: undefined, feature: undefined });
    expect(parseRoute('#/body?r=knie-l&f=schmerz')).toEqual({ name: 'body', region: 'knie-l', feature: 'schmerz' });
    // D-028: Vorgeschichte ausgeblendet – alte Links öffnen einfach „Körper“
    expect(parseRoute('#/body?v=vorgeschichte')).toEqual({ name: 'body', region: undefined, feature: undefined });
    expect(parseRoute('#/body?v=vorgeschichte&from=mehr')).toEqual({ name: 'body', region: undefined, feature: undefined });
    // D-028: die 3D-Ansicht auch unter #/koerper
    expect(parseRoute('#/koerper?r=knie-l')).toEqual({ name: 'body', region: 'knie-l', feature: undefined });
  });

  it('einfache Seiten', () => {
    expect(parseRoute('#/new')).toEqual({ name: 'new' });
    expect(parseRoute('#/try')).toEqual({ name: 'try' });
    expect(parseRoute('#/arzt')).toEqual({ name: 'doctor' });
    // D-028: Arzttermin unter „Mehr“, alte Links (#/arzt, #/doctor) führen dorthin
    expect(parseRoute('#/mehr/arzt')).toEqual({ name: 'doctor' });
    expect(parseRoute('#/doctor')).toEqual({ name: 'doctor' });
    expect(parseRoute('#/mehr/arzt/blatt')).toEqual({ name: 'doctor', sheet: true });
    expect(parseRoute('#/arzt/blatt')).toEqual({ name: 'doctor', sheet: true });
    expect(parseRoute('#/befunde')).toEqual({ name: 'labs' });
    expect(parseRoute('#/wirkungen')).toEqual({ name: 'impacts' });
  });

  it('Health-Kurzbefehl mit Daten', () => {
    expect(parseRoute('#/health')).toEqual({ name: 'health', payload: undefined });
    expect(parseRoute('#/health?data=eyJhIjoxfQ%3D%3D')).toEqual({ name: 'health', payload: 'eyJhIjoxfQ==' });
  });

  it('Einstellungen und „Mehr“ (alte /settings/…-Links bleiben gültig, /mehr/befunde → Befunde)', () => {
    expect(parseRoute('#/settings')).toEqual({ name: 'settings', sub: undefined });
    expect(parseRoute('#/settings/health')).toEqual({ name: 'settings', sub: 'health' });
    expect(parseRoute('#/mehr')).toEqual({ name: 'settings', sub: undefined });
    expect(parseRoute('#/mehr/reminders')).toEqual({ name: 'settings', sub: 'reminders' });
    expect(parseRoute('#/mehr/befunde')).toEqual({ name: 'labs' });
  });

  it('Tracker-Seiten: Ansicht, Bearbeiten, Eintrag (auch alte Links mit Eintrags-ID und ?d=)', () => {
    expect(parseRoute('#/t/t1')).toEqual({ name: 'tracker', id: 't1', view: undefined });
    expect(parseRoute('#/t/t1/chart')).toEqual({ name: 'tracker', id: 't1', view: 'chart' });
    expect(parseRoute('#/t/t1/edit')).toEqual({ name: 'edit', id: 't1' });
    expect(parseRoute('#/t/t1/entry')).toEqual({ name: 'entry', id: 't1', entryId: undefined, date: undefined });
    expect(parseRoute('#/t/t1/entry/e9?d=2026-03-28')).toEqual({ name: 'entry', id: 't1', entryId: 'e9', date: '2026-03-28' });
    // ohne Tracker-ID gibt es keine Tracker-Seite
    expect(parseRoute('#/t')).toEqual({ name: 'dashboard', day: undefined });
  });

  it('D-028: jede alte Adresse der früheren Reiter führt zu einer der drei Hauptseiten oder ihrer Unterseite', () => {
    // früher: Heute · Verlauf · Körper · Arzt · Mehr – jetzt: Heute · Verlauf (mit 3D) · Mehr (mit Arzttermin)
    const tab = (hash: string) => {
      const r = parseRoute(hash).name;
      if (r === 'dashboard' || r === 'now' || r === 'entry') return 'Heute';
      if (r === 'data' || r === 'body') return 'Verlauf';
      return 'Mehr';
    };
    for (const h of ['#/', '#/now', '#/data?d=2026-03-28']) expect(tab(h), h).toBe('Heute');
    for (const h of ['#/data', '#/trends', '#/body', '#/body?v=vorgeschichte', '#/data/tage', '#/verlauf/tag?d=2026-12-01']) expect(tab(h), h).toBe('Verlauf');
    for (const h of ['#/arzt', '#/doctor', '#/arzt/blatt', '#/settings', '#/settings/data', '#/settings/health', '#/settings/reminders', '#/befunde', '#/wirkungen', '#/try']) expect(tab(h), h).toBe('Mehr');
  });

  it('Hash ohne Schrägstrich und doppelte Schrägstriche', () => {
    expect(parseRoute('#arzt')).toEqual({ name: 'doctor' });
    expect(parseRoute('#//t//t1//edit')).toEqual({ name: 'edit', id: 't1' });
  });
});
