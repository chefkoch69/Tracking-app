import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary } from './helpers';

/**
 * Durchsicht Verlauf (02.12., seit D-028 mit Kalender und Streifen): letzte Tage, Farben, Wirkungen,
 * Zurück vom Tag und der Tagebuch-Tag ab 4 Uhr – nur synthetische Daten, Handy-Ansicht.
 */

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
  await editData(page, (data, _tools, days) => {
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
  }, days);
}

async function openVerlauf(page: Page) {
  await page.goto('/#/data');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
}

test('Letzte Tage und Streifen: Schlaf von Hand, Farben wie die Tasten, Tage ohne Befinden gestreift', async ({ page }) => {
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

  const rows = page.getByRole('region', { name: 'Letzte Tage' }).locator('.vl-day');
  // D-037: 7 Tage mit Satz; Schlaf von Hand steht auch im Satz (#25), auf halbe Stunden gerundet
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(0).locator('.vl-sentence')).toHaveText('Gut geschlafen (7½ h), Kopfschmerz mittags mittel (+3 weitere).');
  await expect(rows.nth(2).locator('.vl-sentence')).toContainText('Geschlafen (6½ h)');
  // die Lücke (vor 3 Tagen) steht ehrlich als „Keine Einträge.“ da
  await expect(rows.nth(3).locator('.vl-sentence')).toHaveText('Keine Einträge.');
  // „leicht“ ist gelb wie auf den Tasten (#26) – im Streifen
  const strip = page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip', { hasText: 'Übelkeit' });
  await expect(strip.locator('.vl-cells i.on')).toHaveCount(6);
  expect(await strip.locator('.vl-cells i.on').last().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(233, 195, 90)');
  // der Tag ohne Eintrag ist im Streifen gestreift, im Kalender ebenso
  await expect(strip.locator('.vl-cells i').nth(24)).toHaveClass('gap');
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  await expect(cal.locator('.vl-cal-cell.none')).toHaveCount(28 - 19);
  // dunkle Zahl auf farbigem Tag (#43)
  expect(await cal.locator('.vl-cal-cell.mood').first().evaluate((el) => getComputedStyle(el).color)).toBe('rgb(31, 43, 77)');
  await shot(page, 'verlauf-durchsicht');
});

test('Wirkungen: Richtung als Wort, Prozent in einer Zeile, Fragezeichen nicht allein', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 20; o++) {
    const ibu = o % 2 === 0;
    // synthetisch: an Bauch-Tagen „Milchreis“ – und ein Bedarfsmittel, das nie als Einfluss erscheinen darf (D-036)
    days.push({ o, mood: 3, values: { Bauchschmerz: ibu ? 2 : 1, ...(ibu ? { 'Was gegessen?': 'Milchreis', Medikamente: 'Mittel X' } : {}) } });
  }
  await seed(page, days);
  await page.goto('/#/wirkungen');
  await page.reload();
  await page.locator('.imp-question select[aria-label="Worauf"]').selectOption({ label: 'Bauchschmerz' });
  await expect(page.locator('.imp-row', { hasText: 'Mittel X' })).toHaveCount(0);
  const row = page.locator('.imp-row', { hasText: 'Milchreis' });
  await expect(row).toBeVisible();
  const pct = row.locator('.imp-row-head b');
  // „−30 %“ las sich wie „30 % weniger Schmerz“ (#9)
  await expect(pct).toHaveText(/^\d+ % schlechter$/);
  await expect(row).toContainText('mehr Bauchschmerz');
  await expect(row).toContainText('Hinweis, kein Beweis');
  // D-035: „schlechter“ wächst von der Mitte nach rechts (rot)
  const bar = row.locator('.imp-bar i.bad');
  const track = (await row.locator('.imp-bar').boundingBox())!;
  const fill = (await bar.boundingBox())!;
  expect(fill.x).toBeGreaterThanOrEqual(track.x + track.width / 2 - 2);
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

