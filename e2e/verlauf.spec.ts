import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/**
 * D-028 Schritt 3: neuer Verlauf – Zeitraum 4 Wochen | 3 Monate, Kalender nach Befinden, Beschwerden als
 * Streifen mit Einzelheiten und „Heute wieder“, letzte Tage, „Alle Tage“, Weg zu Wirkungen.
 * Nur synthetische Daten; feste Uhr Mi., 02.12.2026, 15 Uhr.
 */

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** 60 Tage: Befinden im Wechsel, Bauchschmerz zuletzt häufiger, Kopfschmerz seltener, Knie und Fuß am Körper. */
async function seedTwoMonths(page: Page) {
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const at = (o: number, h = 12) => { const d = new Date(); d.setDate(d.getDate() - o); d.setHours(h, 0, 0, 0); return d; };
    data.entries = [];
    data.days = {};
    data.health = {};
    for (let o = 0; o < 60; o++) {
      if (o === 4 || o === 11) continue; // zwei Tage ohne Eintrag
      const d = at(o);
      const k = key(d);
      const bauch = o < 28 ? (o % 3 === 0 ? 2 : o % 5 === 0 ? 1 : 0) : o % 4 === 0 ? 1 : 0;
      const kopf = o < 28 ? (o % 7 === 0 ? 1 : 0) : o % 2 === 0 ? 2 : 0;
      data.entries.push({ id: `d${o}`, trackerId: t.id, timestamp: d.toISOString(), values: { [id('Bauchschmerz')]: bauch, [id('Kopfschmerz')]: kopf } });
      if (o % 4 === 1) data.entries.push({ id: `k${o}`, trackerId: t.id, timestamp: at(o, 9).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2, quality: ['stechend'], worse: ['Treppe'] }] });
      if (o % 6 === 2) data.entries.push({ id: `f${o}`, trackerId: t.id, timestamp: at(o, 20).toISOString(), values: {}, body: [{ region: 'fuss-l', feature: 'kaelte', level: 1 }, ...(o === 2 ? [{ region: 'fuss-l', feature: 'schmerz', level: 3 }] : [])] });
      if (o % 9 !== 5) data.days[k] = { date: k, mood: 1 + ((o * 3) % 5), ...(o === 1 ? { note: 'Lange spazieren' } : {}) };
      data.health[k] = { date: k, sleepHours: 6 + (o % 3) * 0.5, source: 'health' };
    }
  });
  await page.goto('/#/data');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
}

