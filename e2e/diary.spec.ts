import { expect, test } from '@playwright/test';
import { editData, nextFrames, shot, startDiary, stored } from './helpers';

test('Stress erzählen, speichern und im Eintrag bearbeiten', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('button', { name: 'Erzählen', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Was du erzählst' }).fill('Ich hatte heute Stress.');
  await expect(page.getByRole('button', { name: 'Stress entfernen' })).toBeVisible();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  // E2 + D-032: Verlauf → Tag antippen öffnet die 24-Stunden-Ansicht; der Eintrag dort → „Bearbeiten“
  await page.getByRole('link', { name: 'Verlauf' }).click();
  await page.getByRole('region', { name: 'Letzte Tage' }).getByRole('button', { name: /Heute/ }).click();
  await page.locator('.dv-item').filter({ hasText: 'Stress' }).getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
  const stress = page.getByRole('checkbox', { name: 'Stress erlebt' });
  await expect(stress).toBeChecked();
  const events = page.getByRole('button', { name: /Ereignisse & Essen/ });
  await expect(events).toHaveAttribute('aria-expanded', 'false');
  await events.click();
  await expect(events).toHaveAttribute('aria-expanded', 'true');
  await events.click();
  await stress.uncheck();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(stress).toHaveCount(0);
});

test('Tageskarten umsortieren und nach einem Neuladen beibehalten', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('button', { name: 'Karten anpassen', exact: true }).click();
  await page.getByRole('button', { name: 'Beschwerden nach oben' }).click();
  await page.getByRole('checkbox', { name: 'Stimmung' }).uncheck();
  await page.reload();
  await expect(page.locator('.day-cards .dashboard-day-card').first()).toHaveAttribute('id', 'dc-sym');
  await expect(page.locator('#dc-mood')).toHaveCount(0);
});

test('Körperkarte zeigt vorhandene Beobachtungen auf der richtigen Seite', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    data.entries.push({
      id: 'body-example',
      trackerId: data.trackers[0].id,
      timestamp: new Date().toISOString(),
      values: {},
      body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }],
    });
  });
  await page.reload();
  // D-028: 3D-Ansicht aus Verlauf › Am Körper
  await page.locator('.tabbar').getByRole('link', { name: 'Verlauf' }).click();
  await page.getByRole('region', { name: 'Am Körper' }).getByRole('button', { name: '3D-Ansicht öffnen', exact: true }).click();
  // flache Figur (3D ist im Test-Browser ohne Grafik nicht zuverlässig)
  const flat = page.getByRole('button', { name: 'Flache Figur' });
  await flat.click({ timeout: 3000 }).catch(() => undefined);
  // K2: flache Karte zeigt vorne und hinten zugleich; Umschalter Vorne/Hinten gilt nur für 3D
  const figure = page.locator('.body-stage .body-figure');
  await expect(figure).toHaveAttribute('aria-label', 'Körper von vorne und hinten');
  await expect(page.getByRole('tab', { name: 'Hinten' })).toBeHidden();
  const rightKnee = figure.getByRole('button', { name: 'Knie rechts' });
  const leftKnee = figure.getByRole('button', { name: 'Knie links' });
  await expect(rightKnee).toHaveClass(/\bhas\b/);
  await expect(leftKnee).not.toHaveClass(/\bhas\b/);
  // vorne: rechtes Knie links im Bild; hinten: rechte Kniekehle rechts im Bild
  const front = figure.getByRole('img', { name: 'vorne' });
  const back = figure.getByRole('img', { name: 'hinten' });
  const cx = async (l: typeof rightKnee) => { const b = (await l.boundingBox())!; return b.x + b.width / 2; };
  const mid = async (l: typeof front) => { const b = (await l.boundingBox())!; return b.x + b.width / 2; };
  expect(await cx(front.getByRole('button', { name: 'Knie rechts' }))).toBeLessThan(await mid(front));
  expect(await cx(back.getByRole('button', { name: 'Kniekehle rechts' }))).toBeGreaterThan(await mid(back));
  await rightKnee.press('Enter');
  await expect(rightKnee).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.region-sheet .sheet-head h2')).toHaveText('Knie rechts');
  // kleine Stellen als Tipp-Punkte
  await back.getByRole('button', { name: 'Kreuzbein / Steiß' }).click();
  await expect(page.locator('.region-sheet .sheet-head h2')).toHaveText('Kreuzbein / Steiß');
  await shot(page, 'k2-flach');
});

test('Stimmung mit Gefühl: die Karte öffnet ihr eigenes Fenster wie Energie (FB-02, HEUTE-6)', async ({ page }) => {
  await startDiary(page);
  await page.locator('#dc-mood').scrollIntoViewIfNeeded();
  const y = (await page.locator('#dc-mood').boundingBox())!.y;
  await page.locator('#dc-mood .dc-head').click();
  // kein Flug nach oben zu „Eintragen“: ein Fenster an Ort und Stelle; die Karte bleibt, wo sie war
  // (D-033 – auch wenn „Eintragen“ darüber durch die Gefühle beim Mittag länger wird)
  const sheet = page.getByRole('dialog', { name: 'Stimmung' });
  await sheet.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  await sheet.getByRole('button', { name: 'müde', exact: true }).click();
  expect(Math.abs((await page.locator('#dc-mood').boundingBox())!.y - y)).toBeLessThanOrEqual(4);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-mood')).toContainText('gut · müde');
  // derselbe Wert wie bei „Mittag“ unter „Eintragen“
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Mittag/ }).click();
  await expect(log.getByRole('radio', { name: 'Wie geht’s dir?: gut' })).toHaveAttribute('aria-checked', 'true');
});

