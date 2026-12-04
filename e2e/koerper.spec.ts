import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/** K1a: Körper (Vorgeschichte seit D-028 ausgeblendet) – nur synthetische Daten. */

test('Jetzt: häufigste Stelle → Stellen-Fenster → Beschwerde hier eintragen', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    const t = data.trackers[0].id;
    const now = Date.now();
    for (let i = 0; i < 4; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
    data.entries.push({ id: 'n1', trackerId: t, timestamp: new Date(now - 86400000).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] });
  });
  await page.reload();
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  // D-028: kein Umschalter Jetzt | Vorgeschichte mehr
  await expect(page.getByRole('heading', { name: 'Körper', level: 1 })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Körper-Ansicht' })).toHaveCount(0);

  const top = page.getByRole('region', { name: 'Häufigste Stellen' });
  await expect(top.getByRole('listitem')).toHaveCount(2);
  await expect(top.getByRole('listitem').first()).toContainText('Knie rechts');
  await expect(top.getByRole('listitem').first()).toContainText('4×');
  // Zeitraum „Heute“: nur der heutige Eintrag
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: 'Heute' }).click();
  await expect(top.getByRole('listitem')).toHaveCount(1);
  // was leuchtet, steht unter der Figur – und passt zu den Einträgen des Zeitraums (Rückmeldung 02.12.)
  await expect(page.locator('.body-lit')).toContainText('Leuchtet (Heute): Knie rechts');
  await expect(page.locator('.body-lit')).not.toContainText('Nacken');
  const b3d = page.locator('.body3d');
  if (await b3d.count()) await expect(b3d).toHaveAttribute('data-marked', 'knie-r');
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '30 T' }).click();
  await shot(page, 'koerper-jetzt');

  await top.getByRole('button', { name: /Knie rechts/ }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(page.getByRole('button', { name: /Weiter|Überspringen/ }).first()).toBeVisible();
});

test('N1: vier Reiter (D-028: Arzttermin unter Mehr), jede Hauptseite in höchstens zwei Tipps', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Körper', 'Mehr']);
  // alle gleich breit und über die ganze Breite (390 px)
  const widths = await bar.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  expect(await bar.getByRole('link').last().evaluate((e) => e.getBoundingClientRect().right)).toBeGreaterThan(390 - 20);

  // D-028: Arzttermin ist die erste Zeile unter „Mehr“ (zwei Tipps)
  await bar.getByRole('link', { name: 'Mehr' }).click();
  await page.locator('.set-row').filter({ hasText: 'Arzttermin' }).click();
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');

  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  // Versionsanzeige: welche Fassung läuft, ist sie die neueste, „App neu laden“
  const version = page.getByRole('region', { name: 'App-Version' });
  await expect(version).toContainText(/Version [0-9a-f]{7}|Version lokal/);
  await expect(version).toContainText('✓ neueste Fassung');
  await expect(version.getByRole('button', { name: 'App neu laden' })).toBeVisible();
  await shot(page, 'mehr');
  for (const [row, heading] of [
    ['Befunde', 'Befunde'],
    ['Armband & Schlaf', null],
    ['Wirkungen', 'Wirkungen'],
    ['Ausprobieren', 'Ausprobieren'],
    ['Erinnerungen', null],
    ['Daten & Sicherung', 'Wo deine Daten liegen'],
  ] as const) {
    await page.goto('/#/mehr');
    await page.getByRole('link', { name: new RegExp(`^${row}`) }).click();
    if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    // Unterseite gehört zum Reiter „Mehr“
    await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  }
  // D-028: die Vorgeschichte ist ausgeblendet – kein Eintrag unter „Mehr“, alte Adresse öffnet „Körper“ ohne sie
  await page.goto('/#/mehr');
  await expect(page.getByRole('link', { name: /Vorgeschichte/ })).toHaveCount(0);
  await page.goto('/#/body?v=vorgeschichte&from=mehr');
  await expect(page.getByRole('heading', { name: 'Körper', level: 1 })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveCount(0);
  await expect(page.locator('.backbar')).toHaveCount(0);
  // alte Adressen funktionieren weiter
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});

