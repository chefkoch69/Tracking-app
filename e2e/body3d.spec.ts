import { expect, test, type Locator, type Page } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';
import { CAMERA_3D, meshAnchors } from '../src/core/body/anchors3d';
import { KIND_GLOW } from '../src/core/body/features';
import { editData, pixelDifference, startDiary, stored } from './helpers';

// Feste Uhr (e2e/helpers.ts) hier vorerst nicht: die 3D-Abläufe laufen mit echter Zeit.

test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: {
    executablePath: process.env.TRACKING_CHROMIUM_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  },
});

/**
 * Kamera der Ausgangslage (ganze Figur von vorne). Abstand und Blickhöhe passt die Figur an die Knöpfe
 * im Bild an (fitCamera) und schreibt sie nach `data-camera`.
 */
async function frontCamera(figure: Locator, box: { width: number; height: number }) {
  const [far, centerY] = (await figure.getAttribute('data-camera'))!.split(' ').map(Number);
  const camera = new PerspectiveCamera(CAMERA_3D.fov, box.width / box.height, 0.1, 20);
  camera.position.set(0, centerY + CAMERA_3D.lift, far);
  camera.lookAt(0, centerY, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** Name der gewählten Stelle: Kopf des kleinen Fensters unten */
const selection = (page: Page) => page.locator('.region-sheet .sheet-head h2');

test('3D-Modell lädt und unterscheidet rechts, links und die Rückseite', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = await frontCamera(figure, box);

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
      await expect(selection(page)).toHaveText(label, { timeout: 350 });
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
  await page.goto('/#/body');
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
  await expect(selection(page)).toHaveText('Großer Zeh links');
  // K3: Namensschild im 3D-Bild an der gewählten Stelle
  await expect(page.locator('.body3d-label')).toHaveText('Großer Zeh links');

  // Smooth: Fuß-Stellen unter der Überschrift „Linker Fuß“, ohne die Seite in jedem Namen
  const summary = page.getByText('Genaue Stelle auswählen', { exact: true });
  await summary.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await summary.click();
  const foot = page.getByRole('group', { name: 'Linker Fuß' });
  await expect(foot.getByRole('button', { name: 'Achillessehne', exact: true })).toBeVisible();
  await expect(foot.getByRole('button', { name: /links$/ })).toHaveCount(0);
  await foot.getByRole('button', { name: 'Zweiter Zeh', exact: true }).click();
  await expect(selection(page)).toHaveText('Zweiter Zeh links');
  await page.getByRole('button', { name: '＋ Neu eintragen' }).click();
  await page.getByRole('button', { name: 'Schmerz', exact: true }).click();
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await flow.getByRole('button', { name: '6', exact: true }).click();
  await flow.getByRole('button', { name: 'Speichern', exact: true }).first().click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  await expect(selection(page)).toHaveText('Zweiter Zeh links');
  const saved = await stored(page);
  expect(saved.entries.at(-1).body[0]).toMatchObject({ region: 'zeh-2-l', feature: 'schmerz', score: 6 });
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
    const [far, centerY] = (await page.locator('.body3d').getAttribute('data-camera'))!.split(' ').map(Number);
    const camera = new PerspectiveCamera(30, box.width / box.height, 0.1, 20);
    const target = new Vector3(0, centerY, 0);
    camera.position.copy(target).add(new Vector3(0, Math.sin(pitch) * far + CAMERA_3D.lift, Math.cos(pitch) * far));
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
    await expect(selection(page)).toHaveText(label);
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
  // D-028: alles Weitere unter „＋ Mehr Angaben“ auf demselben Blatt
  await flow.locator('.bfl-more-toggle').click();
  await flow.locator('.bfl-sec summary', { hasText: 'Seit wann?' }).click();
  await flow.getByRole('textbox', { name: 'Anderer Anlass' }).fill('  im Sitzen bei Büroarbeit  ');
  await flow.getByRole('button', { name: 'Hinzufügen', exact: true }).first().click();
  await expect(flow.getByRole('button', { name: 'im Sitzen bei Büroarbeit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await flow.locator('.bfl-sec summary', { hasText: 'Strahlt es aus?' }).click();

  // „Kalte Hände/Füße“ gibt es nicht mehr (Kälte erfasst das Tagebuch)
  await expect(flow.getByRole('button', { name: 'Kalte Hände', exact: true })).toHaveCount(0);
  for (const name of ['müde', 'Mir ist allgemein kalt']) {
    await flow.getByRole('button', { name, exact: true }).click();
  }
  await flow.getByRole('textbox', { name: 'Eigene Begleitbeschwerde' }).fill('Kribbeln in der Hand');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  const observation = (await stored(page)).entries.at(-1).body[0];
  expect(observation).toMatchObject({
    region: 'ruecken-mitte-r',
    feature: 'schmerz',
    score: 6,
    context: ['im Sitzen bei Büroarbeit'],
    with: ['müde', 'Mir ist allgemein kalt', 'Kribbeln in der Hand'],
  });
  await page.goto('/#/body?r=ruecken-mitte-r');
  await page.reload();
  const history = page.locator('.rs-history');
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
  await page.getByRole('button', { name: 'Knochen', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  expect(atlasRequests).toBe(1);

  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = await frontCamera(figure, box);
  // Mittelpunkt der kalibrierten linken Kniescheibe im ausgelieferten Atlas.
  const point = new Vector3(0.0814, 0.4593, 0.0325).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(selection(page)).toHaveText('Knie links');
  // Smooth: Knochen-Name im Namensschild, gespeichert wird die Stelle
  await expect(page.locator('.body3d-label')).toHaveText('Kniescheibe · Knie links');
  await page.getByRole('button', { name: 'Schließen', exact: true }).click();
  await page.getByRole('button', { name: 'Wirbelsäule', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Wirbelsäule', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Körper', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'surface');
  await page.getByRole('button', { name: 'Knochen', exact: true }).click();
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
  const camera = await frontCamera(figure, box);
  const point = new Vector3(...meshAnchors['knie-l']).project(camera);
  const x = box.x + (1 + point.x) * box.width / 2;
  const y = box.y + (1 - point.y) * box.height / 2;
  await page.mouse.move(x, y);
  for (let i = 0; i < 7; i++) await page.mouse.wheel(0, -100);
  await page.touchscreen.tap(x, y);
  await expect(selection(page)).toHaveText('Knie links');
});

test('Zwei-Finger-Zoom verschiebt das Knie mit den Fingern', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = await frontCamera(figure, box);
  const point = new Vector3(...meshAnchors['knie-l']).project(camera);
  const x = box.x + (1 + point.x) * box.width / 2;
  const y = box.y + (1 - point.y) * box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 16, y, id: 1 }, { x: x + 16, y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 33, y: y - 28, id: 1 }, { x: x + 49, y: y - 28, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.touchscreen.tap(x + 8, y - 28);
  await expect(selection(page)).toHaveText('Knie links');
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
  // D-028: der Lizenz-Link steht jetzt unter Mehr › Lizenzen
  await expect(page.getByRole('link', { name: '3D-Modelle · Lizenzen', exact: true })).toHaveCount(0);
  expect(muscleRequests).toBe(1);
  const canvas = figure.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const camera = await frontCamera(figure, box);
  const chest = new Vector3(0.077, 1.28, 0.10).project(camera);
  await page.touchscreen.tap(box.x + (1 + chest.x) * box.width / 2, box.y + (1 - chest.y) * box.height / 2);
  await expect(selection(page)).toHaveText('Brust links');

  await page.getByRole('button', { name: 'Knochen', exact: true }).click();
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
  await page.getByRole('button', { name: 'Beides', exact: true }).click();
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
  await expect(selection(page)).toHaveText('Großer Zeh links');

  await page.getByRole('button', { name: 'Körper', exact: true }).click();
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
  expect(await pixelDifference(page, before, zoomed)).toBeGreaterThan(1);
  expect(await pixelDifference(page, zoomed, after)).toBeLessThan(0.1);
});

test('B1: Bauch über die Körperkarte fragt das Lokalisationsschema 1–6 ab', async ({ page }) => {
  await page.goto('/#/body?r=oberbauch&f=schmerz');
  const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
  await flow.getByRole('button', { name: '5', exact: true }).click();
  // D-028: das Lokalisationsschema steht unter „＋ Mehr Angaben“ (am Bauch als erster Abschnitt)
  await flow.locator('.bfl-more-toggle').click();
  await expect(flow.locator('.bfl-sec summary').first()).toContainText('Wo im Bauch?');
  await flow.locator('.bfl-sec summary').first().click();
  await flow.getByRole('button', { name: 'Oberbauch rechts' }).click();
  await flow.getByRole('button', { name: 'Nabelregion' }).click();
  await expect(flow.getByRole('button', { name: 'Oberbauch rechts' })).toHaveAttribute('aria-pressed', 'true');
  await expect(flow.locator('.bfl-sec summary').first()).toContainText('Feld 2, 6');
  await flow.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Gespeichert um/)).toBeVisible();
  const observation = (await stored(page)).entries.at(-1).body[0];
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
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
  // „Flache Figur“ steht als letzter Knopf unter der Figur – in der flachen Figur an derselben Stelle „3D-Figur“
  await expect(page.getByRole('button', { name: 'Flache Figur' })).toBeVisible();
});

/** Tagebuch starten und synthetische Körpereinträge (vor `daysAgo` Tagen) anlegen. */
async function withBodyEntries(page: Page, items: { region: string; score: number; daysAgo: number }[]) {
  await startDiary(page, false);
  await editData(page, (data, _tools, list) => {
    const t = data.trackers[0].id;
    list.forEach((x, i) => data.entries.push({ id: `s${i}`, trackerId: t, timestamp: new Date(Date.now() - x.daysAgo * 86400000).toISOString(), values: {}, body: [{ region: x.region, feature: 'schmerz', score: x.score, level: 3 }] }));
  }, items);
}

/** Ausschnitt (Anteile) um einen Punkt der Figur in der Ausgangsansicht von vorne. */
function areaAround(point: [number, number, number], camera: PerspectiveCamera, size = 0.16) {
  const aspect = camera.aspect;
  const p = new Vector3(...point).project(camera);
  const cx = (p.x + 1) / 2;
  const cy = (1 - p.y) / 2;
  return { x: cx - size / 2, y: cy - (size * aspect) / 2, w: size, h: size * aspect };
}

test('Eingetragene Stellen leuchten auch in den Ebenen Knochen und Muskeln', async ({ page }) => {
  // vor 40 Tagen: in „3 Monate“, nicht in „4 Wochen“
  await withBodyEntries(page, [{ region: 'knie-r', score: 9, daysAgo: 40 }]);
  await page.goto('/#/body');
  await page.reload();
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const canvas = figure.locator('canvas');
  const shot = () => canvas.screenshot({ animations: 'disabled' });
  const box = (await canvas.boundingBox())!;
  const knee = areaAround(meshAnchors['knie-r'], await frontCamera(figure, box));
  for (const layer of ['Knochen', 'Muskeln'] as const) {
    await page.getByRole('button', { name: layer, exact: true }).click();
    await expect(figure).toHaveAttribute('data-layer', layer === 'Muskeln' ? 'muscles' : 'skeleton');
    await page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '3 Monate' }).click();
    await expect(figure).toHaveAttribute('data-marked', 'knie-r');
    const lit = await shot();
    // „4 Wochen“: nichts eingetragen – der Leuchtfleck am Knie muss verschwinden
    await page.getByRole('tablist', { name: 'Zeitraum' }).getByRole('tab', { name: '4 Wochen' }).click();
    await expect(figure).toHaveAttribute('data-marked', '');
    await expect.poll(async () => pixelDifference(page, lit, await shot(), knee)).toBeGreaterThan(3);
  }
});

test('Flache Figur färbt feine Fußstellen an der übergeordneten Stelle', async ({ page }) => {
  await withBodyEntries(page, [{ region: 'zeh-1-r', score: 8, daysAgo: 2 }, { region: 'achillessehne-l', score: 8, daysAgo: 2 }]);
  await page.evaluate(() => localStorage.setItem('byot:body-mode-v2', 'flat'));
  await page.goto('/#/body');
  await page.reload();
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
  await page.getByRole('button', { name: 'Knochen', exact: true }).click();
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
  const camera = await frontCamera(figure, box);
  const area = areaAround(kneecap, camera);
  const before = await shot();
  const point = new Vector3(...kneecap).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(selection(page)).toHaveText('Knie links');
  await expect.poll(async () => pixelDifference(page, before, await shot(), area)).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Schließen', exact: true }).click();
  await expect(page.locator('.region-sheet')).toHaveCount(0);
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
  const figure = page.locator('.body3d');
  // die Figur bleibt dort stehen, wo der Finger sie hingedreht hat (kein Einrasten)
  const yaw = 218 * 0.012;
  const box = (await canvas.boundingBox())!;
  const camera = await frontCamera(figure, box);
  const point = new Vector3(...meshAnchors['kniekehle-l']).applyAxisAngle(new Vector3(0, 1, 0), yaw).project(camera);
  await page.touchscreen.tap(box.x + (point.x + 1) * box.width / 2, box.y + (1 - point.y) * box.height / 2);
  await expect(selection(page)).toHaveText('Kniekehle links');
  await expect(tab('Hinten')).toHaveAttribute('aria-selected', 'true');
});

/** Synthetische Einträge: Schmerz am Knie (3 Tage), Kälte aus dem Tagebuch (Hände, ganzer Körper), einmal Jucken. */
async function withKinds(page: Page) {
  await startDiary(page, false);
  await editData(page, (data, { tracker, fieldId }) => {
    const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
    for (let i = 1; i <= 3; i++) data.entries.push({ id: `sk${i}`, trackerId: tracker.id, timestamp: ago(i), values: {}, body: [{ region: 'knie-r', feature: 'schmerz', score: 3 + i, level: i }] });
    data.entries.push({ id: 'kh', trackerId: tracker.id, timestamp: ago(2), values: { [fieldId('Kälteempfinden')]: 2, [fieldId('Wo kalt?')]: ['Hände'] } });
    data.entries.push({ id: 'kg', trackerId: tracker.id, timestamp: ago(5), values: { [fieldId('Kälteempfinden')]: 1, [fieldId('Wo kalt?')]: ['ganzer Körper'] } });
    data.entries.push({ id: 'ju', trackerId: tracker.id, timestamp: ago(4), values: {}, body: [{ region: 'unterarm-l', feature: 'jucken', level: 1 }] });
  });
}

test('Smooth: Arten getrennt – Alle · Schmerz · Kälte, seltene unter „Weitere“, Kälte mit eisblauem Rand', async ({ page }) => {
  await withKinds(page);
  await page.goto('/#/body');
  await page.reload();
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const kinds = page.getByRole('tablist', { name: 'Art' }).getByRole('tab');
  // nur Arten mit Daten; Jucken (1 Tag) steht unter „Weitere“, leere Arten fehlen
  await expect(kinds).toHaveText(['Alle', 'Schmerz', 'Kälte', 'Weitere']);
  for (const k of await kinds.all()) expect((await k.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const legend = page.locator('.body-legend');
  await expect(legend).toContainText('Schmerz 3 Tage');
  await expect(legend).toContainText('Kälte 2 Tage (1× ganzer Körper)');
  await expect(figure).toHaveAttribute('data-marked', 'hand-l,hand-r,knie-r,unterarm-l');
  await expect(figure).toHaveAttribute('data-rim', '');

  await kinds.filter({ hasText: 'Kälte' }).click();
  await expect(figure).toHaveAttribute('data-marked', 'hand-l,hand-r');
  // „ganzer Körper“ hat keine Stelle: der Rand der Figur wird eisblau statt einer Textzeile
  await expect(figure).not.toHaveAttribute('data-rim', '');
  await expect(page.locator('.body-cold-all')).toHaveCount(0);
  await expect(legend).toHaveText(/^Kälte 2 Tage \(1× ganzer Körper\)/);
  await kinds.filter({ hasText: 'Weitere' }).click();
  await expect(figure).toHaveAttribute('data-marked', 'unterarm-l');
  await expect(legend).toContainText('Jucken 1 Tag');

  // flache Figur: Farbe = Art (nicht die Stärke-Farbe)
  await kinds.filter({ hasText: 'Schmerz' }).click();
  await page.getByRole('button', { name: 'Flache Figur' }).click();
  const knee = page.locator('.body-figure').getByRole('button', { name: 'Knie rechts', exact: true });
  const color = await knee.evaluate((e) => (e as SVGElement).style.getPropertyValue('--bf'));
  expect(color.toLowerCase()).toBe(KIND_GLOW.schmerz.toLowerCase());
  // „3D-Figur“ an derselben Stelle wie vorher „Flache Figur“
  await page.getByRole('button', { name: '3D-Figur' }).click();
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
});

test('Smooth: Tipp auf eine Stelle – kleines Fenster mit Arten, letzten Einträgen und „Neu eintragen“ im Bild', async ({ page }) => {
  await withKinds(page);
  for (const [w, h] of [[390, 844], [375, 667]]) {
    await page.setViewportSize({ width: w, height: h });
    // frisch öffnen (neues Dokument), damit keine Stelle aus dem vorigen Durchgang gewählt bleibt
    await page.goto('about:blank');
    await page.goto('/#/body');
    await expect(page.locator('.region-sheet')).toHaveCount(0);
    const figure = page.locator('.body3d');
    await expect(figure).toHaveAttribute('data-model', 'aligned');
    await page.getByRole('tablist', { name: 'Art' }).getByRole('tab', { name: 'Schmerz' }).click();
    const canvas = figure.locator('canvas');
    const box = (await canvas.boundingBox())!;
    const p = new Vector3(...meshAnchors['knie-r']).project(await frontCamera(figure, box));
    await page.touchscreen.tap(box.x + (p.x + 1) * box.width / 2, box.y + (1 - p.y) * box.height / 2);
    const sheet = page.getByRole('dialog', { name: 'Knie rechts' });
    await expect(sheet).toBeVisible();
    // nichts verdunkelt: die Figur bleibt darüber bedienbar, der Name steht nur einmal (im Bild und im Fenster-Kopf)
    await expect(page.locator('.body-selection')).toHaveCount(0);
    await expect(sheet.getByRole('listitem').first()).toContainText('Schmerz · 3 Tage');
    await expect(sheet.locator('.rs-history li')).toHaveCount(3);
    const add = sheet.getByRole('button', { name: '＋ Neu eintragen' });
    await expect(add).toBeInViewport();
    expect((await sheet.boundingBox())!.height).toBeLessThanOrEqual(h * 0.6);
    // die gewählte Stelle liegt über dem Fenster
    await expect.poll(async () => (await page.locator('.body3d-label').boundingBox())!.y + 30).toBeLessThan((await sheet.boundingBox())!.y);
    await sheet.getByRole('button', { name: '⇄ links' }).click();
    await expect(page.getByRole('dialog', { name: 'Knie links' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Knie links' }).getByRole('button', { name: '⇄ rechts' }).click();
    // Art „Schmerz“ gewählt → Neu eintragen beginnt bei „Wie stark?“
    await page.getByRole('dialog', { name: 'Knie rechts' }).getByRole('button', { name: '＋ Neu eintragen' }).click();
    const flow = page.getByRole('region', { name: 'Beschwerde eintragen' });
    await expect(flow.getByRole('heading', { name: 'Wie stark?' })).toBeVisible();
    await expect(flow).toContainText('Knie rechts · Schmerz');
  }
});

test('Smooth: Knochen und Muskeln – Name des Teils im Schild, Ring am getroffenen Teil, Ebenen-Knöpfe heißen wie ihr Text', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const layers = page.getByRole('group', { name: 'Anatomie-Ebene' }).getByRole('button');
  await expect(layers).toHaveText(['Körper', 'Muskeln', 'Knochen', 'Beides']);
  for (const name of ['Körper', 'Muskeln', 'Knochen', 'Beides']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(1);
  for (const b of await layers.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Knochen', exact: true }).click();
  await expect(figure).toHaveAttribute('data-layer', 'skeleton');
  const canvas = figure.locator('canvas');
  // Brustbein-Körper im Atlas: y 1,26 … 1,37 m, vorne bei z ≈ 0,13 m (einige Punkte probieren)
  let x = 0;
  let y = 0;
  for (const [py, pz] of [[1.31, 0.13], [1.29, 0.125], [1.33, 0.125], [1.3, 0.12]]) {
    // nach jedem Tipp neu messen: das Fenster unten kann die Seite verschieben
    await canvas.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const box = (await canvas.boundingBox())!;
    const p = new Vector3(0.004, py, pz).project(await frontCamera(figure, box));
    x = box.x + (p.x + 1) * box.width / 2;
    y = box.y + (1 - p.y) * box.height / 2;
    const before = await figure.getAttribute('data-structure');
    await page.touchscreen.tap(x, y);
    await expect.poll(() => figure.getAttribute('data-structure'), { timeout: 1500 }).not.toBe(before).catch(() => undefined);
    if (/^Brustbein/.test((await figure.getAttribute('data-structure')) ?? '')) break;
  }
  await expect(page.locator('.body3d-label')).toHaveText(/^Brustbein · Brust (links|rechts)$/);
  // Schild sitzt über dem getroffenen Punkt (nicht am Ankerpunkt der Brust daneben)
  const label = (await page.locator('.body3d-label').boundingBox())!;
  expect(Math.abs(label.x + label.width / 2 - x)).toBeLessThan(12);
  expect(label.y + label.height).toBeLessThan(y);
});

test('Smooth: in der Seitenansicht dreht ein Tipp auf die Finger die Figur nicht zurück', async ({ page }) => {
  await page.goto('/#/body');
  const figure = page.locator('.body3d');
  await expect(figure).toHaveAttribute('data-model', 'aligned');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await tab('Rechts').click();
  const canvas = figure.locator('canvas');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const p = new Vector3(...meshAnchors['finger-r']).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2).project(await frontCamera(figure, box));
    await page.touchscreen.tap(box.x + (p.x + 1) * box.width / 2, box.y + (1 - p.y) * box.height / 2);
    await expect(figure).toHaveAttribute('data-selected', /^(finger|hand)-r$/, { timeout: 500 });
  }).toPass({ timeout: 6000 });
  await page.waitForTimeout(400);
  await expect(tab('Rechts')).toHaveAttribute('aria-selected', 'true');
});

test.describe(() => {
  test.use({ serviceWorkers: 'block' });
  test('Smooth: Laden ohne Springen – Platzhalter in fertiger Größe, keine Ersatzfigur, Ebene lädt im Bild', async ({ page }) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => { release = r; });
    await page.route(/body-aligned.*\.glb/, async (route) => { await gate; await route.continue(); });
    await page.route(/muscles-ecorche.*\.glb/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await page.goto('/#/body');
    const figure = page.locator('.body3d');
    await expect(page.getByRole('status').filter({ hasText: '3D-Figur wird geladen' })).toBeVisible();
    await expect(figure).not.toHaveAttribute('data-model', /.*/);
    // während das Modell lädt, ist die Zeichenfläche unsichtbar (keine grobe Ersatzfigur)
    await expect.poll(() => figure.locator('canvas').evaluate((c) => getComputedStyle(c).opacity)).toBe('0');
    const areas = page.locator('.body3d-panel > .body3d-areas');
    const before = (await areas.boundingBox())!.y;
    release();
    await expect(figure).toHaveAttribute('data-model', 'aligned');
    await expect(page.getByRole('status').filter({ hasText: '3D-Figur wird geladen' })).toBeHidden();
    expect(Math.abs((await areas.boundingBox())!.y - before)).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Muskeln', exact: true }).click();
    const status = page.locator('.body3d-layer-status');
    await expect(status).toContainText('Muskeln laden');
    // Hinweis liegt in der Bühne – nichts darunter verschiebt sich
    const stage = (await page.locator('.body3d-stage').boundingBox())!;
    const pill = (await status.boundingBox())!;
    expect(pill.y).toBeGreaterThan(stage.y);
    expect(pill.y + pill.height).toBeLessThan(stage.y + stage.height);
    expect(Math.abs((await areas.boundingBox())!.y - before)).toBeLessThanOrEqual(1);
    await expect(figure).toHaveAttribute('data-layer', 'muscles');
    await expect(status).toHaveCount(0);
    // Ebenen-Wechsel ändert die Höhe der Ausschnitt-Zeile nicht (auch nicht mit „Wirbelsäule“)
    const height = (await areas.boundingBox())!.height;
    await page.getByRole('button', { name: 'Knochen', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Wirbelsäule', exact: true })).toBeAttached();
    expect((await areas.boundingBox())!.height).toBe(height);
  });
});

test('Smooth: zweites Öffnen ohne neues Laden des Körpermodells', async ({ page }) => {
  let requests = 0;
  page.on('request', (request) => { if (/body-aligned.*\.glb/.test(request.url())) requests++; });
  await startDiary(page, false);
  await page.goto('/#/body');
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
  await page.goto('/#/data');
  await expect(page.getByRole('heading', { name: 'Verlauf', level: 1 })).toBeVisible();
  await page.goto('/#/body');
  await expect(page.locator('.body3d')).toHaveAttribute('data-model', 'aligned');
  expect(requests).toBeLessThanOrEqual(1);
});

test('Smooth: Heute › Beschwerde am Körper (375 × 667) – nur ✕ zum Schließen, fragt bei Eingaben nach', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startDiary(page, false);
  await page.locator('#dc-sym .dc-head').click();
  const sheet = page.locator('.sheet');
  await sheet.getByRole('button', { name: '＋ Beschwerde am Körper' }).click();
  const flow = sheet.getByRole('region', { name: 'Beschwerde eintragen' });
  await expect(flow.getByRole('heading', { name: 'Wo genau?' })).toBeVisible();
  await expect(flow.getByRole('button', { name: 'Abbrechen' })).toHaveCount(0);
  // Weiter-Leiste: geschlossene Fläche bis zum Rand des Fensters
  const bar = (await flow.locator('.bfl-actions').boundingBox())!;
  const win = (await sheet.boundingBox())!;
  expect(Math.round(bar.x)).toBe(Math.round(win.x));
  expect(Math.round(bar.width)).toBe(Math.round(win.width));
  await page.getByRole('button', { name: 'Flache Figur' }).click();
  await sheet.getByRole('button', { name: 'Knie rechts' }).first().press('Enter');
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Eingaben verwerfen?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(flow).toBeVisible();
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Verwerfen' }).click();
  await expect(page.locator('.sheet')).toHaveCount(0);
});
