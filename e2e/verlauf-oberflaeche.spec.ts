import { expect, test, type Page } from '@playwright/test';

/**
 * Durchsicht Verlauf (02.12.): Tage-Liste, Kurven-Zeilen, Ablesefeld, Monat, „Was auffällt“, Wirkungen,
 * Zurück vom Tag und der Tagebuch-Tag ab 4 Uhr – nur synthetische Daten, Handy-Ansicht.
 */
async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

interface Day {
  /** Tage vor heute */
  o: number;
  values?: Record<string, number | string>;
  mood?: number;
  sleepHours?: number;
  manualSleep?: number;
  steps?: number;
}

/** Synthetische Tage eintragen: Werte nach Feldname, Stimmung, Schlaf (Armband oder von Hand), Schritte. */
async function seed(page: Page, days: Day[]) {
  await page.evaluate((days) => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0];
    const id = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    data.entries = [];
    data.days = {};
    data.health = {};
    for (const x of days) {
      const d = new Date();
      if (d.getHours() < 4) d.setDate(d.getDate() - 1);
      d.setDate(d.getDate() - x.o);
      d.setHours(12, 0, 0, 0);
      const k = key(d);
      if (x.values) data.entries.push({ id: `s${x.o}`, trackerId: t.id, timestamp: d.toISOString(), values: Object.fromEntries(Object.entries(x.values).map(([l, v]) => [id(l), v])) });
      if (x.mood !== undefined || x.manualSleep !== undefined) data.days[k] = { date: k, ...(x.mood !== undefined ? { mood: x.mood } : {}), ...(x.manualSleep !== undefined ? { sleepHours: x.manualSleep } : {}) };
      if (x.sleepHours !== undefined || x.steps !== undefined) data.health[k] = { date: k, source: 'health', ...(x.sleepHours !== undefined ? { sleepHours: x.sleepHours } : {}), ...(x.steps !== undefined ? { steps: x.steps } : {}) };
    }
    localStorage.setItem('byot:data', JSON.stringify(data));
  }, days);
}

async function openVerlauf(page: Page) {
  await page.goto('/#/data');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
}

