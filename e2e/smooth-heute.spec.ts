import { expect, test, type Page } from '@playwright/test';
import { editData, seed, startDiary, type SeedEntry } from './helpers';

// Smooth „Heute“ (HEUTE-1 … HEUTE-14): ruhig, ohne Sprünge, einheitlich.
// Mobile Breite (390 px aus playwright.config.ts, kleine Tests mit 375 × 667), feste Uhr, nur synthetische Daten.

const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });

/** scrollY in jedem gezeichneten Bild, bis `ms` vergangen sind. */
async function recordScroll(page: Page, ms: number) {
  await page.evaluate((ms) => {
    const w = window as unknown as { __ys: number[] };
    w.__ys = [];
    const t0 = performance.now();
    const step = () => {
      w.__ys.push(Math.round(window.scrollY));
      if (performance.now() - t0 < ms) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, ms);
}
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { __ys: number[] }).__ys);

/** Ein paar Tage mit Beschwerden, damit „Heute“ lang wird (synthetisch). */
function someDays(): SeedEntry[] {
  const out: SeedEntry[] = [];
  for (let d = 1; d <= 6; d++) {
    out.push({ id: `m${d}`, at: [2026, 11, 2 - d, 7, 10], values: { 'Was ist passiert?': ['aufgestanden'], Schlafqualität: 3, 'Nase zu': 1 } });
    out.push({ id: `b${d}`, at: [2026, 11, 2 - d, 13, 0], values: { 'Was ist passiert?': ['Mittags-Check'], Bauchschmerz: 2, Kälteempfinden: 1 } });
  }
  out.push({ id: 'heute-m', at: [2026, 11, 2, 7, 10], values: { 'Was ist passiert?': ['aufgestanden'], 'Befinden beim Aufstehen': 2, Schlafqualität: 2 } });
  out.push({ id: 'heute-b', at: [2026, 11, 2, 13, 0], values: { 'Was ist passiert?': ['Mittags-Check'], Bauchschmerz: 2, Müdigkeit: 1, Kälteempfinden: 2, 'Wo kalt?': ['Hände', 'Füße'] } });
  out.push({ id: 'heute-wc', at: [2026, 11, 2, 14, 10], values: { 'Was ist passiert?': ['Toilette'] } });
  return out;
}

/** Körperstellen von heute dazu: Hand rechts kalt, Knie rechts Schmerz. */
async function bodyToday(page: Page) {
  await editData(page, (data, { tracker }) => {
    data.entries.push({ id: 'koerper', trackerId: tracker.id, timestamp: new Date(2026, 11, 2, 14, 20).toISOString(), values: {}, body: [{ region: 'hand-r', feature: 'kaelte', level: 1 }, { region: 'knie-r', feature: 'schmerz', level: 1 }] });
  });
  await page.reload();
}