test('Beschwerden-Karte: nur anzeigen, Körperstelle eintragen, sonst oben „Eintragen“ (FB-03, E1b)', async ({ page }) => {
  await startDiary(page);
  await page.locator('#dc-sym .dc-head').click();
  const sheet = page.locator('.sheet');
  // keine zweite Eingabe-Liste mehr in der Karte
  await expect(sheet.getByRole('radiogroup')).toHaveCount(0);
  await sheet.getByRole('button', { name: '＋ Beschwerde am Körper' }).click();
  await expect(page.getByRole('heading', { name: 'Wo genau?' })).toBeVisible();
  await page.getByRole('button', { name: 'Flache Figur' }).click({ timeout: 3000 }).catch(() => undefined);
  await sheet.getByRole('button', { name: 'Knie rechts' }).press('Enter');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await sheet.locator('.bfl-tile', { hasText: /^Schmerz$/ }).click();
  await expect(page.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  const flow = sheet.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.locator('.sym-body-list')).toContainText('6/10');
  // ohne Körperstelle: führt zu „Eintragen“ → Beschwerde
  await sheet.getByRole('button', { name: '＋ Beschwerde ohne Körperstelle eintragen' }).click();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.cp-extra').getByRole('button', { name: 'Beschwerde' })).toHaveClass(/on/);
  await expect(page.locator('#dc-sym')).toContainText('6/10');
});

test('Schlaf, Einfluss mit Stärke und Messwert eintragen (Stufe 2)', async ({ page }) => {
  await startDiary(page);
  // FB-06 Schlaf: Stunden mit ＋/−
  await page.locator('#dc-sleep .dc-head').click();
  const more = page.getByRole('button', { name: 'Eine halbe Stunde mehr' });
  await more.click();
  await more.click();
  await expect(page.locator('.stepper output')).toHaveText('7,5 h');
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-sleep')).toContainText('7,5 h');

  // FB-05 Einfluss suchen, dann Stärke auf „mittel“
  await page.locator('#dc-inf .dc-head').click();
  await page.getByRole('button', { name: '＋ Einfluss hinzufügen' }).click();
  await page.getByRole('searchbox', { name: 'Einfluss suchen oder anlegen' }).fill('kaff');
  await page.getByRole('button', { name: 'Kaffee', exact: true }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Kaffee: wenig' }).click();
  await expect(page.locator('.sheet').getByRole('button', { name: 'Kaffee: mittel' })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-inf')).toContainText('Kaffee (mittel)');
});

test('Gefühle auch bei der schnellen Stimmung (Mittag) wählen', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Mittag/ }).click();
  await log.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
  await log.getByRole('button', { name: 'ruhig', exact: true }).click();
  await expect(log.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Karte „Stimmung“ zeigt denselben Wert und das Gefühl
  await expect(page.locator('#dc-mood')).toContainText('gut · ruhig');
});

test('Vortag: Morgen · Mittag · Abend zum Nachtragen, landet am gewählten Tag (FB-01)', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('button', { name: 'Tag davor' }).click();
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await expect(log.getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await log.getByRole('tab', { name: /Mittag/ }).click();
  await log.getByRole('radio', { name: 'Wie geht’s dir?: schlecht', exact: true }).click();
  await log.getByRole('button', { name: 'müde', exact: true }).click();
  await log.locator('.qc-tile').first().click();
  await log.getByRole('button', { name: /Speichern/ }).first().click();
  await expect(page.locator('#dc-mood')).toContainText('schlecht · müde');
  await expect(log.getByText(/an diesem Tag|Steht jetzt bei diesem Tag/).first()).toBeVisible();
  // Heute bleibt unberührt
  await page.getByRole('button', { name: 'Zurück zu heute' }).click();
  await expect(page.locator('#dc-mood')).not.toContainText('schlecht');
});

