import { expect, test } from '@playwright/test';
import { downloadJson, editData, shot, startDiary, stored } from './helpers';

/** Durchsicht „Mehr“: Felder anpassen, Zurück-Leisten, Sichern und Einlesen, Alles löschen, Ausprobieren – nur synthetische Daten. */
test.use({ permissions: ['notifications'] });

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

test('Unterseiten: überall „Zurück“, keine Vorgeschichte unter „Mehr“, Befunde aus „Arzttermin“ zurück zu „Arzttermin“', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    data.labs = [{ id: 'l1', date: '2026-11-20', lab: 'Testlabor', name: 'Ferritin', value: 18, unit: 'ng/ml', low: 30, high: 400 }];
  });
  await page.goto('/#/mehr');
  await page.reload();

  // a) D-028: die Vorgeschichte ist ausgeblendet – kein Eintrag unter „Mehr“ (die Daten bleiben gespeichert)
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Vorgeschichte/ })).toHaveCount(0);

  // D-028: „Körper“ ist kein Reiter mehr – die 3D-Ansicht hat „Zurück“ und gehört zum Verlauf
  await expect(page.locator('.tabbar').getByRole('link', { name: 'Körper' })).toHaveCount(0);
  await page.goto('/#/body');
  await expect(page.locator('.backbar .back-btn')).toHaveText('Zurück');
  await expect(page.locator('.tabbar a.active')).toHaveText('Verlauf');

  // c) dieselbe Beschriftung auf allen Unterseiten
  for (const p of ['/#/mehr/arzt', '/#/mehr/arzt/blatt', '/#/settings/lizenzen', '/#/befunde', '/#/try', '/#/wirkungen', '/#/settings/health', '/#/settings/data', '/#/settings/reminders']) {
    await page.goto(p);
    await expect(page.locator('.backbar .back-btn'), p).toHaveText('Zurück');
  }

  // b) Befunde aus „Arzttermin“: „Zurück“ führt zum Arzttermin
  await page.goto('/#/mehr/arzt');
  await page.locator('.doc-labs').click();
  await expect(page).toHaveURL(/#\/befunde$/);
  await page.locator('.backbar .back-btn').click();
  await expect(page).toHaveURL(/#\/mehr\/arzt$/);
});

test('Alle Daten löschen: Text nennt alles, vorher wird eine Sicherung gespeichert', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
    data.labs = [{ id: 'l1', date: '2026-11-20', lab: 'Testlabor', name: 'Ferritin', value: 18, unit: 'ng/ml', low: 30, high: 400 }];
    data.history = [{ id: 'h1', type: 'injury', title: 'Testereignis', start: { date: '2020', precision: 'year' }, status: 'healed', source: 'patient', verified: false, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' }];
    data.experiments = [{ id: 'x1', title: 'Mehr Wasser trinken', status: 'idea', createdAt: '2026-11-01T10:00:00.000Z' }];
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
  const saved = await downloadJson(file);
  expect(saved.labs).toHaveLength(1);
  await expect.poll(async () => (await stored(page)).labs ?? []).toEqual([]);
});

test('Sicherung: als Datei sichern, ändern, wieder einlesen – vorher wird der jetzige Stand gesichert', async ({ page }) => {
  await startDiary(page);
  // synthetischer Stand: Einträge, Tageswerte, Befunde, Vorgeschichte und Dokument-Angaben
  await editData(page, (data, { tracker, fieldId }) => {
    data.entries.push(
      { id: 'b1', trackerId: tracker.id, timestamp: '2026-12-01T11:00:00.000Z', values: { [fieldId('Kopfschmerz')]: 2 } },
      { id: 'b2', trackerId: tracker.id, timestamp: '2026-12-02T08:00:00.000Z', values: { [fieldId('Müdigkeit')]: 1 } },
    );
    data.days = { '2026-12-01': { date: '2026-12-01', mood: 3 } };
    data.labs = [{ id: 'l1', date: '2026-11-20', lab: 'Testlabor', name: 'Ferritin', value: 18, unit: 'ng/ml', low: 30, high: 400 }];
    data.history = [{ id: 'h1', type: 'injury', title: 'Testereignis', start: { date: '2020', precision: 'year' }, status: 'healed', source: 'patient', verified: false, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' }];
    data.docs = [{ id: '0123456789abcdef0123456789abcdef', name: 'Testbefund.pdf', type: 'application/pdf', size: 1200, kind: 'report', addedAt: '2026-11-20T10:00:00.000Z' }];
  });
  await page.goto('/#/settings/data');
  await page.reload();
  const backup = page.locator('.card', { has: page.getByRole('heading', { name: 'Sichern & übertragen' }) });
  const before = await stored(page);

  // 1. sichern
  const saving = page.waitForEvent('download');
  await backup.getByRole('button', { name: 'Als Datei sichern' }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toMatch(/^tracker-sicherung-\d{4}-\d{2}-\d{2}\.json$/);
  const saved = await downloadJson(file);
  for (const key of ['entries', 'days', 'labs', 'history', 'docs'] as const) expect(saved[key]).toEqual(before[key]);

  // 2. ändern: ein Eintrag weg, Tageswert, Befunde, Vorgeschichte und Dokumente leer
  await editData(page, (data) => {
    data.entries = data.entries.filter((e: { id: string }) => e.id !== 'b1');
    data.days = {};
    data.labs = [];
    data.history = [];
    data.docs = [];
  });
  await page.reload();
  await expect(backup).toContainText(`${before.entries.length - 1} Einträge`);

  // 3. einlesen: Rückfrage nennt die Zahlen, vorher wird der jetzige Stand als Datei gesichert
  const choosing = page.waitForEvent('filechooser');
  await backup.getByRole('button', { name: 'Sicherung einlesen' }).click();
  await (await choosing).setFiles(await file.path());
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(`${before.entries.length} Einträge aus der Datei übernehmen?`);
  // V-46: der jetzige Stand liegt vorher als Wiederherstellungspunkt auf dem Gerät (statt eines Downloads)
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(backup.locator('.info')).toContainText('Sicherung übernommen');
  const prev = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:restore-point')!).data);
  expect(prev.entries.map((e: { id: string }) => e.id)).not.toContain('b1');
  expect(prev.labs).toEqual([]);
  await expect(page.getByRole('heading', { name: 'Stand vor dem Einlesen' })).toBeVisible();

  // 4. alles wieder da – auch nach dem Neuladen
  await expect.poll(async () => (await stored(page)).entries.length).toBe(before.entries.length);
  await page.reload();
  const after = await stored(page);
  for (const key of ['entries', 'days', 'labs', 'history', 'docs'] as const) expect(after[key]).toEqual(before[key]);
  await expect(backup).toContainText(`${before.entries.length} Einträge`);
});

test('Ausprobieren: beschwerdefreie Tage zählen, Pfeil folgt der Zahl, „Nochmal“ behält den alten Versuch', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data) => {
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
  // K5: Start wählen – „heute“ startet sofort
  await old.getByRole('group', { name: 'Start' }).getByRole('button', { name: 'heute', exact: true }).click();
  await expect(page.locator('.exp-card.running').filter({ hasText: 'Magnesium' })).toHaveCount(1);
  await expect(old).toContainText('etwas geholfen');
  await expect(old).toContainText('bis 1.10.');
  await expect(old.getByRole('button', { name: 'Nochmal ausprobieren' })).toHaveCount(0);
  await shot(page, 'ausprobieren');
});
