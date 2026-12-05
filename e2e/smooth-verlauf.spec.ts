import { expect, test, type Page } from '@playwright/test';
import { editData, shot, startDiary } from './helpers';

/**
 * Smooth · Verlauf (VERLAUF-1 … VERLAUF-12): Arten am Körper getrennt (Kälte türkis), Zurück im
 * Eintragen schließt nur das Eintragen, Namen im Streifen ohne Buchstaben-Umbruch, Tag unter dem
 * Kalender im Bild, Stärke-Worte an den richtigen Tasten, Jahreszahl und Monate in langen Listen,
 * Alle Tage lädt von selbst, 3D-Vorschau erst bei Bedarf, Legende in den Farben der Tage,
 * Wirkungen bleibt im Verlauf. Nur synthetische Daten; feste Uhr Mi., 02.12.2026, 15 Uhr.
 */

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** Ein Jahr Tage (365): Befinden, Schlaf, Nacken verspannt, Kälte an Händen/Füßen, Schmerz, Schwellung, Haut. */
async function seedYear(page: Page) {
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const at = (o: number, h = 12) => { const d = new Date(); d.setDate(d.getDate() - o); d.setHours(h, 0, 0, 0); return d; };
    data.entries = [];
    data.days = {};
    data.health = {};
    for (let o = 0; o < 365; o++) {
      const d = at(o);
      const k = key(d);
      data.entries.push({ id: `d${o}`, trackerId: t.id, timestamp: d.toISOString(), values: { [id('Kopfschmerz')]: o % 5 === 0 ? 2 : 0 } });
      const body = [];
      if (o % 3 === 0) body.push({ region: 'nacken', feature: 'verspannung', level: 2 });
      if (o % 4 === 1) body.push({ region: 'hand-l', feature: 'kaelte', level: 1 }, { region: 'fuss-l', feature: 'kaelte', level: 2 }, { region: 'fuss-r', feature: 'kaelte', level: 1 });
      if (o % 5 === 2) body.push({ region: 'ruecken-unten-l', feature: 'schmerz', level: 2 });
      if (o % 7 === 3) body.push({ region: 'knoechel-l', feature: 'schwellung', level: 3 });
      if (o % 9 === 4) body.push({ region: 'unterarm-r', feature: 'haut' });
      if (body.length) data.entries.push({ id: `b${o}`, trackerId: t.id, timestamp: at(o, 9).toISOString(), values: {}, body });
      data.days[k] = { date: k, mood: 1 + ((o * 3) % 5) };
      data.health[k] = { date: k, sleepHours: 5.06 + (o % 3) * 0.5, source: 'health' };
    }
  });
  await page.goto('/#/data');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
}

