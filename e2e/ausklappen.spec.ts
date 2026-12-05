import { expect, test, type Locator, type Page } from '@playwright/test';
import { editData, shot, startDiary } from './helpers';

// D-033 „Ausklappen bleibt an Ort“ (AUSKLAPPEN-1 … 14): Der angetippte Knopf steht nach dem Auf- oder
// Zuklappen dort, wo er war (höchstens 2 px Abweichung) – auch OHNE Scroll-Anchoring des Browsers
// (`overflow-anchor: none`, so verhält sich Safari oft); neuer Inhalt beginnt im Bild; „Zurück“ führt an
// die alte Stelle. Gemessen bei 390 × 844 und 375 × 667, nur synthetische Daten.

const SIZES = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
];
const log = (page: Page) => page.getByRole('region', { name: 'Eintragen mit Uhrzeit' });

/** Viele synthetische Tage: jeden Tag mehrere Einträge mit zufälligen (festen) Werten und Körperstellen. */
async function seedMany(page: Page) {
  await editData(page, (data, { tracker }) => {
    let rnd = 7;
    const r = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
    const now = new Date();
    const regions = [['knie-r', 'schmerz'], ['nacken', 'verspannung'], ['ruecken-unten', 'schmerz'], ['schulter-r', 'schmerz']];
    for (let d = 0; d < 40; d++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
      const hours = d === 0 ? [6.5, 8, 9.2, 10.2, 11.5, 12.5, 13.1, 14.2] : [6.8, 9, 11.5, 13, 15, 17.5, 19, 21.3];
      hours.forEach((h, i) => {
        const ts = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(h), Math.round((h % 1) * 60));
        const values: Record<string, unknown> = {};
        for (const f of tracker.fields) {
          if (r() < 0.45) continue;
          if (f.type === 'scale' || f.type === 'rating' || f.type === 'slider') values[f.id] = Math.max(f.config?.min ?? 0, Math.min(f.config?.max ?? 3, Math.round(r() * (f.config?.max ?? 3))));
        }
        const e: Record<string, unknown> = { id: `s${d}_${i}`, trackerId: tracker.id, timestamp: ts.toISOString(), values };
        if (r() < 0.5) {
          const [region, feature] = regions[Math.floor(r() * regions.length)];
          e.body = [{ region, feature, score: Math.round(r() * 8) + 1, level: 2 }];
        }
        data.entries.push(e);
      });
    }
  });
  await page.reload();
}

/** Element sofort (ohne Flug) an `place` × Bildhöhe rollen. */
async function placeAt(loc: Locator, place: number) {
  await loc.scrollIntoViewIfNeeded();
  await loc.evaluate((e, place) => {
    const r = e.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r.top - window.innerHeight * place, behavior: 'instant' as ScrollBehavior });
  }, place);
  await loc.page().waitForTimeout(150);
}
const topOf = (loc: Locator) => loc.evaluate((e) => Math.round(e.getBoundingClientRect().top));
/** Wie Safari ohne Ausgleich: der Browser hält beim Zuklappen nichts fest. */
const noAnchor = (page: Page) => page.addStyleTag({ content: '*{overflow-anchor:none !important}' });
/** Sichtbar, also nicht unter Tab- oder Speichern-Leiste und nicht über dem oberen Rand. */
async function inView(loc: Locator) {
  return loc.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const bars = [...document.querySelectorAll('nav.tabbar, .mc-save, .qc-actions')].map((b) => b.getBoundingClientRect()).filter((b) => b.height > 0 && b.top > window.innerHeight / 2);
    const bottom = Math.min(window.innerHeight, ...bars.map((b) => b.top));
    return r.top >= 0 && r.top < bottom - 20;
  });
}

