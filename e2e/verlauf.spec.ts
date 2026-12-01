import { expect, test, type Page } from '@playwright/test';

/** V2: Verlauf mit Zeitraum, Kurven (uPlot), einzelnen Beschwerden und „Tag öffnen“ – nur synthetische Daten. */
async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('V2: Zeitraum, fünf Kurven, Beschwerde einzeln, Tag antippen und öffnen', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0];
    const id = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    data.days = {};
    data.health = {};
    for (let o = 0; o < 20; o++) {
      const d = new Date();
      d.setDate(d.getDate() - o);
      d.setHours(12, 0, 0, 0);
      const k = key(d);
      data.entries.push({ id: `v${o}`, trackerId: t.id, timestamp: d.toISOString(), values: { [id('Kopfschmerz')]: o % 4, [id('Bauchschmerz')]: o % 3 === 0 ? 2 : 0 } });
      data.days[k] = { date: k, mood: 1 + (o % 5), energy: 1 + ((o + 2) % 5) };
      data.health[k] = { date: k, sleepHours: 6 + (o % 3), steps: 4000 + o * 300, source: 'health' };
    }
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/data');
  await page.reload();

  await expect(page.getByRole('tab', { name: '30 T' })).toHaveAttribute('aria-selected', 'true');
  const curves = page.getByRole('region', { name: 'Die letzten 30 Tage' });
  for (const label of ['Befinden', 'Beschwerden', 'Schlaf', 'Energie', 'Schritte']) await expect(curves.getByRole('img', { name: new RegExp(`^${label}:`) })).toBeVisible();
  await expect(curves.locator('canvas')).toHaveCount(5);

  // Beschwerde einzeln
  await curves.getByRole('group', { name: 'Beschwerde wählen' }).getByRole('button', { name: 'Bauchschmerz' }).click();
  await expect(curves.getByRole('img', { name: /^Bauchschmerz:/ })).toBeVisible();

  // Zeitraum 7 Tage
  await page.getByRole('tab', { name: '7 T' }).click();
  const week = page.getByRole('region', { name: 'Die letzten 7 Tage' });
  await expect(week.getByRole('img', { name: /^Befinden: 7 von 7/ })).toBeVisible();

  // in die Kurve tippen → Tag mit allen Werten, dann öffnen
  const chart = week.locator('.trend-chart').first();
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2);
  const readout = week.locator('.vl-readout');
  await expect(readout).toContainText('Befinden');
  await expect(readout).toContainText('Schlaf');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/verlauf.png`, fullPage: true });
  await readout.getByRole('button', { name: 'Tag öffnen ›' }).click();
  await expect(page).toHaveURL(/#\/(\?d=|$)/);

  // Was auffällt: höchstens drei, Weg zu allen Wirkungen
  await page.goto('/#/data');
  await expect(page.getByRole('region', { name: 'Was auffällt' })).toBeVisible();
  await page.getByRole('button', { name: 'Alle Wirkungen ›' }).click();
  await expect(page.getByRole('heading', { name: 'Wirkungen', level: 1 })).toBeVisible();
});
