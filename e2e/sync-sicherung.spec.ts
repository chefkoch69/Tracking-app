import { expect, test, type Page } from '@playwright/test';

/** V-07: Wiederherstellungspunkt vor dem Zusammenführen ist unter „Daten & Sicherung“ als Datei erreichbar – nur synthetische Daten. */
test.use({ viewport: { width: 390, height: 844 } });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('Sicherung vom … vorhanden – als einlesbare Datei sichern', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/settings/data');
  // ohne Wiederherstellungspunkt kein Hinweis
  await expect(page.locator('.sync-restore')).toHaveCount(0);

  // Punkt in der bisherigen Form (ohne Anlass), wie ihn ein früherer Abgleich angelegt hat
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const before = { ...data, entries: [{ id: 'synthetisch-1', trackerId: data.trackers[0]?.id ?? 't1', timestamp: '2026-11-20T08:00:00.000Z', values: {} }] };
    localStorage.setItem('byot:backup-before-merge', JSON.stringify({ savedAt: '2026-11-20T09:15:00.000Z', data: before }));
  });
  await page.reload();
  const note = page.locator('.sync-restore');
  await expect(note).toContainText('Sicherung vom');
  await expect(note).toContainText('zusammengeführt');
  const button = note.getByRole('button', { name: 'Als Datei sichern' });
  const box = await button.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(36);

  const download = page.waitForEvent('download');
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('mein-befinden-wiederherstellungspunkt-2026-11-20.json');
  const saved = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8')));
  // dieselbe Form wie „Sicherung speichern“ → lässt sich unter „Sicherung einlesen“ zurückholen
  expect(saved.entries.map((e: { id: string }) => e.id)).toEqual(['synthetisch-1']);
  expect(Array.isArray(saved.trackers)).toBe(true);
});
