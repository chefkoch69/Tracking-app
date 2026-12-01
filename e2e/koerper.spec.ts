import { expect, test, type Page } from '@playwright/test';

/** K1a/K1b: Körper › Jetzt | Vorgeschichte – nur synthetische Daten. */

async function startDiary(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};

test('Jetzt: häufigste Stelle → Stellen-Fenster → Beschwerde hier eintragen', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0].id;
    const now = Date.now();
    for (let i = 0; i < 4; i++) data.entries.push({ id: `k${i}`, trackerId: t, timestamp: new Date(now - i * 86400000).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2 }] });
    data.entries.push({ id: 'n1', trackerId: t, timestamp: new Date(now - 86400000).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] });
    localStorage.setItem('byot:data', JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Jetzt' })).toHaveAttribute('aria-selected', 'true');

  const top = page.getByRole('region', { name: 'Häufigste Stellen' });
  await expect(top.getByRole('listitem')).toHaveCount(2);
  await expect(top.getByRole('listitem').first()).toContainText('Knie rechts');
  await expect(top.getByRole('listitem').first()).toContainText('4×');
  // Zeitraum „Heute“: nur der heutige Eintrag
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: 'Heute' }).click();
  await expect(top.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '30 T' }).click();
  await shot(page, 'koerper-jetzt');

  await top.getByRole('button', { name: /Knie rechts/ }).click();
  await expect(page.getByRole('heading', { name: 'Knie rechts' })).toBeVisible();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(page.getByRole('button', { name: /Weiter|Überspringen/ }).first()).toBeVisible();
});

test('Vorgeschichte: ungefähres Ereignis mit Stelle und eins ohne Stelle (Tor G1)', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body');
  await page.getByRole('tab', { name: 'Vorgeschichte' }).click();
  await expect(page).toHaveURL(/v=vorgeschichte/);
  await expect(page.getByRole('region', { name: 'Zeitachse' })).toContainText('ein ungefähres Jahr reicht', { ignoreCase: true });

  // 1) Verletzung ca. 2018 an der rechten Schulter, eigene Angabe
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Früheres Ereignis' });
  await expect(sheet.getByRole('button', { name: 'Kurz beschreiben' })).toBeDisabled();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Schlüsselbein gebrochen');
  await sheet.getByRole('combobox', { name: 'Körperstelle hinzufügen' }).selectOption('schulter-r');
  const when = sheet.getByRole('group', { name: /^Wann\?/ });
  await when.getByRole('textbox', { name: 'Jahr' }).fill('2018');
  await when.getByRole('checkbox', { name: /ungefähr/ }).check();
  await shot(page, 'vorgeschichte-formular');
  await sheet.getByRole('button', { name: 'Speichern' }).click();

  // 2) Erkrankung 2009 ohne Körperstelle, ärztlich bestätigt
  await page.getByRole('button', { name: '＋ Ereignis hinzufügen' }).click();
  await sheet.getByRole('button', { name: /Erkrankung/ }).click();
  await sheet.getByRole('textbox', { name: 'Kurz beschrieben' }).fill('Mandelentzündung');
  await sheet.getByRole('group', { name: /^Wann\?/ }).getByRole('textbox', { name: 'Jahr' }).fill('2009');
  await sheet.getByRole('button', { name: 'Ärztin/Arzt' }).click();
  await sheet.getByRole('checkbox', { name: /ärztlich bestätigt/ }).check();
  await sheet.getByRole('button', { name: 'Speichern' }).click();

  const tl = page.getByRole('region', { name: 'Zeitachse' });
  await expect(tl.getByRole('heading', { level: 3 })).toHaveText(['2018', '2009']);
  const first = tl.getByRole('button', { name: /Schlüsselbein gebrochen/ });
  await expect(first).toContainText('ca. 2018');
  await expect(first).toContainText('Schulter rechts');
  await expect(first).toContainText('eigene Angabe · nicht bestätigt');
  const second = tl.getByRole('button', { name: /Mandelentzündung/ });
  await expect(second).toContainText('ohne Körperstelle');
  await expect(second).toContainText('Ärztin/Arzt · ärztlich bestätigt');
  await shot(page, 'vorgeschichte');

  // bleibt nach dem Neuladen, Adresse öffnet direkt die Vorgeschichte
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveAttribute('aria-selected', 'true');
  await expect(tl.getByRole('button')).toHaveCount(2);

  // bearbeiten: Ende vor Beginn wird abgefangen, dann löschen
  await tl.getByRole('button', { name: /Mandelentzündung/ }).click();
  const edit = page.getByRole('dialog', { name: 'Ereignis bearbeiten' });
  await edit.getByRole('group', { name: /Bis wann/ }).getByRole('textbox', { name: 'Jahr' }).fill('2001');
  await expect(edit.getByText('Das Ende liegt vor dem Beginn.')).toBeVisible();
  await expect(edit.getByRole('button', { name: 'Datum prüfen' })).toBeDisabled();
  await edit.getByRole('button', { name: 'Ereignis löschen' }).click();
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(tl.getByRole('button')).toHaveCount(1);
});

test('N1: fünf Reiter, jede Hauptseite in höchstens zwei Tipps', async ({ page }) => {
  await startDiary(page);
  const bar = page.locator('nav.tabbar');
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Körper', 'Arzt', 'Mehr']);
  // alle fünf gleich breit
  const widths = await bar.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);

  await bar.getByRole('link', { name: 'Arzt' }).click();
  await expect(page.getByRole('heading', { name: 'Arzt', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Arzt' })).toHaveAttribute('aria-current', 'page');

  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mehr.png`, fullPage: true });
  for (const [row, heading] of [
    ['Befunde', 'Befunde'],
    ['Armband & Schlaf', null],
    ['Wirkungen', 'Wirkungen'],
    ['Ausprobieren', 'Ausprobieren'],
    ['Erinnerungen', null],
    ['Daten & Sicherung', 'Wo deine Daten liegen'],
  ] as const) {
    await page.goto('/#/mehr');
    await page.getByRole('link', { name: new RegExp(`^${row}`) }).click();
    if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    // Unterseite gehört zum Reiter „Mehr“
    await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  }
  await page.goto('/#/mehr');
  await page.getByRole('link', { name: /^Vorgeschichte/ }).click();
  await expect(page.getByRole('tab', { name: 'Vorgeschichte' })).toHaveAttribute('aria-selected', 'true');
  // alte Adressen funktionieren weiter
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});
