import { expect, test, type Page } from '@playwright/test';
import { editData, nextFrames, shot, startDiary } from './helpers';

/**
 * Smooth · global: Reiter merken ihre Position, Rückmeldung beim Antippen, eine Knopfform,
 * Knopfreihe im Blatt bei 375 px, „Speichern“ über der Tastatur, „Bewegung reduzieren“ beim
 * Scrollen, „App neu laden“ ohne Netz. Nur synthetische Daten.
 */

/** 60 Tage: Kopfschmerz fast täglich (mehrere Einträge am Tag), Stimmung im Wechsel, heute schon eingetragen. */
async function seedLong(page: Page) {
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    data.entries = [];
    data.days = {};
    for (let o = 0; o < 60; o++) {
      for (const h of [8, 13]) {
        const d = new Date();
        d.setDate(d.getDate() - o);
        d.setHours(h, 0, 0, 0);
        if (d > new Date()) continue;
        data.entries.push({ id: `g${o}-${h}`, trackerId: t.id, timestamp: d.toISOString(), values: { [id('Kopfschmerz')]: 1 + ((o + h) % 3), [id('Bauchschmerz')]: o % 4 === 0 ? 1 : 0 } });
      }
      const d = new Date();
      d.setDate(d.getDate() - o);
      data.days[key(d)] = { date: key(d), mood: 1 + ((o * 2) % 5) };
    }
  });
  await page.reload();
}

const tab = (page: Page, name: string) => page.locator('nav.tabbar').getByRole('link', { name });