test('Am Körper: Beschwerden · Kälte · Haut getrennt, Kälte eisblau, Art geht mit in die 3D-Ansicht', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await seedYear(page);
  const card = page.getByRole('region', { name: 'Am Körper' });
  await card.scrollIntoViewIfNeeded();

  const kinds = card.getByRole('tablist', { name: 'Art' });
  await expect(kinds.getByRole('tab')).toHaveText(['Alle', 'Beschwerden', 'Kälte', 'Haut']);
  await expect(kinds.getByRole('tab', { name: 'Haut/Verletzung' })).toBeVisible();
  // alle vier passen in die Karte (kein abgeschnittener Knopf)
  expect(await kinds.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.parentElement!.getBoundingClientRect().right + 1)).toBe(true);
  // Kälte ist nicht die Schmerzfarbe: Arten-Palette wie in der 3D-Ansicht (D-029)
  const coldDot = card.getByRole('list', { name: 'Kälte' }).getByRole('listitem').first().locator('i');
  await expect(coldDot).toHaveCSS('background-color', 'rgb(56, 198, 255)');
  const painDot = card.getByRole('list', { name: 'Beschwerden' }).getByRole('listitem').filter({ hasText: 'unterer Rücken links' }).locator('i');
  await expect(painDot).toHaveCSS('background-color', 'rgb(255, 77, 157)');
  // Legende unter der Figur
  await expect(card.locator('.vl-body-legend')).toContainText('Kälte');
  await expect(card.locator('.vl-body-legend')).toContainText('kräftiger = stärker');
  // Figur: Kälte-Stellen leuchten eisblau, Schmerz-Stellen rosa
  await expect(card.locator('.body-figure')).toBeVisible();
  const colors = await card.locator('.bf-region.has').evaluateAll((els) => els.map((el) => (el as HTMLElement).style.getPropertyValue('--bf').toLowerCase()));
  expect(colors).toContain('#38c6ff');
  expect(colors).toContain('#ff4d9d');
  expect(await noSideScroll(page)).toBe(true);
  await shot(card, 'after-body-card');

  // nur Kälte: nur Kälte-Zeilen, ohne Untertitel
  await kinds.getByRole('tab', { name: 'Kälte' }).click();
  const rows = card.locator('.vl-body-list li');
  await expect(rows).toHaveCount(3);
  for (const r of await rows.all()) await expect(r).toContainText('Kälte');
  await expect(card.locator('.vl-body-sub')).toHaveCount(0);
  await shot(card, 'after-body-card-kaelte');

  // Tipp auf eine Stelle: die 3D-Ansicht zeigt dieselbe Art
  await rows.filter({ hasText: 'Hand links' }).getByRole('button').click();
  await expect(page).toHaveURL(/#\/body\?r=hand-l&a=kaelte$/);
  await expect(page.getByRole('tablist', { name: 'Art' }).getByRole('tab', { name: /Kälte/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.bf-region.has[aria-label="Hand links"]').first()).toBeVisible();
  await expect(page.locator('.bf-region.has[aria-label="Nacken"]')).toHaveCount(0);
});

test('Eintragen am Körper: „Zurück“ oben schließt nur das Eintragen, fragt bei Eingaben nach; Stärke-Worte an 10 und 0', async ({ page }) => {
  await startDiary(page);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await seedYear(page);
  await page.getByRole('region', { name: 'Am Körper' }).locator('.vl-body-list li').filter({ hasText: 'Nacken' }).getByRole('button').click();
  await expect(page).toHaveURL(/#\/body\?r=nacken/);
  const back = page.locator('.backbar').getByRole('button', { name: 'Zurück' });

  // ohne Eingaben: Zurück schließt das Eintragen sofort, die Stelle bleibt gewählt
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow).toBeVisible();
  await expect(page).toHaveURL(/flow=1/);
  await back.click();
  await expect(flow).toHaveCount(0);
  await expect(page).toHaveURL(/#\/body\?r=nacken/);
  await expect(page).not.toHaveURL(/flow=1/);
  await expect(page.getByRole('heading', { name: 'Nacken' })).toBeVisible();

  // mit Eingaben: Zurück fragt nach; „Abbrechen“ im Dialog lässt alles stehen
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  // 0 … 10 (D-035): die Worte stehen in den Tasten selbst (nicht unter 4 bzw. weit rechts von 0)
  const ten = flow.getByRole('button', { name: '10 – sehr stark' });
  const zero = flow.getByRole('button', { name: '0 – keine' });
  await expect(ten).toBeVisible();
  await expect(zero).toBeVisible();
  expect(await ten.evaluate((e) => getComputedStyle(e, '::after').content)).toBe('"sehr stark"');
  expect(await zero.evaluate((e) => getComputedStyle(e, '::after').content)).toBe('"keine"');
  for (const b of [ten, zero]) expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1)).toBe(true);
  await flow.getByRole('button', { name: '5', exact: true }).click();
  await flow.getByRole('button', { name: /Mehr Angaben/ }).click();
  await expect(flow.getByRole('button', { name: '‹ Schritt zurück' })).toBeVisible();
  await shot(page, 'after-flow-staerke');
  await back.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Eintrag verwerfen?');
  await ask.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(flow.locator('.bfl-score-head b')).toHaveText('5/10');
  await expect(page).toHaveURL(/flow=1/);
  // nochmal Zurück → Verwerfen: Eintragen zu, Seite bleibt
  await back.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click();
  await expect(flow).toHaveCount(0);
  await expect(page).toHaveURL(/#\/body\?r=nacken/);
  await expect(page.getByRole('heading', { name: 'Nacken' })).toBeVisible();
  // und das nächste Zurück führt in den Verlauf
  await back.click();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
});

test('375 px: Streifen-Namen brechen nicht mitten im Wort, Legende in einer Zeile mit den Farben der Tage, Tag unter dem Kalender im Bild', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startDiary(page);
  await seedYear(page);

  // Streifen: „Nacken“ steht in einer Zeile, auch mit Merkmal und „▲ mehr“
  const strips = page.getByRole('region', { name: 'Beschwerden' });
  const label = strips.locator('.vl-strip-label', { hasText: /^Nacken$/ });
  await expect(label).toBeVisible();
  const lh = await label.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3);
  expect((await label.boundingBox())!.height).toBeLessThan(2 * lh);
  for (const l of await strips.locator('.vl-strip-label').all()) {
    const h = (await l.boundingBox())!.height;
    const text = (await l.textContent()) ?? '';
    // einzelne Wörter brechen nie: höchstens so viele Zeilen wie Wörter
    expect(h, text).toBeLessThan((text.split(' ').length + 1) * lh);
  }

  // Legende: eine Zeile, Farbfelder = Farben der Tage (gut: sehr gut + gut)
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  const legend = cal.locator('.vl-cal-legend');
  const spans = legend.locator('span');
  const tops = await spans.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const goodChip = await spans.first().locator('i').evaluate((e) => getComputedStyle(e).backgroundImage);
  const veryGood = await cal.locator('.vl-cal-cell.mood').evaluateAll((els) => els.map((e) => getComputedStyle(e).getPropertyValue('--mood').trim()));
  expect(goodChip).toContain('linear-gradient');
  expect(veryGood.length).toBeGreaterThan(0);

  // 3 Monate: Tag antippen → der Tag mit „Tag ansehen“ und „In Heute bearbeiten“ kommt ins Bild (über der Reiter-Leiste)
  await page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '3 Monate' }).click();
  await cal.getByRole('gridcell', { name: /^So\., 18\.10\./ }).click();
  const open = cal.locator('.vl-dayline').getByRole('button', { name: 'In Heute bearbeiten' });
  await expect(open).toBeInViewport();
  const tabTop = (await page.locator('.tabbar').boundingBox())!.y;
  await expect.poll(async () => (await open.boundingBox())!.y + (await open.boundingBox())!.height).toBeLessThanOrEqual(tabTop);
  // Schlaf wie in „Letzte Tage“, Beschwerden je Zeile mit Punkten
  const line = cal.locator('.vl-dayline');
  await expect(line).toContainText(/☾ \d+(,\d)? h/);
  await expect(line).not.toContainText('5,06');
  await expect(line.locator('.vl-syms.stacked .vl-sym').first()).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  // Am Körper: Auswahl der Art passt auch bei 375 px in die Karte
  const kinds = page.getByRole('region', { name: 'Am Körper' }).getByRole('tablist', { name: 'Art' });
  expect(await kinds.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.parentElement!.getBoundingClientRect().right + 1)).toBe(true);
  await shot(page, 'after-verlauf-375');
});

