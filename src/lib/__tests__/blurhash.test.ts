import { averageRegion, contrastingText, decodeBlurhash } from '../blurhash';

// The sample hash from the BlurHash project (a warm photo, 4x3 components).
const HASH = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';

describe('decodeBlurhash', () => {
  it('decodes to a w x h grid of RGB triples', () => {
    const px = decodeBlurhash(HASH, 8, 4)!;
    expect(px).toHaveLength(32);
    for (const [r, g, b] of px) for (const v of [r, g, b]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(255);
  });
  it('rejects malformed hashes instead of throwing', () => {
    expect(decodeBlurhash('')).toBeNull();
    expect(decodeBlurhash('abc')).toBeNull();
    expect(decodeBlurhash('LEHV6nWB2yk8pyo0adR*.7kCMdn')).toBeNull(); // wrong length
  });
});

describe('averageRegion', () => {
  it('averages the pixels in a fractional rectangle', () => {
    const px: [number, number, number][] = [[0, 0, 0], [100, 0, 0], [200, 0, 0], [100, 100, 100]];
    expect(averageRegion(px, 2, 2, 0, 0, 1, 0.5)).toEqual([50, 0, 0]);
    expect(averageRegion(px, 2, 2, 0, 0, 1, 1)).toEqual([100, 25, 25]);
  });
});

describe('contrastingText', () => {
  const luminance = (css: string) => {
    const [r, g, b] = css.match(/\d+/g)!.map(Number);
    const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const ratio = (a: string, b: [number, number, number]) => {
    const l1 = luminance(a), l2 = luminance(`rgb(${b.join(',')})`);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  it('chooses light text on dark pictures and dark text on light ones', () => {
    expect(luminance(contrastingText([10, 20, 60]).color)).toBeGreaterThan(0.6);
    expect(luminance(contrastingText([240, 235, 225]).color)).toBeLessThan(0.1);
  });

  it.each([
    [[10, 20, 60]], [[240, 235, 225]], [[120, 120, 120]], [[200, 40, 40]], [[30, 160, 90]], [[250, 250, 20]], [[128, 0, 128]],
  ] as [[number, number, number]][])('reaches readable contrast on %j', (bg) => {
    expect(ratio(contrastingText(bg).color, bg)).toBeGreaterThan(3);
  });
});
