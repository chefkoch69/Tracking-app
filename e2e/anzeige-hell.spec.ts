import { expect, test, type Page } from '@playwright/test';

/** Helles Design (D-022): Kontrast der gemeinsamen Farben und Bedienelemente – nur synthetische Daten. */

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

/** Kontrast zwischen Schrift und der ersten deckenden Hintergrundfarbe (WCAG-Formel). */
async function contrast(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const rgb = (c: string) => {
      const m = c.match(/[\d.]+/g)!.map(Number);
      // color(srgb r g b) liefert 0–1, rgb() 0–255
      return c.startsWith('color(') ? m.slice(0, 3) : m.slice(0, 3).map((v) => v / 255);
    };
    const lum = (c: string) => {
      const [r, g, b] = rgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let bgEl: Element | null = el;
    let bg = 'rgb(255, 255, 255)';
    while (bgEl) {
      const b = getComputedStyle(bgEl).backgroundColor;
      const a = b.match(/[\d.]+/g);
      if (a && (a.length < 4 || +a[3] > 0.5)) { bg = b; break; }
      bgEl = bgEl.parentElement;
    }
    const l1 = lum(getComputedStyle(el).color);
    const l2 = lum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  });
}

test('Helles Design: Nebentext, Knöpfe, Skala, Datumsfelder und Chips gut lesbar', async ({ page }) => {
  await startDiary(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // Nebentext (z. B. „Morgen offen · Mittag offen …“) mindestens 4,5:1
  expect(await contrast(page, '.muted:visible')).toBeGreaterThanOrEqual(4.5);
  // Reiter-Leiste: nicht gewählte Beschriftung
  expect(await contrast(page, '.tabbar a:not(.active)')).toBeGreaterThanOrEqual(4.5);

  // Mittag: gewählte und nicht gewählte Skala-Taste lesbar
  const log = page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });
  await log.getByRole('tab', { name: /Mittag/ }).click();
  const row = log.locator('.lv-row').first();
  for (const i of [0, 1, 2, 3, 4]) {
    await row.getByRole('radio').nth(i).click();
    expect(await contrast(page, '.lv-row .lv-btn.on small')).toBeGreaterThanOrEqual(4.5);
  }
  expect(await contrast(page, '.lv-row .lv-btn:not(.on) small')).toBeGreaterThanOrEqual(4.5);

  // Beschwerde genauer › Seit wann › Datum: helles Farbschema, damit die Symbole sichtbar sind
  await log.getByRole('button', { name: /^Kopfschmerz/ }).first().click();
  const anam = page.locator('.anam').first();
  await expect(anam).toBeVisible();
  await anam.getByRole('group', { name: 'Seit wann' }).getByRole('button', { name: 'Datum' }).click();
  for (const input of await anam.locator('input[type=date], input[type=time]').all()) {
    expect(await input.evaluate((e) => getComputedStyle(e).colorScheme)).toBe('light');
  }
  // gewählter Chip klar gefüllt, Schrift lesbar
  const active = anam.locator('.chip.active').first();
  expect(await active.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(74, 104, 181)');
  expect(await contrast(page, '.anam .chip.active')).toBeGreaterThanOrEqual(4.5);
  // gefüllter Hauptknopf „Speichern“ mindestens 4,5:1
  expect(await contrast(page, '.btn.primary')).toBeGreaterThanOrEqual(4.5);

  // Arzt: Datumsfeld im hellen Farbschema
  await page.goto('/#/arzt');
  const appt = page.locator('.doc-appt input[type=date]').first();
  await expect(appt).toBeVisible();
  expect(await appt.evaluate((e) => getComputedStyle(e).colorScheme)).toBe('light');
  // kein seitliches Verrutschen
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
