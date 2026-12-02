import { expect, test, type Page } from '@playwright/test';

// Anzeige-Durchsicht „Heute“ im hellen Design (D-022): Darstellung, die ohne Hinsehen prüfbar ist.
// Mobile Breite, feste Uhrzeit, nur synthetische Daten.
test.use({ viewport: { width: 375, height: 667 }, timezoneId: 'Europe/Berlin', locale: 'de-DE' });

async function startDiary(page: Page, at = '2026-12-02T15:00:00+01:00') {
  await page.clock.setFixedTime(new Date(at));
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

/** Synthetische Einträge (Feld-Bezeichnung → Wert), Zeit als Ortszeit [Jahr, Monat-1, Tag, Std, Min]. */
async function seed(page: Page, items: { at: [number, number, number, number, number]; values: Record<string, unknown> }[]) {
  await page.evaluate((list) => {
    const d = JSON.parse(localStorage.getItem('byot:data')!);
    const t = d.trackers.find((x: { quick?: boolean }) => x.quick) ?? d.trackers[0];
    const id = (l: string) => t.fields.find((f: { label: string }) => f.label === l).id;
    list.forEach((it, n) => {
      const [y, mo, da, h, mi] = it.at;
      d.entries.push({ id: `anz${n}`, trackerId: t.id, timestamp: new Date(y, mo, da, h, mi).toISOString(), values: Object.fromEntries(Object.entries(it.values).map(([l, v]) => [id(l), v])) });
    });
    localStorage.setItem('byot:data', JSON.stringify(d));
  }, items);
  await page.reload();
}

const noHorizontalScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('Vergangener Tag bei 375 px: Titel bricht um, beide Pfeile bleiben im Bild', async ({ page }) => {
  await startDiary(page);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Tag davor' }).click();
  await expect(page.locator('.day-nav h1')).toContainText('Donnerstag');
  const next = await page.getByRole('button', { name: 'Tag danach' }).boundingBox();
  expect(next!.x + next!.width).toBeLessThanOrEqual(375);
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('Beschwerden-Karte: Stärke-Balken in der Stärke-Farbe, nicht grau', async ({ page }) => {
  await startDiary(page);
  await seed(page, [{ at: [2026, 11, 2, 10, 0], values: { Kopfschmerz: 3 } }]);
  const on = page.locator('.tw-seg i.on').first();
  await expect(on).toBeVisible();
  const bg = await on.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).not.toBe('rgba(31, 43, 77, 0.1)');
});

test('Kopf-Karte: Beschriftungen liegen innerhalb des Kopfumrisses', async ({ page }) => {
  await startDiary(page);
  await page.getByRole('tab', { name: /Mittag/ }).click();
  await page.locator('.qc-tile', { hasText: /^Kopf/ }).first().click();
  for (const view of ['Hinten', 'Vorne', 'Oben']) {
    await page.locator('.hm-view', { hasText: view }).first().click();
    expect(await page.locator('.headmap text.head-label').count(), view).toBeGreaterThan(5);
    const outside = await page.evaluate(() => {
      const svg = document.querySelector('.headmap svg')!;
      const outline = svg.querySelector('path.outline') as SVGGeometryElement;
      const bad: string[] = [];
      for (const t of svg.querySelectorAll<SVGTextElement>('text.head-label')) {
        if (t.textContent === 'Nacken') continue; // steht unter dem Kopf
        const b = t.getBBox();
        const corners = [[b.x + 1, b.y + 1], [b.x + b.width - 1, b.y + 1], [b.x + 1, b.y + b.height - 1], [b.x + b.width - 1, b.y + b.height - 1]];
        if (!corners.every(([x, y]) => outline.isPointInFill(new DOMPoint(x, y)))) bad.push(t.textContent ?? '');
      }
      return bad;
    });
    expect(outside, view).toEqual([]);
  }
});

test('Morgen bei 375 px: Beschwerde-Namen werden nicht von den Tasten abgeschnitten', async ({ page }) => {
  await startDiary(page, '2026-12-02T08:00:00+01:00');
  await page.getByRole('tab', { name: /Morgen/ }).click();
  const optional = page.getByRole('button', { name: /Wie geht’s dir gerade/ });
  if (await optional.count()) await optional.first().click();
  await expect(page.locator('.mc-symptoms .cs-name').first()).toBeVisible();
  const cut = await page.evaluate(() => [...document.querySelectorAll('.cs-name')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('Toilette und Messen speichern über dieselbe Leiste wie Essen; Messwerte-Tasten 44 px', async ({ page }) => {
  await startDiary(page);
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  for (const name of ['Essen', 'Toilette', 'Messen']) {
    await log.locator('.cp-chip', { hasText: name }).first().click();
    await expect(log.locator('.cp-body .mc-save select'), name).toBeVisible();
    await expect(log.locator('.cp-body .mc-save').getByRole('button', { name: /^Speichern/ }), name).toBeVisible();
  }
  const rows = await log.locator('.cp-body .number-input').evaluateAll((list) =>
    list.map((n) => ({ btn: Math.round(n.querySelector('.btn')!.getBoundingClientRect().width), input: Math.round(n.querySelector('input')!.getBoundingClientRect().left) })),
  );
  expect(rows.length).toBeGreaterThan(3);
  for (const r of rows) {
    expect(r.btn).toBeGreaterThanOrEqual(44);
    expect(r.input).toBe(rows[0].input);
  }
});

test('Schlaf-Zähler: beide Tasten ganz im Feld', async ({ page }) => {
  await startDiary(page);
  await page.locator('.dc-head', { hasText: 'Schlaf (letzte Nacht)' }).click();
  await page.getByRole('button', { name: 'Eine halbe Stunde mehr' }).first().click();
  const inside = await page.locator('.sleep-hours .stepper').first().evaluate((s) => {
    const r = s.getBoundingClientRect();
    return [...s.querySelectorAll('.sr-btn')].every((b) => {
      const x = b.getBoundingClientRect();
      return x.left >= r.left && x.right <= r.right && x.top >= r.top && x.bottom <= r.bottom;
    });
  });
  expect(inside).toBe(true);
});