test('B2: Beschwerde genau beschreiben – Beginn, Verlauf, schlimmer/besser, Ausstrahlung', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?r=nacken&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow).toContainText('Nacken · Schmerz');
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await expect(flow).toContainText('6/10');
  await flow.getByRole('button', { name: 'Weiter' }).click();
  await flow.getByRole('button', { name: 'ziehend' }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await expect(flow.getByRole('heading', { name: 'Seit wann?' })).toBeVisible();
  await flow.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: 'gestern' }).click();
  await flow.getByLabel(/Uhrzeit/).fill('07:30');
  await expect(flow.locator('.bfl-hint')).toHaveText('seit gestern 07:30');
  await flow.getByRole('button', { name: 'plötzlich' }).click();
  await flow.getByRole('button', { name: 'nach dem Aufwachen' }).click();
  await shot(page, 'b2-seit-wann');
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await expect(flow.getByRole('heading', { name: 'Wie verläuft es?' })).toBeVisible();
  await flow.getByRole('button', { name: 'kommt und geht' }).click();
  await flow.getByRole('group', { name: 'Dauer je Episode' }).getByRole('button', { name: 'Minuten' }).click();
  await flow.getByRole('group', { name: 'Tageszeit' }).getByRole('button', { name: 'morgens' }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await flow.getByRole('group', { name: 'Schlimmer bei' }).getByRole('button', { name: 'Bewegung', exact: true }).click();
  await flow.getByRole('group', { name: 'Besser durch' }).getByRole('button', { name: 'Wärme', exact: true }).click();
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await flow.getByRole('combobox', { name: 'Ausstrahlung hinzufügen' }).selectOption('schulter-r');
  await flow.getByRole('button', { name: 'Weiter' }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();

  const saved = await stored(page);
  const o = saved.entries.at(-1).body[0];
  expect(o).toMatchObject({ region: 'nacken', feature: 'schmerz', score: 6, quality: ['ziehend'], context: ['nach dem Aufwachen'], onset: { time: '07:30', mode: 'sudden' }, pattern: 'episodes', episode: 'minutes', daytime: ['morgens'], worse: ['Bewegung'], better: ['Wärme'], radiates: ['schulter-r'] });

  // Stellen-Fenster zeigt alles in einer Zeile; nächster Eintrag bietet „wie zuletzt“ an
  await expect(page.locator('.rp-history')).toContainText('seit gestern 07:30, plötzlich');
  await expect(page.locator('.rp-history')).toContainText('schlimmer bei Bewegung');
  await expect(page.locator('.rp-history')).toContainText('strahlt aus in Schulter rechts');
  await page.getByRole('button', { name: 'Schmerz', exact: true }).first().click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await flow.getByRole('button', { name: 'Überspringen' }).click();
  await expect(flow.getByRole('heading', { name: 'Wie fühlt es sich an?' })).toBeVisible();
  await flow.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.getByRole('group', { name: 'Beginn' }).getByRole('button', { name: /wie zuletzt: seit gestern/ })).toHaveAttribute('aria-pressed', 'true');
});

