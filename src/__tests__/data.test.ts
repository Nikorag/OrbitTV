import { fmtTime, gradFor } from '../data';

describe('gradFor', () => {
  it('is deterministic per seed and always returns a pair of colours', () => {
    expect(gradFor('Succession')).toEqual(gradFor('Succession'));
    const [a, b] = gradFor('Anything');
    expect(a).toMatch(/^#[0-9a-f]{6}$/i);
    expect(b).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it('spreads different seeds across the palette', () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => gradFor(`seed-${i}`)[0]));
    expect(seen.size).toBeGreaterThan(3);
  });
});

describe('fmtTime', () => {
  const at = (h: number, m: number) => new Date(2026, 10, 30, h, m).getTime();
  it('formats like a TV guide', () => {
    expect(fmtTime(at(0, 5))).toBe('12.05am');
    expect(fmtTime(at(9, 30))).toBe('9.30am');
    expect(fmtTime(at(12, 0))).toBe('12.00pm');
    expect(fmtTime(at(21, 45))).toBe('9.45pm');
  });
});