test('Verlauf: Kalender, Tag antippen, Streifen, Einzelheiten, „Heute wieder“, letzte Tage', async ({ page }) => {
  await startDiary(page);
  await seedTwoMonths(page);

  // keine Kurven, kein Ablesefeld, keine Chips, kein „Was auffällt“, kein Wochenrückblick
  await expect(page.locator('canvas, .vl-readout, .vl-complaints, .week-card')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Was auffällt' })).toHaveCount(0);

  // Zeitraum 4 Wochen: 28 Tage im Kalender, Mo–So, Zukunft gestrichelt
  await expect(page.getByRole('tab', { name: '4 Wochen' })).toHaveAttribute('aria-selected', 'true');
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  await expect(cal.locator('.vl-cal-cell.mood, .vl-cal-cell.none')).toHaveCount(28);
  await expect(cal.locator('.vl-cal-cell.future')).toHaveCount(4); // Do.–So.
  // Tag ohne Befinden: gestreift
  await expect(cal.getByRole('gridcell', { name: /^Fr\., 27\.11\.: (ohne Befinden|nichts eingetragen)$/ })).toHaveClass(/none/);

  // Tag antippen → darunter mit „Öffnen“
  await cal.getByRole('gridcell', { name: /^Di\., 1\.12\./ }).click();
  const line = cal.locator('.vl-dayline');
  await expect(line).toContainText('Di., 1. Dez.');
  await expect(line).toContainText('„Lange spazieren“');
  // Smooth: Schlaf wie in „Letzte Tage“ (☾ 6,5 h), nicht „6,5 h Schlaf“ mit zwei Nachkommastellen
  await expect(line).toContainText(/☾ \d+(,\d)? h/);

  // Beschwerden: Bauch mehr als davor, Kopf weniger, Knie und Fuß mit Merkmal, Kälte und Schmerz getrennt
  const strips = page.getByRole('region', { name: 'Beschwerden' });
  await expect(strips.getByRole('button', { name: /^Bauchschmerz: .*mehr als davor/ })).toBeVisible();
  await expect(strips.getByRole('button', { name: /^Kopfschmerz: .*weniger/ })).toBeVisible();
  await expect(strips.getByRole('button', { name: /^Knie rechts · Schmerz: an 7 Tagen/ })).toBeVisible();
  await expect(strips.getByRole('button', { name: /^Fuß links · Kälte:/ })).toBeVisible();
  await expect(strips.getByRole('button', { name: /^Fuß links · Schmerz: an 1 Tag/ })).toBeVisible();
  await expect(strips.locator('.vl-strip').first().locator('.vl-cells i')).toHaveCount(28);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, 'verlauf-neu');

  // Einzelheiten
  await strips.getByRole('button', { name: /^Knie rechts · Schmerz:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Knie rechts · Schmerz' });
  await expect(sheet).toContainText(/an 7 von \d+ eingetragenen Tagen · meist mittel · zuerst am/);
  await expect(sheet).toContainText('Fühlt sich an: stechend');
  await expect(sheet).toContainText('Schlimmer bei: Treppe');
  await expect(sheet.locator('.vl-moments li')).toHaveCount(3);
  await sheet.getByRole('button', { name: /^Alle \d+ Einträge$/ }).click();
  await expect(sheet.locator('.vl-moments li')).toHaveCount(15);
  await shot(page, 'verlauf-neu-einzelheiten');

  // „Heute wieder“: derselbe Eintrag wie über die Körper-Eingabe, mit Rückgängig
  const before = (await stored(page)).entries.length;
  await sheet.getByRole('button', { name: 'Heute wieder eintragen: mittel' }).click();
  await expect(sheet.getByRole('status')).toContainText('Für heute eingetragen: mittel');
  const after = await stored(page);
  expect(after.entries.length).toBe(before + 1);
  const added = after.entries[after.entries.length - 1];
  expect(added.body).toEqual([{ region: 'knie-r', feature: 'schmerz', level: 2, score: 5 }]);
  await sheet.getByRole('button', { name: 'Rückgängig' }).click();
  expect((await stored(page)).entries.length).toBe(before);
  await sheet.getByRole('button', { name: 'Heute wieder eintragen: mittel' }).click();
  // AUSKLAPPEN-10: unter „Alle Einträge“ steht unten „Nur die letzten drei“ – schließen mit ✕
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(strips.getByRole('button', { name: /^Knie rechts · Schmerz: an 8 Tagen/ })).toBeVisible();

  // 3 Monate: 91 Tage im Kalender und in jedem Streifen
  await page.getByRole('tab', { name: '3 Monate' }).click();
  await expect(cal.locator('.vl-cal-cell.mood, .vl-cal-cell.none')).toHaveCount(91);
  await expect(strips.locator('.vl-strip').first().locator('.vl-cells i')).toHaveCount(91);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, 'verlauf-neu-3-monate');

  // Letzte Tage (7, je mit Satz – D-037), „Alle Tage“ und Wirkungen
  const recent = page.getByRole('region', { name: 'Letzte Tage' });
  await expect(recent.locator('.vl-day')).toHaveCount(7);
  await expect(recent.locator('.vl-sentence')).toHaveCount(7);
  await expect(recent.locator('.vl-top b').first()).toHaveText('Heute');
  await recent.getByRole('button', { name: 'Alle Tage ›' }).click();
  await expect(page).toHaveURL(/#\/data\/tage$/);
  await expect(page.locator('.backbar-title')).toHaveText('Alle Tage');
  await expect(page.getByRole('region', { name: 'Tage', exact: true }).locator('.vl-day')).toHaveCount(30); // Smooth: 30 Tage je Schritt
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('tab', { name: '3 Monate' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: /Was tritt zusammen auf\? · Wirkungen/ }).click();
  await expect(page.getByRole('heading', { name: 'Wirkungen', level: 1 })).toBeVisible();
});

test('Zurück vom Tag: Zeitraum, angetippter Tag und Scrollposition bleiben', async ({ page }) => {
  await startDiary(page);
  await seedTwoMonths(page);
  await page.getByRole('tab', { name: '3 Monate' }).click();
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  await cal.getByRole('gridcell', { name: /^Mo\., 23\.11\./ }).click();
  const open = cal.locator('.vl-dayline').getByRole('button', { name: 'In Heute bearbeiten' });
  // mittig, damit die Tab-Leiste den Knopf nicht verdeckt (sonst scrollt der Klick selbst noch)
  await open.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(100);
  await open.click();
  await expect(page).toHaveURL(/\?d=2026-11-23/);
  await expect(page.locator('.page.today')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('tab', { name: '3 Monate' })).toHaveAttribute('aria-selected', 'true');
  await expect(cal.locator('.vl-cal-cell.sel')).toHaveCount(1);
  await expect(cal.locator('.vl-dayline')).toContainText('Mo., 23. Nov.');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 60);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 60);
});