test.describe('375 × 667', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('HEUTE-1/2/3: Beschwerde zuerst, Speichern klebt unten, Speichern springt nicht ans Seitenende', async ({ page }) => {
    await startDiary(page);
    await seed(page, someDays());
    const l = log(page);
    await l.getByRole('button', { name: 'Beschwerde', exact: true }).click();
    // Beschwerden zuerst, Stimmung zugeklappt darunter
    await expect(l.getByRole('radio', { name: 'Wie geht’s dir?: gut' })).toHaveCount(0);
    const fold = l.getByRole('button', { name: /^Stimmung am (Mittag|Abend)/ });
    const tileTop = (await l.locator('.qc-tile').first().boundingBox())!.y;
    expect((await fold.boundingBox())!.y).toBeGreaterThan(tileTop);
    await l.locator('.qc-tile', { hasText: 'Bauch' }).click();
    // Speichern ist sofort im Bild (klebt über der Tab-Leiste) und zählt mit
    const save = l.locator('.qc-actions').getByRole('button', { name: 'Speichern (1)' });
    await expect(save).toBeInViewport();
    // Wie bei langem Formular: bis ans Ende des Formulars scrollen (dort lag früher „Speichern“), dann speichern
    await page.evaluate(() => {
      const qc = document.querySelector('.composer .qc')!.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + qc.bottom - window.innerHeight + 70, behavior: 'instant' });
    });
    await page.waitForTimeout(100);
    // mit dem Finger auf die klebende Leiste tippen (locator.click würde vorher selbst scrollen)
    const box = (await save.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(667);
    await recordScroll(page, 900);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(950);
    const ys = await recorded(page);
    // kein Bild unten am Seitenende und kein langer Flug: höchstens zwei verschiedene Werte (vorher, nachher)
    expect(new Set(ys).size, JSON.stringify([...new Set(ys)])).toBeLessThanOrEqual(2);
    await expect(l.getByRole('status')).toBeInViewport();
    // Stimmung lässt sich trotzdem dazu eintragen
    await l.getByRole('button', { name: 'Fertig', exact: true }).click();
    await l.getByRole('button', { name: 'Beschwerde', exact: true }).click();
    await fold.click();
    await l.getByRole('radio', { name: 'Wie geht’s dir?: gut' }).click();
    await expect(page.locator('#dc-mood')).toContainText('gut');
  });

  test('HEUTE-4: Kopf und „Nachtragen“ bleiben beim Tageswechsel gleich hoch', async ({ page }) => {
    await startDiary(page);
    const head = page.locator('.today-head');
    const heading = log(page).locator('.cp-title');
    const before = (await head.boundingBox())!.height;
    const sizes: number[][] = [];
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Tag davor' }).click();
      // die Karte wird je Tag neu aufgebaut – erst messen, wenn sie wieder steht, und alles in einem Zug
      // (drei einzelne boundingBox-Aufrufe trafen gelegentlich den Neuaufbau und lieferten null)
      await expect(heading).toHaveText('Nachtragen');
      sizes.push(
        await page.evaluate(() => {
          const h = document.querySelector('.today-head')!.getBoundingClientRect();
          const region = document.querySelector('[aria-label="Eintragen mit Uhrzeit"]')!;
          return [h.height, region.querySelector('.cp-title')!.getBoundingClientRect().height, region.getBoundingClientRect().y];
        }),
      );
    }
    for (const [h] of sizes) expect(Math.abs(h - before)).toBeLessThan(1);
    expect(new Set(sizes.map((s) => Math.round(s[1])).concat()).size).toBe(1);
    expect(new Set(sizes.map((s) => Math.round(s[2]))).size).toBe(1);
    await expect(heading).toHaveText('Nachtragen');
    await expect(page.getByRole('button', { name: 'Zurück zu heute' })).toBeInViewport();
  });

  test('HEUTE-7: Beschwerden-Fenster quetscht den Knopf nicht', async ({ page }) => {
    await startDiary(page);
    await seed(page, someDays());
    await bodyToday(page);
    await page.locator('#dc-sym .dc-head').click();
    const b = page.getByRole('button', { name: '＋ Beschwerde ohne Körperstelle eintragen' });
    await b.scrollIntoViewIfNeeded();
    const [client, scroll, h] = await b.evaluate((e) => [e.clientHeight, e.scrollHeight, e.getBoundingClientRect().height]);
    expect(scroll).toBeLessThanOrEqual(client);
    expect(h).toBeGreaterThanOrEqual(44);
  });

  test('HEUTE-8: Einrichtung ohne Tab-Leiste, jeder Schritt beginnt oben, Stand bleibt nach Neuladen', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-02T15:00:00+01:00'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Los geht’s' }).click();
    await expect(page.locator('nav.tabbar')).toBeHidden();
    const titles: string[] = [];
    for (let i = 0; i < 4; i++) {
      const next = page.getByRole('button', { name: 'Weiter' });
      await expect(next).toBeInViewport();
      await page.mouse.wheel(0, 600);
      await next.click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      titles.push((await page.locator('h1').textContent()) ?? '');
      await expect(page.locator('h1')).toBeInViewport();
    }
    expect(titles.at(-1)).toBe('Wetter einbeziehen?');
    await page.reload();
    await expect(page.locator('h1')).toHaveText('Wetter einbeziehen?');
    await page.getByRole('button', { name: 'Tagebuch starten' }).click();
    await expect(page.locator('nav.tabbar')).toBeVisible();
  });

  test('HEUTE-10: angetippte Kachel unten am Bildschirm holt ihr Formular ins Bild', async ({ page }) => {
    await startDiary(page);
    await seed(page, [{ id: 'essen', at: [2026, 11, 2, 14, 0], values: { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Brot' } }]);
    await expect(page.locator('.followup-card')).toBeVisible();
    const abend = log(page).getByRole('tab', { name: /Abend/ });
    await abend.click();
    const nav = (await page.locator('nav.tabbar').boundingBox())!;
    await expect.poll(async () => (await log(page).locator('.cp-body').boundingBox())!.y).toBeLessThan(nav.y - 60);
  });
});

test('HEUTE-6: Stimmung öffnet ein Fenster an Ort und Stelle (kein Flug nach oben)', async ({ page }) => {
  await startDiary(page);
  await page.locator('#dc-mood').scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await page.locator('#dc-mood .dc-head').click();
  await expect(page.getByRole('dialog', { name: 'Stimmung' })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
});

test('HEUTE-9: „zuletzt …“ mit Wort und Tag, kein doppeltes „um“', async ({ page }) => {
  await startDiary(page, '2026-12-02T21:30:00+01:00');
  await seed(page, [
    { id: 'abend-gestern', at: [2026, 11, 1, 22, 0], values: { 'Was ist passiert?': ['schlafen gegangen'], 'Handy weggelegt um': '22:30' } },
    { id: 'mittag', at: [2026, 11, 2, 13, 0], values: { 'Was ist passiert?': ['Mittags-Check'], Bauchschmerz: 2 } },
  ]);
  const l = log(page);
  await l.getByRole('tab', { name: /Abend/ }).click();
  await expect(l.locator('.cs-row', { hasText: 'Bauchschmerz' })).toContainText('zuletzt: mittel · 13:00');
  const phone = l.locator('.quick-label', { hasText: 'Handy' });
  await expect(phone.locator('small')).toHaveText('zuletzt 22:30 Uhr · gestern');
  await expect(l).not.toContainText(/um \d\d:\d\d Uhr um/);
});

test('HEUTE-11/12/13/14: Tagesverlauf, Abstände, Beschwerde-Zeilen und Beschwerden nach Art', async ({ page }) => {
  await startDiary(page);
  await seed(page, someDays());
  await bodyToday(page);
  // 12: ein Abstand zwischen den Blöcken
  const gaps = await page.evaluate(() => {
    const kids = [...document.querySelector('.page.today')!.children].filter((e) => e.getBoundingClientRect().height > 0);
    return kids.slice(1).map((e, i) => Math.round(e.getBoundingClientRect().top - kids[i].getBoundingClientRect().bottom));
  });
  expect(new Set(gaps).size).toBe(1);
  // 14: Schmerzen, Kälte, Allgemein getrennt; Kälte aus Tagebuch und Körperkarte in einer Zeile
  const list = page.locator('.tw-symptoms');
  await expect(list.locator('.tw-group-title')).toHaveText(['Schmerzen', 'Kälte', 'Allgemein']);
  await expect(list.locator('li', { hasText: 'Kälte ·' })).toHaveCount(1);
  await expect(list.locator('li', { hasText: 'Kälte ·' })).toContainText('Hände, Füße, Hand rechts');
  await page.locator('#dc-sym .dc-head').click();
  await expect(page.locator('.sheet .sym-group-title')).toHaveText(['Schmerzen', 'Kälte', 'Allgemein']);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  // 11: Namen ganz lesbar, Toilette mit Symbol, Punkte in ihrer Spur
  const rhythm = page.locator('.rhythm');
  await expect(rhythm.locator('.rh-event', { hasText: '🚻' })).toHaveCount(1);
  expect(await rhythm.locator('.rh-label').evaluateAll((els) => els.every((e) => e.scrollHeight <= e.clientHeight + 1))).toBe(true);
  const outside = await rhythm.locator('.rh-dot').evaluateAll((dots) =>
    dots.filter((d) => {
      const r = d.getBoundingClientRect();
      const t = d.parentElement!.getBoundingClientRect();
      return r.top < t.top - 0.5 || r.bottom > t.bottom + 0.5;
    }).length,
  );
  expect(outside).toBe(0);
  // 13: alle Beschwerde-Zeilen in derselben Form, Tasten in einer Spalte
  await log(page).getByRole('tab', { name: /Abend/ }).click();
  const rows = await log(page).locator('.cs-row').evaluateAll((els) => els.map((e) => [Math.round(e.getBoundingClientRect().height), Math.round(e.querySelector('.cs-steps')!.getBoundingClientRect().left)]));
  expect(rows.length).toBeGreaterThan(3);
  expect(new Set(rows.map((r) => r[1])).size).toBe(1);
  expect(Math.max(...rows.map((r) => r[0])) - Math.min(...rows.map((r) => r[0]))).toBeLessThanOrEqual(4);
});
