import { describe, expect, it } from 'vitest';
import { consistencySeries } from '../analysis/analytics';
import { computeInsights, correlationInsights, factorInsights } from '../analysis/insights';
import { dayOverview } from '../diary/overview';
import { withHealth } from '../diary/health';
import { addDays, dayKey } from '../model/dates';
import type { AppData, Tracker } from '../model/types';
import { generateDemo } from './fixtures/demo';

/**
 * V-36: Die schnelleren Auswertungen müssen genau dasselbe liefern wie vorher.
 * Synthetische Beispieldaten; zufällige IDs werden für den Vergleich durch Namen ersetzt.
 */
const now = new Date(2026, 10, 30, 21, 0);
const demo = generateDemo(90, now);
const data = { trackers: demo.trackers, entries: demo.entries, health: demo.health } as unknown as AppData;
const all = withHealth(data);

function stable(value: unknown, trackers: Tracker[]): unknown {
  let json = JSON.stringify(value);
  for (const t of trackers) {
    json = json.split(t.id).join(`T:${t.name}`);
    for (const f of t.fields) json = json.split(f.id).join(`F:${f.label}`);
  }
  return JSON.parse(json);
}

describe('Auswertungen bleiben gleich (Schnappschuss)', () => {
  it('Zusammenhänge zwischen Messgrößen', () => {
    expect(stable(correlationInsights(all.trackers, all.entries), all.trackers)).toMatchSnapshot();
  });

  it('Einflussfaktoren je Tracker', () => {
    expect(stable(demo.trackers.map((t) => factorInsights(t, demo.entries)), demo.trackers)).toMatchSnapshot();
  });

  it('Beständigkeit', () => {
    expect(stable(demo.trackers.map((t) => consistencySeries(t, demo.entries, now)), demo.trackers)).toMatchSnapshot();
  });

  it('alle Erkenntnisse zusammen', () => {
    expect(stable(computeInsights(all.trackers, all.entries, now, 12), all.trackers)).toMatchSnapshot();
  });

  it('Tagesübersicht der letzten Tage', () => {
    const me = demo.trackers[0];
    const days = Array.from({ length: 10 }, (_, i) => dayKey(addDays(now, -i)));
    expect(stable(days.map((d) => dayOverview(data, me, d)), demo.trackers)).toMatchSnapshot();
  });
});