test('A2: Arzttermin – Termin, „Das sage ich“ mit seit wann, Fragen abhaken, Vorgeschichte nicht im Blatt', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    const t = data.trackers[0];
    const head = t.fields.find((f: { label: string }) => f.label === 'Kopfschmerz').id;
    const day = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x; };
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (let o = 0; o < 6; o++) data.entries.push({ id: `a${o}`, trackerId: t.id, timestamp: day(o).toISOString(), values: { [head]: 2 } });
    data.entries.push({ id: 'n1', trackerId: t.id, timestamp: day(1).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'schmerz', score: 6, onset: { date: key(day(3)), mode: 'sudden' }, worse: ['Bewegung'] }] });
    data.history = [{ id: 'h1', type: 'injury', title: 'Testverletzung', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' }];
    data.profile = { ...(data.profile ?? {}), questions: 'Kann das vom Nacken kommen?' };
  });
  await page.reload();
  await page.locator('nav.tabbar').getByRole('link', { name: 'Mehr' }).click();
  await page.locator('.set-row').filter({ hasText: 'Arzttermin' }).click();

  // Termin eintragen → Countdown
  const appt = page.getByRole('region', { name: 'Termin' });
  // zehn Tage nach dem festen Testtag (02.12.2026, e2e/helpers.ts)
  await appt.getByLabel('Termin').fill('2026-12-12');
  await expect(appt).toContainText('in 10 Tagen');
  await appt.getByRole('textbox', { name: 'Bei wem' }).fill('Hausarzt');

  const say = page.getByRole('region', { name: 'Das sage ich' });
  await expect(say.getByRole('listitem').filter({ hasText: 'Kopfschmerz' })).toContainText('an 6 von 6 Tagen');
  await expect(say.locator('.doc-say li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('plötzlich');
  await expect(say.locator('.doc-say li').filter({ hasText: 'Nacken · Schmerz' })).toContainText('schlimmer bei Bewegung');

  // Frage hinzufügen und abhaken → abgehakte Fragen stehen nicht im Blatt
  const questions = page.getByRole('region', { name: 'Meine Fragen' });
  await questions.getByRole('textbox', { name: 'Neue Frage' }).fill('Brauche ich Physiotherapie?');
  await questions.getByRole('textbox', { name: 'Neue Frage' }).press('Enter');
  await questions.getByRole('checkbox', { name: 'Kann das vom Nacken kommen?' }).check();
  await shot(page, 'arzt');
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  const report = page.locator('article.report');
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);

  // D-028: Vorgeschichte ausgeblendet – nicht im Blatt, kein Schalter; gespeichert bleibt sie
  await expect(report.getByRole('heading', { name: 'Vorgeschichte' })).toHaveCount(0);
  await expect(report).not.toContainText('Testverletzung');
  await expect(page.getByRole('checkbox', { name: 'Vorgeschichte' })).toHaveCount(0);
  expect((await stored(page)).history.map((h: { id: string }) => h.id)).toEqual(['h1']);

  // bleibt nach Neuladen
  await page.goto('/#/mehr/arzt');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Termin' })).toContainText('in 10 Tagen');
  await expect(page.getByRole('region', { name: 'Termin' }).getByRole('textbox', { name: 'Bei wem' })).toHaveValue('Hausarzt');

  // Datum leeren (iOS „Löschen“) löscht den Termin nicht nebenbei
  await appt.locator('input[type="date"]').fill('');
  await expect(appt).toContainText('in 10 Tagen');

  // „Termin war ✓“: abgehakte Frage fällt weg, offene bleibt – kommt nicht als offene Frage zurück
  await expect(appt).toContainText('abgehakte Fragen weg');
  await appt.getByRole('button', { name: 'Termin war ✓' }).click();
  await expect(questions.locator('.doc-questions li')).toHaveText(['Brauche ich Physiotherapie?✕']);
  await expect(questions.getByRole('checkbox', { name: 'Brauche ich Physiotherapie?' })).not.toBeChecked();
  await expect(appt.getByLabel('Termin')).toHaveValue('');
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  await expect(report.locator('.report-questions li')).toHaveText(['Brauche ich Physiotherapie?']);
});

test('B3: auch Beschwerden ohne Körperstelle (z. B. Übelkeit) genau beschreiben', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('button', { name: 'Beschwerde', exact: true }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click(); // leicht
  const more = log.locator('.qc-details.open');
  await expect(more).toContainText('Übel – genauer');
  await more.getByRole('group', { name: 'Seit wann' }).getByRole('button', { name: 'gestern' }).click();
  await more.getByRole('group', { name: 'Wie angefangen' }).getByRole('button', { name: 'allmählich' }).click();
  await more.getByRole('group', { name: 'Verlauf' }).getByRole('button', { name: 'kommt und geht' }).click();
  await more.getByRole('group', { name: 'Wie lange jeweils' }).getByRole('button', { name: 'Stunden' }).click();
  await more.getByText('Schlimmer bei', { exact: true }).click();
  await more.getByRole('group', { name: 'Schlimmer bei' }).getByRole('button', { name: 'Essen' }).click();
  await more.getByText('Besser durch', { exact: true }).click();
  await more.getByRole('group', { name: 'Besser durch' }).getByRole('button', { name: 'Ruhe' }).click();
  await shot(more, 'b3-uebel');
  await more.getByRole('button', { name: 'Fertig ✓' }).click();
  await expect(log.locator('.qc-details-sum')).toContainText('seit gestern, allmählich');
  await log.getByRole('button', { name: 'Speichern', exact: true }).click();

  const saved = await stored(page);
  const e = saved.entries.at(-1);
  const d = Object.values(e.symptomDetails)[0];
  expect(d).toMatchObject({ onset: { mode: 'gradual' }, pattern: 'episodes', episode: 'hours', worse: ['Essen'], better: ['Ruhe'] });
  // Beschwerdeliste zeigt den angegebenen Beginn statt der gezählten Tage
  await expect(page.getByRole('region', { name: 'Beschwerden' })).toContainText('seit gestern, allmählich');
  // nächster Eintrag bietet „wie zuletzt“ an
  await log.getByRole('button', { name: 'Fertig', exact: true }).click();
  await log.getByRole('button', { name: 'Beschwerde', exact: true }).click();
  await log.getByRole('button', { name: /^Übelkeit/ }).click();
  await expect(log.locator('.qc-details.open').getByRole('button', { name: /wie zuletzt: seit gestern/ })).toBeVisible();
});