test('Befund mit mehreren Werten eintragen, Ampel und Verlauf (Funktionsplan 2b, synthetische Werte)', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/befunde');
  await page.getByRole('button', { name: '＋ Befund eintragen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Befund eintragen' });
  // K5: Datum der Blutabnahme steht leer, bis man wählt
  await sheet.getByRole('button', { name: 'Datum…' }).click();
  await sheet.getByLabel('Datum der Blutabnahme: Datum').fill('2025-03-01');
  await sheet.getByLabel('Name 1').fill('Testwert A');
  await sheet.getByLabel('Ergebnis 1').fill('7,5');
  await sheet.getByLabel('Norm von 1').fill('1');
  await sheet.getByLabel('Norm bis 1').fill('5');
  await sheet.getByLabel('Name 2').fill('Testwert B');
  await sheet.getByLabel('Ergebnis 2').fill('2');
  await sheet.getByLabel('Norm von 2').fill('1');
  await sheet.getByLabel('Norm bis 2').fill('3');
  await sheet.getByRole('button', { name: '2 Werte speichern' }).click();
  // zweiter Befund für den Verlauf
  await page.getByRole('button', { name: '＋ Befund eintragen' }).click();
  await sheet.getByLabel('Name 1').fill('Testwert A');
  await sheet.getByLabel('Ergebnis 1').fill('4');
  await expect(sheet.getByLabel('Norm bis 1')).toHaveValue('5'); // vom letzten Befund übernommen
  await sheet.getByRole('button', { name: 'heute', exact: true }).click();
  await sheet.getByRole('button', { name: '1 Wert speichern' }).click();
  const list = page.getByRole('list', { name: 'Laborwerte' });
  await expect(list.locator('.labs-row-item')).toHaveCount(2);
  await list.getByRole('button', { name: /Testwert A/ }).click();
  await expect(list.locator('.labs-spark')).toBeVisible();
  await expect(list).toContainText('↑ hoch (50 %)');
  await page.getByRole('tab', { name: 'Nach Befund' }).click();
  await expect(page.locator('.labs-report')).toHaveCount(2);
  // Text-Ergebnis und eigener Tab
  await page.goto('/#/befunde');
  await page.getByRole('button', { name: '＋ Befund eintragen' }).click();
  await sheet.getByLabel('Name 1').fill('Testerreger');
  await sheet.getByLabel('Ergebnis 1').fill('negativ');
  await sheet.getByRole('button', { name: 'heute', exact: true }).click();
  await sheet.getByRole('button', { name: '1 Wert speichern' }).click();
  await page.getByRole('tab', { name: 'Nach Wert' }).click();
  await expect(list).toContainText('negativ');
  // weiterer Bereich mit Quelle
  const headA = list.locator('.labs-row-head', { hasText: 'Testwert A' });
  if ((await headA.getAttribute('aria-expanded')) !== 'true') await headA.click();
  await list.getByRole('button', { name: /weiteren Bereich/ }).click();
  await list.getByLabel('Bezeichnung des Bereichs').fill('Zielwert Test');
  await list.getByLabel('Bereich bis').fill('3');
  await list.getByLabel('Quelle').fill('synthetische Quelle');
  await list.getByRole('button', { name: 'Bereich speichern' }).click();
  await expect(list.locator('.labs-targets')).toContainText('Zielwert Test');
});

test('Heute als Tagebuchseite: Eintrag erscheint einmal unter „Mein Tag“ (Funktionsplan 2a)', async ({ page }) => {
  await startDiary(page);
  const myDay = page.getByRole('region', { name: 'Mein Tag' });
  await expect(myDay).toContainText('Noch nichts eingetragen');
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Mittag/ }).click();
  await log.locator('.qc-tile').first().click();
  await log.getByRole('button', { name: /Speichern/ }).first().click();
  const fertig = log.getByRole('button', { name: 'Fertig', exact: true });
  if (await fertig.count()) await fertig.first().click();
  await expect(myDay.locator('.entry-row')).toHaveCount(1);
  await expect(log.locator('.entry-row')).toHaveCount(0);
  await expect(myDay.getByRole('heading', { name: 'Tageswerte' })).toBeVisible();
});

test('Morgen ist kurz: Wichtiges oben, Rest unter „Mehr Angaben“ (Funktionsinventar A1)', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Morgen/ }).click();
  await expect(log.locator('.mc-field-wrap', { hasText: 'Wecker' })).toHaveCount(0);
  await log.getByRole('button', { name: /Mehr Angaben/ }).click();
  await expect(log.locator('.mc-field-wrap', { hasText: 'Wecker' }).first()).toBeVisible();
});

test('Morgen: Befinden nach dem Aufstehen und Beschwerden direkt anwählbar (Rückmeldung 02.12.)', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Morgen/ }).click();
  await expect(log.getByText('Wie fühlst du dich nach dem Aufstehen?')).toBeVisible();
  await expect(log.getByRole('heading', { name: 'Beschwerden nach dem Aufstehen' })).toBeVisible();
  // ohne Umweg über „Wie geht’s dir gerade? (optional)“
  await expect(log.getByRole('button', { name: /Wie geht’s dir gerade\? \(optional\)/ })).toHaveCount(0);
  for (const name of ['Kopfschmerz', 'Bauchschmerz', 'Übelkeit', 'Müdigkeit']) await expect(log.getByRole('radiogroup', { name, exact: true })).toBeVisible();
  await log.getByRole('radiogroup', { name: 'Befinden beim Aufstehen' }).getByRole('radio', { name: /gut$/ }).first().dispatchEvent('click');
  await log.getByRole('radiogroup', { name: 'Kopfschmerz', exact: true }).getByRole('radio', { name: /leicht$/ }).first().dispatchEvent('click');
  await log.locator('.mc-save').getByRole('button', { name: /Speichern|Eintragen/ }).first().dispatchEvent('click');
  await expect.poll(async () => (await stored(page)).entries.length).toBeGreaterThan(0);
  const saved = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers[0];
    const e = d.entries.at(-1);
    const by = (l: string) => e.values[t.fields.find((f: { label: string }) => f.label === l).id];
    return { mood: by('Befinden beim Aufstehen'), kopf: by('Kopfschmerz') };
  });
  expect(saved.mood).toBeGreaterThanOrEqual(4);
  expect(saved.kopf).toBeGreaterThan(0);
});

