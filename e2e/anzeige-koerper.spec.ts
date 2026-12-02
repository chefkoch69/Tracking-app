import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Anzeige-Durchsicht „Körper“ im hellen Design (D-022), kleines iPhone (375 × 667).
 * Prüft Kontraste über getComputedStyle, Platz der Beschriftungen und Abstände. Nur synthetische Daten.
 */
test.use({ viewport: { width: 375, height: 667 } });

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

async function seed(page: Page) {
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0].id;
    const now = Date.now();
    for (let i = 0; i < 3; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }] });
    const doc = 'abcdef0123456789abcdef0123456789';
    data.history = [
      { id: 'h1', type: 'injury', title: 'Schlüsselbein gebrochen', regions: ['schulter-r'], start: { date: '2018', precision: 'year', approx: true }, status: 'healed', source: 'patient', verified: false, createdAt: '', updatedAt: '' },
      { id: 'h2', type: 'surgery', title: 'Knie-Arthroskopie', regions: ['knie-r'], start: { date: '2015', precision: 'year' }, status: 'healed', source: 'doctor', verified: true, createdAt: '', updatedAt: '', docIds: [doc] },
    ];
    data.docs = [{ id: doc, name: 'Arztbrief-Orthopaedie-Knie-rechts-Arthroskopie-Nachuntersuchung-2015.pdf', type: 'application/pdf', size: 12000, kind: 'letter', addedAt: new Date().toISOString() }];
    localStorage.setItem('byot:data', JSON.stringify(data));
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
  await page.getByRole('button', { name: /Beschwerde hier eintragen/ }).click();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).first().click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();

  // Ziffern 0–10 (vorher 1,8–2,6:1) – mindestens 4,5:1, auch die gewählte
  const keys = flow.locator('.bfl-score-nums .sr-btn');
  await expect(keys).toHaveCount(11);
  for (let i = 0; i < 11; i++) expect(await contrast(keys.nth(i)), `Taste ${10 - i}`).toBeGreaterThanOrEqual(4.5);
  // Zurück · Speichern · Überspringen: jede Beschriftung passt in ihre Form
  for (const b of await flow.locator('.bfl-actions .btn').all()) expect(await fits(b), await b.innerText()).toBe(true);
  await flow.getByRole('button', { name: '5', exact: true }).click();
  expect(await contrast(keys.nth(5))).toBeGreaterThanOrEqual(4.5);
  // große Zahl „5/10“: dunkel auf der Stärke-Farbe
  expect(await contrast(flow.locator('.bfl-score-head b'))).toBeGreaterThanOrEqual(4.5);

  // Titel bleibt einzeilig, der Kopf springt zwischen den Schritten nicht
  const heights = new Set<number>();
  for (let i = 0; i < 6; i++) {
    const h = await flow.locator('.bfl-head h2').evaluate((n) => Math.round(n.getBoundingClientRect().height));
    heights.add(h);
    if ((await flow.locator('.bfl-head h2').innerText()) === 'Noch etwas dazu?') break;
    await flow.getByRole('button', { name: /^(Weiter|Überspringen)$/ }).click();
  }
  expect(heights.size).toBe(1);

  // langer Schritt („Seit wann?“ mit Datum): klebende Leiste ohne Streifen über der Reiter-Leiste
  await flow.getByRole('button', { name: 'Zurück' }).click();
  for (let i = 0; i < 6 && (await flow.locator('.bfl-head h2').innerText()) !== 'Seit wann?'; i++) await flow.getByRole('button', { name: 'Zurück' }).click();
  await flow.getByRole('button', { name: 'anderes Datum' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.tabbar')).toBeVisible();
  const bar = await flow.locator('.bfl-actions').boundingBox();
  const tabs = await page.locator('.tabbar').boundingBox();
  expect(Math.abs(bar!.y + bar!.height - tabs!.y)).toBeLessThanOrEqual(1);
});