test('Tage-Liste, Kurven-Zeilen, Ablesefeld und Monat', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 20; o++) {
    days.push({
      o,
      mood: o === 1 ? 3 : 4,
      values: { Bauchschmerz: o % 4 === 0 ? 1 : 0, Übelkeit: o < 7 ? 1 : 0, Kopfschmerz: o % 5 === 0 ? 2 : 0, Müdigkeit: o % 3 === 0 ? 1 : 0 },
      ...(o === 0 ? { sleepHours: 7.25 } : o === 2 ? { manualSleep: 6.5 } : { sleepHours: 7 }),
    });
  }
  await seed(page, days.filter((d) => d.o !== 3)); // eine Lücke in der letzten Woche
  await openVerlauf(page);

  const list = page.getByRole('region', { name: 'Tage' });
  const rows = list.locator('.vl-day');
  // Schlaf von Hand steht auch in der Liste (#25); gleiche Rundung wie im Ablesefeld (#41)
  await expect(rows.nth(0)).toContainText('☾ 7,3 h');
  await expect(rows.nth(2)).toContainText('☾ 6,5 h');
  // „leicht“ ist gelb wie auf den Tasten (#26)
  const leicht = rows.nth(0).locator('.vl-sym', { hasText: 'Bauchschmerz' });
  expect(await leicht.evaluate((el) => getComputedStyle(el).getPropertyValue('--lv').trim().toLowerCase())).toBe('#e9c35a');

  const curves = page.getByRole('region', { name: 'Die letzten 30 Tage' });
  // Zusammenfassung nach Häufigkeit, keine nie eingetragene Stufe (#27)
  await curves.getByRole('group', { name: 'Beschwerde wählen' }).getByRole('button', { name: 'Übelkeit' }).click();
  await expect(curves.locator('.curve-head', { hasText: 'Übelkeit' })).toContainText('an 6 von 19 Tagen · meist leicht');
  await expect(curves.locator('.curve-head', { hasText: 'Befinden' })).toContainText('meist gut');

  // alle Beschwerde-Chips sichtbar, nichts abgeschnitten (#43)
  const group = curves.getByRole('group', { name: 'Beschwerde wählen' });
  const gb = (await group.boundingBox())!;
  for (const chip of await group.getByRole('button').all()) {
    const b = (await chip.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(gb.x + gb.width + 1);
  }

  // Ablesefeld behält seine Höhe, die Kurven springen nicht (#28)
  const readout = curves.locator('.vl-readout');
  const chart = curves.locator('.trend-chart').first();
  const h0 = (await readout.boundingBox())!.height;
  const y0 = (await chart.boundingBox())!.y;
  for (const f of [0.95, 0.5, 0.2, 0.75]) {
    const box = (await chart.boundingBox())!;
    await page.mouse.click(box.x + box.width * f, box.y + box.height / 2);
    await expect(readout.getByRole('button', { name: 'Tag öffnen ›' })).toBeVisible();
    expect(Math.abs((await readout.boundingBox())!.height - h0)).toBeLessThan(1);
    expect(Math.abs((await chart.boundingBox())!.y - y0)).toBeLessThan(1);
  }

  // 7 Tage mit einer Lücke: kein „Noch 1 Tag …“, wenn es insgesamt genug Tage gibt (#37)
  await page.getByRole('tab', { name: '7 T' }).click();
  await expect(page.getByRole('region', { name: 'Die letzten 7 Tage' })).toBeVisible();
  await expect(page.locator('.curve-hint')).toHaveCount(0);

  // Monat: dunkle Zahl auf farbigem Tag (#43)
  await page.getByRole('tab', { name: 'Monat' }).click();
  const tinted = page.locator('.mg-day.tinted').first();
  await expect(tinted).toBeVisible();
  expect(await tinted.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(31, 43, 77)');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/verlauf-durchsicht.png`, fullPage: true });
});

test('„Was auffällt“: Schritte ohne eigene Seite, Richtung und ganze Zahlen; Bereitschaft ohne „13 von 7“', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 28; o++) days.push({ o, steps: o < 14 ? 5000 + (o % 3) * 101.3 : 8000 + (o % 4) * 77.7 });
  await seed(page, days);
  await openVerlauf(page);
  const notice = page.getByRole('region', { name: 'Was auffällt' });
  const steps = notice.locator('.insight', { hasText: 'Schritte' });
  await expect(steps).toBeVisible();
  // nicht als Knopf, weil es keine Seite dazu gibt (#32)
  expect(await steps.evaluate((el) => el.tagName)).toBe('DIV');
  // fallend = ↘, ganze Zahlen (#38)
  await expect(steps.locator('.insight-icon')).toHaveText('↘');
  await expect(steps).not.toContainText(/\d,\d/);

  // nur gleichbleibende Einträge an 13 Tagen: keine Muster, aber auch kein „13 von 7“ (#36)
  const quiet: Day[] = [];
  for (let o = 0; o < 13; o++) quiet.push({ o, values: { Kopfschmerz: 1 } });
  await seed(page, quiet);
  await openVerlauf(page);
  await expect(notice).toContainText('13 Tage eingetragen');
  await expect(notice).not.toContainText('von 7');
});

