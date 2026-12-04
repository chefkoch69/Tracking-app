import { expect, test, type Page } from '@playwright/test';
import { editData, startDiary } from './helpers';

/** Anzeige-Durchsicht im hellen Design (D-022): Arzt, Befunde, Mehr – nur synthetische Daten. */

/** Kontrast von Schrift zu (zusammengesetztem) Hintergrund nach WCAG. */
function contrastOf(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`fehlt: ${sel}`);
    const parse = (c: string) => {
      const p = c.match(/rgba?\(([^)]+)\)/)![1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    type C = ReturnType<typeof parse>;
    const blend = (t: C, b: C): C => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
    const lum = ({ r, g, b }: C) => {
      const f = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const stack: C[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.a > 0) {
        stack.push(c);
        if (c.a >= 1) break;
      }
    }
    let bg: C = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) bg = blend(stack[i], bg);
    const a = lum(blend(parse(getComputedStyle(el).color), bg));
    const b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, selector);
}

test.describe('Anzeige Arzt und Mehr (375 px, hell)', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('Befunde-Vergleich lesbar, Arzt-Karten ohne Überstand, Zurück-Leiste und Tabelle ganz', async ({ page }) => {
    await startDiary(page);
    await editData(page, (data) => {
      let n = 0;
      const v = (date: string, name: string, value: number, unit: string, low?: number, high?: number) => ({ id: `t${n++}`, date, lab: 'Testlabor', name, value, unit, low, high });
      data.labs = [v('2026-05-10', 'Ferritin', 18, 'ng/ml', 30, 400), v('2026-11-12', 'Ferritin', 26, 'ng/ml', 30, 400), v('2026-05-10', 'LDL-Cholesterin', 150, 'mg/dl', undefined, 115), v('2026-11-12', 'LDL-Cholesterin', 170, 'mg/dl', undefined, 115)];
      const fut = new Date();
      fut.setDate(fut.getDate() + 5);
      const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      data.profile = { ...data.profile, appointment: key(fut), appointmentWith: 'Dr. Muster, Orthopädie', questions: 'Kurz?\nhttps://www.beispiel-gesundheitsportal.example/artikel/kopfschmerz-und-wetter' };
      data.health = {};
      for (let o = 0; o < 30; o++) {
        const d = new Date();
        d.setDate(d.getDate() - o);
        data.health[key(d)] = { date: key(d), sleepHours: 7, steps: 5000 + o, restingHr: 60, source: 'health' };
      }
    });

    await page.goto('/#/befunde');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.lc-v.out').first()).toBeVisible(); // Seite wird bei Bedarf nachgeladen
    for (const sel of ['.lc-v.out', '.lc-sum .lc-closer', '.lc-sum .lc-further', '.lc-row.closer .lc-change em', '.lc-row.further .lc-change em']) {
      expect(await contrastOf(page, sel), sel).toBeGreaterThanOrEqual(4.5);
    }

    await page.goto('/#/mehr/arzt');
    await expect(page.locator('.doc-questions li')).toHaveCount(2);
    const fit = await page.evaluate(() => {
      const inner = (el: Element) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) + 1;
      };
      const maxRight = (sel: string) => Math.max(...[...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().right));
      return {
        appt: maxRight('.doc-appt *') <= inner(document.querySelector('.doc-appt')!),
        questions: maxRight('.doc-questions li') <= inner(document.querySelector('.doc-questions-card')!),
        remove: maxRight('.doc-questions .chip-x') <= window.innerWidth,
        page: document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    expect(fit).toEqual({ appt: true, questions: true, remove: true, page: true });
    // Blatt für den Arzt: Knöpfe ohne Überstand
    await page.goto('/#/mehr/arzt/blatt');
    await expect(page.locator('.doc-report-card .report-actions .btn').first()).toBeVisible();
    expect(
      await page.evaluate(() => {
        const card = document.querySelector('.doc-report-card')!;
        const r = card.getBoundingClientRect();
        const cs = getComputedStyle(card);
        const inner = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) + 1;
        return Math.max(...[...document.querySelectorAll('.doc-report-card .report-actions .btn')].map((e) => e.getBoundingClientRect().right)) <= inner && document.documentElement.scrollWidth <= window.innerWidth;
      }),
    ).toBe(true);

    await page.goto('/#/settings/health');
    // MEHR-6: Letzte Tage als Liste – nichts ragt über die Karte, kein Querscrollen
    const list = page.locator('.health-days');
    await expect(list).toBeVisible();
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const title = page.locator('.backbar-title');
    await expect(title).toHaveText('Armband & Schlaf');
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});
