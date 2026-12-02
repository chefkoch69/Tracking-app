import { describe, expect, it } from 'vitest';
import { cleanLayout } from '../../features/today/dashboardLayout';

describe('Startseiten-Layout', () => {
  it('bereinigt gespeicherte Werte (Dubletten, falsche Typen, fehlende Listen)', () => {
    expect(cleanLayout({ order: ['a', 'b', 'a', 3], hidden: 'x', trackers: [null, 't1'] })).toEqual({ order: ['a', 'b'], hidden: [], trackers: ['t1'] });
    expect(cleanLayout(null)).toEqual({ order: [], hidden: [], trackers: [] });
    expect(cleanLayout('kaputt')).toEqual({ order: [], hidden: [], trackers: [] });
  });
  it('liest das Format, das die Einrichtung schreibt', () => {
    expect(cleanLayout(JSON.parse(JSON.stringify({ order: [], hidden: ['weather'], trackers: [] })))).toEqual({ order: [], hidden: ['weather'], trackers: [] });
  });
});