test('Reiter: nochmal antippen bringt nach oben, beim Wechsel bleibt die Position (GLOBAL-8)', async ({ page }) => {
  await startDiary(page);
  await seedLong(page);
  await tab(page, 'Verlauf').click();
  // erst wenn der Verlauf wirklich steht („Beschwerden“ gibt es auch auf „Heute“)
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Beschwerden' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(900);

  // Wechsel zu Mehr und zurück: Verlauf steht wieder bei 900, Mehr beginnt oben
  await tab(page, 'Mehr').click();
  await expect(page).toHaveURL(/#\/mehr$/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
  await tab(page, 'Verlauf').click();
  await expect(page).toHaveURL(/#\/data$/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(900);

  // aktiven Reiter nochmal antippen: nach oben, Adresse bleibt
  await tab(page, 'Verlauf').click();
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
  await expect(page).toHaveURL(/#\/data$/);

  // Unterseite (Alle Tage) verlassen per Reiter: zur Startseite des Reiters, oben
  await page.goto('/#/data/tage');
  await expect(page.locator('.backbar-title')).toHaveText('Alle Tage');
  await tab(page, 'Verlauf').click();
  await expect(page).toHaveURL(/#\/data$/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
});

test('Antippen gibt überall dieselbe Rückmeldung, Knöpfe haben eine Form (GLOBAL-10, GLOBAL-11)', async ({ page }) => {
  await startDiary(page);
  await seedLong(page);
  await tab(page, 'Verlauf').click();
  const cell = page.locator('.vl-cal-cell').filter({ hasText: /\d/ }).first();
  await cell.scrollIntoViewIfNeeded();
  const box = (await cell.boundingBox())!;
  const before = await cell.evaluate((el) => getComputedStyle(el).filter);
  expect(before).toBe('none');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // gedrückt: etwas dunkler und kleiner (nach dem kurzen Übergang), kein graues System-Rechteck
  await expect.poll(() => cell.evaluate((el) => getComputedStyle(el).filter)).toBe('brightness(0.94)');
  await expect.poll(() => cell.evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
  expect(await cell.evaluate((el) => getComputedStyle(el).webkitTapHighlightColor)).toBe('rgba(0, 0, 0, 0)');
  await page.mouse.up();
  await expect.poll(() => cell.evaluate((el) => getComputedStyle(el).filter)).toBe('none');

  // Befunde: primärer und normaler Knopf mit derselben Rundung
  await page.goto('/#/befunde');
  const primary = page.locator('main .btn.primary').first();
  const plain = page.locator('main .btn:not(.primary)').first();
  await expect(primary).toBeVisible();
  await expect(plain).toBeVisible();
  // erst nach dem Seitenübergang messen (MEHR-2): dann sind beide Knöpfe fest im Bild
  const radius = (l: typeof primary) => l.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  await expect.poll(async () => { const a = await radius(primary); return a !== '' && a === (await radius(plain)); }).toBe(true);
});

test.describe('375 px', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('Beschwerde-Blatt: beide Knöpfe passen in die Breite (GLOBAL-6)', async ({ page }) => {
    await startDiary(page);
    await seedLong(page);
    await tab(page, 'Verlauf').click();
    await page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip', { hasText: 'Kopfschmerz' }).click();
    const foot = page.locator('.vl-detail-foot');
    await expect(foot).toBeVisible();
    const buttons = foot.locator('.btn');
    await expect(buttons).toHaveCount(2);
    for (const b of await buttons.all()) {
      const r = (await b.boundingBox())!;
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(375);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shot(page.locator('.sheet'), 'smooth-global-blatt-375');
  });
});

test.describe('iPhone SE mit Tastatur', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('Tastatur: „Speichern“ rückt über die Tastatur (GLOBAL-7)', async ({ page }) => {
    await startDiary(page);
    await page.locator('.cp-chip', { hasText: 'Essen' }).first().click();
    const field = page.locator('.composer').locator('textarea, input[type="text"], input:not([type])').first();
    await field.click();
    await field.fill('Apfel');
    await expect(page.locator('body')).toHaveClass(/typing/);
    const save = page.locator('.mc-save').first();
    await expect(save).toBeVisible();
    // Tastatur nachstellen: 300 px verdeckt; app/viewport.ts setzt am Gerät denselben Wert aus visualViewport.
    // Wie iOS: das Feld wird nach oben in den sichtbaren Bereich gerollt.
    await page.evaluate(() => document.documentElement.style.setProperty('--kb-inset', '300px'));
    await field.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 60));
    await nextFrames(page);
    const r = (await save.boundingBox())!;
    expect(r.y + r.height).toBeLessThanOrEqual(667 - 300 + 1);
    // ohne Tastatur wieder an ihrem Platz
    await page.evaluate(() => document.documentElement.style.removeProperty('--kb-inset'));
    await nextFrames(page);
    expect((await save.boundingBox())!.y + r.height).toBeGreaterThan(667 - 300 + 1);
  });
});

test.describe('Bewegung reduzieren', () => {
  test.use({ reducedMotion: 'reduce' });

  test('Scrollen per Skript springt sofort statt zu gleiten (GLOBAL-12)', async ({ page }) => {
    await startDiary(page);
    await seedLong(page);
    await tab(page, 'Verlauf').click();
    await expect(page.getByRole('region', { name: 'Beschwerden' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 700));
    const after = await page.evaluate(() => {
      window.scrollTo({ top: 100, behavior: 'smooth' });
      const a = window.scrollY;
      document.querySelector('.vl-cal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return a;
    });
    expect(after).toBe(100);
    // erneutes Antippen des Reiters: ebenfalls sofort oben
    await page.evaluate(() => window.scrollTo(0, 600));
    await tab(page, 'Verlauf').click();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

test('„App neu laden“ ohne Netz: nichts wird gelöscht, die App bleibt bedienbar (GLOBAL-4)', async ({ page, context }) => {
  await startDiary(page);
  await tab(page, 'Mehr').click();
  const card = page.getByRole('region', { name: 'App-Version' });
  await card.scrollIntoViewIfNeeded();
  await context.setOffline(true);
  const reload = card.getByRole('button', { name: 'App neu laden' });
  await expect(reload).toBeDisabled();
  await expect(card.getByRole('status')).toContainText('ohne Verbindung');
  await context.setOffline(false);
  await expect(reload).toBeEnabled();
  // Server nicht erreichbar, obwohl das Gerät „online“ meldet (Funkloch): kein Neuladen, Hinweis
  await context.route((url) => url.pathname === '/', (r) => (r.request().resourceType() === 'fetch' ? r.abort() : r.continue()));
  await reload.click();
  await expect(card.getByRole('status')).toContainText('ohne Verbindung');
  await expect(page.locator('nav.tabbar')).toBeVisible();
  await shot(page.locator('.version-card'), 'smooth-global-neu-laden-offline');
});