test('Alle Zwischendurch-Tasten speichern einen Eintrag unter „Mein Tag“ (Funktionsinventar A2)', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  const rows = page.getByRole('region', { name: 'Mein Tag' }).locator('.entry-row');
  let n = 0;
  for (const name of ['Beschwerde', 'Essen', 'Medizin', 'Was hilft', 'Toilette', 'Messen']) {
    await log.locator('.cp-chip', { hasText: name }).first().click();
    const body = log.locator('.cp-body');
    if (name === 'Beschwerde') await body.locator('.qc-tile').first().click();
    else if (name === 'Was hilft' || name === 'Toilette') await body.locator('.chip, .fav-chip, .soc-item').first().click();
    else if (name === 'Messen') await body.locator('input[inputmode=decimal], input[type=number]').first().fill('72');
    else await body.locator('textarea, input[type=text], input:not([type])').first().fill('Testeintrag');
    await body.getByRole('button', { name: /Speichern|Eintragen/ }).first().click();
    const fertig = log.getByRole('button', { name: 'Fertig', exact: true });
    if (await fertig.count()) await fertig.first().click();
    await expect(rows, `${name} speichert`).toHaveCount(++n);
  }
});

test('Tab-Leiste ohne Trends; alter Trends-Link führt zum Verlauf (Rückmeldung 01.12.)', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Mehr']);
  await page.goto('/#/trends');
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
});

test('Körper: die 3D-Fläche hat eine feste Höhe und wächst nicht endlos', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body');
  // erst messen, wenn das Modell geladen ist: beim Wechsel von „lädt“ zur Figur wird das Element ersetzt
  const box = page.locator('.body3d:not(.loading)').first();
  await expect(box).toBeVisible();
  const height = async () => (await box.boundingBox())!.height;
  // statt fester Wartezeit: warten, bis die Höhe über mehrere gezeichnete Bilder gleich bleibt …
  await expect.poll(async () => { const before = await height(); await nextFrames(page, 10); return (await height()) - before; }).toBe(0);
  // … und danach nicht weiter wächst
  const h1 = await height();
  await nextFrames(page, 60);
  const h2 = await height();
  expect(h2).toBe(h1);
  expect(h2).toBeLessThanOrEqual(600);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(2000);
});

test('Arztbericht ohne „Arztzettel mit Claude“ (D-014)', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/arzt');
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  await expect(page.getByText('Arztzettel mit Claude')).toHaveCount(0);
  await page.goto('/#/mehr/arzt/blatt');
  await expect(page.locator('article.report')).toBeVisible();
  await expect(page.getByText('Arztzettel mit Claude')).toHaveCount(0);
});

test('E1: Schlaf, Beschwerden und Stimmung nutzen dieselbe Skala-Taste', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('tab', { name: /Morgen/ }).click();
  // Schlaf: Gesichter mit Wörtern
  const sleep = page.getByRole('radiogroup', { name: 'Schlafqualität' });
  await expect(sleep.locator('.lv-btn')).toHaveCount(5);
  await sleep.getByRole('radio', { name: 'Schlafqualität: gut' }).click();
  await expect(sleep.getByRole('radio', { name: 'Schlafqualität: gut' })).toHaveAttribute('aria-checked', 'true');
  // Beschwerde-Zeile: dieselbe Taste, kompakt
  const nose = page.getByRole('radiogroup', { name: 'Nase zu' });
  await expect(nose.locator('.lv-btn')).toHaveCount(5);
  // keine alte Zahlen-Legende mehr
  await expect(page.getByText('0 keine · ½ sehr leicht')).toHaveCount(0);
  // Abend: Tag insgesamt mit derselben Taste, Beschwerden direkt wie am Morgen (D-025)
  await page.getByRole('tab', { name: /Abend/ }).click();
  await expect(page.getByRole('radiogroup', { name: 'Wie war der Tag?' }).locator('.lv-btn')).toHaveCount(5);
  await expect(page.getByRole('heading', { name: 'Beschwerden am Abend' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Wie geht’s dir gerade\? \(optional\)/ })).toHaveCount(0);
});

