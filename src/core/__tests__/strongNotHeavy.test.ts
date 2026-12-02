import { describe, expect, it } from 'vitest';
import { normalize } from '../model/storage';

describe('„stark“ statt „schwer“ (Wahl des Eigentümers 02.12.)', () => {
  it('benennt die stärkste Beschwerde-Stufe in gespeicherten Tagebüchern um, Werte und IDs bleiben', () => {
    const raw = {
      trackers: [{
        id: 't1', name: 'Mein Befinden', fields: [
          { id: 'kopf', type: 'scale', label: 'Kopfschmerz', config: { min: 0, max: 3, polarity: 'higher-worse', scaleLabels: ['keine', 'leicht', 'mittel', 'schwer'], levels: [{ value: 0, label: 'keine' }, { value: 3, label: 'schwer' }] } },
          { id: 'schlaf', type: 'scale', label: 'Schlafqualität', config: { min: 1, max: 5, polarity: 'higher-better', scaleLabels: ['schwer', 'b', 'c', 'd', 'e'] } },
        ],
      }],
      entries: [{ id: 'e1', trackerId: 't1', timestamp: '2026-12-01T10:00:00.000Z', values: { kopf: 3 } }],
    };
    const d = normalize(raw);
    const kopf = d.trackers[0].fields[0];
    expect(kopf.config.scaleLabels).toEqual(['keine', 'leicht', 'mittel', 'stark']);
    expect(kopf.config.levels).toEqual([{ value: 0, label: 'keine' }, { value: 3, label: 'stark' }]);
    expect(kopf.id).toBe('kopf');
    expect(d.entries[0].values.kopf).toBe(3);
    // nur Beschwerden (höher = schlechter) sind betroffen
    expect(d.trackers[0].fields[1].config.scaleLabels![0]).toBe('schwer');
  });
});
