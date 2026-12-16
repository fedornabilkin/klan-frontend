import { describe, expect, it } from 'vitest';
import { visibleTeamTags } from './teamTags';

describe('team tag row', () => {
  it('uses the entire row when the final tag fits in place of the counter', () => {
    expect(visibleTeamTags([55,30,10],105,5,[30])).toBe(3);
    expect(visibleTeamTags([55,30,10],104,5,[30])).toBe(1);
    expect(visibleTeamTags([],250,6,[])).toBe(0);
  });
  it('reserves the correct counter width when going from ten to nine hidden tags', () => {
    expect(visibleTeamTags(Array(11).fill(25),80,5,[20,30])).toBe(2);
    expect(visibleTeamTags(Array(11).fill(25),79,5,[20,30])).toBe(1);
    expect(visibleTeamTags([360,40],100,5,[20])).toBe(1);
  });
});