test('Zurück vom Tag: in „Alle Tage“ bleiben ältere Tage und die Scrollposition', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 40; o++) days.push({ o, mood: 1 + (o % 5), values: { Kopfschmerz: o % 4 } });
  await seed(page, days);
  await page.goto('/#/data/tage');
  await page.reload();

  // Smooth: ältere Tage laden von selbst, wenn das Ende der Liste ins Bild kommt (30 je Schritt)
  const rows = page.getByRole('region', { name: 'Tage', exact: true }).locator('.vl-day');
  await expect(rows).toHaveCount(30);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(rows).toHaveCount(40);
  const target = rows.nth(34);
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const y = await page.evaluate(() => window.scrollY);
  await target.click();
  // D-032: ein Tag öffnet die 24-Stunden-Ansicht
  await expect(page).toHaveURL(/#\/verlauf\/tag\?d=/);
  // erst zurück, wenn der Tag wirklich angezeigt wird (sonst sieht React den Wechsel gar nicht)
  await expect(page.locator('.dv-page')).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(40);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 60);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 60);
});

test('Zurück aus der 3D-Ansicht: der Verlauf steht wieder bei „Am Körper“, nicht oben', async ({ page }) => {
  await startDiary(page);
  const days: Day[] = [];
  for (let o = 0; o < 20; o++) days.push({ o, mood: 1 + (o % 5), values: { Kopfschmerz: o % 4, Bauchschmerz: (o + 1) % 3 } });
  await seed(page, days);
  await editData(page, (data) => {
    const t = data.trackers[0].id;
    for (let i = 0; i < 3; i++) data.entries.push({ id: `kn${i}`, trackerId: t, timestamp: new Date(Date.now() - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
  });
  await openVerlauf(page);
  const card = page.getByRole('region', { name: 'Am Körper' });
  for (const go of [() => card.getByRole('listitem').first().getByRole('button').click(), () => card.getByRole('button', { name: '3D-Ansicht öffnen' }).click()]) {
    await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(200);
    await go();
    await expect(page).toHaveURL(/#\/body/);
    await expect(page.locator('.backbar-title')).toHaveText('Am Körper');
    await page.locator('.backbar').getByRole('button', { name: /Zurück/ }).click();
    await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 60);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 60);
  }
});

test('Montag: kein doppelter Wochenrückblick im Verlauf (der steht auf „Heute“)', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T10:00:00+01:00') }); // Mo., 30.11.2026
  await startDiary(page, false);
  const days: Day[] = [];
  for (let o = 0; o < 15; o++) days.push({ o, mood: 3, values: { Kopfschmerz: o >= 1 && o <= 7 && o % 2 ? 2 : 0 } });
  await seed(page, days);
  await openVerlauf(page);
  await expect(page.getByRole('region', { name: 'Beschwerden' })).toBeVisible();
  await expect(page.locator('.week-card')).toHaveCount(0);
  await page.goto('/#/');
  await expect(page.locator('.week-card')).toBeVisible();
});

test('nach Mitternacht bis 4 Uhr: „Heute“ und „Gestern“ nach dem Tagebuch-Tag', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T01:30:00+01:00') }); // 03.12. 01:30 = noch Tagebuch-Tag 02.12.
  await startDiary(page, false);
  await seed(page, [0, 1, 2].map((o) => ({ o, mood: 4, values: { Kopfschmerz: 0 } })));
  await openVerlauf(page);
  const titles = page.getByRole('region', { name: 'Letzte Tage' }).locator('.vl-top b');
  await expect(titles.nth(0)).toHaveText('Heute');
  await expect(titles.nth(1)).toHaveText('Gestern');
  // der Kalender endet mit dem Tagebuch-Tag 02.12. (Mittwoch): Do.–So. sind Zukunft
  await expect(page.getByRole('region', { name: 'Wie es mir ging' }).locator('.vl-cal-cell.future')).toHaveCount(4);
});