test('E2/D-028/D-032: Verlauf zeigt einen früheren Tag im Kalender und in „Letzte Tage“, öffnet ihn als Tag und auf „Heute“', async ({ page }) => {
  await startDiary(page);
  // synthetisch: vor drei Tagen Stimmung „schlecht“ und eine Beschwerde
  await editData(page, (data) => {
    const d = new Date();
    d.setDate(d.getDate() - 3);
    d.setHours(12, 0, 0, 0);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = data.trackers[0];
    const belly = t.fields.find((f: { label: string }) => f.label === 'Bauchschmerz');
    data.entries.push({ id: 'e2-test', trackerId: t.id, timestamp: d.toISOString(), values: { [belly.id]: 2 } });
    data.days = { ...(data.days ?? {}), [k]: { date: k, mood: 2, moodScore: 4 } };
  });
  await page.goto('/#/data');
  await page.reload();
  // Kalender: Farbe und Wort fürs Befinden, Streifen für die Beschwerde
  await expect(page.getByRole('region', { name: 'Wie es mir ging' }).getByRole('gridcell', { name: /^So\., 29\.11\.: schlecht$/ })).toHaveClass(/mood/);
  await expect(page.getByRole('region', { name: 'Beschwerden' }).getByRole('button', { name: /^Bauchschmerz: an 1 Tag/ })).toBeVisible();
  // Tageszeile (D-037): Befinden als Wort und Farbbalken, darunter der Tagessatz
  const row = page.getByRole('region', { name: 'Letzte Tage' }).locator('.vl-day', { hasText: 'So., 29.11.' });
  await expect(row).toContainText('schlecht');
  await expect(row).not.toContainText('sehr schlecht');
  await expect(row.locator('.vl-sentence')).toHaveText('Bauchschmerz mittags mittel.');
  await row.click();
  // D-032: die Tageszeile öffnet die 24-Stunden-Ansicht; Mein Tag dort führt auf „Heute“ an diesem Tag
  await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-11-29$/);
  await expect(page.locator('.dv-item').filter({ hasText: 'Bauchschmerz mittel' })).toBeVisible();
  await expect(page.locator('.dv-allday')).toContainText('schlecht');
  await page.goto('/#/?d=2026-11-29');
  // „Heute“ an diesem Tag: Nachtragen statt Eintragen
  await expect(page.getByRole('region', { name: 'Eintragen mit Uhrzeit' }).getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await expect(page.locator('#dc-mood')).toContainText('schlecht');
  await expect(page.locator('#dc-mood')).not.toContainText('sehr schlecht');
});