test('B3 auch bei Morgen/Abend: Beschwerde genauer, wird gespeichert', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  // die feste Speichern-Leiste unten kann Knöpfe verdecken – vor dem Tippen in die Mitte holen
  const tap = async (l: ReturnType<typeof page.locator>) => {
    await l.waitFor();
    await l.dispatchEvent('click');
  };
  await log.getByRole('tab', { name: /Abend/ }).click();
  await tap(log.getByRole('radio', { name: /^Kopfschmerz: mittel/ }).first());
  await tap(log.getByRole('button', { name: /Kopfschmerz genauer/ }));
  await tap(log.getByRole('group', { name: 'Seit wann' }).getByRole('button', { name: 'heute' }));
  await tap(log.getByRole('group', { name: 'Verlauf' }).getByRole('button', { name: 'dauerhaft da' }));
  await expect(log.getByRole('button', { name: /seit heute · dauerhaft da/ })).toBeVisible();
  await tap(log.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first());
  await expect.poll(async () => ((await stored(page)).entries.length)).toBeGreaterThan(0);
  const e = (await stored(page)).entries.at(-1);
  expect(Object.values(e.symptomDetails)[0]).toMatchObject({ pattern: 'constant' });
});

/**
 * Durchsicht 02.12.: Synthetische Daten, alles relativ zum Tagebuch-Tag (beginnt um 4 Uhr).
 * - heute: Knie rechts 5/10, Wade links 0/10 („keine“), Beispiel-Tracker mit kalten Füßen
 * - kurz vor 4 Uhr (zählt zu gestern): kalte Füße aus dem Tagebuch, rechts kälter
 * - vor 3 Tagen Schulter rechts 8/10, vor 2 Tagen Zehen rechts, genau 7 Kalendertage alt: Nacken
 * - vor 4 Tagen im Tagebuch: „ganzer Körper“ kalt (keine Stelle auf der Figur)
 */
async function seedBody(page: Page) {
  await editData(page, (data) => {
    const t = data.trackers[0];
    const fid = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    const now = new Date();
    const dayStart = new Date(now);
    if (dayStart.getHours() < 4) dayStart.setDate(dayStart.getDate() - 1);
    dayStart.setHours(4, 0, 0, 0);
    const ago = (days: number, h = 12) => { const d = new Date(dayStart); d.setDate(d.getDate() - days); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const demo = { ...t, id: 'demo-t', quick: false, demo: true, name: 'Beispiel (Demo)' };
    data.trackers.push(demo);
    data.entries.push(
      { id: 'knie', trackerId: t.id, timestamp: now.toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }] },
      { id: 'wade', trackerId: t.id, timestamp: now.toISOString(), values: {}, body: [{ region: 'wade-l', feature: 'schmerz', score: 0 }] },
      { id: 'demo1', trackerId: demo.id, timestamp: now.toISOString(), values: { [fid('Kälteempfinden')]: 2, [fid('Wo kalt?')]: ['Hände'] } },
      { id: 'kalt', trackerId: t.id, timestamp: new Date(dayStart.getTime() - 90 * 60000).toISOString(), values: { [fid('Kälteempfinden')]: 2, [fid('Wo kalt?')]: ['Füße'], [fid('Kälte – welche Seite?')]: 'rechts kälter' } },
      { id: 'schulter', trackerId: t.id, timestamp: ago(3), values: {}, body: [{ region: 'schulter-r', feature: 'schmerz', score: 8, level: 3 }] },
      { id: 'zehen', trackerId: t.id, timestamp: ago(2), values: {}, body: [{ region: 'zehen-r', feature: 'kribbeln', level: 1 }] },
      { id: 'nacken', trackerId: t.id, timestamp: ago(7), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] },
      { id: 'ganz', trackerId: t.id, timestamp: ago(4), values: { [fid('Kälteempfinden')]: 1, [fid('Wo kalt?')]: ['ganzer Körper'] } },
    );
  });
  await page.reload();
}

