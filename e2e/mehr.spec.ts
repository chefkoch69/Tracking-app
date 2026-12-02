import { expect, test, type Page } from '@playwright/test';

/** Durchsicht „Mehr“: Felder anpassen, Zurück-Leisten, Alles löschen, Ausprobieren – nur synthetische Daten. */
test.use({ viewport: { width: 390, height: 844 }, permissions: ['notifications'] });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('Felder anpassen: Schritt-Leiste in einer Zeile, Speichern führt zurück zu „Mehr“', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/mehr');
  await page.getByRole('link', { name: /Felder anpassen/ }).click();
  await expect(page).toHaveURL(/#\/t\/[^/]+\/edit$/);

  // alle fünf Schritte in einer Reihe (früher brach die Leiste in zwei Zeilen um)
  const tops = await page.locator('ol.stepper li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops).toHaveLength(5);
  expect(new Set(tops).size).toBe(1);

  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  // zurück auf „Mehr“ – nicht auf die alte Tracker-Seite, und „Zurück“ führt nicht wieder in den Baukasten
  await expect(page).toHaveURL(/#\/mehr$/);
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});

test('Unterseiten: überall „Zurück“, Vorgeschichte aus „Mehr“ mit Zurück-Leiste, Befunde aus „Arzt“ zurück zu „Arzt“', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    data.labs = [{ id: 'l1', date: '2026-11-20', lab: 'Testlabor', name: 'Ferritin', value: 18, unit: 'ng/ml', low: 30, high: 400 }];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/mehr');
  await page.reload();

  // a) Vorgeschichte aus „Mehr“: Zurück-Leiste, „Mehr“ bleibt markiert, Zurück führt zu „Mehr“
  await page.getByRole('link', { name: /Vorgeschichte/ }).click();
  await expect(page.locator('.backbar-title')).toHaveText('Vorgeschichte');
  await expect(page.locator('.tabbar a.active')).toHaveText('Mehr');
  await page.locator('.backbar .back-btn').click();
  await expect(page).toHaveURL(/#\/mehr$/);

  // „Körper“ direkt bleibt eine Hauptseite ohne Zurück-Leiste
  await page.locator('.tabbar').getByRole('link', { name: 'Körper' }).click();
  await expect(page.locator('.backbar')).toHaveCount(0);
  await expect(page.locator('.tabbar a.active')).toHaveText('Körper');

  // c) dieselbe Beschriftung auf allen Unterseiten
  for (const p of ['/#/befunde', '/#/try', '/#/wirkungen', '/#/settings/health', '/#/settings/data', '/#/settings/reminders']) {
    await page.goto(p);
    await expect(page.locator('.backbar .back-btn'), p).toHaveText('Zurück');
  }

  // b) Befunde aus „Arzt“: „Zurück“ führt zu „Arzt“
  await page.goto('/#/arzt');
  await page.locator('.doc-labs').click();
  await expect(page).toHaveURL(/#\/befunde$/);
  await page.locator('.backbar .back-btn').click();
  await expect(page).toHaveURL(/#\/arzt$/);
});

test('Alle Daten löschen: Text nennt alles, vorher wird eine Sicherung gespeichert', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    data.labs = [{ id: 'l1', date: '2026-11-20', lab: 'Testlabor', name: 'Ferritin', value: 18, unit: 'ng/ml', low: 30, high: 400 }];
    data.history = [{ id: 'h1', type: 'injury', title: 'Testereignis', start: { date: '2020', precision: 'year' }, status: 'healed', source: 'patient', verified: false, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' }];
    data.experiments = [{ id: 'x1', title: 'Mehr Wasser trinken', status: 'idea', createdAt: '2026-11-01T10:00:00.000Z' }];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/settings/data');
  await page.reload();
  const card = page.locator('.danger-zone');
  await expect(card).toContainText('Befunde');
  await expect(card).toContainText('Vorgeschichte');
  await expect(card).not.toContainText('auch deine eigenen');

  await card.getByRole('button', { name: 'Alle Daten löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Befunde');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Sichern und alles löschen' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^mein-befinden-vor-dem-loeschen-\d{4}-\d{2}-\d{2}\.json$/);
  // die Sicherung enthält die Befunde, gespeichert ist danach nichts mehr davon
  const saved = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  expect(saved.labs).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).labs ?? [])).toEqual([]);
});
