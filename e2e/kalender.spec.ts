import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, nextFrames, shot, startDiary, stored } from './helpers';

/**
 * D-034 / R5-16 Tagesansicht ziehen wie bei Google Calendar – 390×844 und 375×667, feste Uhr
 * (Mi 02.12.2026, 15 Uhr Berlin), nur synthetische Daten. Gezogen wird mit künstlichen Touch-Ereignissen
 * (touchstart → 0,5 s halten → touchmove → touchend), wie sie der Gesten-Haken im Raster empfängt;
 * einmal mit echten Touch-Ereignissen über CDP, dass schnelles Wischen weiter scrollt.
 */

const HOUR = 64;
const lanes = (page: Page) => page.locator('.dv-lanes');
const item = (page: Page, text: string | RegExp) => page.locator('.dv-item:not(.dv-lift)').filter({ hasText: text });
const entryById = async (page: Page, id: string) => (await stored(page)).entries.find((e: { id: string }) => e.id === id);
const local = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });

/** Pixel einer Uhrzeit auf einer Achse ab 04:00 (Tag ohne Schlaf) */
const yOf = (h: number, m = 0) => (h - 4 + m / 60) * HOUR;

type Pt = { x: number; y: number };
/** Künstliches Touch-Ereignis an das Raster (der Haken sucht das Ziel selbst unter dem Punkt) */
async function touch(page: Page, type: 'touchstart' | 'touchmove' | 'touchend', p: Pt) {
  const t = [{ identifier: 1, clientX: p.x, clientY: p.y }];
  await lanes(page).dispatchEvent(type, type === 'touchend' ? { touches: [], changedTouches: t } : { touches: t, changedTouches: t });
}
/** Gedrückt halten (0,5 s), dann in Schritten ziehen; `release: false` lässt den Finger liegen */
async function drag(page: Page, from: Pt, to: Pt, { hold = 500, steps = 6, release = true } = {}) {
  await touch(page, 'touchstart', from);
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= steps; i++) {
    await touch(page, 'touchmove', { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
    await nextFrames(page, 1);
  }
  if (release) await touch(page, 'touchend', to);
}
/** Bildschirm-Punkt einer Uhrzeit (x: rechts im freien Rand bzw. `x` ab links) */
async function at(page: Page, h: number, m = 0, x?: number): Promise<Pt> {
  const box = (await lanes(page).boundingBox())!;
  return { x: box.x + (x ?? box.width - 14), y: box.y + yOf(h, m) };
}
/** Seite so rollen, dass diese Uhrzeit oben im sichtbaren Raster steht */
async function scrollTo(page: Page, h: number, m = 0) {
  await expect(lanes(page)).toBeVisible();
  // die Seite rollt beim Öffnen selbst an ihre Stelle – erst danach
  await page.waitForTimeout(150);
  await page.evaluate((dy) => {
    const head = document.querySelector('.dv-head')!.getBoundingClientRect().bottom;
    window.scrollBy(0, document.querySelector('.dv-lanes')!.getBoundingClientRect().top + dy - head - 24);
  }, yOf(h, m));
  await nextFrames(page);
}
const center = async (l: Locator): Promise<Pt> => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** Synthetische Einträge am 01.12. (Di): Skifahren 10:00 3 Std, Kopfschmerz 13:30 */
async function seed(page: Page, which: ('ski' | 'kopf' | 'eve' | 'heute')[]) {
  await editData(page, (data, { tracker, fieldId }, list) => {
    const ts = (d: number, h: number, m = 0, mo = 11) => new Date(2026, mo, d, h, m).toISOString();
    const ev = fieldId('Was ist passiert?');
    for (const w of list) {
      if (w === 'ski') data.entries.push({ id: 'kz-ski', trackerId: tracker.id, timestamp: ts(1, 10), values: { [ev]: ['Bewegung'] }, activity: { name: 'Skifahren', minutes: 180, effort: 'hard' } });
      if (w === 'kopf') data.entries.push({ id: 'kz-kopf', trackerId: tracker.id, timestamp: ts(1, 13, 30), values: { [fieldId('Kopfschmerz')]: 2 } });
      // vom Vorabend (30.11. 23:30) – steht oben auf der Achse des 01.12.
      if (w === 'eve') {
        data.health = { ...(data.health ?? {}), '2026-12-01': { date: '2026-12-01', wake: '06:40', sleepStart: '23:10', source: 'health' } };
        data.entries.push({ id: 'kz-eve', trackerId: tracker.id, timestamp: ts(30, 23, 30, 10), values: { [fieldId('Übelkeit')]: 1 } });
      }
      if (w === 'heute') data.entries.push({ id: 'kz-heute', trackerId: tracker.id, timestamp: ts(2, 13, 30), values: { [fieldId('Kopfschmerz')]: 1 } });
    }
  }, which);
  await page.reload();
}

for (const [width, height] of [
  [390, 844],
  [375, 667],
] as const) {
  test.describe(`Tagesansicht ziehen (${width}×${height})`, () => {
    test.use({ viewport: { width, height } });

    test('1+2: Antippen = Entwurf 1 Std über dem Fenster; Punkt ziehen → 1½ Std Skifahren; andere Art = Zeitpunkt', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 14);
      await page.mouse.click((await at(page, 15, 30)).x, (await at(page, 15, 30)).y + 6);
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('Neu · 15:30 – 16:30');
      const sheet = page.getByRole('dialog', { name: 'Was war um 15:30?' });
      await expect(sheet).toBeVisible();
      await expect.poll(async () => (await draft.boundingBox())!.y + (await draft.boundingBox())!.height).toBeLessThan((await sheet.boundingBox())!.y);
      // klein unten: die Arten in einer Zeile, darüber bleibt das Raster
      expect((await sheet.boundingBox())!.height).toBeLessThanOrEqual(Math.round(height * 0.36));
      await shot(page, `kalender-entwurf-${width}`);

      // Punkt unten auf 17:00 ziehen (sofort, ohne Halten)
      const handle = draft.locator('.dv-handle');
      expect((await handle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const h0 = await center(handle);
      await drag(page, h0, { x: h0.x, y: h0.y + 0.5 * HOUR }, { hold: 0 });
      await expect(draft).toContainText('15:30 – 17:00');
      await expect(page.getByRole('dialog', { name: '15:30 – 17:00 · 1½ Std' })).toBeVisible();
      // Länge gezogen: „Aktivität“ ist hervorgehoben
      await expect(page.locator('.qa-kind.suggest')).toHaveText('Aktivität');
      await page.getByRole('dialog').getByRole('button', { name: 'Aktivität', exact: true }).click();
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('15:30');
      await expect(f.getByRole('button', { name: '1½ Std', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await f.getByRole('button', { name: 'Skifahren' }).click();
      // Formular → Entwurf: 2 Std
      await f.getByRole('button', { name: '2 Std', exact: true }).click();
      await expect(draft).toContainText('15:30 – 17:30');
      await f.getByRole('button', { name: '1½ Std', exact: true }).click();
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const ski = item(page, 'Skifahren');
      await expect(ski).toBeVisible();
      expect(Math.abs((await ski.boundingBox())!.height - 1.5 * HOUR)).toBeLessThanOrEqual(4);
      const e = (await stored(page)).entries.at(-1);
      expect(e.activity).toEqual({ name: 'Skifahren', minutes: 90 });
      expect(new Date(e.timestamp).toISOString()).toBe(new Date('2026-12-01T15:30:00+01:00').toISOString());

      // 2: antippen, dann Beschwerde – der Entwurf schrumpft zum Zeitpunkt, gespeichert um 18:30
      await scrollTo(page, 17);
      const p = await at(page, 18, 30);
      await page.mouse.click(p.x, p.y + 6);
      await page.getByRole('dialog', { name: 'Was war um 18:30?' }).getByRole('button', { name: 'Beschwerde', exact: true }).click();
      await expect.poll(async () => (await draft.boundingBox())!.height).toBeLessThanOrEqual(46);
      const qa = page.locator('.qa-sheet');
      const tile = qa.getByRole('button', { name: /^Kopfschmerz/ }).first();
      await tile.click();
      await tile.click();
      await qa.getByRole('button', { name: /^Speichern/ }).first().click();
      await expect.poll(async () => (await stored(page)).entries.length).toBe(2);
      const k = (await stored(page)).entries.at(-1);
      expect(local(k.timestamp)).toBe('18:30');
      expect(k.activity).toBeUndefined();
    });

    test('3: gedrückt halten und ziehen zeichnet 10:00–13:00 – Aktivität ist gewählt, Dauer 3 Std', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 9, 30);
      const a = await at(page, 10, 5);
      const b = await at(page, 13, 0);
      await drag(page, a, b, { release: false });
      await expect(page.locator('.dv-bubble')).toHaveText('10:00 – 13:00 · 3 Std');
      await expect(page.locator('.dv-tick')).toHaveCount(1);
      await touch(page, 'touchend', b);
      await expect(page.locator('.dv-draft')).toContainText('10:00 – 13:00');
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f).toBeVisible();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('10:00');
      await expect(f.getByRole('button', { name: '3 Std', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await f.getByRole('button', { name: 'Spazieren' }).click();
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect((await stored(page)).entries.at(-1).activity).toEqual({ name: 'Spazieren', minutes: 180 });
    });

    test('4+5: Dauer am unteren Rand ziehen (210 Min) und verschieben (13:30 → 14:00), je mit Rückgängig', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['ski']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 11);
      const ski = item(page, 'Skifahren');
      const box = (await ski.boundingBox())!;
      const from = { x: box.x + box.width / 2, y: box.y + box.height - 8 };
      await drag(page, from, { x: from.x, y: from.y + 0.5 * HOUR }, { release: false });
      await expect(page.locator('.dv-bubble')).toHaveText('10:00 – 13:30 · 3½ Std');
      await expect(page.locator('.dv-lift')).toHaveCount(1);
      await expect(ski).toHaveClass(/lifted/);
      await touch(page, 'touchend', { x: from.x, y: from.y + 0.5 * HOUR });
      await expect.poll(async () => (await entryById(page, 'kz-ski')).activity.minutes).toBe(210);
      expect(await entryById(page, 'kz-ski')).toMatchObject({ id: 'kz-ski', activity: { name: 'Skifahren', minutes: 210, effort: 'hard' } });
      const bar = page.locator('.undo-bar');
      await expect(bar).toContainText('Skifahren: bis 13:30 · 3½ Std');
      // ausgewählt: Griffe oben und unten (Tippfläche 44 px)
      await expect(ski).toHaveClass(/sel/);
      for (const hnd of await ski.locator('.dv-handle').all()) expect((await hnd.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await bar.getByRole('button', { name: 'Rückgängig' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await shot(page, `kalender-dauer-${width}`);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect.poll(async () => (await entryById(page, 'kz-ski')).activity.minutes).toBe(180);
      await expect(bar).toContainText('✓ Zurückgenommen');

      // 5: Kopfschmerz verschieben (eigener Eintrag)
      await seed(page, ['kopf']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 12, 30);
      const kopf = item(page, 'Kopfschmerz');
      const c = await center(kopf);
      await drag(page, c, { x: c.x, y: c.y + 0.5 * HOUR }, { release: false });
      await expect(page.locator('.dv-bubble')).toHaveText('14:00');
      await touch(page, 'touchend', { x: c.x, y: c.y + 0.5 * HOUR });
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('14:00');
      await expect(page.locator('.undo-bar')).toContainText('Kopfschmerz: 13:30 → 14:00');
      await page.locator('.undo-bar').getByRole('button', { name: 'Rückgängig' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:30');
      expect((await stored(page)).entries.filter((e: { id: string }) => e.id === 'kz-kopf')).toHaveLength(1);
    });

    test('6+7: schnelles Wischen scrollt (echte Touch-Ereignisse), seitlich wechselt den Tag – nach dem Abheben nicht', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 12);
      const kopf = item(page, 'Kopfschmerz');
      const c = await center(kopf);
      const y0 = await page.evaluate(() => window.scrollY);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] });
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x, y: c.y - i * 25 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 40);
      await expect(page.locator('.dv-lift')).toHaveCount(0);
      expect(local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:30');

      // 7: gedrückt halten, dann seitlich – kein Tageswechsel
      await scrollTo(page, 12);
      const c2 = await center(kopf);
      await drag(page, c2, { x: c2.x - 200, y: c2.y + 1 });
      await page.waitForTimeout(200);
      await expect(page).toHaveURL(/d=2026-12-01$/);
      expect(local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:30');
      // jetzt ausgewählt; Antippen daneben hebt die Auswahl auf (ohne Entwurf)
      await expect(kopf).toHaveClass(/sel/);
      const free = await at(page, 15, 0);
      await page.mouse.click(free.x, free.y);
      await expect(kopf).not.toHaveClass(/sel/);
      await expect(page.locator('.dv-draft')).toHaveCount(0);
      // freies Wischen (ohne Halten) wechselt den Tag wie bisher
      await scrollTo(page, 7);
      const p = await at(page, 8, 0, 30);
      await touch(page, 'touchstart', p);
      await touch(page, 'touchend', { x: p.x + 220, y: p.y + 6 });
      await expect(page).toHaveURL(/d=2026-11-30$/);
    });

    test('8+9: heute nicht nach jetzt („spätestens jetzt“), Vorabend bleibt beim Vortag (bis 03:45)', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['heute', 'eve']);
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await scrollTo(page, 13);
      const k = item(page, 'Kopfschmerz');
      const c = await center(k);
      await drag(page, c, { x: c.x, y: c.y + 2.5 * HOUR }, { release: false });
      await expect(page.locator('.dv-bubble')).toHaveText('15:00 · spätestens jetzt');
      await touch(page, 'touchend', { x: c.x, y: c.y + 2.5 * HOUR });
      await expect.poll(async () => local((await entryById(page, 'kz-heute')).timestamp)).toBe('15:00');

      // 9: Eintrag vom Vorabend (30.11. 23:30) auf der Achse des 01.12. unter 04:00 ziehen
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      const eve = item(page, 'Übelkeit');
      await eve.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, 0));
      await nextFrames(page);
      const e0 = await center(eve);
      await drag(page, e0, { x: e0.x, y: e0.y + 5 * HOUR }, { release: false, steps: 10 });
      await expect(page.locator('.dv-bubble')).toHaveText('bis 03:45 · gehört zu gestern');
      await touch(page, 'touchend', { x: e0.x, y: e0.y + 5 * HOUR });
      await expect.poll(async () => (await entryById(page, 'kz-eve')).timestamp).toBe(new Date('2026-12-01T03:45:00+01:00').toISOString());
    });

    test('10: am unteren Rand rollt die Seite mit', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 12);
      // Uhrzeit am unteren Bildschirmrand vor dem Ziehen
      const lastVisible = await page.evaluate(() => (window.innerHeight - document.querySelector('.dv-lanes')!.getBoundingClientRect().top) / 64 + 4);
      const y0 = await page.evaluate(() => window.scrollY);
      const c = await center(item(page, 'Kopfschmerz'));
      const edge = { x: c.x, y: height - 90 };
      await drag(page, c, edge, { release: false, steps: 8 });
      await page.waitForTimeout(1000);
      await touch(page, 'touchend', edge);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 100);
      const ts = new Date((await entryById(page, 'kz-kopf')).timestamp);
      const hours = ts.getHours() + ts.getMinutes() / 60 + (ts.getDate() === 2 ? 24 : 0);
      expect(hours).toBeGreaterThan(lastVisible);
    });

    test('11+12: im Fenster Uhrzeit, ±15 Min, von–bis, Dauer; Löschen mit Rückgängig (gleiche ID)', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf', 'ski']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await item(page, 'Kopfschmerz').getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Kopfschmerz/ });
      await expect(sheet.getByLabel('Uhrzeit')).toHaveValue('13:30');
      const later = sheet.getByRole('button', { name: 'Um 15 Minuten später' });
      for (const b of [later, sheet.getByRole('button', { name: 'Um 15 Minuten früher' })]) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await later.click();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:45');
      await expect(sheet.locator('.undo-bar')).toContainText('Kopfschmerz: 13:30 → 13:45');
      await sheet.locator('.undo-bar').getByRole('button', { name: 'Rückgängig' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:30');
      await sheet.getByRole('button', { name: 'Um 15 Minuten früher' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('13:15');
      await sheet.getByLabel('Uhrzeit').fill('12:00');
      await sheet.getByLabel('Uhrzeit').blur();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('12:00');
      await expect(sheet).toContainText('Oder im Tag gedrückt halten und ziehen.');
      await sheet.getByRole('button', { name: 'Schließen' }).click();

      // Aktivität: von–bis, Fehlertext, Dauer ±, neuer Beginn behält die Dauer
      await item(page, 'Skifahren').getByRole('button').first().click();
      const s2 = page.getByRole('dialog', { name: /Skifahren/ });
      await expect(s2.getByLabel('Beginn')).toHaveValue('10:00');
      await expect(s2.getByLabel('Ende')).toHaveValue('13:00');
      await s2.getByLabel('Ende').fill('09:00');
      await s2.getByLabel('Ende').blur();
      await expect(s2.getByRole('alert')).toHaveText('Ende liegt vor dem Beginn');
      expect((await entryById(page, 'kz-ski')).activity.minutes).toBe(180);
      await s2.getByRole('button', { name: '15 Minuten länger' }).click();
      await expect.poll(async () => (await entryById(page, 'kz-ski')).activity.minutes).toBe(195);
      await s2.getByLabel('Beginn').fill('09:30');
      await s2.getByLabel('Beginn').blur();
      await expect.poll(async () => local((await entryById(page, 'kz-ski')).timestamp)).toBe('09:30');
      expect((await entryById(page, 'kz-ski')).activity).toEqual({ name: 'Skifahren', minutes: 195, effort: 'hard' });
      await shot(page, `kalender-fenster-${width}`);
      await s2.getByRole('button', { name: 'Schließen' }).click();

      // 12: Löschen → bestätigen → Rückgängig: derselbe Eintrag mit derselben ID
      await item(page, 'Kopfschmerz').getByRole('button').first().click();
      await page.getByRole('dialog', { name: /Kopfschmerz/ }).getByRole('button', { name: 'Löschen' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
      await expect.poll(async () => await entryById(page, 'kz-kopf')).toBeUndefined();
      const bar = page.locator('.undo-bar');
      await expect(bar).toContainText('Eintrag gelöscht');
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect.poll(async () => (await entryById(page, 'kz-kopf'))?.id).toBe('kz-kopf');
      await expect(item(page, 'Kopfschmerz')).toBeVisible();
    });

    test('15 (D1): gezogene Länge außerhalb der Knöpfe (75 Min) bleibt beim Versetzen – auch über das alte Ende hinaus', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 13, 30);
      // 14:00–15:15 zeichnen (75 Min, kein Knopf) → „bis 15:15“
      await drag(page, await at(page, 14, 5), await at(page, 15, 15));
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('14:00 – 15:15');
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('15:15');
      await f.getByRole('button', { name: 'Spazieren' }).click();

      // hinter das alte Ende versetzen: 16:00–17:15, im Formular „bis 17:15“, kein Fehler
      await scrollTo(page, 15, 30);
      const p16 = await at(page, 16, 0);
      await page.mouse.click(p16.x, p16.y + 6);
      await expect(draft).toContainText('16:00 – 17:15');
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('16:00');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('17:15');
      await expect(f.locator('.act-err')).toHaveCount(0);

      // eine Stunde früher als gezeichnet: 13:00–14:15, gespeichert mit 75 Min
      await scrollTo(page, 12, 30);
      const p13 = await at(page, 13, 0);
      await page.mouse.click(p13.x, p13.y + 6);
      await expect(draft).toContainText('13:00 – 14:15');
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('13:00');
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('14:15');
      await f.getByRole('button', { name: 'Speichern', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const e = (await stored(page)).entries.at(-1);
      expect(local(e.timestamp)).toBe('13:00');
      expect(e.activity).toEqual({ name: 'Spazieren', minutes: 75 });
    });

    test('16 (T3): Entwurf und Zeit-Blase liegen unter dem klebenden Tageskopf', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 14);
      const p = await at(page, 15, 0);
      await page.mouse.click(p.x, p.y + 6);
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('15:00 – 16:00');
      await page.waitForTimeout(400);
      // Entwurf unter den Kopf rollen (seine Mitte liegt hinter Datum und Knöpfen)
      await page.evaluate(() => {
        const head = document.querySelector('.dv-head')!.getBoundingClientRect();
        const d = document.querySelector('.dv-draft')!.getBoundingClientRect();
        window.scrollBy(0, d.top + d.height / 2 - (head.top + head.height / 2));
      });
      await nextFrames(page);
      const hits = await page.evaluate(() => {
        const head = document.querySelector('.dv-head')!;
        const pts = [head.querySelector('h1')!, head.querySelector('[aria-label="Tag danach"]')!, head.querySelector('.dv-today')!].map((el) => {
          const r = el.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        });
        return pts.map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.dv-head'));
      });
      expect(hits).toEqual([true, true, true]);
      // „Heute“ antippen geht zum Tag – nicht in den Entwurf
      await page.locator('.dv-head').getByRole('button', { name: 'Heute' }).click();
      await expect(page).toHaveURL(/d=2026-12-02$/);
    });

    test('17 (T1): offenes Formular – Raster bleibt sichtbar; am Griff ziehen und halten ändert nur um den gezogenen Betrag', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 10, 30);
      const p = await at(page, 11, 15);
      await page.mouse.click(p.x, p.y + 6);
      await page.getByRole('dialog', { name: 'Was war um 11:15?' }).getByRole('button', { name: 'Aktivität', exact: true }).click();
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f).toBeVisible();
      await page.waitForTimeout(700);
      // mindestens 200 px und rund 40 % Raster über dem Fenster
      const strip = await page.evaluate(() => {
        const head = document.querySelector('.dv-head')!.getBoundingClientRect().bottom;
        const sheet = document.querySelector('.qa-sheet .sheet')!.getBoundingClientRect().top;
        return { px: sheet - head, share: (sheet - head) / (window.innerHeight - head) };
      });
      expect(strip.px).toBeGreaterThanOrEqual(200);
      expect(strip.share).toBeGreaterThanOrEqual(0.37);
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('11:15 – 12:15');
      // der Griff ist zu sehen und antippbar (nicht vom Fenster verdeckt)
      const h0 = await center(draft.locator('.dv-handle'));
      expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.dv-draft .dv-handle'), [h0.x, h0.y])).toBe(true);
      const y0 = await page.evaluate(() => window.scrollY);
      // 20 px nach unten ziehen und 1 s halten: die Seite rollt nicht davon
      const to = { x: h0.x, y: h0.y + 20 };
      await drag(page, h0, to, { hold: 0, release: false });
      await page.waitForTimeout(1000);
      await touch(page, 'touchend', to);
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - y0)).toBeLessThanOrEqual(2);
      await expect(draft).toContainText('11:15 – 12:30');
      await expect(f.getByRole('button', { name: '1¼ Std', exact: true })).toHaveCount(0);
      await expect(f.getByLabel('bis', { exact: true })).toHaveValue('12:30');
    });

    test('18 (T1): gezeichnet – Ende samt Griff über dem Fenster; Wischen über den Entwurf rollt, statt ihn zu versetzen', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 11, 30);
      await drag(page, await at(page, 12, 5), await at(page, 14, 30));
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('12:00 – 14:30');
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f).toBeVisible();
      await page.waitForTimeout(700);
      const h = await center(draft.locator('.dv-handle'));
      expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.dv-draft .dv-handle'), [h.x, h.y])).toBe(true);
      // mit echten Touch-Ereignissen 60 px über den sichtbaren Teil des Entwurfs wischen (ohne Halten)
      const pt = await page.evaluate(() => {
        const head = document.querySelector('.dv-head')!.getBoundingClientRect().bottom;
        const sheet = document.querySelector('.qa-sheet .sheet')!.getBoundingClientRect().top;
        const d = document.querySelector('.dv-draft')!.getBoundingClientRect();
        const top = Math.max(d.top, head);
        const bottom = Math.min(d.bottom, sheet);
        return { x: d.left + d.width / 2, y: (top + bottom) / 2 + 20 };
      });
      const y0 = await page.evaluate(() => window.scrollY);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pt.x, y: pt.y - i * 10 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(300);
      await expect(draft).toContainText('12:00 – 14:30');
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('12:00');
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 20);
      // gedrückt halten verschiebt den Entwurf weiterhin (Länge bleibt)
      const c = await page.evaluate(() => {
        const head = document.querySelector('.dv-head')!.getBoundingClientRect().bottom;
        const d = document.querySelector('.dv-draft')!.getBoundingClientRect();
        return { x: d.left + d.width / 2, y: Math.max(d.top, head) + 20 };
      });
      await drag(page, c, { x: c.x, y: c.y + HOUR / 2 });
      await expect(draft).toContainText('12:30 – 15:00');
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('12:30');
    });

    test('19 (T2): offener Entwurf – Eintrag antippen öffnet ihn (ohne Eingaben sofort, sonst mit Rückfrage); Wischen nur ohne Eingaben', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf', 'ski']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      const draft = page.locator('.dv-draft');
      const kopf = item(page, 'Kopfschmerz').getByRole('button').first();
      const tapFree = async () => {
        await scrollTo(page, 13);
        const p = await at(page, 14, 30);
        await page.mouse.click(p.x, p.y + 6);
        await expect(draft).toContainText('14:30 – 15:30');
      };
      const chooseWalk = async () => {
        await page.getByRole('dialog', { name: 'Was war um 14:30?' }).getByRole('button', { name: 'Aktivität', exact: true }).click();
        await page.getByRole('form', { name: 'Aktivität eintragen' }).getByRole('button', { name: 'Spazieren' }).click();
        await page.waitForTimeout(500);
        await scrollTo(page, 13);
      };

      // ohne Eingaben: der Entwurf geht, der Eintrag öffnet
      await tapFree();
      await kopf.click();
      await expect(page.getByRole('dialog', { name: /Kopfschmerz/ })).toBeVisible();
      await expect(draft).toHaveCount(0);
      await page.getByRole('dialog', { name: /Kopfschmerz/ }).getByRole('button', { name: 'Schließen' }).click();

      // mit Eingaben: erst nachfragen – „Abbrechen“ behält alles, „Verwerfen“ öffnet den Eintrag
      await tapFree();
      await chooseWalk();
      await kopf.click();
      const ask = page.getByRole('alertdialog');
      await expect(ask).toContainText('Neuen Eintrag verwerfen?');
      await ask.getByRole('button', { name: 'Abbrechen' }).click();
      await expect(draft).toContainText('14:30 – 15:30');
      await expect(page.getByRole('form', { name: 'Aktivität eintragen' }).getByRole('button', { name: 'Spazieren' })).toHaveAttribute('aria-pressed', 'true');
      await kopf.click();
      await ask.getByRole('button', { name: 'Verwerfen' }).click();
      await expect(page.getByRole('dialog', { name: /Kopfschmerz/ })).toBeVisible();
      await expect(draft).toHaveCount(0);
      await page.getByRole('dialog', { name: /Kopfschmerz/ }).getByRole('button', { name: 'Schließen' }).click();

      // seitlich wischen: mit Eingaben bleibt der Tag (und der Entwurf), ‹ fragt nach
      await tapFree();
      await chooseWalk();
      const w = await at(page, 13, 0, 30);
      await touch(page, 'touchstart', w);
      await touch(page, 'touchend', { x: w.x + 220, y: w.y + 6 });
      await page.waitForTimeout(300);
      await expect(page).toHaveURL(/d=2026-12-01$/);
      await expect(draft).toContainText('14:30 – 15:30');
      await page.getByRole('button', { name: 'Tag davor' }).click();
      await expect(ask).toContainText('Neuen Eintrag verwerfen?');
      await ask.getByRole('button', { name: 'Abbrechen' }).click();
      await expect(page).toHaveURL(/d=2026-12-01$/);
      await expect(draft).toContainText('14:30 – 15:30');
      // ohne Eingaben wechselt Wischen den Tag wie bisher
      await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
      await tapFree();
      const w2 = await at(page, 13, 0, 30);
      await touch(page, 'touchstart', w2);
      await touch(page, 'touchend', { x: w2.x + 220, y: w2.y + 6 });
      await expect(page).toHaveURL(/d=2026-11-30$/);
    });

    test('20 (C1): Notiz getippt, Uhrzeit geändert, mit Escape geschlossen – beides bleibt', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf', 'ski']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await item(page, 'Kopfschmerz').getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Kopfschmerz/ });
      await sheet.getByRole('button', { name: 'Notiz zu Kopfschmerz hinzufügen' }).click();
      await sheet.getByLabel('Notiz zu Kopfschmerz').fill('synthetisch: Stirn');
      // Uhrzeit tippen, das Feld behält den Fokus – Escape schließt
      await sheet.getByLabel('Uhrzeit').fill('12:00');
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('12:00');
      expect(JSON.stringify((await entryById(page, 'kz-kopf')).symptomDetails)).toContain('synthetisch: Stirn');

      // Aktivität: Ende tippen und mit Escape schließen – Beginn und Dauer passen zusammen
      await item(page, 'Skifahren').getByRole('button').first().click();
      const s2 = page.getByRole('dialog', { name: /Skifahren/ });
      await s2.getByLabel('Ende').fill('14:00');
      await page.keyboard.press('Escape');
      await expect(s2).toHaveCount(0);
      await expect.poll(async () => (await entryById(page, 'kz-ski')).activity.minutes).toBe(240);

      // „Bearbeiten“, ohne dass das Uhrzeit-Feld den Fokus verliert (wie auf dem iPhone): die Uhrzeit geht mit
      await item(page, 'Kopfschmerz').getByRole('button').first().click();
      await sheet.getByLabel('Uhrzeit').fill('11:00');
      await sheet.getByRole('button', { name: 'Bearbeiten', exact: true }).dispatchEvent('click');
      await expect(page).toHaveURL(/entry\/kz-kopf/);
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('11:00');
    });

    test('21 (C2): heute über ＋ eine frühere Uhrzeit gewählt – Aktivität beginnt dann, nicht jetzt', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await expect(lanes(page)).toBeVisible();
      const fab = page.getByRole('button', { name: 'Eintragen', exact: true });
      await fab.click();
      const draft = page.locator('.dv-draft');
      await expect(draft).toContainText('Neu · 15:00');
      await page.getByRole('dialog').getByLabel('Uhrzeit').fill('13:00');
      await expect(draft).toContainText('Neu · 13:00');
      await page.getByRole('dialog').getByRole('button', { name: 'Aktivität', exact: true }).click();
      const f = page.getByRole('form', { name: 'Aktivität eintragen' });
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('13:00');
      await expect(page.getByRole('dialog', { name: 'Aktivität um 13:00' })).toBeVisible();

      // ebenso: den Punkt-Entwurf von ＋ im Raster an eine frühere Stelle versetzen
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await fab.click();
      await expect(draft).toContainText('Neu · 15:00');
      await scrollTo(page, 11);
      const p = await at(page, 12, 0);
      await page.mouse.click(p.x, p.y + 6);
      await expect(draft).toContainText('Neu · 12:00');
      await page.getByRole('dialog').getByRole('button', { name: 'Aktivität', exact: true }).click();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('12:00');

      // ebenso: den Entwurf von ＋ im Raster gedrückt halten und eine Stunde nach oben ziehen
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await fab.click();
      await expect(draft).toContainText('Neu · 15:00');
      await scrollTo(page, 13);
      const d0 = await center(draft);
      await drag(page, d0, { x: d0.x, y: d0.y - HOUR });
      await expect(draft).toContainText('Neu · 14:00');
      await page.getByRole('dialog').getByRole('button', { name: 'Aktivität', exact: true }).click();
      await expect(f.getByLabel('Wann ging es los?')).toHaveValue('14:00');
    });

    test('13+14: leerer Tag heute – Hinweis nicht auf der Jetzt-Linie; Bild in hell', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      const hint = page.locator('.dv-empty');
      await expect(hint).toBeVisible();
      const h = (await hint.boundingBox())!;
      const n = (await page.locator('.dv-now').boundingBox())!;
      expect(h.y + h.height <= n.y || h.y >= n.y + n.height).toBe(true);
      await shot(page, `kalender-leer-heute-${width}`);
      // ＋ zeigt denselben Entwurf (Zeitpunkt „jetzt“)
      await page.getByRole('button', { name: 'Eintragen' }).click();
      await expect(page.locator('.dv-draft')).toContainText('Neu · 15:00');
      await expect(page.locator('.dv-draft .dv-handle')).toHaveCount(0);
    });

    test('22 (#76 §2-2): neuer Eintrag aus dem Raster – Rückgängig entfernt ihn; inzwischen geändert bleibt er', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      const bar = page.locator('.undo-bar');
      const addKopf = async () => {
        await scrollTo(page, 17);
        const p = await at(page, 18, 30);
        await page.mouse.click(p.x, p.y + 6);
        await page.getByRole('dialog', { name: 'Was war um 18:30?' }).getByRole('button', { name: 'Beschwerde', exact: true }).click();
        const qa = page.locator('.qa-sheet');
        const tile = qa.getByRole('button', { name: /^Kopfschmerz/ }).first();
        await tile.click();
        await tile.click();
        await qa.getByRole('button', { name: /^Speichern/ }).first().click();
        await expect(bar).toContainText('Eingetragen · 18:30');
      };
      const n0 = (await stored(page)).entries.length;
      await addKopf();
      expect((await stored(page)).entries).toHaveLength(n0 + 1);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(bar).toContainText('✓ Zurückgenommen');
      await expect.poll(async () => (await stored(page)).entries.length).toBe(n0);
      await expect(item(page, 'Kopfschmerz')).toHaveCount(0);

      // inzwischen im Fenster um 15 Min verschoben: „Rückgängig“ auf der Seite entfernt ihn nicht
      await addKopf();
      await item(page, 'Kopfschmerz').getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Kopfschmerz/ });
      await sheet.getByRole('button', { name: 'Um 15 Minuten später' }).click();
      await expect.poll(async () => local((await stored(page)).entries.at(-1).timestamp)).toBe('18:45');
      await sheet.getByRole('button', { name: 'Schließen' }).click();
      await expect(sheet).toHaveCount(0);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(bar).toContainText('Inzwischen geändert – nicht entfernt');
      await page.waitForTimeout(100);
      expect((await stored(page)).entries).toHaveLength(n0 + 1);
      expect(local((await stored(page)).entries.at(-1).timestamp)).toBe('18:45');
    });

    test('23 (#76 §2-4): Rückgängig auf der Seite überschreibt keine spätere Änderung aus dem Fenster', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['kopf']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 12, 30);
      const kopf = item(page, 'Kopfschmerz');
      const c = await center(kopf);
      await drag(page, c, { x: c.x, y: c.y + 0.5 * HOUR });
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('14:00');
      const bar = page.locator('.undo-bar');
      await expect(bar).toContainText('Kopfschmerz: 13:30 → 14:00');
      await kopf.getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Kopfschmerz/ });
      await sheet.getByRole('button', { name: 'Um 15 Minuten später' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-kopf')).timestamp)).toBe('14:15');
      await sheet.getByRole('button', { name: 'Schließen' }).click();
      await expect(sheet).toHaveCount(0);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(bar).toContainText('Inzwischen geändert – nicht zurückgenommen');
      await page.waitForTimeout(100);
      expect(local((await entryById(page, 'kz-kopf')).timestamp)).toBe('14:15');
    });

    test('24 (#76 T05): Skifahren – Rückgängig nach Ende ziehen bzw. Beenden hält spätere Bearbeitungen', async ({ page }) => {
      await startDiary(page);
      await seed(page, ['ski']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await scrollTo(page, 11);
      const ski = item(page, 'Skifahren');
      const box = (await ski.boundingBox())!;
      const from = { x: box.x + box.width / 2, y: box.y + box.height - 8 };
      await drag(page, from, { x: from.x, y: from.y + 0.5 * HOUR });
      await expect.poll(async () => (await entryById(page, 'kz-ski')).activity.minutes).toBe(210);
      const bar = page.locator('.undo-bar');
      await expect(bar).toContainText('Skifahren: bis 13:30 · 3½ Std');
      await ski.getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Skifahren/ });
      await sheet.getByRole('button', { name: 'Um 15 Minuten später' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-ski')).timestamp)).toBe('10:15');
      await sheet.getByRole('button', { name: 'Schließen' }).click();
      await expect(sheet).toHaveCount(0);
      await bar.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(bar).toContainText('Inzwischen geändert – nicht zurückgenommen');
      await page.waitForTimeout(100);
      expect(local((await entryById(page, 'kz-ski')).timestamp)).toBe('10:15');
      expect((await entryById(page, 'kz-ski')).activity).toEqual({ name: 'Skifahren', minutes: 210, effort: 'hard' });

      // Beenden, danach im Fenster 15 Min früher: „Rückgängig“ beim Beenden schreibt nichts darüber
      await editData(page, (data, { tracker, fieldId }) => {
        data.entries.push({ id: 'kz-walk', trackerId: tracker.id, timestamp: new Date(2026, 11, 2, 13, 0).toISOString(), values: { [fieldId('Was ist passiert?')]: ['Bewegung'] }, activity: { name: 'Spazieren', ongoing: true } });
      });
      await page.reload();
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await item(page, 'Spazieren').getByRole('button').first().click();
      const s2 = page.getByRole('dialog', { name: /Spazieren/ });
      await s2.getByRole('button', { name: 'Beenden', exact: true }).click();
      await expect.poll(async () => (await entryById(page, 'kz-walk')).activity.minutes).toBe(120);
      const ended = s2.locator('.tl-ended');
      await expect(ended).toContainText('Spazieren beendet');
      await s2.getByRole('button', { name: 'Um 15 Minuten früher' }).click();
      await expect.poll(async () => local((await entryById(page, 'kz-walk')).timestamp)).toBe('12:45');
      await ended.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(s2.locator('.tl-time-note')).toHaveText('Inzwischen geändert – nicht zurückgenommen');
      await page.waitForTimeout(100);
      expect((await entryById(page, 'kz-walk')).activity).toEqual({ name: 'Spazieren', minutes: 120 });
      expect(local((await entryById(page, 'kz-walk')).timestamp)).toBe('12:45');
    });

    test('25 (#76 §3-2): Entwurf in der Nacht – Kalenderdatum und der Tag, zu dem er zählt', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      // nach Mitternacht: anderes Kalenderdatum
      await scrollTo(page, 24, 30);
      const p = await at(page, 25, 15);
      await page.mouse.click(p.x, p.y + 6);
      await expect(page.getByRole('dialog', { name: 'Was war um 01:15?' })).toBeVisible();
      await expect(page.locator('.qa-day')).toHaveText('Mi 02.12. 01:15 · zählt zum Di 01.12.');
      await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
      // mitten am Tag: kein Zusatz
      await scrollTo(page, 14);
      const q = await at(page, 15, 0);
      await page.mouse.click(q.x, q.y + 6);
      await expect(page.getByRole('dialog', { name: 'Was war um 15:00?' })).toBeVisible();
      await expect(page.locator('.qa-day')).toHaveCount(0);
      await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
      // Vorabend oben auf der Achse (Schlaf ab 23:10): zählt zum Vortag
      await seed(page, ['eve']);
      await page.goto('/#/verlauf/tag?d=2026-12-01');
      await expect(lanes(page)).toBeVisible();
      await page.waitForTimeout(150);
      await page.evaluate(() => window.scrollTo(0, 0));
      await nextFrames(page);
      const box = (await lanes(page).boundingBox())!;
      await page.mouse.click(box.x + box.width - 14, box.y + 0.75 * HOUR + 6);
      await expect(page.getByRole('dialog', { name: 'Was war um 23:45?' })).toBeVisible();
      await expect(page.locator('.qa-day')).toHaveText('Mo 30.11. 23:45 · zählt zum Vortag');
    });

    test('26 (#76 §3-6): heute in der Zukunft angetippt – sichtbar, dass „jetzt“ gilt', async ({ page }) => {
      await startDiary(page);
      await page.goto('/#/verlauf/tag?d=2026-12-02');
      await scrollTo(page, 17);
      const p = await at(page, 18, 0);
      await page.mouse.click(p.x, p.y + 6);
      await expect(page.getByRole('dialog', { name: 'Was war um 15:00?' })).toBeVisible();
      await expect(page.locator('.qa-now')).toHaveText('Später als jetzt geht nicht – eingetragen wird jetzt (15:00).');
      // eine Uhrzeit selbst gewählt: der Hinweis geht
      await page.getByRole('dialog').getByLabel('Uhrzeit').fill('13:00');
      await expect(page.getByRole('dialog', { name: 'Was war um 13:00?' })).toBeVisible();
      await expect(page.locator('.qa-now')).toHaveCount(0);
    });

    test.describe('Zeitumstellung (Wien)', () => {
      test.use({ timezoneId: 'Europe/Vienna' });

      test('27 (#76 §3-5): 02:30 gibt es am 29.03. nicht und am 25.10. zweimal – mit Hinweis', async ({ page }) => {
        await startDiary(page);
        await editData(page, (data, { tracker, fieldId }) => {
          // 29.03. 01:15 (Winterzeit) und 25.10. 01:15 (Sommerzeit), je am Tagebuch-Tag davor
          data.entries.push({ id: 'kz-maerz', trackerId: tracker.id, timestamp: '2026-03-29T00:15:00.000Z', values: { [fieldId('Kopfschmerz')]: 2 } });
          data.entries.push({ id: 'kz-okt', trackerId: tracker.id, timestamp: '2026-10-24T23:15:00.000Z', values: { [fieldId('Kopfschmerz')]: 2 } });
        });
        await page.reload();
        await page.goto('/#/verlauf/tag?d=2026-03-28');
        await expect(lanes(page)).toBeVisible();
        // der einzige Eintrag liegt ganz unten: die Seite versucht beim Öffnen dorthin zu rollen (bei fester Uhr
        // ohne Ende) – wie mit dem Finger anhalten
        await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel')));
        // Entwurf: getippte Uhrzeit im Fenster
        await scrollTo(page, 19);
        const p = await at(page, 20, 0);
        await page.mouse.click(p.x, p.y + 6);
        await page.getByRole('dialog', { name: 'Was war um 20:00?' }).getByLabel('Uhrzeit').fill('02:30');
        await expect(page.getByRole('dialog', { name: 'Was war um 03:30?' })).toBeVisible();
        await expect(page.locator('.qa-dst')).toHaveText('02:30 gibt es am 29.03. nicht (Zeitumstellung) – es gilt 03:30.');
        await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();

        // Eintrag: Uhrzeit im Fenster
        await item(page, 'Kopfschmerz').getByRole('button').first().click();
        const sheet = page.getByRole('dialog', { name: /Kopfschmerz/ });
        await expect(sheet.getByLabel('Uhrzeit')).toHaveValue('01:15');
        await sheet.getByLabel('Uhrzeit').fill('02:30');
        await sheet.getByLabel('Uhrzeit').blur();
        await expect(sheet.locator('.tl-time-note')).toHaveText('02:30 gibt es am 29.03. nicht (Zeitumstellung) – es gilt 03:30.');
        await expect.poll(async () => (await entryById(page, 'kz-maerz')).timestamp).toBe('2026-03-29T01:30:00.000Z');
        await sheet.getByRole('button', { name: 'Schließen' }).click();

        // 25.10.: die erste 02:30 (Sommerzeit)
        await page.goto('/#/verlauf/tag?d=2026-10-24');
        await item(page, 'Kopfschmerz').getByRole('button').first().click();
        await sheet.getByLabel('Uhrzeit').fill('02:30');
        await sheet.getByLabel('Uhrzeit').blur();
        await expect(sheet.locator('.tl-time-note')).toHaveText('02:30 gibt es am 25.10. zweimal – es gilt die erste (Sommerzeit).');
        await expect.poll(async () => (await entryById(page, 'kz-okt')).timestamp).toBe('2026-10-25T00:30:00.000Z');
      });
    });
  });
}