test('Lange Listen: Jahreszahl bei Tagen aus dem Vorjahr, Monatsüberschriften, Alle Tage lädt von selbst', async ({ page }) => {
  await startDiary(page);
  await seedYear(page);

  // Einzelheiten: „Alle N Einträge“ – erst der Zeitraum nach Monaten und Tagen, dann „Ältere (vor dem Zeitraum)“;
  // AUSKLAPPEN-10: zuerst 30 Tage, weitere mit „Ältere Tage zeigen“
  await page.getByRole('region', { name: 'Beschwerden' }).getByRole('button', { name: /^Nacken · Verspannt/ }).click();
  const sheet = page.getByRole('dialog', { name: /Nacken/ });
  await sheet.getByRole('button', { name: /^Alle \d+ Einträge$/ }).click();
  await expect(sheet.locator('.vl-month').first()).toHaveText('Dezember 2026');
  await expect(sheet.getByRole('heading', { name: 'Ältere (vor dem Zeitraum)' })).toBeVisible();
  const older = sheet.getByRole('button', { name: /^Ältere Tage zeigen/ });
  for (let i = 0; i < 20 && (await older.count()); i++) await older.click();
  // Tage aus 2025 tragen die Jahreszahl
  await expect(sheet.locator('.vl-dayhead', { hasText: /\.25$/ }).first()).toBeAttached();
  await expect(sheet.locator('.vl-month', { hasText: 'Dezember 2025' })).toHaveCount(1);
  await sheet.locator('.vl-older').scrollIntoViewIfNeeded();
  await shot(sheet, 'after-sheet-aeltere');
  await sheet.getByRole('button', { name: 'Schließen' }).click();

  // Alle Tage: 30 Tage, dann lädt das Ende der Liste von selbst nach – bis zum Vorjahr
  await page.goto('/#/data/tage');
  const rows = page.getByRole('region', { name: 'Tage', exact: true }).locator('.vl-day');
  await expect(rows).toHaveCount(30);
  await expect(page.locator('.vl-month').first()).toHaveText('Dezember 2026');
  for (let i = 0; i < 20 && (await rows.count()) < 365; i++) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(60);
  }
  await expect(rows).toHaveCount(365);
  await expect(page.getByRole('button', { name: 'Ältere Tage anzeigen' })).toHaveCount(0);
  await expect(rows.last()).toContainText(/\.25/);
  await expect(page.locator('.vl-month')).toHaveCount(13);
  await shot(page.locator('.vl-list'), 'after-alle-tage-ende');
});