test('Vorgeschichte: Herkunft lesbar, Abstände, Fehlertext, Dokument-Ansicht', async ({ page }) => {
  await page.route('**/api/file/*', (route) => route.fulfill({ body: '%PDF-1.4\n% synthetisch\n', contentType: 'application/pdf' }));
  await startDiary(page);
  await seed(page);
  await page.goto('/#/body?v=vorgeschichte');
  const tl = page.getByRole('region', { name: 'Zeitachse' });
  for (const badge of await tl.locator('.hist-source').all()) expect(await contrast(badge), await badge.innerText()).toBeGreaterThanOrEqual(4.5);
  // „＋ Ereignis hinzufügen“ klebt nicht an den Karten darüber und darunter
  const card = await page.locator('.hist-tab > .body-card').boundingBox();
  const add = await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).boundingBox();
  const tlBox = await tl.boundingBox();
  expect(add!.y - (card!.y + card!.height)).toBeGreaterThanOrEqual(12);
  expect(tlBox!.y - (add!.y + add!.height)).toBeGreaterThanOrEqual(12);

  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
  await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2015');
  await sheet.getByRole('group', { name: /^Bis wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2014');
  const warn = sheet.getByText('Das Ende liegt vor dem Beginn.');
  await expect(warn).toBeVisible();
  expect(await contrast(warn, sheet)).toBeGreaterThanOrEqual(4.5);
  await sheet.getByRole('button', { name: 'Schließen' }).click();

  // Dokument mit langem Namen: ✕ bleibt rechts im Bild, Link-Knöpfe ohne Unterstrich
  await tl.getByRole('button', { name: /Knie-Arthroskopie/ }).click();
  await page.getByRole('dialog', { name: 'Ereignis bearbeiten' }).locator('.hist-doc-open').click();
  const viewer = page.getByRole('dialog', { name: /^Arztbrief-Orthopaedie/ });
  const open = viewer.getByRole('link', { name: 'PDF öffnen' });
  await expect(open).toBeVisible();
  const x = await viewer.getByRole('button', { name: 'Schließen' }).boundingBox();
  const title = await viewer.locator('.sheet-head h2').boundingBox();
  expect(x!.x + x!.width).toBeLessThanOrEqual(375);
  expect(x!.x).toBeGreaterThan(title!.x + title!.width);
  for (const link of [open, viewer.getByRole('link', { name: 'Speichern' })]) {
    expect(await link.evaluate((n) => [getComputedStyle(n).textDecorationLine, getComputedStyle(n).justifyContent])).toEqual(['none', 'center']);
  }
});

test('Jetzt: Zeitraum in einer Reihe, Stern deutlich, Gesten-Hinweis nur beim ersten Mal', async ({ page }) => {
  await startDiary(page);
  await seed(page);
  await page.goto('/#/body');
  const range = page.getByRole('group', { name: 'Zeitraum' }).getByRole('button');
  await expect(range).toHaveCount(5);
  const tops = new Set(await range.evaluateAll((list) => list.map((n) => Math.round(n.getBoundingClientRect().top))));
  expect(tops.size).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // 3D-Hinweis: beim ersten Mal da, danach nicht mehr über dem Kopf der Figur
  if (await page.locator('.body3d').count()) {
    await expect(page.locator('.body3d-hint')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.body3d')).toBeVisible();
    await expect(page.locator('.body3d-hint')).toHaveCount(0);
  }

  await page.getByRole('region', { name: 'Häufigste Stellen' }).getByRole('button', { name: /Knie rechts/ }).click();
  const star = page.locator('.rp-star').first();
  await star.click();
  await expect(star).toHaveClass(/on/);
  // Stern auf der getönten Zeile seines Merkmals: mindestens 3:1 (Bedien-Symbol)
  expect(await contrast(star, star.locator('xpath=..'))).toBeGreaterThanOrEqual(3);
  const input = page.getByRole('textbox', { name: 'Eigenes Merkmal' });
  expect(await input.evaluate((n: HTMLInputElement) => {
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = getComputedStyle(n).font;
    const cs = getComputedStyle(n);
    return c.measureText(n.placeholder).width <= n.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  })).toBe(true);
});