test('Durchsicht: Heute zeigt Beschwerden am Körper wie die Figur', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  // Kachel: stärkste Beschwerde des Tages ist „mittel“ (Knie 5/10), nicht 0
  const tile = page.locator('.tw-tile').filter({ hasText: 'Beschwerden' });
  await expect(tile.locator('.tw-val strong')).toHaveText('2');
  const list = page.getByRole('region', { name: 'Beschwerden' }).first();
  await expect(list.locator('.tw-count b')).toHaveText('1');
  await expect(list.getByRole('listitem')).toHaveText([/Knie rechts · Schmerz.*mittel/]);
  await expect(list).not.toContainText('Keine Beschwerden eingetragen');
  // die Wade mit „keine“ (0/10) ist keine Beschwerde, der Beispiel-Tracker zählt nicht
  await expect(list).not.toContainText('Wade');
  await expect(list).not.toContainText('Hand');
});

test('Durchsicht: Körper – Zeitraum nach Tagebuch-Tag, Stärke 0, Reihenfolge, Farbe, ein Knopf', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  const range = page.getByRole('group', { name: 'Zeitraum' });
  const lit = page.locator('.body-lit');
  const top = page.getByRole('region', { name: 'Häufigste Stellen' });

  // Heute = Tagebuch-Tag: die Füße von kurz vor 4 Uhr gehören zu gestern, die Wade (0/10) und der Beispiel-Tracker leuchten nicht
  await range.getByRole('button', { name: 'Heute' }).click();
  await expect(lit).toHaveText('Leuchtet (Heute): Knie rechts');
  await expect(top.getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('.body-cold-all')).toHaveCount(0);

  // 7 T = heute und 6 Tage davor: der 7 Kalendertage alte Nacken fehlt; „rechts kälter“ zeigt beide Füße
  await range.getByRole('button', { name: '7 T' }).click();
  await expect(lit).toContainText('Fuß rechts');
  await expect(lit).toContainText('Fuß links');
  await expect(lit).not.toContainText('Nacken');
  // „ganzer Körper“ kalt hat keine Stelle – steht als Hinweis unter „Leuchtet“
  await expect(page.locator('.body-cold-all')).toHaveText('Dazu: ganzer Körper kalt (1×, aus dem Tagebuch)');

  // 30 T: sechs Stellen, alle einmal – die stärkste (Schulter 8/10) steht oben, der Rest „und 1 weitere“
  await range.getByRole('button', { name: '30 T' }).click();
  await expect(top.getByRole('listitem')).toHaveCount(5);
  await expect(top.getByRole('listitem').first()).toContainText('Schulter rechts');
  await expect(top.getByRole('listitem').nth(1)).toContainText('Knie rechts');
  await expect(top).toContainText('und 1 weitere');

  // Filter „Art“: Farbe bleibt die Stärke-Farbe (wie Legende und Listenpunkte), nicht die Merkmalsfarbe
  await page.getByRole('combobox').filter({ hasText: 'Alle Beschwerden' }).selectOption('kaelte');
  const foot = page.locator('.bf-region.has[aria-label="Fuß rechts"]');
  await expect(foot).toBeVisible();
  const footColor = await foot.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bf'));
  expect(footColor.toLowerCase()).not.toBe('#4fb3c4');
  const dot = await top.getByRole('button', { name: /Fuß rechts/ }).locator('i').evaluate((el) => (el as HTMLElement).style.background);
  expect(await foot.evaluate((el, c) => { const s = document.createElement('i'); s.style.background = c; return s.style.background; }, footColor)).toBe(dot);
  await page.getByRole('combobox').filter({ hasText: 'Kälte' }).selectOption('');

  // ohne gewählte Stelle: großer Knopf; mit gewählter Stelle nur „Beschwerde hier eintragen“ und das Stellen-Fenster
  await expect(page.getByRole('button', { name: '＋ Beschwerde eintragen' })).toBeVisible();
  await top.getByRole('button', { name: /Knie rechts/ }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ Beschwerde eintragen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Beschwerde hier eintragen' })).toBeVisible();

  // nach dem Speichern: Bestätigung sichtbar oben bei der Figur
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  for (let i = 0; i < 12 && !(await flow.getByRole('button', { name: 'Speichern', exact: true }).isVisible()); i++) await flow.getByRole('button', { name: /Weiter|Überspringen/ }).first().click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gespeichert um' })).toBeInViewport();
});

