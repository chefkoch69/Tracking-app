import { expect, test } from '@playwright/test';
import { stored, TEST_NOW } from './helpers';

/** Einrichtung (Onboarding): leerer Speicher bis „Heute“, die gewählten Angaben kommen an. Nur synthetische Daten. */

test('Einrichtung: leerer Speicher bis „Heute“, Detailstufe „Wenig“, Bereiche und Auslöser übernommen', async ({ page }) => {
  await page.clock.setFixedTime(new Date(TEST_NOW));
  await page.goto('/');
  // leerer Speicher: die Einrichtung beginnt, es gibt noch kein Tagebuch
  await expect(page.getByRole('heading', { name: 'Willkommen', level: 1 })).toBeVisible();
  expect((await stored(page))?.trackers ?? []).toEqual([]);
  await page.getByRole('button', { name: 'Los geht’s' }).click();

  // 1. Bereiche: „Ohren (Tinnitus)“ abwählen
  await expect(page.getByRole('heading', { name: 'Was möchtest du festhalten?', level: 1 })).toBeVisible();
  const ears = page.getByRole('button', { name: /Ohren \(Tinnitus\)/ });
  await expect(ears).toHaveAttribute('aria-pressed', 'true');
  await ears.click();
  await expect(ears).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // 2. Detailstufe: „Mittel“ ist vorgewählt, „Wenig“ wählen; Zurück und wieder vor behält die Wahl
  await expect(page.getByRole('heading', { name: 'Wie ausführlich?', level: 1 })).toBeVisible();
  const level = page.getByRole('radiogroup', { name: 'Wie ausführlich' });
  await expect(level.getByRole('radio', { name: /Mittel/ })).toHaveAttribute('aria-checked', 'true');
  await level.getByRole('radio', { name: /Wenig/ }).click();
  await expect(level.getByRole('radio', { name: /Wenig/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(level.getByRole('radio', { name: /Wenig/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Weiter' }).click();

  // 3. Auslöser: „Koffein“ dazu
  await expect(page.getByRole('heading', { name: 'Was könnte auslösen?', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Koffein', exact: true }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();

  // 4. Beispiel ist als Beispiel gekennzeichnet; 5. Wetter bleibt aus
  await expect(page.getByText('hier nur ein Beispiel')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('heading', { name: 'Wetter einbeziehen?', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Tagebuch starten' }).click();

  // Heute: Tabs da, nur die Karten der Stufe „Wenig“ (Stimmung, Beschwerden – ohne Schlaf, Energie, Einflüsse)
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await expect(nav.getByRole('link', { name: 'Heute' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#dc-mood')).toBeVisible();
  await expect(page.locator('#dc-sym')).toBeVisible();
  for (const hidden of ['sleep', 'energy', 'inf', 'measure', 'wc']) await expect(page.locator(`#dc-${hidden}`)).toHaveCount(0);

  // gespeichert: ein Tagebuch, Tinnitus-Felder ausgeblendet, „Koffein“ und „Stress“ als antippbare Ereignisse
  const data = await stored(page);
  expect(data.trackers).toHaveLength(1);
  const fields = data.trackers[0].fields as { label: string; group?: string; hidden?: boolean; config: { options?: string[] } }[];
  const tinnitus = fields.filter((f) => f.group === 'Tinnitus');
  expect(tinnitus.length).toBeGreaterThan(0);
  expect(tinnitus.every((f) => f.hidden)).toBe(true);
  expect(fields.filter((f) => f.group === 'Kopf').every((f) => !f.hidden)).toBe(true);
  expect(fields.find((f) => f.label === 'Was ist passiert?')!.config.options).toEqual(expect.arrayContaining(['Stress', 'Koffein']));

  // nach dem Neuladen bleibt es beim Tagebuch (keine zweite Einrichtung)
  await page.reload();
  await expect(nav.getByRole('link', { name: 'Heute' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Willkommen', level: 1 })).toHaveCount(0);
  await expect(page.locator('#dc-sleep')).toHaveCount(0);
});