test('Wirkungen: Richtung als Wort, Prozent in einer Zeile, Fragezeichen nicht allein', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 20; o++) {
    const ibu = o % 2 === 0;
    days.push({ o, mood: 3, values: { Bauchschmerz: ibu ? 2 : 1, ...(ibu ? { Medikamente: 'Ibuprofen 400' } : {}) } });
  }
  await seed(page, days);
  await page.goto('/#/wirkungen');
  await page.reload();
  await page.locator('.imp-question select[aria-label="Worauf"]').selectOption({ label: 'Bauchschmerz' });
  const row = page.locator('.imp-row', { hasText: 'Ibuprofen 400' });
  await expect(row).toBeVisible();
  const pct = row.locator('.imp-row-head b');
  // „−30 %“ las sich wie „30 % weniger Schmerz“ (#9)
  await expect(pct).toHaveText(/^\d+ % schlechter$/);
  await expect(row).toContainText('mehr Bauchschmerz');
  // in einer Zeile (#39)
  const lh = parseFloat(await pct.evaluate((el) => getComputedStyle(el).lineHeight)) || 24;
  expect((await pct.boundingBox())!.height).toBeLessThan(lh * 1.5);
  // „?“ steht mit dem letzten Feld zusammen (#39)
  const last = page.locator('.imp-question .imp-last');
  await expect(last).toContainText('?');
  const sel = (await last.locator('select').boundingBox())!;
  const lb = (await last.boundingBox())!;
  expect(lb.height).toBeLessThan(sel.height + 4);

  // Raster ohne Vorzeichen (#9)
  await page.getByRole('tab', { name: 'Raster' }).click();
  const cells = page.locator('.imp-grid td.bad, .imp-grid td.good');
  await expect(cells.first()).toBeVisible();
  for (const c of await cells.all()) await expect(c).not.toContainText(/[+−]/);
});

test('Zurück vom Tag: Zeitraum, ältere Tage, Scrollposition und Monat bleiben', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 40; o++) days.push({ o, mood: 1 + (o % 5), values: { Kopfschmerz: o % 4 } });
  await seed(page, days);
  await openVerlauf(page);

  await page.getByRole('tab', { name: '7 T' }).click();
  await page.getByRole('button', { name: 'Ältere Tage anzeigen' }).click();
  const rows = page.getByRole('region', { name: 'Tage' }).locator('.vl-day');
  await expect(rows).toHaveCount(28);
  const target = rows.nth(24);
  await target.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await target.click();
  await expect(page).toHaveURL(/\?d=/);
  // erst zurück, wenn der Tag wirklich angezeigt wird (sonst sieht React den Wechsel gar nicht)
  await expect(page.locator('.page.today')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('tab', { name: '7 T' })).toHaveAttribute('aria-selected', 'true');
  await expect(rows).toHaveCount(28);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 60);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 60);

  // Monat: vorheriger Monat bleibt nach dem Zurück
  await page.getByRole('tab', { name: 'Monat' }).click();
  const title = page.locator('.month-head strong');
  const now = await title.textContent();
  await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
  await expect(title).not.toHaveText(now!);
  const prev = await title.textContent();
  await page.locator('.mg-day:not(:disabled)').nth(10).click();
  await expect(page).toHaveURL(/\?d=/);
  await page.goBack();
  await expect(page.getByRole('tab', { name: 'Monat' })).toHaveAttribute('aria-selected', 'true');
  await expect(title).toHaveText(prev!);
});

test('Montag: Rückblick auf die ganze letzte Woche', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 30, 10, 0) }); // Mo., 30.11.2026
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 15; o++) days.push({ o, mood: 3, values: { Kopfschmerz: o >= 1 && o <= 7 && o % 2 ? 2 : 0 } });
  await seed(page, days);
  await openVerlauf(page);
  const card = page.locator('.week-card');
  await expect(card.getByRole('heading', { name: 'Letzte Woche' })).toBeVisible();
  await expect(card).toContainText('7/7');
  await expect(card).toContainText('vs. Woche davor');
  await expect(card).toContainText('▲ mehr');
});

test('nach Mitternacht bis 4 Uhr: „Heute“ und „Gestern“ nach dem Tagebuch-Tag', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 3, 1, 30) }); // 03.12. 01:30 = noch Tagebuch-Tag 02.12.
  await startDiary(page);
  await seed(page, [0, 1, 2].map((o) => ({ o, mood: 4, values: { Kopfschmerz: 0 } })));
  await openVerlauf(page);
  const titles = page.getByRole('region', { name: 'Tage' }).locator('.vl-top b');
  await expect(titles.nth(0)).toHaveText('Heute');
  await expect(titles.nth(1)).toHaveText('Gestern');
});