test('Durchsicht: Zeitraffer nennt die Woche, letzte Woche endet heute', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  const range = page.getByRole('group', { name: 'Zeitraum' });
  const lastWeek = await page.evaluate(() => {
    const d = new Date();
    if (d.getHours() < 4) d.setDate(d.getDate() - 1);
    d.setDate(d.getDate() - 6);
    return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  });
  await page.getByRole('button', { name: /Zeitraffer/ }).click();
  await expect(range.getByRole('button', { name: '30 T' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('heading')).toContainText('Woche ab');
  await expect(page.locator('.body-lit')).toContainText(`Leuchtet (Woche ab ${lastWeek}): `, { timeout: 20000 });
  await expect(page.locator('.body-lit')).toContainText('Knie rechts');
  await expect(range.getByRole('button', { name: '30 T' })).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
});

test('Durchsicht: „Verlauf hier“ – Körper-Angabe bleibt im Körper, Zurück behält Stelle und Zeitraum', async ({ page }) => {
  await startDiary(page);
  await seedBody(page);
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '7 T' }).click();

  // Tagebuch-Angabe (kalte Füße) öffnet den Tagebuch-Eintrag; Zurück → gleiche Stelle, gleicher Zeitraum
  await page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('button', { name: /Fuß rechts/ }).click();
  await page.locator('.rp-history').getByRole('button', { name: /aus dem Tagebuch/ }).click();
  await expect(page).toHaveURL(/#\/t\/.+\/entry\/kalt/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Fuß rechts' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '7 T' })).toHaveAttribute('aria-pressed', 'true');

  // Körper-Angabe: bleibt auf der Seite, zeigt „Angabe löschen“; löschen entfernt nur diese
  await page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('button', { name: /Knie rechts/ }).click();
  const row = page.locator('.rp-history li').filter({ hasText: '5/10' });
  await row.getByRole('button').first().click();
  await expect(page).toHaveURL(/#\/body/);
  await row.getByRole('button', { name: 'Angabe löschen' }).click();
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(page.locator('.rp-history')).toHaveCount(0);
  await expect(page.getByText('Hier ist noch nichts eingetragen.')).toBeVisible();
  const ids = (await stored(page)).entries.map((e: { id: string }) => e.id);
  expect(ids).not.toContain('knie');
  expect(ids).toContain('wade');
});

test('Durchsicht: Beschwerde-Ablauf – stabile Schrittzahl, Stärke neutral, gleiche Farbe wie die Figur, Abbrechen fragt nach', async ({ page }) => {
  await startDiary(page);
  // flache Figur: dort lässt sich die Farbe der Stelle direkt ablesen
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await page.goto('/#/body?r=knie-r');
  await page.reload();
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  const count = flow.locator('.bfl-head .muted');
  await expect(flow.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await expect(count).toHaveText('2/9');
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  // Gesamtzahl springt nicht, und solange nichts gewählt ist, steht dort nicht „keine“
  await expect(count).toHaveText('3/9');
  await expect(flow.locator('.bfl-score-head span')).toHaveText('bitte wählen');
  await flow.getByRole('button', { name: '5', exact: true }).click();
  await expect(flow.locator('.bfl-score-head span')).toHaveText('mittel');
  // helles Design: die Stärke-Farbe ist die Fläche hinter der dunklen Zahl (Lesbarkeit, Anzeige-Durchsicht)
  const flowColor = await flow.locator('.bfl-score-head b').evaluate((e) => getComputedStyle(e).backgroundColor);

  // Abbrechen mit Eingaben fragt nach – „Abbrechen“ im Dialog lässt alles stehen
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Eingaben verwerfen?');
  await ask.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow.locator('.bfl-score-head b')).toHaveText('5/10');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();

  // gleiche Stärke = gleiche Farbe im Ablauf und auf der Figur
  const knee = page.locator('.body-figure').getByRole('button', { name: 'Knie rechts', exact: true });
  const figureColor = await knee.evaluate((e) => (e as SVGElement).style.getPropertyValue('--bf'));
  expect(figureColor).toBe(flowColor);

  // ohne eigene Eingaben schließt Abbrechen sofort
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // mit Eingaben: „Verwerfen“ schließt ohne zu speichern
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  await flow.getByRole('button', { name: 'Kälte', exact: true }).click();
  await flow.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click();
  await expect(flow).toHaveCount(0);
  const saved = await stored(page);
  expect(saved.entries.filter((e: { body?: unknown[] }) => e.body?.length)).toHaveLength(1);
});

