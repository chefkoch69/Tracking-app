import { describe, expect, it } from 'vitest';
import { DIRECTION_HINT_MAX, directionHintDone, directionHintSeen, directionHintVisible, parseDirectionHint } from '../diary/directionHint';

describe('D-035: Hinweis „Neu: gut links, schlecht rechts“', () => {
  it('erscheint, bis er 3× gezeigt wurde', () => {
    let s = parseDirectionHint(null);
    let shown = 0;
    while (directionHintVisible(s)) {
      shown++;
      s = parseDirectionHint(JSON.stringify(directionHintSeen(s)));
    }
    expect(shown).toBe(DIRECTION_HINT_MAX);
    expect(DIRECTION_HINT_MAX).toBe(3);
  });
  it('[Verstanden] blendet ihn sofort aus', () => {
    expect(directionHintVisible(directionHintDone({ shown: 0 }))).toBe(false);
    expect(parseDirectionHint(JSON.stringify(directionHintDone({ shown: 1 })))).toEqual({ shown: 1, done: true });
  });
  it('Unlesbares zählt wie „noch nie gezeigt“', () => {
    expect(parseDirectionHint('kaputt')).toEqual({ shown: 0 });
    expect(parseDirectionHint('{"shown":"x"}')).toEqual({ shown: 0 });
  });
});
