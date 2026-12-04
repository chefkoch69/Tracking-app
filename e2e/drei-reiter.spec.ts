import { expect, test, type Page } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';
import { editData, startDiary, stored } from './helpers';

/**
 * D-028 Schritt 5: drei Reiter – Heute · Verlauf · Mehr. Rundgang nur über die Reiter und Knöpfe
 * (keine Sprünge per Adresse), alte Adressen der früheren Reiter, Beschwerde am Körper in 3D in
 * 3 Schritten. Nur synthetische Daten.
 */

// 3D wie in body3d.spec.ts: Software-WebGL, damit die Figur auch ohne Grafikkarte zeichnet.
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: {
    executablePath: process.env.TRACKING_CHROMIUM_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

/** Bildschirmfoto nur des sichtbaren Ausschnitts (ohne SHOT_DIR keins). */
async function view(page: Page, name: string) {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
}

/** Vier Wochen synthetisches Tagebuch: Befinden, zwei Tagebuch-Beschwerden, Knie und Nacken am Körper, ein Termin. */
async function seedMonth(page: Page) {
  await editData(page, (data, { tracker: t, fieldId: id }) => {
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const at = (o: number, h = 12) => { const d = new Date(); d.setDate(d.getDate() - o); d.setHours(h, 0, 0, 0); return d; };
    data.entries = [];
    data.days = {};
    for (let o = 0; o < 28; o++) {
      if (o === 6) continue; // ein Tag ohne Eintrag
      const k = key(at(o));
      data.entries.push({ id: `r${o}`, trackerId: t.id, timestamp: at(o).toISOString(), values: { [id('Bauchschmerz')]: o % 3 === 0 ? 2 : 0, [id('Kopfschmerz')]: o % 5 === 0 ? 1 : 0 } });
      if (o % 3 === 1) data.entries.push({ id: `rk${o}`, trackerId: t.id, timestamp: at(o, 9).toISOString(), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2, quality: ['stechend'] }] });
      if (o % 7 === 2) data.entries.push({ id: `rn${o}`, trackerId: t.id, timestamp: at(o, 19).toISOString(), values: {}, body: [{ region: 'nacken', feature: 'verspannung', level: 1 }] });
      if (o !== 3) data.days[k] = { date: k, mood: 1 + ((o * 2) % 5), ...(o === 2 ? { note: 'Kurzer Spaziergang' } : {}) };
    }
    data.profile = { ...(data.profile ?? {}), appointment: '2026-12-10', appointmentWith: 'Hausarzt', questions: 'Was kann ich selbst tun?' };
  });
  await page.reload();
}

