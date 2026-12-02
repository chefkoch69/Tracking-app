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

/**
 * Durchsicht P5 (02.12.): Verlauf und „Tabelle & Export“ zeigen alles, was auf „Heute“ steht –
 * Körperkarte, ½-Werte, Tageswerte; CSV in Ortszeit; Tabelle ohne Querscrollen bei 390 px.
 * Nur synthetische Daten, Zeiten relativ zum Tagebuch-Tag (beginnt um 4 Uhr).
 */
test.describe('Durchsicht P5: Verlauf und Tabelle vollständig', () => {
  test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' });

  test('Körperkarte, ½, Tageswerte und Ortszeit in Verlauf, Tabelle, Suche und CSV', async ({ page }) => {
    await startDiary(page);
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('byot:data')!);
      const t = data.trackers[0];
      const id = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
      const now = new Date();
      const start = new Date(now);
      if (start.getHours() < 4) start.setDate(start.getDate() - 1);
      const at = (o: number, h: number) => { const d = new Date(start); d.setDate(d.getDate() - o); d.setHours(h, 0, 0, 0); return d.toISOString(); };
      const key = (o: number) => { const d = new Date(start); d.setDate(d.getDate() - o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      data.days = { [key(1)]: { date: key(1), moodScore: 7, mood: 4, energy: 3, feelings: ['ruhig'], note: 'Spaziergang' } };
      data.entries = [
        { id: 'h1', trackerId: t.id, timestamp: at(0, 21), values: { [id('Kopfschmerz')]: 1 } },
        { id: 'h2', trackerId: t.id, timestamp: at(0, 9), values: {}, body: [{ region: 'nacken', feature: 'verspannung', score: 3, level: 1 }] },
        { id: 'g1', trackerId: t.id, timestamp: at(1, 9), values: { [id('Kopfschmerz')]: 0, [id('Bauchschmerz')]: 0 } },
        { id: 'g2', trackerId: t.id, timestamp: at(1, 16), values: {}, body: [{ region: 'knie-l', feature: 'schmerz', score: 8, level: 3 }] },
        { id: 'v1', trackerId: t.id, timestamp: at(3, 12), values: { [id('Kopfschmerz')]: 0.5 } },
      ];
      localStorage.setItem('byot:data', JSON.stringify(data));
    });
    await page.goto('/#/data');
    await page.reload();

    // Tage-Liste: Körperkarte zählt (Knie stark), ½ zählt auch – kein „ohne Beschwerden“
    const days = page.getByRole('region', { name: 'Tage', exact: true }).locator('.vl-day');
    await expect(days).toHaveCount(3);
    await expect(days.nth(0)).toContainText('Nacken · Verspannt / steif');
    await expect(days.nth(1)).toContainText('Knie links · Schmerz');
    await expect(days.nth(1).locator('.vl-sym').first().locator('.lv-dot')).toHaveCount(4);
    await expect(days.nth(2)).toContainText('Kopfschmerz');
    await expect(page.getByRole('region', { name: 'Tage', exact: true })).not.toContainText('ohne Beschwerden');
    // Kurve kennt die Beschwerde von der Körperkarte
    await expect(page.getByRole('group', { name: 'Beschwerde wählen' }).getByRole('button', { name: 'Knie links · Schmerz' })).toBeVisible();

    // Tabelle: nur ein Tracker → keine Tracker-Spalte, kein Querscrollen
    await page.getByRole('button', { name: 'Alle Einträge als Tabelle & Export' }).click();
    const table = page.locator('.data-table');
    await expect(table.locator('thead')).not.toContainText('Tracker');
    const [sw, cw] = await page.locator('.table-scroll').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
    await expect(table.locator('tbody tr').filter({ hasText: 'Knie links · Schmerz' })).toContainText('stark');
    await expect(table.locator('tbody tr.dt-day')).toContainText('Spaziergang');
    await expect(page.locator('.data-controls')).toContainText('5 Einträge · 1 Tag mit Tageswerten');
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/verlauf-tabelle.png`, fullPage: true });

    // CSV: Ortszeit, Körperkarte und Tageswerte
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Auswahl als Tabelle/ }).click();
    const csv = await (await download).createReadStream().then(async (s) => {
      const chunks: Buffer[] = [];
      for await (const c of s) chunks.push(c as Buffer);
      return Buffer.concat(chunks).toString('utf8');
    });
    expect(csv.split('\r\n')[0]).toContain('Datum;Uhrzeit;Tracker;Feld;Wert');
    expect(csv).toMatch(/;21:00;[^;]+;Kopfschmerz;/);
    expect(csv).toMatch(/;16:00;[^;]+;Knie links · Schmerz;stark · 8\/10/);
    expect(csv).toMatch(/;;Tageswerte;Notiz;Spaziergang/);
    expect(csv).not.toMatch(/T\d\d:\d\d:\d\d/);

    // Suche findet die Körperstelle
    await page.getByPlaceholder(/Buscopan/).fill('Nacken');
    await expect(page.locator('.data-controls')).toContainText('1 Eintrag');
    await expect(table.locator('tbody tr')).toHaveCount(1);
  });
});