test('H2: Heute – ein Datum, Tageswerte über „Eintragen“, Beschwerdeliste darunter (Rückmeldung 01.12.)', async ({ page }) => {
  await startDiary(page);
  await editData(page, (d, { tracker: t, fieldId: id }) => {
    const at = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x.toISOString(); };
    d.entries.push({ id: 'syn-1', trackerId: t.id, timestamp: at(1), values: { [id('Kopfschmerz')]: 1 } });
    d.entries.push({ id: 'syn-0', trackerId: t.id, timestamp: at(0), values: { [id('Kopfschmerz')]: 2 } });
  });
  await page.reload();
  // Datum nur einmal: kein Wochenstreifen, keine „wach seit“-Zeile
  await expect(page.locator('.week-strip, .band-line')).toHaveCount(0);
  const tiles = page.getByLabel('Tageswerte', { exact: true });
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  const tilesBox = (await tiles.boundingBox())!;
  const logBox = (await log.boundingBox())!;
  expect(tilesBox.y).toBeLessThan(logBox.y);
  await expect(tiles.getByRole('button', { name: /Schlaf/ })).toBeVisible();
  await expect(tiles.getByRole('button', { name: /Energie/ })).toBeVisible();
  const list = page.getByRole('region', { name: 'Beschwerden' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('seit 2 Tagen');
  expect((await list.boundingBox())!.y).toBeGreaterThan(logBox.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await tiles.getByRole('button', { name: /Beschwerden/ }).click();
  await expect(page.getByRole('button', { name: /^Kopfschmerz/ }).first()).toBeVisible();

  // Einklappen (Rückmeldung 01.12.): Beschwerden und Mein Tag zu, bleibt nach dem Neuladen zu
  await page.getByRole('button', { name: 'Beschwerden einklappen' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mein Tag einklappen' }).click();
  await expect(page.locator('section.my-day .day-cards')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mein Tag ausklappen' })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('region', { name: 'Beschwerden' }).getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mein Tag ausklappen' }).click();
  await expect(page.locator('section.my-day .day-cards')).toHaveCount(1);
  // Eintragen einklappen: ein Tipp auf eine Karte öffnet es wieder
  await page.getByRole('button', { name: 'Eintragen einklappen' }).click();
  await expect(page.locator('.composer .cp-main')).toHaveCount(0);
  await page.getByRole('button', { name: 'Eintragen ausklappen' }).click();
  await expect(page.locator('.composer .cp-main')).toHaveCount(1);
});

test('C1: Blatt für den Arzt passt auf eine Seite, ohne Anhang (D-028)', async ({ page }) => {
  await startDiary(page);
  await editData(page, (d, { tracker: t, fieldId: id }) => {
    // synthetische 14 Tage
    for (let o = 0; o < 14; o++) {
      const x = new Date();
      x.setDate(x.getDate() - o);
      x.setHours(12, 0, 0, 0);
      d.entries.push({
        id: `c1-${o}`,
        trackerId: t.id,
        timestamp: x.toISOString(),
        values: { [id('Kopfschmerz')]: o % 3, [id('Müdigkeit')]: 1, ...(o % 4 === 0 ? { [id('Medikamente')]: 'Ibuprofen 400 mg' } : {}) },
        body: o % 5 === 0 ? [{ region: 'knie-r', feature: 'schmerz', level: 2 }] : undefined,
      });
    }
  });
  await page.goto('/#/mehr/arzt/blatt');
  await page.reload();
  const glance = page.getByLabel('Auf einen Blick');
  await expect(glance.getByRole('img', { name: /^Befinden:/ })).toBeVisible();
  await expect(glance.getByRole('row', { name: /Müdigkeit/ })).toContainText('14 von 14');
  await expect(glance).toContainText('Ibuprofen 400 mg · 4 Tage');
  await expect(glance).toContainText('Knie rechts');
  // Kopfschmerz steht bei den Beschwerden, nicht noch einmal als Körperstelle „Kopf“
  await expect(glance.locator('.op-list li').filter({ hasText: /^Kopf –/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Anhang' })).toHaveCount(0);
  // Druck: genau eine Seite
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  expect(pages).toBe(1);
  // D-028: keine Einstellungen mehr, kein Anhang
  await expect(page.getByText('Inhalt anpassen')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /Anhang/ })).toHaveCount(0);
});

test.describe('Arzttermin bei 390 px (Durchsicht)', () => {
  test('Blatt: Text wie Blatt, Befunde wie im Bericht, Tabelle lesbar, eine Druckseite', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { __copied: string }).__copied = t; } } });
    });
    await startDiary(page);
    // nur synthetische Daten: 3 Beschwerden, 4 Körperstellen, 2 Mittel, zwei Befunde, 2 Ereignisse, 3 Fragen (1 abgehakt)
    await editData(page, (d, { tracker: t, fieldId: id }) => {
      const day = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); x.setHours(12, 0, 0, 0); return x; };
      const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      const spots = ['knie-r', 'nacken', 'schulter-l', 'hand-r'];
      for (let o = 0; o < 20; o++) {
        const values: Record<string, unknown> = { [id('Kopfschmerz')]: o % 3, [id('Müdigkeit')]: 1 };
        if (o % 4 === 0) values[id('Bauchschmerz')] = 3;
        if (o % 5 === 0) values[id('Medikamente')] = o % 10 === 0 ? 'Ibuprofen 400 mg' : 'Pfefferminztee';
        d.entries.push({ id: `p6-${o}`, trackerId: t.id, timestamp: day(o).toISOString(), values, body: o < 8 ? [{ region: spots[o % 4], feature: 'schmerz', level: 2 }] : undefined });
      }
      d.labs = [
        { id: 'a1', date: k(day(200)), name: 'CRP', value: 7.2, high: 5, unit: 'mg/l' },
        { id: 'a3', date: k(day(200)), name: 'LDL-Cholesterin', value: 150, high: 116, unit: 'mg/dl' },
        { id: 'b1', date: k(day(12)), name: 'CRP', value: 3.1, high: 5, unit: 'mg/l' },
        { id: 'b2', date: k(day(12)), name: 'Ferritin', value: 24, low: 30, high: 400, unit: 'µg/l' },
        { id: 'b4', date: k(day(12)), name: 'TSH', value: 4.6, low: 0.4, high: 4, unit: 'mU/l' },
        { id: 'b5', date: k(day(12)), name: 'Vitamin D', value: 18, low: 30, high: 100, unit: 'ng/ml' },
      ];
      d.history = [
        { id: 'h1', type: 'injury', title: 'Testverletzung', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' },
        { id: 'h2', type: 'surgery', title: 'Mandeln entfernt', start: { date: '2009-06', precision: 'month' }, status: 'healed', source: 'doctor', verified: true, createdAt: '', updatedAt: '' },
      ];
      d.profile = { ...(d.profile ?? {}), name: 'Test Person', questions: 'Frage A?\nFrage B?\nFrage C?', questionsDone: ['Frage B?'] };
    });
    await page.goto('/#/mehr/arzt');
    await page.reload();

    const talk = page.getByRole('region', { name: 'Das sage ich' });
    await expect(talk.locator('.doc-talk-period')).toHaveText('letzte 30 Tage');
    // kein „meist leicht, bis leicht“
    await expect(talk.getByRole('listitem').filter({ hasText: 'Müdigkeit' })).toContainText('an 20 von 20 Tagen, meist leicht');
    await expect(talk.locator('.doc-say')).not.toContainText(/meist (\S+), bis \1/);
    // Befunde: dieselben auffälligen Werte wie im Blatt – der alte LDL-Wert nicht als aktuell, Vitamin D nicht hinter „…“
    await expect(talk.locator('.doc-labs')).toContainText('Ferritin, TSH, Vitamin D außerhalb des Bereichs des Labors');
    await expect(talk.locator('.doc-labs')).not.toContainText('LDL');
    await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
    const glance = page.getByLabel('Auf einen Blick');
    await expect(glance.locator('.op-list li').filter({ hasText: 'Referenz des Labors' })).toHaveCount(3);

    // Tabelle: kein Wort wird mitten im Wort getrennt, nichts ragt über den Rand
    const label = glance.getByRole('rowheader', { name: 'Bauchschmerz' });
    const lineHeight = await label.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || 24);
    expect((await label.boundingBox())!.height).toBeLessThan(lineHeight * 1.6);
    const wrap = glance.locator('.op-table-wrap');
    expect(await wrap.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(glance.getByRole('row', { name: /Bauchschmerz/ })).toContainText('5 von 20');

    // Druck: eine Seite, „Meine Fragen“ mit Abstand zur ersten Zeile
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
    const gap = await page.evaluate(() => document.querySelector('.op-lead')!.getBoundingClientRect().top - document.querySelector('.report-questions')!.getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThan(8);

    // Als Text kopieren: derselbe Inhalt wie die Vorschau, ohne Tagesliste
    await page.getByRole('button', { name: 'Als Text kopieren' }).click();
    const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(copied).toContain('MEINE FRAGEN\n1. Frage A?\n2. Frage C?');
    expect(copied).not.toContain('Frage B?');
    for (const part of ['KÖRPERSTELLEN', 'MEDIKAMENTE', 'AUFFÄLLIGE LABORWERTE', 'Bauchschmerz: an 5 von 20 Tagen']) expect(copied).toContain(part);
    // D-028: Vorgeschichte ausgeblendet – auch nicht im kopierten Text
    expect(copied).not.toContain('VORGESCHICHTE');
    expect(copied).toContain('Ferritin 24 µg/l – niedrig');
    expect(copied).not.toContain('LDL');
    expect(copied).not.toMatch(/Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag/);
    // D-028: ohne Name
    expect(copied).not.toContain('Test Person');
  });

  test('Ohne Einträge nur Hinweise; doppelte Frage bleibt stehen', async ({ page }) => {
    await startDiary(page);
    await page.goto('/#/mehr/arzt/blatt');
    const glance = page.getByLabel('Auf einen Blick');
    // ohne Einträge nur ein Hinweis
    await expect(glance).toContainText('Keine Beschwerden eingetragen.');
    await expect(page.getByText('Keine Einträge im gewählten Zeitraum.')).toHaveCount(0);
    // D-028: kein freier Zeitraum, kein Name, kein Geburtsdatum mehr – nur 14/30/90 Tage
    await expect(page.getByText('Inhalt anpassen')).toHaveCount(0);
    await expect(page.getByText('Geburtsdatum')).toHaveCount(0);

    await page.goto('/#/mehr/arzt');
    const talk = page.getByRole('region', { name: 'Das sage ich' });
    await expect(talk).toContainText('In den letzten 30 Tagen ist keine Beschwerde eingetragen.');

    // dieselbe Frage zweimal: Entwurf bleibt, kurzer Hinweis
    const questions = page.getByRole('region', { name: 'Meine Fragen' });
    const ask = questions.getByRole('textbox', { name: 'Neue Frage' });
    await ask.fill('Brauche ich Physiotherapie?');
    await ask.press('Enter');
    await ask.fill('Brauche ich Physiotherapie?');
    await ask.press('Enter');
    await expect(ask).toHaveValue('Brauche ich Physiotherapie?');
    await expect(questions.getByRole('status')).toHaveText('Steht schon auf der Liste.');
    await expect(questions.locator('.doc-questions li')).toHaveCount(1);
  });
});

