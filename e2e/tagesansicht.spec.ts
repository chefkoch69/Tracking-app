import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, shot, startDiary, stored } from './helpers';

/**
 * D-032 24-Stunden-Ansicht im Verlauf – 390 und 375 px, feste Uhr (Mi 02.12.2026, 15 Uhr Berlin),
 * nur synthetische Daten. Der angesehene Tag ist Di 01.12.: Achse ab 23:00 am Vorabend (Einschlafen 23:10).
 */

const HOUR = 64;
/** Achse des 01.12. beginnt am 30.11. um 23:00 → Pixel einer Uhrzeit am 01.12. */
const yOf = (h: number, m = 0) => (h + 1 + m / 60) * HOUR;
const noSideScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth);
const lanes = (page: Page) => page.locator('.dv-lanes');
const item = (page: Page, text: string | RegExp) => page.locator('.dv-item').filter({ hasText: text });

/** Synthetischer Tag: Armband-Schlaf, Morgen, Essen, Skifahren, Kopfschmerz mit Notiz */
async function seedDay(page: Page) {
  await editData(page, (data, { tracker, fieldId }) => {
    const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
    const ev = fieldId('Was ist passiert?');
    data.health = { ...(data.health ?? {}), '2026-12-01': { date: '2026-12-01', wake: '06:40', sleepStart: '23:10', sleepHours: 7.2, steps: 8432, source: 'health' } };
    data.entries.push(
      { id: 'tv-morgen', trackerId: tracker.id, timestamp: at(1, 7, 40), values: { [ev]: ['aufgestanden'] } },
      { id: 'tv-essen', trackerId: tracker.id, timestamp: at(1, 12, 30), values: { [ev]: ['gegessen'], [fieldId('Was gegessen?')]: 'Brot mit Käse' } },
      { id: 'tv-ski', trackerId: tracker.id, timestamp: at(1, 10, 0), values: { [ev]: ['Bewegung'] }, activity: { name: 'Skifahren', minutes: 180, effort: 'hard', place: 'outdoor' } },
      { id: 'tv-kopf', trackerId: tracker.id, timestamp: at(1, 14, 5), values: { [fieldId('Kopfschmerz')]: 2 }, symptomDetails: { [fieldId('Kopfschmerz')]: { note: 'beim Bücken schlimmer' } } },
    );
  });
  await page.reload();
}

/** Lage einer Karte auf der Achse (Pixel ab dem oberen Rand des Rasters) */
async function topOf(page: Page, el: Locator) {
  const grid = (await lanes(page).boundingBox())!;
  return (await el.boundingBox())!.y - grid.y;
}

/** Freie Stelle antippen: Uhrzeit am 01.12. (rechts am Rand, wo keine Karte liegt) */
async function tapSlot(page: Page, h: number, m = 0) {
  const box = (await lanes(page).boundingBox())!;
  await lanes(page).click({ position: { x: box.width - 12, y: yOf(h, m) + 6 } });
}

async function openFromCalendar(page: Page) {
  await page.getByRole('link', { name: 'Verlauf' }).last().click();
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  await cal.getByRole('gridcell', { name: /^Di\., 1\.12\./ }).click();
  await cal.locator('.vl-dayline').getByRole('button', { name: 'Tag ansehen ›' }).click();
  await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-01$/);
  await expect(page.locator('.backbar-title')).toHaveText('Tag');
}

