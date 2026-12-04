import { expect, test, type Page } from '@playwright/test';
import { editData, startDiary } from './helpers';

// Smooth „Mehr“: ruhige Unterseiten ohne zweites Kopfband, kein leerer Zwischenstand beim ersten Öffnen,
// Tabellen ohne eigenen Scrollbereich, Armband-Tage als Liste, Befunde merken sich die Ansicht.
// Nur synthetische Daten.

async function view(page: Page, name: string) {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
}

/** 75 Tage synthetisches Tagebuch mit Kaffee, Armband-Daten, drei Befunden und einem Termin. */
async function seedAll(page: Page) {
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const at = (o: number, h = 12) => { const d = new Date(); d.setDate(d.getDate() - o); d.setHours(h, 0, 0, 0); return d; };
    data.entries = [];
    data.days = {};
    data.health = {};
    for (let o = 0; o < 75; o++) {
      const k = key(at(o));
      data.entries.push({ id: `s${o}`, trackerId: t.id, timestamp: at(o, 9).toISOString(), values: { [id('Bauchschmerz')]: o % 3 === 0 ? 3 : o % 3 === 1 ? 1 : 0, [id('Was getrunken?')]: o % 3 === 2 ? 'Wasser' : 'Kaffee, Wasser' } });
      if (o % 4 === 0) data.entries.push({ id: `b${o}`, trackerId: t.id, timestamp: at(o, 15).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
      data.days[k] = { date: k, mood: 1 + (o % 5) };
      if (o < 10) data.health[k] = { date: k, wake: '06:4' + (o % 10), sleepHours: 6.32 + o * 0.111, steps: 4200 + o * 311, restingHr: 58 + (o % 4), source: 'health' };
    }
    const lab = (date: string, name: string, value: number, low: number, high: number) => ({ id: `${date}-${name}`, date, lab: 'Testlabor', name, value, low, high, unit: 'x' });
    const befund = (date: string, crp: number, fer: number, vitd: number) => [lab(date, 'CRP', crp, 0, 5), lab(date, 'Ferritin', fer, 30, 400), lab(date, 'Vitamin D', vitd, 30, 100)];
    data.labs = [...befund('2026-03-10', 2, 50, 40), ...befund('2026-07-02', 7, 25, 22), ...befund('2026-11-20', 1, 41, 35)];
    data.profile = { ...(data.profile ?? {}), appointment: '2026-12-10', appointmentWith: 'Dr. Beispiel, Hausarzt', questions: 'Frage eins?\nFrage zwei?\nFrage drei?' };
  });
  await page.reload();
}

test('Mehr: Unterseiten starten gleich mit dem Inhalt, kein leerer Zwischenstand beim ersten Öffnen', async ({ page }) => {
  test.setTimeout(60_000);
  await startDiary(page);
  await seedAll(page);
  // Seiten im Hintergrund nachgeladen (usePreloadPages nach 3 s)
  await page.waitForTimeout(3500);
  await page.waitForLoadState('networkidle');
  // jedes Auftauchen von „Lädt …“ zählen
  await page.evaluate(() => {
    const w = window as unknown as { __loading: number };
    w.__loading = 0;
    new MutationObserver(() => {
      if (document.querySelector('.page-loading')) w.__loading++;
    }).observe(document.body, { childList: true, subtree: true });
  });

  const bar = page.locator('nav.tabbar');
  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.locator('.more-page')).toBeVisible();
  // MEHR-7: offene Fragen zuerst; nichts abgeschnitten
  const first = page.locator('.set-row').first();
  await expect(first).toContainText('3 Fragen offen · Do., 10.12. · Dr. Beispiel, Hausarzt');
  const cut = await page.locator('.set-row .set-text small').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
  await expect(page.locator('.set-row').filter({ hasText: 'Befunde' })).toContainText('3 Befunde · 3 Werte');
  await view(page, 'after-mehr');

  // MEHR-4: Titel nur in der Leiste oben, Inhalt beginnt direkt darunter (gleich auf allen Unterseiten)
  const tops: Record<string, number> = {};
  for (const [row, title, sel] of [
    ['Arzttermin', 'Arzttermin', '.doc-appt'],
    ['Befunde', 'Befunde', '.labs-actions'],
    ['Wirkungen', 'Wirkungen', '.imp-question'],
    ['Ausprobieren', 'Ausprobieren', '.imp-link'],
    ['Daten & Sicherung', 'Daten & Sicherung', '.page > .card'],
  ] as const) {
    await page.goto('/#/mehr');
    await page.locator('.set-row').filter({ hasText: row }).first().click();
    await expect(page.locator('.backbar-title')).toHaveText(title);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toHaveCount(title === 'Daten & Sicherung' ? 0 : 1);
    await expect(page.locator('.page > .page-head h1:not(.sr-only), .page > .hero-band')).toHaveCount(0);
    tops[row] = Math.round(await page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top));
    await view(page, `after-${row.replace(/\W+/g, '_').toLowerCase()}`);
  }
  for (const [row, top] of Object.entries(tops)) expect(top, row).toBeLessThan(150);
  // MEHR-2: nie „Lädt …“ zwischen den Seiten, wenn alles nachgeladen ist
  expect(await page.evaluate(() => (window as unknown as { __loading: number }).__loading)).toBe(0);
});

