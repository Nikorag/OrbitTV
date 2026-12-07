import { colors as palette } from '../theme';
// Minimal BlurHash decoder, used to read the colours of a picture without downloading or decoding it.
const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
const dec83 = (s: string) => { let v = 0; for (const c of s) v = v * 83 + B83.indexOf(c); return v; };
const s2l = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const l2s = (v: number) => { const x = Math.max(0, Math.min(1, v)); return Math.round((x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055) * 255); };
const signPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

export type RGB = [number, number, number];

/** Decode `hash` to a w x h grid of sRGB pixels (row-major). */
export function decodeBlurhash(hash: string, w = 16, h = 9): RGB[] | null {
  try {
    if (!hash || hash.length < 6) return null;
    const size = dec83(hash[0]);
    const nx = (size % 9) + 1, ny = Math.floor(size / 9) + 1;
    if (hash.length !== 4 + 2 * nx * ny) return null;
    const max = (dec83(hash[1]) + 1) / 166;
    const colors: RGB[] = [];
    for (let i = 0; i < nx * ny; i++) {
      if (i === 0) {
        const v = dec83(hash.substring(2, 6));
        colors.push([s2l(v >> 16), s2l((v >> 8) & 255), s2l(v & 255)]);
      } else {
        const v = dec83(hash.substring(4 + i * 2, 6 + i * 2));
        const q = (n: number) => signPow((n - 9) / 9, 2) * max;
        colors.push([q(Math.floor(v / 361)), q(Math.floor(v / 19) % 19), q(v % 19)]);
      }
    }
    const out: RGB[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const basis = Math.cos((Math.PI * x * i) / w) * Math.cos((Math.PI * y * j) / h);
          const c = colors[i + j * nx];
          r += c[0] * basis; g += c[1] * basis; b += c[2] * basis;
        }
        out.push([l2s(r), l2s(g), l2s(b)]);
      }
    }
    return out;
  } catch {
    return null;
  }
}

/** Average colour of a rectangle (fractions of the picture) of a decoded grid. */
export function averageRegion(px: RGB[], w: number, h: number, x0: number, y0: number, x1: number, y1: number): RGB {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.floor(y0 * h); y < Math.ceil(y1 * h); y++) {
    for (let x = Math.floor(x0 * w); x < Math.ceil(x1 * w); x++) {
      const p = px[y * w + x]; if (!p) continue;
      r += p[0]; g += p[1]; b += p[2]; n++;
    }
  }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [0, 0, 0];
}

const lum = ([r, g, b]: RGB) => 0.2126 * s2l(r) + 0.7152 * s2l(g) + 0.0722 * s2l(b);
const contrast = (a: RGB, b: RGB) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };

function hsl([r, g, b]: RGB): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  const l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function fromHsl(h: number, s: number, l: number): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const css = ([r, g, b]: RGB) => `rgb(${r},${g},${b})`;

/** A readable text colour for a background: the complement of its dominant hue, pushed light or dark for contrast. */
export function contrastingText(bg: RGB): { color: string; soft: string; shadow: string } {
  const [h, s] = hsl(bg);
  const hue = (h + 180) % 360, sat = Math.min(0.85, Math.max(0.35, s));
  const light = fromHsl(hue, sat * 0.7, 0.95);
  const dark = fromHsl(hue, sat, 0.1);
  const useLight = contrast(light, bg) >= contrast(dark, bg);
  const c = useLight ? light : dark;
  return { color: css(c), soft: css(useLight ? fromHsl(hue, sat * 0.6, 0.88) : fromHsl(hue, sat, 0.18)), shadow: useLight ? palette.shade : 'rgba(255,255,255,0.35)' };
}
