import { expect, test } from '@playwright/test';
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
  await expect(figure).toHaveAttribute('data-model', 'makehuman');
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
