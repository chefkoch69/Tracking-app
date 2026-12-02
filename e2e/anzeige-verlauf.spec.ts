import { expect, test, type Page } from '@playwright/test';

/**
 * Anzeige im hellen Design (D-022): Verlauf, Wochenrückblick und Ausprobieren –
 * Kontrast der kleinen Urteile, Umbrüche von Zahl und Einheit, Kopfband. Nur synthetische Daten.
 */
test.use({ viewport: { width: 375, height: 667 } });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

/** Kontrastverhältnis (WCAG) zwischen Schriftfarbe eines Elements und dem Hintergrund eines Vorfahren. */
async function contrast(page: Page, text: string, background: string) {
  return page.evaluate(
    ([text, background]) => {
      const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const lum = (c: number[]) => {
        const [r, g, b] = c.map((v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const a = lum(rgb(getComputedStyle(document.querySelector(text)!).color));
      const b = lum(rgb(getComputedStyle(document.querySelector(background)!).backgroundColor));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    },
    [text, background],
  );
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('Ausprobieren: Urteile lesbar, Zahl und Einheit bleiben zusammen, Kopfband wie auf Verlauf', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers.find((x: { quick?: boolean }) => x.quick) ?? data.trackers[0];
    const id = (label: string) => t.fields.find((f: { label: string }) => f.label === label).id;
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    if (now.getHours() < 4) now.setDate(now.getDate() - 1);
    const ago = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 13, 0);
    data.entries = [];
    data.days = {};
    // vor dem Versuch: Kopfschmerz stark, Übelkeit leicht; seit dem Start umgekehrt
    for (let n = 20; n >= 1; n--) {
      const before = n >= 7;
      data.entries.push({ id: `e${n}`, trackerId: t.id, timestamp: ago(n).toISOString(), values: { [id('Kopfschmerz')]: before ? 3 : 1, [id('Übelkeit')]: before ? 1 : 3 } });
    }
    data.experiments = [
      { id: 'run', title: 'Kein Kaffee nach 12 Uhr', category: 'Essen & Trinken', status: 'running', startedAt: key(ago(6)), createdAt: ago(7).toISOString() },
      {
        id: 'old',
        title: 'Handy um 21 Uhr weglegen und stattdessen ein Buch lesen, bevor ich schlafen gehe',
        category: 'Schlaf',
        status: 'done',
        startedAt: '2026-09-02',
        endedAt: '2026-09-16',
        verdict: 'partly',
        createdAt: '2026-09-01T10:00:00.000Z',
      },
    ];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/try');
  await page.reload();

  const card = page.locator('.exp-card.running');
  await expect(card.locator('.exp-effects li.better')).toHaveCount(1);
  await expect(card.locator('.exp-effects li.worse')).toHaveCount(1);
  // kleines „▼ besser / ▲ schlechter“ auf getönter Zeile: mindestens 4,5:1
  expect(await contrast(page, '.exp-card.running .exp-effects li.better > small', '.exp-card.running .exp-effects li.better')).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page, '.exp-card.running .exp-effects li.worse > small', '.exp-card.running .exp-effects li.worse')).toBeGreaterThanOrEqual(4.5);

  // „15 Tage“ und „2 von 6“ brechen nicht zwischen Zahl und Wort um
  const done = page.locator('.exp-card.done');
  await expect(done.locator('.exp-head small')).toContainText('15 Tage');
  expect(await done.locator('.exp-head small').evaluate((e) => e.textContent!.includes('15 Tage'))).toBe(true);
  expect(await card.locator('.exp-freq').first().evaluate((e) => /\d von \d/.test(e.textContent!))).toBe(true);

  // dasselbe Kopfband (Violett → Blau) wie auf Verlauf und Wirkungen
  const band = await page.locator('.page > .hero-band').evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(band).toContain('linear-gradient');
  expect(await noSideScroll(page)).toBe(true);
});

test('Wochenrückblick: gleich viele Tage, andere Stärke heißt „stärker“ oder „schwächer“', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T10:00:00')); // Montag
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0];
    const id = (label: string) => t.fields.find((f: { label: string }) => f.label === label).id;
    const add = (day: string, label: string, v: number) =>
      data.entries.push({ id: `${day}-${label}`, trackerId: t.id, timestamp: new Date(`${day}T12:00:00`).toISOString(), values: { [id(label)]: v } });
    data.entries = [];
    add('2026-11-18', 'Kopfschmerz', 1);
    add('2026-11-25', 'Kopfschmerz', 3);
    add('2026-11-19', 'Übelkeit', 3);
    add('2026-11-26', 'Übelkeit', 1);
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/data');
  await page.reload();

  const rows = page.locator('.week-card .wk-symptoms li');
  await expect(rows.filter({ hasText: 'Kopfschmerz' })).toContainText('▲ stärker');
  await expect(rows.filter({ hasText: 'Übelkeit' })).toContainText('▼ schwächer');
  await expect(rows.filter({ hasText: 'mehr' })).toHaveCount(0);
  expect(await contrast(page, '.wk-symptoms li.worse b', '.wk-symptoms li.worse')).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page, '.wk-symptoms li.better b', '.wk-symptoms li.better')).toBeGreaterThanOrEqual(4.5);
});

test('Verlauf › Tage: „+N“ bleibt in der Zeile der letzten Beschwerde', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0];
    const scales = t.fields.filter((f: { type: string }) => f.type === 'scale').slice(0, 8);
    data.entries = [{ id: 'viele', trackerId: t.id, timestamp: new Date().toISOString(), values: Object.fromEntries(scales.map((f: { id: string }) => [f.id, 2])) }];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/data');
  await page.reload();

  const more = page.locator('.vl-day .vl-sym.more').first();
  await expect(more).toBeVisible();
  const [moreTop, lastTop] = await more.evaluate((m) => [m.getBoundingClientRect().top, m.previousElementSibling!.getBoundingClientRect().top]);
  expect(Math.abs(moreTop - lastTop)).toBeLessThan(4);
  expect(await noSideScroll(page)).toBe(true);
});