test('Rundgang: Heute → Verlauf (Kalender, Tag öffnen, Streifen, Am Körper, 3D) → Mehr → Arzttermin', async ({ page }) => {
  test.setTimeout(60_000); // 3D-Vorschau und 3D-Ansicht zeichnen mit Software-WebGL
  await startDiary(page);
  await seedMonth(page);
  const bar = page.locator('nav.tabbar');

  // drei gleich breite Reiter, Heute aktiv
  await expect(bar.getByRole('link')).toHaveText(['Heute', 'Verlauf', 'Mehr']);
  const widths = await bar.getByRole('link').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  await expect(bar.getByRole('link', { name: 'Heute' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.page.today')).toBeVisible();
  await view(page, '01-heute');

  // Verlauf: oben gleich der Kalender, keine Sätze darüber
  await bar.getByRole('link', { name: 'Verlauf' }).click();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Verlauf' })).toHaveAttribute('aria-current', 'page');
  const cal = page.getByRole('region', { name: 'Wie es mir ging' });
  await expect(cal).toBeVisible();
  await expect(page.getByRole('region', { name: 'Was auffällt' })).toHaveCount(0);
  await expect(page.locator('.page > p, .page-head p')).toHaveCount(0);
  await view(page, '02-verlauf-oben');

  // Kalender: Tag antippen → Tageszeile → „In Heute bearbeiten“ zeigt den Tag auf „Heute“; Zurück behält den Tag
  await cal.getByRole('gridcell', { name: /^Mo\., 30\.11\./ }).click();
  const line = cal.locator('.vl-dayline');
  await expect(line).toContainText('Mo., 30. Nov.');
  await expect(line).toContainText('„Kurzer Spaziergang“');
  await line.getByRole('button', { name: 'In Heute bearbeiten' }).click();
  await expect(page).toHaveURL(/\?d=2026-11-30/);
  await expect(page.getByRole('region', { name: 'Eintragen mit Uhrzeit' }).getByRole('heading', { name: /^Nachtragen/ })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Heute' })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(cal.locator('.vl-dayline')).toContainText('Mo., 30. Nov.');

  // Streifen → Einzelheiten
  const strips = page.getByRole('region', { name: 'Beschwerden' });
  const knee = strips.getByRole('button', { name: /^Knie rechts · Schmerz: an \d+ Tagen/ });
  await expect(knee).toBeVisible();
  await strips.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await view(page, '03-verlauf-streifen');
  await knee.click();
  const sheet = page.getByRole('dialog', { name: 'Knie rechts · Schmerz' });
  await expect(sheet).toContainText('Fühlt sich an: stechend');
  await view(page, '03b-verlauf-einzelheiten');
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(sheet).toHaveCount(0);

  // Am Körper: Tage je Stelle, kleine 3D-Vorschau → 3D-Ansicht mit Ebenen
  const body = page.getByRole('region', { name: 'Am Körper' });
  await expect(body.getByRole('listitem').first()).toContainText('Knie rechts');
  await body.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await view(page, '04-verlauf-am-koerper');
  await body.getByRole('button', { name: '3D-Ansicht öffnen' }).click();
  await expect(page).toHaveURL(/#\/body$/);
  await expect(page.locator('.backbar-title')).toHaveText('Am Körper');
  await expect(bar.getByRole('link', { name: 'Verlauf' })).toHaveAttribute('aria-current', 'page');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  await expect(page.getByRole('group', { name: 'Anatomie-Ebene' }).getByRole('button')).toHaveText(['Körper', 'Muskeln', 'Knochen', 'Beides']);
  await view(page, '05-3d');
  await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();

  // Mehr: Gesundheitsdaten, dann Einstellungen
  await bar.getByRole('link', { name: 'Mehr' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
  await expect(page.locator('.set-group').first().locator('.set-row strong')).toHaveText(['Arzttermin', 'Befunde', 'Wirkungen', 'Ausprobieren', 'Armband & Schlaf']);
  await expect(page.locator('.set-group').nth(1).locator('.set-row strong')).toHaveText(['Felder anpassen', 'Erinnerungen', 'Daten & Sicherung', 'Lizenzen']);
  await expect(page.getByRole('link', { name: /Vorgeschichte/ })).toHaveCount(0);
  await expect(page.locator('.set-row').first()).toContainText('1 Frage offen · Do., 10.12. · Hausarzt');
  await view(page, '07-mehr');

  // Arzttermin: Termin, „Das sage ich“, Fragen, Blatt – keine Notiz nach dem Termin
  await page.locator('.set-row').first().click();
  await expect(page).toHaveURL(/#\/mehr\/arzt$/);
  await expect(page.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Mehr' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: 'Termin' })).toContainText('in 8 Tagen');
  await expect(page.getByRole('region', { name: 'Das sage ich' }).locator('.doc-say li').first()).toContainText('Bauchschmerz');
  await expect(page.getByRole('region', { name: 'Meine Fragen' })).toContainText('Was kann ich selbst tun?');
  await expect(page.getByText(/notieren/)).toHaveCount(0);
  await view(page, '08-arzttermin');
  await page.getByRole('button', { name: 'Blatt für den Arzt' }).click();
  await expect(page.locator('.backbar-title')).toHaveText('Blatt für den Arzt');
  await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
  await expect(page).toHaveURL(/#\/mehr\/arzt$/);
  await page.locator('.backbar').getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible();
});

test('Alte Adressen der früheren Reiter führen auf die richtige Seite und markieren den richtigen Reiter', async ({ page }) => {
  await startDiary(page);
  const active = page.locator('nav.tabbar a.active');
  const cases: [string, string, (p: Page) => Promise<void>][] = [
    ['/#/data', 'Verlauf', (p) => expect(p.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible()],
    ['/#/verlauf', 'Verlauf', (p) => expect(p.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible()],
    ['/#/trends', 'Verlauf', (p) => expect(p.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible()],
    ['/#/body', 'Verlauf', (p) => expect(p.locator('.backbar-title')).toHaveText('Am Körper')],
    ['/#/body?v=vorgeschichte', 'Verlauf', (p) => expect(p.locator('.backbar-title')).toHaveText('Am Körper')],
    ['/#/arzt', 'Mehr', (p) => expect(p.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible()],
    ['/#/doctor', 'Mehr', (p) => expect(p.getByRole('heading', { name: 'Arzttermin', level: 1 })).toBeVisible()],
    ['/#/arzt/blatt', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Blatt für den Arzt')],
    ['/#/settings', 'Mehr', (p) => expect(p.getByRole('heading', { name: 'Mehr', level: 1 })).toBeVisible()],
    ['/#/settings/data', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Daten & Sicherung')],
    ['/#/settings/health', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Armband & Schlaf')],
    ['/#/settings/reminders', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Erinnerungen')],
    ['/#/befunde', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Befunde')],
    ['/#/wirkungen', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Wirkungen')],
    ['/#/try', 'Mehr', (p) => expect(p.locator('.backbar-title')).toHaveText('Ausprobieren')],
    ['/#/now', 'Heute', (p) => expect(p.locator('.backbar-title')).toHaveText('Eintragen')],
  ];
  for (const [hash, tab, check] of cases) {
    await page.goto(hash);
    await check(page);
    await expect(active, hash).toHaveText(tab);
  }
});

test('Beschwerde am Körper in 3D: Wo (Muskel antippen) · Was · Wie stark, Rest unter „＋ Mehr Angaben“', async ({ page }) => {
  test.setTimeout(60_000);
  await startDiary(page, false);
  // von „Heute“ aus: Beschwerden › „＋ Beschwerde am Körper“ beginnt mit „Wo genau?“
  await page.locator('#dc-sym .dc-head').click();
  await page.locator('.sheet').getByRole('button', { name: '＋ Beschwerde am Körper' }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wo genau?' })).toBeVisible();
  await expect(flow).toContainText('Schritt 1 von 3');
  const figure = flow.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  // Muskeln einzeln: Ebene wechseln und den linken Brustmuskel antippen
  await flow.getByRole('button', { name: 'Muskeln', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'muscles');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const chest = async () => {
    const box = (await canvas.boundingBox())!;
    // Abstand und Blickhöhe passt die Figur an die Knöpfe im Bild an (data-camera)
    const [far, centerY] = (await figure.getAttribute('data-camera'))!.split(' ').map(Number);
    const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
    camera.position.set(0, centerY + 0.05, far);
    camera.lookAt(0, centerY, 0);
    camera.updateMatrixWorld();
    const p = new Vector3(0.077, 1.28, 0.10).project(camera);
    await page.touchscreen.tap(box.x + (1 + p.x) * box.width / 2, box.y + (1 - p.y) * box.height / 2);
  };
  await expect(async () => {
    await chest();
    await expect(flow).toContainText('Gewählt: Brust links', { timeout: 500 });
  }).toPass({ timeout: 5000 });
  await view(page, '06a-eintragen-wo');
  await flow.getByRole('button', { name: 'Weiter' }).click();

  await expect(flow.getByRole('heading', { name: 'Was ist dort?' })).toBeVisible();
  await expect(flow).toContainText('Schritt 2 von 3');
  await flow.getByRole('button', { name: 'Schmerz', exact: true }).click();
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await expect(flow).toContainText('Schritt 3 von 3');
  await flow.getByRole('button', { name: '4', exact: true }).click();
  await expect(flow.locator('.bfl-summary')).toHaveText('Brust links · Schmerz · 4/10');

  // alles Weitere erst unter „＋ Mehr Angaben“
  const more = flow.locator('.bfl-more-toggle');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(flow.locator('.bfl-sec')).toHaveCount(0);
  await more.click();
  const feel = flow.locator('.bfl-sec', { has: page.locator('summary', { hasText: 'Wie fühlt es sich an?' }) });
  await feel.locator('summary').click();
  await feel.getByRole('button', { name: 'drückend' }).click();
  await view(page, '06b-eintragen-mehr-angaben');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(flow).toHaveCount(0);

  const data = await stored(page);
  const saved = data.entries.find((e: { body?: { region: string }[] }) => e.body?.[0]?.region === 'brust-l');
  expect(saved.body).toEqual([{ region: 'brust-l', feature: 'schmerz', score: 4, level: 1, quality: ['drückend'] }]);

  // im Verlauf › Am Körper erscheint die Stelle
  await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
  await page.locator('nav.tabbar').getByRole('link', { name: 'Verlauf' }).click();
  await expect(page.getByRole('region', { name: 'Am Körper' }).getByRole('listitem').first()).toContainText('Brust links');
});

test('Dokumente der ausgeblendeten Vorgeschichte: unter Mehr › Daten & Sicherung öffnen, speichern, aus dem Papierkorb holen', async ({ page }) => {
  await startDiary(page);
  const brief = 'a'.repeat(32);
  const foto = 'b'.repeat(32);
  const weg = 'd'.repeat(32);
  await editData(
    page,
    (data, _tools, ids) => {
      data.docs = [
        { id: ids.brief, name: 'Testbrief.pdf', type: 'application/pdf', size: 120000, kind: 'letter', date: '2026-03-01', addedAt: '2026-03-02T10:00:00.000Z' },
        { id: ids.foto, name: 'Testfoto.jpg', type: 'image/jpeg', size: 40000, kind: 'photo', addedAt: '2026-11-20T10:00:00.000Z' },
      ];
      data.history = [{ id: 'h1', type: 'surgery', title: 'Test-OP', start: { date: '2026-03', precision: 'month' }, status: 'healed', source: 'doctor', verified: true, docIds: [ids.brief], createdAt: '', updatedAt: '' }];
    },
    { brief, foto },
  );
  // Online-Speicher nachgestellt (nur synthetische Bytes)
  await page.route(`**/api/file/${brief}`, (r) => r.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4 synthetisch' }));
  await page.route('**/api/trash', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ files: [{ id: weg, name: 'Altbefund.pdf', type: 'application/pdf', size: 50000, deletedAt: '2026-11-30T10:00:00.000Z', expiresAt: '2026-12-30T10:00:00.000Z' }] }) }),
  );
  await page.route(`**/api/file/${weg}/restore`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.reload();

  // nur über die Reiter und Knöpfe
  await page.locator('.tabbar').getByRole('link', { name: 'Mehr' }).click();
  await page.getByRole('link', { name: /Daten & Sicherung/ }).click();
  const card = page.getByRole('region', { name: 'Dokumente' });
  await expect(card).toContainText('nicht in der Sicherungsdatei');
  const rows = card.locator('.docs-list > li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Testfoto.jpg');
  await expect(rows.nth(1)).toContainText('Testbrief.pdf');
  await expect(rows.nth(1)).toContainText('Arztbrief · 117 KB · 1.3.2026 · zu „Test-OP“');

  await card.getByRole('button', { name: 'Testbrief.pdf öffnen' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('link', { name: 'PDF öffnen' })).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Speichern' })).toHaveAttribute('download', 'Testbrief.pdf');
  await page.screenshot({ path: test.info().outputPath('dokumente-ansehen.png') });
  await sheet.getByRole('button', { name: 'Fertig' }).click();

  await card.locator('summary', { hasText: 'Papierkorb (30 Tage)' }).click();
  await expect(card).toContainText('Altbefund.pdf');
  await expect(card).toContainText('noch 28 Tage');
  await card.getByRole('button', { name: 'Altbefund.pdf wiederherstellen' }).click();
  await expect(rows).toHaveCount(3);
  await expect(card.locator('.docs-trash-item')).toHaveCount(0);
  const docs = (await stored(page)).docs.map((d: { id: string }) => d.id);
  expect(docs).toEqual(expect.arrayContaining([brief, foto, weg]));
  // Vorgeschichte bleibt gespeichert, auch mit dem Verweis auf die Datei
  expect((await stored(page)).history[0].docIds).toEqual([brief]);
});