test('ein Jahr Daten: Verlauf steht schnell da', async ({ page }) => {
  await startDiary(page);
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const labels = ['Kopfschmerz', 'Bauchschmerz', 'Müdigkeit', 'Übelkeit', 'Tinnitus'].map(id);
    data.entries = [];
    data.days = {};
    for (let o = 0; o < 365; o++) {
      for (const h of [8, 13, 19]) {
        const d = new Date();
        d.setDate(d.getDate() - o);
        d.setHours(h, 0, 0, 0);
        data.entries.push({ id: `y${o}-${h}`, trackerId: t.id, timestamp: d.toISOString(), values: Object.fromEntries(labels.map((f, i) => [f, (o + i + h) % 4])), ...(o % 3 ? {} : { body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] }) });
      }
      const d = new Date();
      d.setDate(d.getDate() - o);
      data.days[key(d)] = { date: key(d), mood: 1 + (o % 5) };
    }
  });
  const t0 = Date.now();
  await page.goto('/#/data');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip')).toHaveCount(6);
  await page.getByRole('tab', { name: '3 Monate' }).click();
  await expect(page.getByRole('region', { name: 'Wie es mir ging' }).locator('.vl-cal-cell.mood')).toHaveCount(91);
  expect(Date.now() - t0).toBeLessThan(5000);
});

/**
 * Durchsicht P5 (02.12.): Verlauf zeigt alles, was auf „Heute“ steht – Körperkarte, ½-Werte, Tageswerte;
 * „Tabelle & Export“ liegt seit D-028 unter Mehr › Daten & Sicherung (CSV in Ortszeit, kein Querscrollen).
 * Nur synthetische Daten, Zeiten relativ zum Tagebuch-Tag (beginnt um 4 Uhr).
 */
test.describe('Durchsicht P5: Verlauf und Tabelle vollständig', () => {
  test('Körperkarte, ½, Tageswerte und Ortszeit in Verlauf, Tabelle, Suche und CSV', async ({ page }) => {
    await startDiary(page);
    await editData(page, (data) => {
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
    });
    await page.goto('/#/data');
    await page.reload();

    // Letzte Tage: Körperkarte zählt (Knie stark), ½ zählt auch – kein „ohne Beschwerden“
    const days = page.getByRole('region', { name: 'Letzte Tage' }).locator('.vl-day');
    // D-037: 7 Kalendertage, neuester oben, je mit Tagessatz (auch „Keine Einträge.“)
    await expect(days).toHaveCount(7);
    await expect(days.nth(0)).toContainText('Nacken · Verspannt / steif');
    await expect(days.nth(1).locator('.vl-sentence')).toContainText('Knie links · Schmerz nachmittags stark');
    await expect(days.nth(2).locator('.vl-sentence')).toHaveText('Keine Einträge.');
    await expect(days.nth(3)).toContainText('Kopfschmerz');
    await expect(page.getByRole('region', { name: 'Letzte Tage' })).not.toContainText('ohne Beschwerden');
    // Streifen kennen die Beschwerden von der Körperkarte und den ½-Wert
    const strips = page.getByRole('region', { name: 'Beschwerden' });
    await expect(strips.getByRole('button', { name: /^Knie links · Schmerz: an 1 Tag/ })).toBeVisible();
    await expect(strips.getByRole('button', { name: /^Kopfschmerz: an 2 Tagen/ })).toBeVisible();

    // D-028: Tabelle & Export nicht mehr im Verlauf, sondern unter Mehr › Daten & Sicherung
    await expect(page.getByRole('button', { name: 'Alle Einträge als Tabelle & Export' })).toHaveCount(0);
    await page.goto('/#/mehr');
    await page.getByRole('link', { name: /^Daten & Sicherung/ }).click();
    await expect(page).toHaveURL(/#\/settings\/data$/);

    // Tabelle: nur ein Tracker → keine Tracker-Spalte, kein Querscrollen
    await page.getByRole('button', { name: 'Alle Einträge als Tabelle & Export' }).click();
    const table = page.locator('.data-table');
    await expect(table.locator('thead')).not.toContainText('Tracker');
    const [sw, cw] = await page.locator('.table-scroll').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
    await expect(table.locator('tbody tr').filter({ hasText: 'Knie links · Schmerz' })).toContainText('stark');
    await expect(table.locator('tbody tr.dt-day')).toContainText('Spaziergang');
    await expect(page.locator('.data-controls')).toContainText('5 Einträge · 1 Tag mit Tageswerten');
    await shot(page, 'verlauf-tabelle');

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