test('Arzttermin und Blatt: ein späterer normaler Befund verdrängt alte auffällige Werte', async ({ page }) => {
  await startDiary(page);
  await seedAll(page);
  await page.goto('/#/mehr/arzt');
  const say = page.getByRole('region', { name: 'Das sage ich' });
  await expect(say.locator('.doc-say li').first()).toBeVisible();
  await expect(say.locator('.doc-labs')).toHaveCount(0);
  // MEHR-3: vor dem Termin kein „Termin war ✓“
  const appt = page.getByRole('region', { name: 'Termin' });
  await expect(appt.getByRole('button', { name: 'Termin war ✓' })).toHaveCount(0);
  await expect(appt.getByRole('button', { name: 'Absagen' })).toBeVisible();
  await view(page, 'after-arzt');
  await page.goto('/#/mehr/arzt/blatt');
  for (const range of ['30 Tage', '90 Tage']) {
    await page.getByRole('button', { name: range }).click();
    await expect(page.locator('article.report')).toBeVisible();
    await expect(page.locator('article.report')).not.toContainText('Auffällige Laborwerte');
  }
  await view(page, 'after-blatt-90');
});

test('Befunde merken sich die Ansicht, Tabelle ohne eigenen Scrollbereich, Armband-Tage als Liste', async ({ page }) => {
  await startDiary(page);
  await seedAll(page);

  // MEHR-9: „Nach Befund“ bleibt nach Zurück gewählt
  await page.goto('/#/mehr');
  await page.locator('.set-row').filter({ hasText: 'Befunde' }).click();
  const seg = page.getByRole('tablist', { name: 'Ansicht' });
  await expect(seg.getByRole('tab', { name: 'Vergleich' })).toHaveAttribute('aria-selected', 'true');
  await seg.getByRole('tab', { name: 'Nach Befund' }).click();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.locator('.more-page')).toBeVisible();
  await page.locator('.set-row').filter({ hasText: 'Befunde' }).click();
  await expect(page.getByRole('tablist', { name: 'Ansicht' }).getByRole('tab', { name: 'Nach Befund' })).toHaveAttribute('aria-selected', 'true');

  // MEHR-5: die Tabelle hat keinen eigenen senkrechten Scrollbereich; 50 Zeilen, dann „Weitere“; Wörter statt Zahlen
  await page.goto('/#/settings/data');
  await page.getByRole('button', { name: 'Alle Einträge als Tabelle & Export' }).click();
  await page.locator('.data-controls select').last().selectOption({ label: 'Alles' });
  const scroller = page.locator('.data-view .table-scroll');
  await expect(page.locator('.data-table tbody tr')).toHaveCount(50);
  expect(await scroller.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(page.getByRole('button', { name: /^Weitere 50 anzeigen$/ })).toBeVisible();
  const belly = page.locator('.data-table tbody .value-pill').filter({ hasText: 'Bauchschmerz' }).first();
  await expect(belly.locator('.vp-value')).toHaveText(/^(leicht|mittel|stark|sehr leicht)$/);
  await page.locator('.data-table').scrollIntoViewIfNeeded();
  await view(page, 'after-tabelle');

  // MEHR-6: Armband & Schlaf › Letzte Tage: Schlaf als h:mm, kurzes Datum, keine leeren Spalten, kein Querscrollen
  await page.goto('/#/settings/health');
  const days = page.locator('.health-days li');
  await expect(days).toHaveCount(10);
  await expect(days.first()).toContainText('Mi 2.12.');
  await expect(days.first()).toContainText('Schlaf 6:19 h');
  await expect(page.locator('.health-days')).not.toContainText('–');
  await expect(page.locator('.health-days')).not.toContainText('Gewicht');
  expect(await page.evaluate(() => [...document.querySelectorAll('.health-days li')].every((li) => li.scrollWidth <= li.clientWidth + 1) && document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.health-days-wrap').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 80));
  await view(page, 'after-armband');

  // MEHR-8: Wirkungen ohne doppelte Zeile „Kaffee & Koffein“
  await page.goto('/#/wirkungen');
  await expect(page.locator('.imp-list')).toBeVisible();
  await expect(page.locator('.imp-list')).not.toContainText('Kaffee & Koffein');
  await view(page, 'after-wirkungen');
});