for (const size of SIZES) {
  test.describe(`${size.width} × ${size.height}`, () => {
    test.use({ viewport: size });

    test('AUSKLAPPEN-1: Eintrag in „Mein Tag“ öffnen › Zurück (und Heute-Reiter) – der Eintrag steht wieder an derselben Stelle', async ({ page }) => {
      await startDiary(page);
      await seedMany(page);
      const row = page.locator('section.my-day .er-btn').nth(3);
      await placeAt(row, 0.4);
      const before = await topOf(row);
      const y = await page.evaluate(() => Math.round(window.scrollY));
      expect(y).toBeGreaterThan(500);

      await row.click();
      await expect(page).toHaveURL(/\/entry\//);
      await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
      await expect(page).not.toHaveURL(/\/entry\//);
      await expect.poll(() => topOf(row)).toBe(before);
      await page.waitForTimeout(400);
      expect(Math.abs((await topOf(row)) - before)).toBeLessThanOrEqual(2);

      // Heute-Reiter nach einer Unterseite: ebenfalls zurück an die Stelle (nicht nach oben)
      await row.click();
      await expect(page).toHaveURL(/\/entry\//);
      await page.locator('nav.tabbar').getByRole('link', { name: 'Heute' }).click();
      await expect.poll(() => topOf(row)).toBe(before);
      await page.waitForTimeout(400);
      expect(Math.abs((await topOf(row)) - before)).toBeLessThanOrEqual(2);
      if (size.width === 390) await shot(page, 'ausklappen-heute-zurueck');
    });

    test('AUSKLAPPEN-2: „Dazu eintragen“ – Knopf bleibt im Bild, der Block beginnt darunter', async ({ page }) => {
      await startDiary(page, '2026-12-02T13:00:00+01:00');
      await seedMany(page);
      const l = log(page);
      await l.getByRole('tab', { name: /Mittag/ }).click();
      const row = l.getByRole('group', { name: 'Dazu eintragen' });
      for (const name of ['Essen & Trinken', 'Medizin & was hilft', 'Toilette', 'Messen']) {
        const chip = row.getByRole('button', { name });
        await placeAt(chip, 0.6);
        const before = await topOf(chip);
        await chip.click();
        await page.waitForTimeout(700);
        const after = await topOf(chip);
        // nie über den Rand hinaus gerollt; höchstens so weit, dass der Block-Anfang sichtbar wird
        expect(after, name).toBeGreaterThanOrEqual(8);
        expect(after, name).toBeLessThanOrEqual(before);
        const head = l.getByRole('region', { name, exact: true }).locator('.dz-block-head');
        expect(await inView(head), `${name}: Block-Kopf sichtbar`).toBe(true);
        if (size.width === 390 && name === 'Essen & Trinken') await shot(page, 'ausklappen-dazu-essen');
        // zuklappen: der Knopf bleibt unter dem Finger
        await noAnchor(page);
        const top2 = await topOf(chip);
        await chip.click();
        await page.waitForTimeout(200);
        expect(Math.abs((await topOf(chip)) - top2), `${name} zuklappen`).toBeLessThanOrEqual(2);
      }
    });

    test('AUSKLAPPEN-3/5: „Weniger zeigen“ (Heute und Verlauf) – auch ohne Scroll-Anchoring bleibt der Knopf stehen', async ({ page }) => {
      await startDiary(page);
      await seedMany(page);
      await noAnchor(page);
      // Heute › Beschwerden
      const card = page.getByRole('region', { name: 'Beschwerden' });
      const more = card.getByRole('button', { name: /weitere zeigen/ });
      await more.click();
      const less = card.getByRole('button', { name: 'Weniger zeigen' });
      await placeAt(less, 0.6);
      const before = await topOf(less);
      await less.click();
      await page.waitForTimeout(200);
      const btn = card.getByRole('button', { name: /weitere zeigen/ });
      expect(Math.abs((await topOf(btn)) - before)).toBeLessThanOrEqual(2);

      // Verlauf › Beschwerden
      await page.locator('nav.tabbar').getByRole('link', { name: 'Verlauf' }).click();
      await noAnchor(page);
      const strips = page.getByRole('region', { name: 'Beschwerden' });
      await strips.getByRole('button', { name: /^Alle \d+ Beschwerden zeigen$/ }).click();
      const fewer = strips.getByRole('button', { name: 'Weniger zeigen' });
      await placeAt(fewer, 0.6);
      const b2 = await topOf(fewer);
      await fewer.click();
      await page.waitForTimeout(200);
      const all = strips.getByRole('button', { name: /^Alle \d+ Beschwerden zeigen$/ });
      expect(Math.abs((await topOf(all)) - b2)).toBeLessThanOrEqual(2);
      await expect(strips).toBeInViewport();
      if (size.width === 390) await shot(page, 'ausklappen-verlauf-weniger');
    });

    test('AUSKLAPPEN-6/13: Beschwerde-Kachel öffnet keinen Fragebogen unter der Leiste; „genauer“ und „＋ Andere Beschwerde“ ohne Springen', async ({ page }) => {
      await startDiary(page, '2026-12-02T13:00:00+01:00');
      const l = log(page);
      await l.getByRole('tab', { name: /Mittag/ }).click();
      const tile = l.getByRole('button', { name: /^Kopfschmerz/ }).first();
      await placeAt(tile, 0.6);
      const t0 = await topOf(tile);
      const h0 = await page.evaluate(() => document.documentElement.scrollHeight);
      await tile.click();
      await page.waitForTimeout(300);
      // nur die eine Zeile „… – genauer“ (zu), kein langer Fragebogen
      await expect(l.locator('.qc-details.open')).toHaveCount(0);
      const head = l.locator('.qc-details-head').first();
      await expect(head).toContainText('antippen zum Ausfüllen');
      // die Kachel steht still, solange man tippt (1–4 schnelle Tipps)
      expect(Math.abs((await topOf(tile)) - t0)).toBeLessThanOrEqual(2);
      await tile.click();
      await page.waitForTimeout(300);
      expect(Math.abs((await topOf(tile)) - t0)).toBeLessThanOrEqual(2);
      // T1: auch nach einer Pause rollt die Seite nicht von selbst – ein langsamer dritter Tipp trifft dieselbe Kachel
      await page.waitForTimeout(1500);
      expect(Math.abs((await topOf(tile)) - t0)).toBeLessThanOrEqual(2);
      await tile.click();
      await page.waitForTimeout(1500);
      expect(Math.abs((await topOf(tile)) - t0)).toBeLessThanOrEqual(2);
      await expect(tile).toHaveAccessibleName('Kopfschmerz: mittel');
      await expect(l.locator('.qc-tile.on')).toHaveCount(1);
      // liegt „… – genauer · ＋ Notiz“ unter der Leiste, führt ein Knopf über der Leiste dorthin (erst auf Tipp).
      // HEUTE-1: läge der Knopf über einer Kachel, erscheint er nicht – der nächste Tipp träfe sonst ihn.
      const peek = l.locator('.qc-peek');
      if (!(await inView(head))) {
        if (await peek.isVisible()) {
          await expect(peek).toHaveText('↓ Kopf genauer · ＋ Notiz');
          const pb = (await peek.boundingBox())!;
          for (const t of await l.locator('.qc-tile').all()) {
            const tb = await t.boundingBox();
            if (tb) expect(tb.y + tb.height <= pb.y || tb.y >= pb.y + pb.height || tb.x + tb.width <= pb.x || tb.x >= pb.x + pb.width).toBe(true);
          }
          if (size.width === 375) await shot(page, 'ausklappen-genauer-hinweis-375');
          await peek.click();
        } else {
          await head.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        }
        await page.waitForTimeout(700);
      }
      expect(await inView(head)).toBe(true);
      await expect(peek).toHaveCount(0);
      expect((await page.evaluate(() => document.documentElement.scrollHeight)) - h0).toBeLessThan(400);

      // „genauer“ öffnen: der Kopf bleibt im Bild, der Anfang der Fragen ist über der Speichern-Leiste
      await placeAt(head, 0.75);
      await head.click();
      await page.waitForTimeout(700);
      expect(await topOf(head)).toBeGreaterThanOrEqual(8);
      expect(await inView(l.locator('.qc-details.open .anam, .qc-details.open .field').first())).toBe(true);
      // „Fertig ✓“ unten: der Kopf kommt zurück ins Bild
      await l.getByRole('button', { name: 'Fertig ✓' }).click();
      await page.waitForTimeout(200);
      expect(await inView(head)).toBe(true);

      // „＋ Andere Beschwerde“: Fokus im Suchfeld, ohne Springen
      const other = l.getByRole('button', { name: '＋ Andere Beschwerde' });
      await placeAt(other, 0.5);
      const o0 = await topOf(other);
      await other.click();
      const search = l.getByPlaceholder('Beschwerde suchen oder anlegen');
      await expect(search).toBeFocused();
      expect(Math.abs((await topOf(search)) - o0)).toBeLessThanOrEqual(40);
    });

    test('T7: Zwischendurch-Knöpfe bleiben stehen – vom Formular höchstens der Anfang ins Bild', async ({ page }) => {
      await startDiary(page);
      // D-035: der Hinweis „gut links, schlecht rechts“ ist hier schon weggeklickt (wie nach 3× Öffnen)
      await page.getByRole('button', { name: 'Verstanden' }).click();
      const l = log(page);
      for (const name of ['Aktivität', 'Essen', 'Medizin', 'Toilette', 'Messen']) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
        await page.waitForTimeout(100);
        const chip = l.locator('.cp-extra').getByRole('button', { name, exact: false }).first();
        const before = await topOf(chip);
        await chip.click();
        await page.waitForTimeout(900);
        const after = await topOf(chip);
        // der Knopf bleibt sichtbar und rückt höchstens um ~160 px plus Speichern-Leiste
        expect(after).toBeGreaterThanOrEqual(8);
        expect(before - after).toBeLessThanOrEqual(250);
        expect(await inView(l.locator('.cp-body'))).toBe(true);
      }
    });

    test('AUSKLAPPEN-8: „Karten anpassen“ öffnet sich unter dem Knopf, der Knopf bleibt stehen', async ({ page }) => {
      await startDiary(page);
      const btn = page.getByRole('button', { name: 'Karten anpassen', exact: true });
      await placeAt(btn, 0.6);
      const before = await topOf(btn);
      await btn.click();
      await page.waitForTimeout(600);
      const done = page.getByRole('button', { name: 'Fertig mit Anpassen' });
      const after = await topOf(done);
      expect(after).toBeGreaterThanOrEqual(8);
      expect(after).toBeLessThanOrEqual(before);
      const editor = page.getByRole('region', { name: 'Tageskarten anpassen' });
      expect(await editor.evaluate((e, b) => e.getBoundingClientRect().top > b, after)).toBe(true);
      expect(await inView(editor)).toBe(true);
      await noAnchor(page);
      const d0 = await topOf(done);
      await done.click();
      await page.waitForTimeout(200);
      expect(Math.abs((await topOf(btn)) - d0)).toBeLessThanOrEqual(2);
    });

    test('AUSKLAPPEN-10: Beschwerde-Blatt „Alle Einträge“ – nach Tagen mit Uhrzeit, Fußleiste bleibt erreichbar', async ({ page }) => {
      await startDiary(page);
      await seedMany(page);
      await page.locator('nav.tabbar').getByRole('link', { name: 'Verlauf' }).click();
      await page.getByRole('region', { name: 'Beschwerden' }).locator('.vl-strip').first().click();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('button', { name: /^Alle \d+ Einträge$/ }).click();
      // die Liste beginnt oben im Blatt; Tage haben einen eigenen Kopf, Zeilen eine Uhrzeit
      await expect(sheet.getByRole('heading', { name: 'Letzte Einträge' })).toBeInViewport();
      await expect(sheet.locator('.vl-dayhead').first()).toHaveText('Heute');
      await expect(sheet.locator('.vl-moments b').first()).toHaveText(/^\d\d:\d\d$/);
      const fewer = sheet.getByRole('button', { name: 'Nur die letzten drei' });
      await expect(fewer).toBeInViewport();
      await sheet.locator('.sheet-body').evaluate((b) => (b.scrollTop = b.scrollHeight));
      await expect(fewer).toBeInViewport();
      if (size.width === 390) await shot(page, 'ausklappen-blatt-alle');
      await fewer.click();
      await expect(sheet.getByRole('button', { name: /^Alle \d+ Einträge$/ })).toBeInViewport();
    });

    test('AUSKLAPPEN-11: Tabelle auch unten ausblenden – danach steht der Knopf oben im Bild', async ({ page }) => {
      await startDiary(page);
      await seedMany(page);
      await page.goto('/#/mehr/data');
      const btn = page.getByRole('button', { name: 'Alle Einträge als Tabelle & Export' });
      await btn.click();
      const end = page.getByRole('button', { name: 'Tabelle ausblenden ↑' });
      await end.scrollIntoViewIfNeeded();
      await end.click();
      await page.waitForTimeout(200);
      expect(await inView(btn)).toBe(true);
    });
  });
}

test('AUSKLAPPEN-7: Felder anpassen – nächstes Feld öffnen: Kopf bleibt stehen, keine Tastatur', async ({ page }) => {
  await startDiary(page);
  const tracker = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).trackers.find((t: { quick?: boolean }) => t.quick).id);
  await page.goto(`/#/t/${tracker}/edit`);
  // Schritt „Felder“
  await page.locator('ol.stepper li').nth(1).locator('button').click();
  const titles = page.locator('.field-card-title');
  await titles.nth(8).click();
  const next = titles.nth(9);
  await placeAt(next, 0.75);
  const before = await topOf(next);
  await next.click();
  await page.waitForTimeout(600);
  const after = await topOf(next);
  // nie unter die Zurück-Leiste, höchstens so weit hoch, dass der Inhalt beginnt
  const bar = await page.locator('.backbar').evaluate((e) => e.getBoundingClientRect().bottom);
  expect(after).toBeGreaterThanOrEqual(bar);
  expect(after).toBeLessThanOrEqual(before + 2);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
});

test('AUSKLAPPEN-12: Körper › Abschnitt und „Weniger Angaben“ zuklappen – der Knopf bleibt stehen, auch wenn die Seite kürzer wird', async ({ page }) => {
  await startDiary(page);
  await page.goto('/#/body?r=ruecken-mitte-r&f=schmerz');
  await noAnchor(page);
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: '6', exact: true }).click();
  const toggle = flow.locator('.bfl-more-toggle');
  await toggle.click();
  const sec = flow.locator('.bfl-sec summary', { hasText: 'Wie verläuft es?' });
  await sec.click();
  await placeAt(sec, 0.3);
  const s0 = await topOf(sec);
  await sec.click();
  await page.waitForTimeout(200);
  expect(Math.abs((await topOf(sec)) - s0)).toBeLessThanOrEqual(2);

  await placeAt(toggle, 0.3);
  const t0 = await topOf(toggle);
  await toggle.click();
  await page.waitForTimeout(200);
  await expect(toggle).toContainText('Mehr Angaben');
  expect(Math.abs((await topOf(toggle)) - t0)).toBeLessThanOrEqual(2);
  // nach oben rollen: der Platzhalter verschwindet wieder (keine leere Fläche unten)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.body.style.minHeight)).toBe('');
});
