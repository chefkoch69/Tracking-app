import { expect, test, type Page } from '@playwright/test';

/** L1: zwei Befunde vergleichen – nur synthetische Werte. */
async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

test('Befunde: Mai gegen November vergleichen, Filter, Wert öffnen', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    let n = 0;
    const v = (date: string, name: string, value: number, unit: string, low?: number, high?: number, note?: string) => ({ id: `t${n++}`, date, lab: 'Testlabor', name, value, unit, low, high, note });
    data.labs = [
      v('2026-05-10', 'Ferritin', 18, 'ng/ml', 30, 400),
      v('2026-11-12', 'Ferritin', 26, 'ng/ml', 30, 400, 'nach Eisenkur'),
      v('2026-05-10', 'LDL-Cholesterin', 150, 'mg/dl', undefined, 115),
      v('2026-11-12', 'LDL-Cholesterin', 170, 'mg/dl', undefined, 115),
      v('2026-05-10', 'TSH', 1.8, 'mU/l', 0.4, 4),
      v('2026-11-12', 'TSH', 1.9, 'mU/l', 0.4, 4),
      v('2026-05-10', 'eGFR', 88, 'ml/min', 60),
      v('2026-11-12', 'eGFR', 95, 'ml/min/1,73m²', 60, undefined, 'neue Formel'),
    ];
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.goto('/#/befunde');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Vergleich' })).toHaveAttribute('aria-selected', 'true');
  const cmp = page.getByRole('region', { name: 'Vergleich' });
  await expect(cmp.getByText('1 näher an der Norm')).toBeVisible();
  await expect(cmp.getByText('1 weiter weg')).toBeVisible();

  // Standard: nur auffällige → Ferritin und LDL, gruppiert
  const rows = cmp.locator('tr.lc-row');
  await expect(rows).toHaveCount(2);
  await expect(cmp.getByRole('rowheader', { name: /Ferritin/ })).toContainText('nach Eisenkur');
  await expect(rows.filter({ hasText: 'Ferritin' })).toHaveClass(/closer/);
  await expect(rows.filter({ hasText: 'LDL' })).toHaveClass(/further/);
  await expect(cmp.getByRole('rowheader', { name: 'Eisen', exact: true })).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/befunde-vergleich.png`, fullPage: true });

  await cmp.getByRole('button', { name: 'alle' }).click();
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: 'eGFR' })).toContainText('nicht vergleichbar');
  await cmp.getByRole('button', { name: 'nur veränderte' }).click();
  await expect(rows.filter({ hasText: 'TSH' })).toHaveCount(0);

  await cmp.getByRole('button', { name: 'LDL-Cholesterin' }).click();
  await expect(page.getByRole('tab', { name: 'Nach Wert' })).toHaveAttribute('aria-selected', 'true');
});

test.describe('Durchsicht Befunde (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Zahlen wie auf „Mehr“, Wert öffnen springt hin, Löschen fragt nach, Auswahl in Zeitfolge', async ({ page }) => {
    await startDiary(page);
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('byot:data')!);
      let n = 0;
      const v = (date: string, name: string, value: number, unit: string, low?: number, high?: number) => ({ id: `t${n++}`, date, lab: 'Testlabor', name, value, unit, low, high });
      const MAY = '2026-05-10';
      const NOV = '2026-11-20';
      data.labs = [
        v(MAY, 'Ferritin', 18, 'ng/ml', 30, 400), v(NOV, 'Ferritin', 26, 'ng/ml', 30, 400),
        v(MAY, 'LDL-Cholesterin', 150, 'mg/dl', undefined, 115), v(NOV, 'LDL-Cholesterin', 170, 'mg/dl', undefined, 115),
        v(MAY, 'TSH', 1.8, 'mU/l', 0.4, 4), v(NOV, 'TSH', 5.9, 'mU/l', 0.4, 4),
        v(MAY, 'Vitamin D (25-OH)', 12, 'ng/ml', 30, 100), v(NOV, 'Vitamin D (25-OH)', 15, 'ng/ml', 30, 100),
        v(MAY, 'Hämoglobin', 14, 'g/dl', 12, 16), v(NOV, 'Kreatinin', 0.9, 'mg/dl', 0.5, 1.1), v(NOV, 'CRP', 1, 'mg/l', undefined, 5),
      ];
      localStorage.setItem('byot:data', JSON.stringify(data));
    });

    // „Mehr“ zählt wie die Seite „Befunde“: 2 Befunde, 7 verschiedene Werte (nicht „11 Laborwerte“)
    await page.goto('/#/mehr');
    await page.reload();
    const row = page.getByRole('link', { name: /Befunde/ });
    await expect(row).toContainText('2 Befunde · 7 Werte');
    await row.click();
    const summary = page.getByRole('region', { name: 'Überblick' });
    await expect(summary).toContainText('7Werte');
    await expect(summary).toContainText('2Befunde');

    // Auswahl: kurze Namen, falsch herum gewählt → beide Auswahlen tauschen mit den Spalten
    const cmp = page.getByRole('region', { name: 'Vergleich' });
    const [early, late] = [cmp.locator('select').first(), cmp.locator('select').last()];
    await expect(early.locator('option')).toHaveText(['20.11.2026 (6)', '10.5.2026 (5)']);
    await early.selectOption({ label: '20.11.2026 (6)' });
    await late.selectOption({ label: '10.5.2026 (5)' });
    await expect(early).toHaveValue('2026-05-10|Testlabor');
    await expect(late).toHaveValue('2026-11-20|Testlabor');
    await expect(cmp.locator('thead th').nth(1)).toContainText('Mai');

    const backbarBottom = await page.locator('.backbar').evaluate((e) => e.getBoundingClientRect().bottom);
    const openHead = page.locator('.labs-row-item.open .labs-row-head');

    // aus „Außerhalb der Norm“ öffnen: der Wert steht sichtbar unter der Zurück-Leiste
    await page.locator('.labs-flagged').getByRole('button', { name: /Vitamin D/ }).click();
    await expect(page.getByRole('tab', { name: 'Nach Wert' })).toHaveAttribute('aria-selected', 'true');
    await expect(openHead).toContainText('Vitamin D');
    await expect(openHead).toBeInViewport();
    expect(await openHead.evaluate((e) => e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(backbarBottom - 1);

    // aus dem Vergleich weiter unten öffnen: Kopf des Werts oben, nicht mitten in den Details
    await page.getByRole('tab', { name: 'Vergleich' }).click();
    await cmp.getByRole('button', { name: 'TSH' }).scrollIntoViewIfNeeded();
    await cmp.getByRole('button', { name: 'TSH' }).click();
    await expect(openHead).toContainText('TSH');
    await expect(openHead).toBeInViewport();
    expect(await openHead.evaluate((e) => e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(backbarBottom - 1);

    // Löschen: große Tippfläche und erst nach Rückfrage
    const del = page.getByRole('button', { name: 'TSH vom 20.11.2026 löschen' });
    const box = (await del.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await del.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('TSH vom 20.11.2026 löschen?');
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).labs.length)).toBe(11);
    await del.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).labs.length)).toBe(10);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/befunde-wert.png` });
  });
});
