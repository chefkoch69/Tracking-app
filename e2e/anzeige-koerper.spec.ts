import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, startDiary } from './helpers';

/**
 * Anzeige-Durchsicht „Körper“ im hellen Design (D-022), kleines iPhone (375 × 667).
 * Prüft Kontraste über getComputedStyle, Platz der Beschriftungen und Abstände. Nur synthetische Daten.
 */
test.use({ viewport: { width: 375, height: 667 } });

async function seed(page: Page) {
  await editData(page, (data) => {
    const t = data.trackers[0].id;
    const now = Date.now();
    for (let i = 0; i < 3; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }] });
    const doc = 'abcdef0123456789abcdef0123456789';
    data.history = [
      { id: 'h1', type: 'injury', title: 'Testverletzung', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' },
      { id: 'h2', type: 'surgery', title: 'Knie-Arthroskopie', regions: ['knie-r'], start: { date: '2015', precision: 'year' }, status: 'healed', source: 'doctor', verified: true, createdAt: '', updatedAt: '', docIds: [doc] },
    ];
    data.docs = [{ id: doc, name: 'Testdokument-mit-sehr-langem-Dateinamen-zur-Pruefung-der-Anzeige-2015.pdf', type: 'application/pdf', size: 12000, kind: 'letter', addedAt: new Date().toISOString() }];
  });
  await page.reload();
}

/** Kontrast zwischen Schrift- und Hintergrundfarbe eines Elements (Hintergrund: eigener oder angegebener). */
async function contrast(el: Locator, bgOf?: Locator): Promise<number> {
  const fg = await el.evaluate((n) => getComputedStyle(n).color);
  const bg = await (bgOf ?? el).evaluate((n) => getComputedStyle(n).backgroundColor);
  const lum = (c: string) => {
    const rgb = c.match(/rgba?\(([^)]+)\)/);
    const v = rgb ? rgb[1].split(',').slice(0, 3).map((x) => parseFloat(x) / 255) : c.match(/color\(srgb ([^)/]+)/)![1].trim().split(/\s+/).map(parseFloat);
    const lin = v.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

// 1 px Rundung (Bruchteil-Breiten) zählt nicht als Überlauf
const fits = (el: Locator) => el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1);

test('Beschwerde-Ablauf: Ziffern lesbar, Knöpfe passen, Leiste sitzt auf der Reiter-Leiste', async ({ page }) => {
  await startDiary(page);
  await seed(page);
  await page.goto('/#/body?r=knie-r');
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).first().click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();

  // Ziffern 0–10 (vorher 1,8–2,6:1) – mindestens 4,5:1, auch die gewählte
  const keys = flow.locator('.bfl-score-nums .sr-btn');
  await expect(keys).toHaveCount(11);
  // D-035: 0 (keine) links, 10 rechts
  await expect(keys.first()).toHaveText(/^0/);
  await expect(keys.last()).toHaveText(/^10/);
  for (let i = 0; i < 11; i++) expect(await contrast(keys.nth(i)), `Taste ${i}`).toBeGreaterThanOrEqual(4.5);
  // Zurück · Speichern · Überspringen: jede Beschriftung passt in ihre Form
  for (const b of await flow.locator('.bfl-actions .btn').all()) expect(await fits(b), await b.innerText()).toBe(true);
  await flow.getByRole('button', { name: '5', exact: true }).click();
  expect(await contrast(keys.nth(5))).toBeGreaterThanOrEqual(4.5);
  // große Zahl „5/10“: dunkel auf der Stärke-Farbe
  expect(await contrast(flow.locator('.bfl-score-head b'))).toBeGreaterThanOrEqual(4.5);

  // Titel einzeilig; „Mehr Angaben“ mit langem Abschnitt („Seit wann?“ mit Datum): klebende Leiste ohne Streifen über der Reiter-Leiste
  expect(await flow.locator('.bfl-head h2').evaluate((n) => Math.round(n.getBoundingClientRect().height))).toBeLessThan(40);
  await flow.locator('.bfl-more-toggle').click();
  await flow.locator('.bfl-sec summary', { hasText: 'Seit wann?' }).click();
  await flow.getByRole('button', { name: 'anderes Datum' }).click();
  for (const b of await flow.locator('.bfl-sec summary').all()) expect(await fits(b)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.tabbar')).toBeVisible();
  const bar = await flow.locator('.bfl-actions').boundingBox();
  const tabs = await page.locator('.tabbar').boundingBox();
  expect(Math.abs(bar!.y + bar!.height - tabs!.y)).toBeLessThanOrEqual(1);
});

test('3D-Ansicht: Arten und Zeitraum je in einer Reihe, Stern deutlich, Gesten-Hinweis nur beim ersten Mal', async ({ page }) => {
  await startDiary(page);
  await seed(page);
  await page.goto('/#/body');
  // Smooth: Zeile 1 die Arten, Zeile 2 der Zeitraum – jede Zeile einreihig, Tippflächen ≥ 44 px
  for (const row of [page.getByRole('tablist', { name: 'Art' }), page.getByRole('tablist', { name: 'Zeitraum' })]) {
    const tabs = row.getByRole('tab');
    const mids = await tabs.evaluateAll((list) => list.map((n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; }));
    expect(Math.max(...mids) - Math.min(...mids)).toBeLessThanOrEqual(6);
    for (const t of await tabs.all()) expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // 3D-Hinweis: beim ersten Mal da, danach nicht mehr über dem Kopf der Figur
  if (await page.locator('.body3d').count()) {
    await expect(page.locator('.body3d-hint')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.body3d')).toBeVisible();
    await expect(page.locator('.body3d-hint')).toHaveCount(0);
  }

  // Favoriten und eigenes Merkmal stehen beim Eintragen unter „Was ist dort?“
  await page.goto('/#/body?r=knie-r');
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  const star = page.locator('.bfl-star').first();
  await star.click();
  await expect(star).toHaveClass(/on/);
  // Stern auf der getönten Kachel seines Merkmals: mindestens 3:1 (Bedien-Symbol)
  expect(await contrast(star, star.locator('xpath=preceding-sibling::button'))).toBeGreaterThanOrEqual(3);
  const input = page.getByRole('textbox', { name: 'Eigenes Merkmal' });
  expect(await input.evaluate((n: HTMLInputElement) => {
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = getComputedStyle(n).font;
    const cs = getComputedStyle(n);
    return c.measureText(n.placeholder).width <= n.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  })).toBe(true);
});
