import { describe, expect, it } from 'vitest';
import { HOUSE_STYLES, houseStyleOf, presetFor } from './house-style';

describe('presetFor', () => {
  it('gives a workplace two a week and a 40% share cap', () => {
    expect(presetFor('workplace')).toEqual({ weekly: 2, share: 40 });
  });

  it('gives mates six a week and no share cap', () => {
    expect(presetFor('mates')).toEqual({ weekly: 6, share: null });
  });

  it('hands back a copy, so a caller cannot edit the preset itself', () => {
    const first = presetFor('mates');
    first.weekly = 99;
    expect(presetFor('mates').weekly).toBe(6);
  });
});

describe('houseStyleOf', () => {
  it('recognises each preset it produced', () => {
    for (const style of HOUSE_STYLES) {
      expect(houseStyleOf(presetFor(style))).toBe(style);
    }
  });

  it('reads settings that match neither preset as the stricter one', () => {
    // Telling an admin "mates" when the limits are not the mates limits would
    // overstate how loose the team is.
    expect(houseStyleOf({ weekly: 3, share: null })).toBe('workplace');
    expect(houseStyleOf({ weekly: 6, share: 40 })).toBe('workplace');
    expect(houseStyleOf({ weekly: null, share: null })).toBe('workplace');
  });

  it('does not treat a missing weekly limit as mates', () => {
    expect(houseStyleOf({ weekly: null, share: null })).not.toBe('mates');
  });
});
