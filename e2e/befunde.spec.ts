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
