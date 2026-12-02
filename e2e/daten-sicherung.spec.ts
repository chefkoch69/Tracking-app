import { expect, test, type Page } from '@playwright/test';

/** Daten & Sicherung: Einlesen mit Wiederherstellungspunkt (V-46), unlesbarer lokaler Stand (V-01) – nur synthetische Daten. */
test.use({ viewport: { width: 390, height: 844 } });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

const backup = {
  version: 1,
  trackers: [{ id: 'syn-t', name: 'Synthetisch', fields: [{ id: 'syn-f', label: 'Testwert', type: 'number' }] }],
  entries: [{ id: 'syn-e', trackerId: 'syn-t', timestamp: '2026-11-23T10:00:00.000Z', values: { 'syn-f': 3 } }],
  reminders: {},
};

test('Sicherung einlesen: Stand vorher wird auf dem Gerät aufgehoben und lässt sich als Datei sichern', async ({ page }) => {
  await startDiary(page);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).trackers.length as number);
  await page.goto('/#/settings/data');
  await expect(page.getByRole('heading', { name: 'Stand vor dem Einlesen' })).toHaveCount(0);

  await page.locator('input[type=file]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('1 Tracker und 1 Eintrag aus');
  await expect(dialog).toContainText('Stand vor dem Einlesen');
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();

  await expect(page.getByText('Sicherung übernommen.')).toBeVisible();
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Stand vor dem Einlesen' }) });
  await expect(card).toContainText(`${before} Tracker`);
  await page.screenshot({ path: test.info().outputPath('v46-stand-vor-dem-einlesen.png'), fullPage: true });

  // ersetzt wurde wirklich, der Punkt liegt im Speicher
  const stored = await page.evaluate(() => ({
    data: JSON.parse(localStorage.getItem('byot:data')!).trackers.map((t: { id: string }) => t.id),
    point: JSON.parse(localStorage.getItem('byot:restore-point')!).data.trackers.length,
  }));
  expect(stored.data).toEqual(['syn-t']);
  expect(stored.point).toBe(before);

  const download = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Als Datei sichern' }).click();
  expect((await download).suggestedFilename()).toMatch(/^mein-befinden-vor-dem-einlesen-\d{4}-\d{2}-\d{2}\.json$/);

  // bleibt nach dem Neuladen sichtbar
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Stand vor dem Einlesen' })).toBeVisible();
});

test('Sicherung einlesen abbrechen: nichts geändert, kein Wiederherstellungspunkt', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/settings/data');
  await page.locator('input[type=file]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  expect(await page.evaluate(() => localStorage.getItem('byot:restore-point'))).toBeNull();
});

test('Unlesbarer lokaler Stand wird aufgehoben, nicht überschrieben, und unter Daten & Sicherung angezeigt', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    localStorage.setItem('byot:data', '{"trackers": [kaputt');
    localStorage.setItem('byot:dirty', '1');
    localStorage.setItem('byot:sync-base', '{"entries":{},"meta":{}}');
  });
  await page.goto('/#/settings/data');
  await page.reload();

  const kept = await page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('byot:data-unreadable-'));
    return { keys, raw: keys[0] && localStorage.getItem(keys[0]), dirty: localStorage.getItem('byot:dirty'), base: localStorage.getItem('byot:sync-base') };
  });
  expect(kept.keys).toHaveLength(1);
  expect(kept.raw).toBe('{"trackers": [kaputt');
  expect(kept.dirty).toBeNull();
  expect(kept.base).toBeNull();

  const notes = page.getByRole('region', { name: 'Speicher auf diesem Gerät' });
  await expect(notes).toContainText('ließ sich nicht lesen');
  await notes.screenshot({ path: test.info().outputPath('v01-unlesbarer-stand.png') });
  const download = page.waitForEvent('download');
  await notes.getByRole('button', { name: 'Als Datei sichern' }).click();
  expect((await download).suggestedFilename()).toMatch(/^mein-befinden-unlesbar-.*\.txt$/);

  await notes.getByRole('button', { name: 'Entfernen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Entfernen' }).click();
  await expect(notes).toHaveCount(0);
});