test('Verlauf: 3D-Vorschau erst in der Nähe; Wirkungen bleibt im Verlauf, Titel nur einmal', async ({ page }) => {
  await startDiary(page);
  await seedYear(page);
  // Am Körper liegt weit unten: noch keine Figur, nur ein Platzhalter in fertiger Größe
  const card = page.getByRole('region', { name: 'Am Körper' });
  const far = await card.evaluate((e) => e.getBoundingClientRect().top > innerHeight + 300);
  if (far) {
    await expect(card.locator('.vl-body-ph')).toHaveCount(1);
    await expect(card.locator('.body-viewer')).toHaveCount(0);
  }
  const ph = await card.locator('.vl-body-fig').boundingBox();
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('.body-viewer')).toHaveCount(1);
  expect(Math.abs((await card.locator('.vl-body-fig').boundingBox())!.height - ph!.height)).toBeLessThanOrEqual(40);

  // Wirkungen aus dem Verlauf: Reiter bleibt „Verlauf“, Titel nur oben in der Leiste
  await page.getByRole('button', { name: /Was tritt zusammen auf\? · Wirkungen/ }).click();
  await expect(page.locator('.backbar-title')).toHaveText('Wirkungen');
  await expect(page.locator('.tabbar').getByRole('link', { name: 'Verlauf' })).toHaveAttribute('aria-current', 'page');
  const h1 = page.getByRole('heading', { name: 'Wirkungen', level: 1 });
  await expect(h1).toBeAttached();
  expect((await h1.boundingBox())?.height ?? 0).toBeLessThanOrEqual(1);
  await shot(page, 'after-wirkungen');
  // aus „Ausprobieren“ (unter Mehr) bleibt es „Mehr“
  await page.goto('/#/try');
  await page.goto('/#/wirkungen');
  await expect(page.locator('.tabbar').getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
});
