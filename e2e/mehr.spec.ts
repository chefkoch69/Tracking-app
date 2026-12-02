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
  await expect(page.locator('ol.stepper li')).toHaveCount(5); // Seite wird bei Bedarf nachgeladen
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

test('Ausprobieren: beschwerdefreie Tage zählen, Pfeil folgt der Zahl, „Nochmal“ behält den alten Versuch', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers.find((x: { quick?: boolean }) => x.quick);
    const field = (label: string) => t.fields.find((f: { label: string }) => f.label === label);
    const head = field('Kopfschmerz');
    const sleep = field('Schlafqualität');
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    if (now.getHours() < 4) now.setDate(now.getDate() - 1); // Tagebuch-Tag beginnt um 4 Uhr
    const ago = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 13, 0);
    // 20–7 Tage vorher: an 10 von 14 Tagen Kopfschmerz; die letzten 6 Tage: an 3 von 6.
    // An den übrigen Tagen ist nur Schlafqualität gespeichert – wie beim Kurz-Check, der nur Angetipptes speichert.
    const headDays = new Set([20, 19, 18, 16, 15, 13, 12, 10, 9, 7, 5, 3, 1]);
    data.entries = [];
    data.days = {};
    for (let n = 20; n >= 1; n--) {
      const values: Record<string, number> = { [sleep.id]: n >= 7 ? (sleep.config.min ?? 0) + 1 : (sleep.config.max ?? 4) - 1 };
      if (headDays.has(n)) values[head.id] = 2;
      data.entries.push({ id: `e${n}`, trackerId: t.id, timestamp: ago(n).toISOString(), values });
    }
    data.experiments = [
      { id: 'run', title: 'Kein Kaffee nach 12 Uhr', category: 'Essen & Trinken', status: 'running', startedAt: key(ago(6)), createdAt: ago(7).toISOString() },
      { id: 'old', title: 'Magnesium', category: 'Medizinisches', status: 'done', startedAt: '2026-09-01', endedAt: '2026-10-01', verdict: 'partly', createdAt: '2026-08-31T10:00:00.000Z' },
    ];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/try');
  await page.reload();

  const card = page.locator('.exp-card.running');
  const head = card.locator('.exp-effects li').filter({ hasText: 'Kopfschmerz' });
  // früher: „Ø 2 → 2 ≈ gleich“, weil nur Tage mit gespeichertem Wert zählten
  await expect(head).toContainText('an 10 von 14 Tagen → 3 von 6');
  await expect(head).toContainText('▼ besser');
  await expect(head).toHaveClass(/better/);
  // Schlafqualität steigt: Pfeil nach oben, trotzdem „besser“
  const sleep = card.locator('.exp-effects li').filter({ hasText: 'Schlafqualität' });
  await expect(sleep).toContainText('▲ besser');
  // nie eingetragene Beschwerden erscheinen nicht als „Ø 0 → 0“
  await expect(card.locator('.exp-effects li').filter({ hasText: 'Tinnitus' })).toHaveCount(0);

  // „Nochmal ausprobieren“ startet einen neuen Versuch, der alte bleibt mit Zeitraum und Urteil
  const old = page.locator('.exp-card.done').filter({ hasText: 'Magnesium' });
  await expect(old).toContainText('etwas geholfen');
  await old.getByRole('button', { name: 'Nochmal ausprobieren' }).click();
  await expect(page.locator('.exp-card.running').filter({ hasText: 'Magnesium' })).toHaveCount(1);
  await expect(old).toContainText('etwas geholfen');
  await expect(old).toContainText('bis 1.10.');
  await expect(old.getByRole('button', { name: 'Nochmal ausprobieren' })).toHaveCount(0);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/ausprobieren.png`, fullPage: true });
});
