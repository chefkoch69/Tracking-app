import { expect, test, type Page } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';
import { meshAnchors } from '../src/core/body/anchors3d';

test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: {
    executablePath: process.env.TRACKING_CHROMIUM_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

test('3D-Modell lädt und unterscheidet rechts, links und die Rückseite', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();

  const tap = async (id: string, angle: number, label: string) => {
    const point = new Vector3(...meshAnchors[id]).applyAxisAngle(new Vector3(0, 1, 0), angle).project(camera);
    const ratio = (1 - point.y) / 2;
    await canvas.evaluate((el, y) => {
      const rect = el.getBoundingClientRect();
      window.scrollBy(0, rect.top + y * rect.height - window.innerHeight / 2);
    }, ratio);
    await expect(async () => {
      const current = (await canvas.boundingBox())!;
      await page.touchscreen.tap(current.x + (point.x + 1) * current.width / 2, current.y + ratio * current.height);
      await expect(page.locator('.body-selection')).toHaveText(label, { timeout: 350 });
    }).toPass({ timeout: 4000 });
  };

  await tap('knie-r', 0, 'Knie rechts');
  await tap('knie-l', 0, 'Knie links');
  await tap('handgelenk-r', 0, 'Handgelenk rechts');
  await page.getByRole('button', { name: 'Vergrößern' }).click();
  await page.getByRole('button', { name: 'Ganze Figur' }).click();
  await tap('knoechel-l', 0, 'Knöchel links');
  await tap('zehen-l', 0, 'Zehen links');
  await page.getByRole('tab', { name: 'Hinten', exact: true }).click();
  await tap('kniekehle-l', Math.PI, 'Kniekehle links');
});

test('Fuß-Nahaufnahme vergrößert die Zehen und speichert eine genaue Stelle', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
  await page.getByRole('link', { name: 'Körper', exact: true }).click();
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');

  await page.getByRole('button', { name: 'Beine', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Beine', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Linker Fuß', exact: true }).click();
  const canvas = page.locator('.body3d canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  const target = new Vector3(0.11, 0.075, 0.07);
  camera.position.copy(target).add(new Vector3(0, Math.sin(0.52) * 0.68 + 0.05, Math.cos(0.52) * 0.68));
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const point = new Vector3(...meshAnchors['zeh-1-l']).project(camera);
  await canvas.evaluate((el, y) => {
    const rect = el.getBoundingClientRect();
    window.scrollBy(0, rect.top + y * rect.height - window.innerHeight / 2);
  }, (1 - point.y) / 2);
  const current = (await canvas.boundingBox())!;
  await page.touchscreen.tap(current.x + (point.x + 1) * current.width / 2, current.y + (1 - point.y) * current.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Großer Zeh links');
  // K3: Namensschild im 3D-Bild an der gewählten Stelle
  await expect(page.locator('.body3d-label')).toHaveText('Großer Zeh links');

  await page.getByText('Genaue Stelle auswählen', { exact: true }).click();
  await page.getByRole('button', { name: 'Zweiter Zeh links', exact: true }).click();
  await expect(page.locator('.body-selection')).toHaveText('Zweiter Zeh links');
  await page.getByRole('button', { name: 'Beschwerde hier eintragen' }).click();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).first().click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  await expect(page.locator('.body-selection')).toHaveText('Zweiter Zeh links');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!));
  expect(stored.entries.at(-1).body[0]).toMatchObject({ region: 'zeh-2-l', feature: 'schmerz', score: 6 });
});

test('Ein Finger dreht die Figur diagonal und von unten', async ({ page }) => {
  await page.goto('/#/body');
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
  const canvas = page.locator('.body3d canvas');
  const session = await page.context().newCDPSession(page);

  const drag = async (dx: number, dy: number) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const start = { x: box.x + box.width / 2, y: box.y + box.height * 0.4 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + dx, y: start.y + dy }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const pickAtAngle = async (id: string, yaw: number, pitch: number, label: string) => {
    const box = (await canvas.boundingBox())!;
    const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
    const target = new Vector3(0, 0.865, 0);
    camera.position.copy(target).add(new Vector3(0, Math.sin(pitch) * 4.3 + 0.05, Math.cos(pitch) * 4.3));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const point = new Vector3(...meshAnchors[id]).applyAxisAngle(new Vector3(0, 1, 0), yaw).project(camera);
    const ratio = (1 - point.y) / 2;
    await canvas.evaluate((el, y) => {
      const rect = el.getBoundingClientRect();
      window.scrollBy(0, rect.top + y * rect.height - window.innerHeight / 2);
    }, ratio);
    const current = (await canvas.boundingBox())!;
    await page.touchscreen.tap(current.x + (point.x + 1) * current.width / 2, current.y + ratio * current.height);
    await expect(page.locator('.body-selection')).toHaveText(label);
  };

  await drag(36, 82);
  await pickAtAngle('knie-r', 36 * 0.012, 82 * 0.009, 'Knie rechts');
  await drag(-64, -169);
  await pickAtAngle('knie-l', -28 * 0.012, -87 * 0.009, 'Knie links');
});