test('Drucken: schwarze Schrift auf weißem Papier', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/mehr/arzt/blatt');
  await page.emulateMedia({ media: 'print' });
  const color = await page.locator('.report-head h2').evaluate((el) => getComputedStyle(el).color);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(color).toBe('rgb(0, 0, 0)');
  expect(bg).toBe('rgb(255, 255, 255)');
});

test('Durchsicht Tageswerte: Werte mit Uhrzeit, Schlaf = Morgen, Kacheln, Wörter, Tagesverlauf (synthetisch)', async ({ page }) => {
  await startDiary(page);
  await editData(page, (d, { tracker: t, fieldId: id }) => {
    const at = (h: number) => { const x = new Date(); x.setHours(h, 0, 0, 0); return x.toISOString(); };
    const ev = id('Was ist passiert?');
    d.entries.push(
      { id: 'dt-morning', trackerId: t.id, timestamp: at(7), values: { [ev]: ['aufgestanden'], [id('Schlafqualität')]: 4, [id('Befinden beim Aufstehen')]: 4, [id('Gefühle beim Aufstehen')]: ['ruhig'], [id('Nase zu')]: 2 } },
      { id: 'dt-midday', trackerId: t.id, timestamp: at(13), values: { [ev]: ['Mittags-Check'], [id('Kopfschmerz')]: 3, [id('Bauchschmerz')]: 0.5, [id('Art der Kopfschmerzen')]: ['pochend / pulsierend'] } },
      { id: 'dt-measure', trackerId: t.id, timestamp: at(14), values: { [id('Blutdruck oben')]: 128, [id('Puls')]: 72 } },
      { id: 'dt-wc', trackerId: t.id, timestamp: at(14), values: { [ev]: ['Toilette'], [id('Stuhl – Form (Bristol)')]: '4 – glatt, weich' } },
      { id: 'dt-meal', trackerId: t.id, timestamp: at(14), values: { [ev]: ['gegessen'], [id('Was gegessen?')]: 'Brot, Käse' } },
      { id: 'dt-help', trackerId: t.id, timestamp: at(14), values: { [id('Maßnahmen')]: 'Wärmflasche' } },
    );
  });
  await page.reload();

  // Einflüsse: „Stress“ aus „Heute war“ zählt nur einmal
  await page.locator('#dc-inf .dc-head').click();
  await page.locator('.sheet').getByRole('button', { name: 'Stress', exact: true }).click();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.locator('#dc-inf .dc-count')).toHaveText('4');
  await expect(page.locator('#dc-inf .dc-summary')).toHaveText('Stress (wenig) · Brot · Käse · Wärmflasche');

  // Messen und Toilette erscheinen in ihren Karten
  await page.getByRole('button', { name: 'Karten anpassen', exact: true }).click();
  for (const n of ['Messwerte', 'Toilette']) { const c = page.getByRole('checkbox', { name: n }); if (await c.count() && !(await c.isChecked())) await c.check(); }
  await page.getByRole('button', { name: 'Fertig mit Anpassen' }).click();
  await expect(page.locator('#dc-measure .dc-summary')).toHaveText('Blutdruck oben 128 mmHg · Puls 72 bpm');
  await expect(page.locator('#dc-wc .dc-summary')).toHaveText('4 – glatt, weich');

  // Stimmung zeigt den Morgen, Beschwerden stärkste zuerst mit Wörtern
  await expect(page.locator('#dc-mood .dc-summary')).toHaveText('morgens gut, ruhig');
  await expect(page.locator('#dc-sym .dc-summary')).toHaveText('Kopfschmerz stark · Nase zu mittel · Bauchschmerz sehr leicht');
  // Liste oben: 4 Kästchen wie die 4 Punkte auf den Tasten
  const first = page.getByRole('region', { name: 'Beschwerden' }).getByRole('listitem').first();
  await expect(first.locator('.tw-seg i')).toHaveCount(4);
  await expect(first.locator('.tw-seg i.on')).toHaveCount(4);

  // „Mein Tag“: Namen wie beim Eintragen, Stärke als Wort, Details ohne losen Punkt am Zeilenanfang
  const myDay = page.locator('section.my-day');
  await expect(myDay.locator('.er-title')).toContainText(['Morgen', 'Mittag', 'Messen', 'Toilette', 'Gegessen: Brot, Käse', 'Was hilft: Wärmflasche']);
  const midday = myDay.locator('.entry-row', { hasText: 'Mittag' });
  await expect(midday.locator('.er-sym b')).toHaveText(['stark', 'sehr leicht']);
  await expect(midday.locator('.er-sym-text').first()).toHaveText('Kopfschmerz · pochend / pulsierend');
  // Tagesverlauf: Mittag ist kein Essen, Tageswerte (Stress) nicht auf der Achse, 14 Uhr nebeneinander
  await expect(myDay.getByRole('button', { name: /Mittags-Check/ })).toHaveCount(0);
  await expect(myDay.getByRole('button', { name: /^\d\d:\d\d Stress$/ })).toHaveCount(0);
  const xs = await myDay.locator('.rh-cluster').last().locator('.rh-event').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left));
  expect(xs.length).toBe(3);
  expect(new Set(xs.map(Math.round)).size).toBe(3);

  // Schlaf-Fenster zeigt die Morgen-Antworten; Ändern ändert den Morgen-Eintrag
  await page.locator('#dc-sleep .dc-head').click();
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('radio', { name: 'Schlafqualität: gut' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByRole('button', { name: 'ruhig', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('radio', { name: 'Schlafqualität: sehr gut' }).click();
  const sleep = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick) ?? d.trackers[0];
    const q = t.fields.find((f: { label: string }) => f.label === 'Schlafqualität').id;
    return { morning: d.entries.find((e: { id: string }) => e.id === 'dt-morning').values[q], daily: d.entries.find((e: { daily?: boolean }) => e.daily)?.values[q] };
  });
  expect(sleep).toEqual({ morning: 5, daily: undefined });
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  // Beschwerden-Fenster: Knopftext ganz sichtbar
  await page.locator('#dc-sym .dc-head').click();
  const compose = sheet.getByRole('button', { name: '＋ Beschwerde ohne Körperstelle eintragen' });
  expect(await compose.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  // „Tag abschließen“: weiße Karte, dunkle Schrift (helles Design)
  const bar = page.locator('.day-close-bar');
  expect(await bar.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector('b')!).color])).toEqual(['rgb(255, 255, 255)', 'rgb(31, 43, 77)']);

  // Kacheln öffnen ihr Fenster auch bei zugeklapptem „Mein Tag“
  await page.getByRole('button', { name: 'Mein Tag einklappen' }).click();
  const tiles = page.getByLabel('Tageswerte', { exact: true });
  await tiles.getByRole('button', { name: /Schlaf/ }).click();
  await expect(page.getByRole('dialog', { name: 'Schlaf (letzte Nacht)' }).getByRole('group', { name: 'Schlafdauer' })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await tiles.getByRole('button', { name: /Energie/ }).click();
  await page.getByRole('dialog', { name: 'Energie' }).getByRole('radio', { name: /gut$/ }).first().click();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(tiles.getByRole('button', { name: /Energie/ })).toContainText('4/5');

  // Vortag: „an diesem Tag“ statt „heute“
  await page.getByRole('button', { name: 'Mein Tag ausklappen' }).click();
  await page.getByRole('button', { name: 'Tag davor' }).click();
  await expect(page.locator('#dc-energy .dc-summary')).toHaveText('Wie viel Kraft hattest du?');
  await page.locator('#dc-inf .dc-head').click();
  await expect(page.locator('.sheet .inf-group h4').first()).toContainText('An diesem Tag war');
});