for (const width of [390, 375]) {
  test.describe(`24-Stunden-Ansicht (${width} px)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Aus dem Kalender: Schlaf, Schritte, Skifahren als Block, Kopfschmerz mit Notiz, keine Jetzt-Linie', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      await openFromCalendar(page);

      await expect(page.locator('.dv-nav h1')).toContainText('Gestern');
      await expect(page.locator('.dv-band.sleep')).toBeVisible();
      await expect(page.locator('.dv-band.sleep')).toContainText('Schlaf 23:10–06:40 · 7,2 h');
      await expect(page.locator('.dv-allday')).toContainText(/8\s432 Schritte/);
      await expect(page.locator('.dv-allday')).toContainText('☾ 7,2 h');

      const ski = item(page, 'Skifahren');
      expect(Math.abs((await ski.boundingBox())!.height - 3 * HOUR)).toBeLessThanOrEqual(4);
      expect(Math.abs((await topOf(page, ski)) - yOf(10))).toBeLessThanOrEqual(4);
      const kopf = item(page, 'Kopfschmerz mittel');
      expect(Math.abs((await topOf(page, kopf)) - yOf(14, 5))).toBeLessThanOrEqual(4);
      await expect(kopf).toContainText('„beim Bücken schlimmer“');
      // TAG-9: schmale Karte neben dem Streifen nur mit dem Was („Gegessen:“ sagt das Symbol)
      expect(Math.abs((await topOf(page, item(page, 'Brot mit Käse'))) - yOf(12, 30))).toBeLessThanOrEqual(4);
      // Essen liegt während des Skifahrens: zwei Spalten, Skifahren links
      const meal = (await item(page, 'Brot mit Käse').boundingBox())!;
      expect(meal.x).toBeGreaterThan((await ski.boundingBox())!.x + 20);
      await expect(page.locator('.dv-now')).toHaveCount(0);
      expect(await noSideScroll(page)).toBe(true);
      // große Tippflächen
      for (const b of await page.locator('.dv-card, .dv-nav .dn-btn, .dv-fab, .dv-mode button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await kopf.scrollIntoViewIfNeeded();
      await shot(page, `tagesansicht-${width}`);
    });

    test('Freie Stelle antippen: Skifahren 10:00–13:00 eintragen, Spazieren um 16:00, Essen um 18:00', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(page.locator('.dv-empty')).toContainText('Noch nichts an diesem Tag');
      // Leerer Tag: Achse 04:00–04:00, ab 04:00 gemessen
      const y10 = (10 - 4) * HOUR;
      const box = (await lanes(page).boundingBox())!;
      await lanes(page).click({ position: { x: box.width - 12, y: y10 + 6 } });
      const sheet = page.getByRole('dialog', { name: 'Was war um 10:00?' });
      await expect(sheet).toBeVisible();
      // D-034: Entwurf statt Platzhalter – 1 Std lang, über dem kleinen Fenster
      await expect(page.locator('.dv-draft')).toContainText('10:00 – 11:00');
      await sheet.getByRole('button', { name: 'Aktivität' }).click();
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('10:00');
      await f.getByRole('button', { name: 'Skifahren' }).click();
      await f.getByRole('button', { name: '3 Std', exact: true }).click();
      await shot(page, `tagesansicht-eintragen-${width}`);
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const ski = item(page, 'Skifahren');
      await expect(ski).toBeVisible();
      await expect(ski).toHaveClass(/hl/);
      expect(Math.abs((await ski.boundingBox())!.height - 3 * HOUR)).toBeLessThanOrEqual(4);
      const e1 = (await stored(page)).entries.at(-1);
      expect(e1.activity).toEqual({ name: 'Skifahren', minutes: 180 });
      expect(new Date(e1.timestamp).toISOString()).toBe(new Date('2026-12-01T10:00:00+01:00').toISOString());

      // 16:00 → Aktivität › Spazieren 30 Min
      await lanes(page).click({ position: { x: box.width - 12, y: (16 - 4) * HOUR + 6 } });
      await page.getByRole('dialog', { name: 'Was war um 16:00?' }).getByRole('button', { name: 'Aktivität' }).click();
      const f2 = page.getByRole('form', { name: 'Aktivität eintragen' });
      await f2.getByRole('button', { name: 'Spazieren' }).click();
      await f2.getByRole('button', { name: '30 Min', exact: true }).click();
      await f2.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(item(page, 'Spazieren')).toBeVisible();
      const e2 = (await stored(page)).entries.at(-1);
      expect(new Date(e2.timestamp).toISOString()).toBe(new Date('2026-12-01T16:00:00+01:00').toISOString());

      // 18:00 → Essen „Apfel“ (dieselbe Eingabe wie auf Heute, ohne „Jetzt / vor 15 Min“)
      await lanes(page).click({ position: { x: box.width - 12, y: (18 - 4) * HOUR + 6 } });
      const s3 = page.getByRole('dialog', { name: 'Was war um 18:00?' });
      await s3.getByRole('button', { name: 'Essen', exact: true }).click();
      const meal = page.getByRole('dialog', { name: 'Essen um 18:00' });
      await expect(meal.locator('.mc-at')).toHaveText('um 18:00');
      await expect(meal.locator('.mc-when select')).toHaveCount(0);
      await meal.getByLabel('Was hast du gegessen?').fill('Apfel');
      await meal.getByRole('button', { name: /^Speichern/ }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(item(page, 'Gegessen: Apfel')).toBeVisible();
      const e3 = (await stored(page)).entries.at(-1);
      expect(new Date(e3.timestamp).toISOString()).toBe(new Date('2026-12-01T18:00:00+01:00').toISOString());
      expect(await noSideScroll(page)).toBe(true);
    });

    test('Eintrag antippen: Fenster mit Notiz und Bearbeiten; Zurück führt an dieselbe Stelle', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      // Kopfschmerz antippen → Fenster, Notiz ändern
      await item(page, 'Kopfschmerz mittel').getByRole('button').click();
      const sheet = page.getByRole('dialog', { name: /^14:05 · Kopfschmerz$/ });
      await expect(sheet).toBeVisible();
      // T5: ✕ rechts oben und ganz im Bild (auch bei kurzem Titel nicht in der Mitte)
      const x = (await sheet.locator('.sheet-x').boundingBox())!;
      expect(x.x + x.width).toBeLessThanOrEqual(width);
      expect(x.x).toBeGreaterThan(width - 80);
      await sheet.getByRole('button', { name: /Notiz zu Kopfschmerz: beim Bücken schlimmer – ändern/ }).click();
      await sheet.getByLabel('Notiz zu Kopfschmerz').fill('beim Bücken und Husten schlimmer');
      // EINTRAG-10/11: die Taste der Notiz heißt „Notiz speichern“ (das „Fertig“ unten schließt das Fenster)
      await expect(sheet.getByRole('button', { name: 'Fertig' })).toHaveCount(1);
      await sheet.getByRole('button', { name: 'Notiz speichern' }).click();
      await expect(sheet.getByRole('status').filter({ hasText: '✓ gespeichert' })).toBeVisible();
      const kopfId = await page.evaluate(() => {
        const d = JSON.parse(localStorage.getItem('byot:data')!);
        return d.trackers.find((t: { quick?: boolean }) => t.quick).fields.find((f: { label: string }) => f.label === 'Kopfschmerz').id as string;
      });
      await expect.poll(async () => (await stored(page)).entries.find((e: { id: string }) => e.id === 'tv-kopf').symptomDetails[kopfId].note).toBe('beim Bücken und Husten schlimmer');
      await sheet.getByRole('button', { name: 'Fertig' }).last().click();
      await expect(item(page, 'Kopfschmerz')).toContainText('Husten');

      // Bearbeiten öffnet den Eintrag; Zurück kommt an dieselbe Stelle der Tagesansicht
      const y = await page.evaluate(() => window.scrollY);
      await item(page, 'Kopfschmerz').getByRole('button').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await expect(page).toHaveURL(/#\/t\/.+\/entry\/tv-kopf$/);
      await page.getByRole('button', { name: 'Zurück' }).click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-01$/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 30);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 30);

      // Skifahren antippen → Bearbeiten öffnet das Aktivitäts-Formular im Fenster
      await item(page, 'Skifahren').getByRole('button').click();
      const skiX = (await page.getByRole('dialog', { name: /^10:00 · Skifahren$/ }).locator('.sheet-x').boundingBox())!;
      expect(skiX.x + skiX.width).toBeLessThanOrEqual(width);
      await page.getByRole('dialog').getByRole('button', { name: 'Bearbeiten', exact: true }).click();
      await expect(page.getByRole('form', { name: 'Aktivität ändern' })).toBeVisible();
    });

    test('REVIEW C3-P2: Schlaf-Band der nächsten Nacht öffnet und ändert die nächste Nacht, nicht die letzte', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      // nächste Nacht (gespeichert unter 02.12.): Einschlafen 23:30 vom Armband, Stunden von Hand
      await editData(page, (data) => {
        data.health = { ...(data.health ?? {}), '2026-12-02': { date: '2026-12-02', wake: '07:00', sleepStart: '23:30', source: 'health' } };
        data.days = { ...(data.days ?? {}), '2026-12-02': { ...(data.days?.['2026-12-02'] ?? {}), date: '2026-12-02', sleepHours: 6.5 } };
      });
      await page.reload();
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      const next = page.locator('.dv-band.nextSleep');
      await expect(next).toContainText('Schlaf ab 23:30');
      await next.getByRole('button').click();
      const sheet = page.getByRole('dialog', { name: 'Schlaf (nächste Nacht)' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('group', { name: 'Schlafdauer' }).locator('output')).toHaveText('6,5 h');
      await expect(sheet).not.toContainText('7,2 h');
      await sheet.getByRole('button', { name: 'Eine halbe Stunde mehr' }).click();
      await expect.poll(async () => (await stored(page)).days['2026-12-02'].sleepHours).toBe(7);
      expect((await stored(page)).days?.['2026-12-01']?.sleepHours).toBeUndefined();
      await sheet.getByRole('button', { name: 'Schließen' }).first().click();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // letzte Nacht (01.12., Armband 7,2 h)
      await page.locator('.dv-band.sleep').getByRole('button').click();
      const last = page.getByRole('dialog', { name: 'Schlaf (letzte Nacht)' });
      await expect(last).toContainText('7,2 h');
      await expect(last).toContainText('vom Armband');
    });

    test('REVIEW C4-P2: Uhrzeit ändern behält das Angefangene (Beschwerde, Essen) und speichert zur neuen Zeit', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      const box = (await lanes(page).boundingBox())!;
      // leerer Tag: Achse ab 04:00
      await lanes(page).click({ position: { x: box.width - 12, y: (14 - 4) * HOUR + 6 } });
      const sheet = page.getByRole('dialog', { name: 'Was war um 14:00?' });
      await sheet.getByRole('button', { name: 'Beschwerde', exact: true }).click();
      const qa = page.locator('.qa-sheet');
      const tile = qa.getByRole('button', { name: /^Kopfschmerz/ }).first();
      await tile.click();
      await tile.click();
      const name = await tile.getAttribute('aria-label');
      expect(name).toMatch(/^Kopfschmerz: /);
      await expect(qa.locator('.qc-tile.on')).toHaveCount(1);
      await qa.getByLabel('Uhrzeit').fill('14:30');
      await expect(page.getByRole('dialog', { name: 'Beschwerde um 14:30' })).toBeVisible();
      await expect(qa.locator('.qc-tile.on')).toHaveCount(1);
      await expect(tile).toHaveAccessibleName(name!);
      await qa.getByRole('button', { name: /^Speichern/ }).first().click();
      await expect.poll(async () => (await stored(page)).entries.length).toBe(1);
      const e1 = (await stored(page)).entries.at(-1);
      expect(new Date(e1.timestamp).toISOString()).toBe(new Date('2026-12-01T14:30:00+01:00').toISOString());
      await page.keyboard.press('Escape');
      if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).first().click();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Essen: Text bleibt nach Ändern der Uhrzeit stehen
      await lanes(page).click({ position: { x: box.width - 12, y: (18 - 4) * HOUR + 6 } });
      await page.getByRole('dialog', { name: 'Was war um 18:00?' }).getByRole('button', { name: 'Essen', exact: true }).click();
      const meal = page.locator('.qa-sheet');
      await meal.getByLabel('Was hast du gegessen?').fill('Apfel');
      await meal.getByLabel('Uhrzeit').fill('18:45');
      await expect(page.getByRole('dialog', { name: 'Essen um 18:45' })).toBeVisible();
      await expect(meal.getByLabel('Was hast du gegessen?')).toHaveValue('Apfel');
      await meal.getByRole('button', { name: /^Speichern/ }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const e2 = (await stored(page)).entries.at(-1);
      expect(new Date(e2.timestamp).toISOString()).toBe(new Date('2026-12-01T18:45:00+01:00').toISOString());
      await expect(item(page, 'Gegessen: Apfel')).toBeVisible();
    });

    test('Zurück (Übersicht) führt an dieselbe Stelle im Verlauf; Tage wechseln mit ‹ › und Wischen', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      const recent = page.getByRole('region', { name: 'Letzte Tage' });
      await recent.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const y = await page.evaluate(() => window.scrollY);
      expect(y).toBeGreaterThan(100);
      await recent.locator('.vl-day').filter({ hasText: 'Gestern' }).click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-01$/);
      await page.getByRole('tab', { name: 'Übersicht' }).click();
      await expect(page).toHaveURL(/#\/data$/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 40);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(y + 40);

      // Übersicht | Tag im Kopf des Verlaufs: heute; › ist an heute gesperrt, die Jetzt-Linie steht da
      await page.getByRole('tab', { name: 'Tag' }).click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-02$/);
      await expect(page.locator('.dv-nav h1')).toContainText('Heute');
      await expect(page.getByRole('button', { name: 'Tag danach' })).toBeDisabled();
      await expect(page.locator('.dv-now')).toHaveCount(1);
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await expect(page).toHaveURL(/d=2026-12-01$/);
      await expect(page.locator('.dv-nav h1')).toContainText('Gestern');
      // Wischen nach rechts = Tag davor
      const head = (await page.locator('.dv-head').boundingBox())!;
      await page.locator('.dv-head').dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: head.x + 60, clientY: head.y + 20 }] });
      await page.locator('.dv-head').dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: head.x + 260, clientY: head.y + 24 }] });
      await expect(page).toHaveURL(/d=2026-11-30$/);
      // T4: auch auf dem Raster selbst – nach links = Tag danach; senkrecht ändert nichts
      const grid = (await lanes(page).boundingBox())!;
      const gy = Math.max(grid.y, 300) + 40;
      await lanes(page).dispatchEvent('touchstart', { touches: [{ identifier: 2, clientX: grid.x + 30, clientY: gy }] });
      await lanes(page).dispatchEvent('touchend', { changedTouches: [{ identifier: 2, clientX: grid.x + 30, clientY: gy + 200 }] });
      await expect(page).toHaveURL(/d=2026-11-30$/);
      await lanes(page).dispatchEvent('touchstart', { touches: [{ identifier: 3, clientX: grid.x + grid.width - 30, clientY: gy }] });
      await lanes(page).dispatchEvent('touchend', { changedTouches: [{ identifier: 3, clientX: grid.x + grid.width - 230, clientY: gy + 10 }] });
      await expect(page).toHaveURL(/d=2026-12-01$/);
      await page.getByRole('button', { name: 'Heute', exact: true }).click();
      await expect(page).toHaveURL(/d=2026-12-02$/);
    });

    test('Wege hinein: Alle Tage, Beschwerde-Einzelheiten (Eintrag hervorgehoben), Mein Tag; viele gleichzeitig = „+N“', async ({ page }) => {
      await startDiary(page);
      await seedDay(page);
      // sechs Einträge um 14 Uhr am 30.11.
      await editData(page, (data, { tracker, fieldId }) => {
        for (let i = 0; i < 6; i++)
          data.entries.push({ id: `tv-viel-${i}`, trackerId: tracker.id, timestamp: new Date(2026, 10, 30, 14, i).toISOString(), values: { [fieldId('Übelkeit')]: 1 } });
      });
      await page.reload();

      // Mein Tag › 24 Std ansehen
      await page.getByRole('button', { name: '24 Std ansehen ›' }).click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-02$/);

      // Beschwerde-Einzelheiten → der Eintrag mittig und hervorgehoben
      await page.getByRole('link', { name: 'Verlauf' }).last().click();
      await page.getByRole('region', { name: 'Beschwerden' }).getByRole('button', { name: /^Kopfschmerz/ }).click();
      await page.getByRole('dialog').locator('.vl-moment-main').first().click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-12-01&e=tv-kopf$/);
      const kopf = item(page, 'Kopfschmerz');
      await expect(kopf).toHaveClass(/hl/);
      const box = (await kopf.boundingBox())!;
      expect(box.y).toBeGreaterThan(100);
      expect(box.y + box.height).toBeLessThan(844 - 60);

      // Alle Tage → Tag
      await page.goto('/#/verlauf/tage');
      await page.getByRole('region', { name: 'Tage', exact: true }).locator('.vl-day').filter({ hasText: /30\.11\./ }).click();
      await expect(page).toHaveURL(/#\/verlauf\/tag\?d=2026-11-30$/);
      const more = page.locator('.dv-more');
      await expect(more).toHaveCount(1);
      await expect(more).toHaveText('+4');
      await expect(page.locator('.dv-item:not(.dv-more)')).toHaveCount(2);
      expect(await noSideScroll(page)).toBe(true);
      await more.getByRole('button').click();
      const list = page.getByRole('dialog', { name: /weitere/ });
      await expect(list.locator('.dv-more-row')).toHaveCount(4);
      await list.locator('.dv-more-row').first().click();
      await expect(page.getByRole('dialog', { name: /^14:0\d · Übelkeit/ })).toBeVisible();
    });
  });
}