test('Körpereintrag speichert eigene Umstände und mehrere Begleitbeschwerden', async ({ page }) => {
  await page.goto('/#/body?r=ruecken-mitte-r&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow).toContainText('mittlerer Rücken rechts');
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await flow.getByRole('button', { name: 'Weiter', exact: true }).click();
  await flow.getByRole('button', { name: 'Überspringen', exact: true }).click();

  await flow.getByRole('textbox', { name: 'Anderer Anlass' }).fill('  im Sitzen bei Büroarbeit  ');
  await flow.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await expect(flow.getByRole('button', { name: 'im Sitzen bei Büroarbeit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await flow.getByRole('button', { name: 'Weiter', exact: true }).click();
  // B2: Verlauf und schlimmer/besser überspringen
  await flow.getByRole('button', { name: 'Überspringen', exact: true }).click();
  await flow.getByRole('button', { name: 'Überspringen', exact: true }).click();

  // „Kalte Hände/Füße“ gibt es nicht mehr (Kälte erfasst das Tagebuch)
  await expect(flow.getByRole('button', { name: 'Kalte Hände', exact: true })).toHaveCount(0);
  for (const name of ['müde', 'Mir ist allgemein kalt']) {
    await flow.getByRole('button', { name, exact: true }).click();
  }
  await flow.getByRole('textbox', { name: 'Eigene Begleitbeschwerde' }).fill('Kribbeln in der Hand');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  const observation = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).entries.at(-1).body[0]);
  expect(observation).toMatchObject({
    region: 'ruecken-mitte-r',
    feature: 'schmerz',
    score: 6,
    context: ['im Sitzen bei Büroarbeit'],
    with: ['müde', 'Mir ist allgemein kalt', 'Kribbeln in der Hand'],
  });
  await page.goto('/#/body?r=ruecken-mitte-r');
  await page.reload();
  const history = page.locator('.rp-history');
  await expect(history).toContainText('im Sitzen bei Büroarbeit');
  await expect(history).toContainText('müde, Mir ist allgemein kalt, Kribbeln in der Hand');
});

test('Knochenebene wird erst auf Wunsch geladen und lässt eine Kniescheibe auswählen', async ({ page }) => {
  let atlasRequests = 0;
  page.on('request', (request) => { if (/skeleton-ecorche.*\.glb/.test(request.url())) atlasRequests++; });
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  expect(atlasRequests).toBe(0);
  await page.getByRole('button', { name: 'Knochen & Gelenke' }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  expect(atlasRequests).toBe(1);

  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  // Mittelpunkt der kalibrierten linken Kniescheibe im ausgelieferten Atlas.
  const point = new Vector3(0.0814, 0.4593, 0.0325).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Knie links');
  await page.getByRole('button', { name: 'Wirbelsäule', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Wirbelsäule', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Oberfläche' }).click();
  await expect(figure).toHaveAttribute('data-layer', 'surface');
  await page.getByRole('button', { name: 'Knochen & Gelenke' }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  expect(atlasRequests).toBe(1);
});

test('Mehrfacher Mausradzoom hält das Knie unter dem Zeiger', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(...meshAnchors['knie-l']).project(camera);
  const x = box.x + (1 + point.x) * box.width / 2;
  const y = box.y + (1 - point.y) * box.height / 2;
  await page.mouse.move(x, y);
  for (let i = 0; i < 7; i++) await page.mouse.wheel(0, -100);
  await page.touchscreen.tap(x, y);
  await expect(page.locator('.body-selection')).toHaveText('Knie links');
});

test('Zwei-Finger-Zoom verschiebt das Knie mit den Fingern', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(...meshAnchors['knie-l']).project(camera);
  const x = box.x + (1 + point.x) * box.width / 2;
  const y = box.y + (1 - point.y) * box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 16, y, id: 1 }, { x: x + 16, y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 33, y: y - 28, id: 1 }, { x: x + 49, y: y - 28, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.touchscreen.tap(x + 8, y - 28);
  await expect(page.locator('.body-selection')).toHaveText('Knie links');
});

test('Muskelansicht lädt separat und bleibt beim Wechsel im Speicher', async ({ page }) => {
  let muscleRequests = 0;
  page.on('request', (request) => { if (/muscles-ecorche.*\.glb/.test(request.url())) muscleRequests++; });
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  expect(muscleRequests).toBe(0);
  await page.getByRole('button', { name: 'Muskeln', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'muscles');
  await expect(page.getByRole('link', { name: '3D-Modelle · Lizenzen', exact: true })).toBeVisible();
  expect(muscleRequests).toBe(1);
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const chest = new Vector3(0.077, 1.28, 0.10).project(camera);
  await page.touchscreen.tap(box.x + (1 + chest.x) * box.width / 2, box.y + (1 - chest.y) * box.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Brust links');

  await page.getByRole('button', { name: 'Knochen & Gelenke' }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  await page.getByRole('button', { name: 'Muskeln', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'muscles');
  expect(muscleRequests).toBe(1);
});

test('Gemeinsame Anatomie erhält die Fuß-Nahaufnahme beim Ebenenwechsel', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/(?:skeleton|muscles)-ecorche.*\.glb/.test(request.url())) requests.push(request.url());
  });
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  await page.getByRole('button', { name: 'Linker Fuß', exact: true }).click();
  await page.getByRole('button', { name: 'Muskeln + Knochen', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'combined');
  expect(requests).toHaveLength(2);
  await expect(page.getByRole('button', { name: 'Linker Fuß', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  const target = new Vector3(0.11, 0.075, 0.07);
  camera.position.copy(target).add(new Vector3(0, Math.sin(0.52) * 0.68 + 0.05, Math.cos(0.52) * 0.68));
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const toe = new Vector3(0.1138, 0.0135, 0.144).project(camera);
  await canvas.evaluate((el, y) => {
    const rect = el.getBoundingClientRect();
    window.scrollBy(0, rect.top + y * rect.height - window.innerHeight / 2);
  }, (1 - toe.y) / 2);
  const current = (await canvas.boundingBox())!;
  await page.touchscreen.tap(current.x + (1 + toe.x) * current.width / 2, current.y + (1 - toe.y) * current.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Großer Zeh links');

  await page.getByRole('button', { name: 'Oberfläche', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'surface');
  await expect(page.getByRole('button', { name: 'Linker Fuß', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('Ein liegen gebliebener Finger dreht die Figur nach dem Zoom nicht', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  // CDP ends all touch contacts together. Send the individual pointer events
  // to cover lifting one finger while the second one is still on the canvas.
  const gesture = async (events: [string, number, number, number][]) => {
    await canvas.evaluate((node, input) => {
      node.setPointerCapture = () => {};
      for (const [type, pointerId, clientX, clientY] of input) {
        node.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, clientX, clientY }));
      }
    }, events);
  };
  // Der Hinweis „Drehen mit einem Finger …“ blendet nach 4–6 s aus; auf langsamen Rechnern fiele das
  // zwischen die Aufnahmen. Darum ohne laufende Animationen vergleichen (Endzustand).
  const shot = () => canvas.screenshot({ animations: 'disabled' });
  const before = await shot();
  await gesture([
    ['pointerdown', 1, x - 20, y], ['pointerdown', 2, x + 20, y],
    ['pointermove', 1, x - 55, y], ['pointermove', 2, x + 55, y],
    ['pointerup', 1, x - 55, y],
  ]);
  const zoomed = await shot();
  await gesture([['pointermove', 2, x + 80, y + 32], ['pointerup', 2, x + 80, y + 32]]);
  const after = await shot();
  const difference = async (first: Buffer, second: Buffer) => page.evaluate(async (images) => {
    const pixels = await Promise.all(images.map(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    }));
    return pixels[0].reduce((sum, value, index) => sum + Math.abs(value - pixels[1][index]), 0) / pixels[0].length;
  }, [first.toString('base64'), second.toString('base64')]);
  expect(await difference(before, zoomed)).toBeGreaterThan(1);
  expect(await difference(zoomed, after)).toBeLessThan(0.1);
});

test('B1: Bauch über die Körperkarte fragt das Lokalisationsschema 1–6 ab', async ({ page }) => {
  await page.goto('/#/body?r=oberbauch&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wo im Bauch?' })).toBeVisible();
  await flow.getByRole('button', { name: 'Oberbauch rechts' }).click();
  await flow.getByRole('button', { name: 'Nabelregion' }).click();
  await expect(flow.getByRole('button', { name: 'Oberbauch rechts' })).toHaveAttribute('aria-pressed', 'true');
  await flow.getByRole('button', { name: 'Weiter', exact: true }).click();
  await flow.getByRole('button', { name: '5', exact: true }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  const observation = await page.evaluate(() => JSON.parse(localStorage.getItem('byot:data')!).entries.at(-1).body[0]);
  expect(observation).toMatchObject({ region: 'oberbauch', feature: 'schmerz', score: 5, zones: ['2', '6'] });
});

test.describe(() => {
  // Der Service Worker würde die abgefangene Anfrage sonst selbst erledigen
  test.use({ serviceWorkers: 'block' });
  test('3D-Modell lädt nicht: sichtbarer Hinweis statt stiller Ersatzfigur', async ({ page }) => {
    await page.route('**/*.glb', (route) => route.abort());
    await page.goto('/#/body');
    await expect(page.getByRole('alert')).toContainText('3D-Modell konnte auf diesem Gerät nicht geladen werden');
    await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'fallback');
  });
});

test('früher gewähltes „Flach“ startet einmalig wieder in 3D', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('byot:body-mode', 'flat'));
  await page.goto('/#/body');
  await expect(page.getByRole('tab', { name: '3D' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
});

/** Tagebuch starten und synthetische Körpereinträge (vor `daysAgo` Tagen) anlegen. */
async function withBodyEntries(page: Page, items: { region: string; score: number; daysAgo: number }[]) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = page.getByRole('button', { name: 'Tagebuch starten' });
  for (let i = 0; i < 8 && !(await start.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await start.click();
  await page.evaluate((list) => {
    const data = JSON.parse(localStorage.getItem('byot:data')!);
    const t = data.trackers[0].id;
    list.forEach((x, i) => data.entries.push({ id: `s${i}`, trackerId: t, timestamp: new Date(Date.now() - x.daysAgo * 86400000).toISOString(), values: {}, body: [{ region: x.region, feature: 'schmerz', score: x.score, level: 3 }] }));
    localStorage.setItem('byot:data', JSON.stringify(data));
  }, items);
}

/** Mittlerer Unterschied zweier Bilder in einem Ausschnitt (Anteile 0–1 von Breite/Höhe). */
async function pixelDifference(page: Page, first: Buffer, second: Buffer, area = { x: 0, y: 0, w: 1, h: 1 }) {
  return page.evaluate(async ({ images, area }) => {
    const pixels = await Promise.all(images.map(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const sx = Math.round(area.x * bitmap.width);
      const sy = Math.round(area.y * bitmap.height);
      const sw = Math.max(1, Math.round(area.w * bitmap.width));
      const sh = Math.max(1, Math.round(area.h * bitmap.height));
      const context = new OffscreenCanvas(sw, sh).getContext('2d')!;
      context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
      return context.getImageData(0, 0, sw, sh).data;
    }));
    return pixels[0].reduce((sum, value, index) => sum + Math.abs(value - pixels[1][index]), 0) / pixels[0].length;
  }, { images: [first.toString('base64'), second.toString('base64')], area });
}

/** Ausschnitt (Anteile) um einen Punkt der Figur in der Ausgangsansicht von vorne. */
function areaAround(point: [number, number, number], aspect: number, size = 0.16) {
  const camera = new PerspectiveCamera(30, aspect, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const p = new Vector3(...point).project(camera);
  const cx = (p.x + 1) / 2;
  const cy = (1 - p.y) / 2;
  return { x: cx - size / 2, y: cy - (size * aspect) / 2, w: size, h: size * aspect };
}

test('Eingetragene Stellen leuchten auch in den Ebenen Knochen und Muskeln', async ({ page }) => {
  await withBodyEntries(page, [{ region: 'knie-r', score: 9, daysAgo: 2 }]);
  await page.goto('/#/body');
  await page.reload();
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  const shot = () => canvas.screenshot({ animations: 'disabled' });
  const box = (await canvas.boundingBox())!;
  const knee = areaAround(meshAnchors['knie-r'], box.width / box.height);
  for (const layer of ['Knochen & Gelenke', 'Muskeln'] as const) {
    await page.getByRole('button', { name: layer, exact: true }).click();
    await expect(figure).toHaveAttribute('data-layer', layer === 'Muskeln' ? 'muscles' : 'skeleton');
    await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '30 T' }).click();
    await expect(page.locator('.body-lit')).toContainText('Knie rechts');
    await expect(figure).toHaveAttribute('data-marked', 'knie-r');
    const lit = await shot();
    // „Heute“: nichts eingetragen – der Leuchtfleck am Knie muss verschwinden
    await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: 'Heute' }).click();
    await expect(figure).toHaveAttribute('data-marked', '');
    await expect.poll(async () => pixelDifference(page, lit, await shot(), knee)).toBeGreaterThan(3);
  }
});

test('Flache Figur färbt feine Fußstellen an der übergeordneten Stelle', async ({ page }) => {
  await withBodyEntries(page, [{ region: 'zeh-1-r', score: 8, daysAgo: 2 }, { region: 'achillessehne-l', score: 8, daysAgo: 2 }]);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await page.goto('/#/body');
  await page.reload();
  await page.getByRole('group', { name: 'Zeitraum' }).getByRole('button', { name: '7 T' }).click();
  await expect(page.locator('.body-lit')).toContainText('Großer Zeh rechts');
  await expect(page.locator('.body-lit')).toContainText('Achillessehne links');
  const flat = page.locator('.body-figure');
  const fill = (name: string) => flat.getByRole('button', { name, exact: true }).first().evaluate((e) => (e as SVGElement).style.getPropertyValue('--bf'));
  expect(await fill('Zehen rechts')).not.toBe('');
  expect(await fill('Knöchel links')).not.toBe('');
  expect(await fill('Zehen links')).toBe('');
});

test('Knochen-Markierung verschwindet, wenn die Stelle geschlossen wird', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  await page.getByRole('button', { name: 'Knochen & Gelenke' }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  const canvas = figure.locator('canvas');
  // immer von derselben Bildlage aus: nach dem Schließen wird die Seite kürzer und rollt sonst um Bruchteile eines Pixels
  const shot = async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    return canvas.screenshot({ animations: 'disabled' });
  };
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = (await canvas.boundingBox())!;
  const kneecap: [number, number, number] = [0.0814, 0.4593, 0.0325];
  const area = areaAround(kneecap, box.width / box.height);
  const before = await shot();
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(...kneecap).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Knie links');
  await expect.poll(async () => pixelDifference(page, before, await shot(), area)).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Schließen', exact: true }).click();
  await expect(page.locator('.body-selection')).toHaveText('Stelle antippen');
  await expect(figure).toHaveAttribute('data-selected', '');
  await expect.poll(async () => pixelDifference(page, before, await shot(), area)).toBeLessThan(0.5);
});

test('Ansichts-Knopf folgt, wenn man die Figur mit dem Finger dreht', async ({ page }) => {
  await page.goto('/#/body');
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
  const canvas = page.locator('.body3d canvas');
  const session = await page.context().newCDPSession(page);
  const drag = async (dx: number) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const start = { x: box.x + box.width / 2 - dx / 2, y: box.y + box.height * 0.4 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + dx, y: start.y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('Vorne')).toHaveAttribute('aria-selected', 'true');
  await drag(109); // ≈ 75°
  await expect(tab('Rechts')).toHaveAttribute('aria-selected', 'true');
  await drag(109); // ≈ 150°: Rückseite
  await expect(tab('Hinten')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('Vorne')).toHaveAttribute('aria-selected', 'false');
  // die Figur bleibt dort stehen, wo der Finger sie hingedreht hat (kein Einrasten)
  const yaw = 218 * 0.012;
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
  camera.position.set(0, 0.915, 4.3);
  camera.lookAt(0, 0.865, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(...meshAnchors['kniekehle-l']).applyAxisAngle(new Vector3(0, 1, 0), yaw).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(page.locator('.body-selection')).toHaveText('Kniekehle links');
  await expect(tab('Hinten')).toHaveAttribute('aria-selected', 'true');
});
