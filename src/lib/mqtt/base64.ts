const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const REV: Record<string, number> = {};
for (let i = 0; i < ABC.length; i++) REV[ABC[i]] = i;

/** Bytes to base64 and back: the native socket passes data as text. Written out rather than relying on btoa/atob, which not every runtime has. */
export function toBase64(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += ABC[(n >> 18) & 63] + ABC[(n >> 12) & 63] + (i + 1 < b.length ? ABC[(n >> 6) & 63] : '=') + (i + 2 < b.length ? ABC[n & 63] : '=');
  }
  return out;
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (REV[clean[i]] << 18) | (REV[clean[i + 1]] << 12) | ((REV[clean[i + 2]] ?? 0) << 6) | (REV[clean[i + 3]] ?? 0);
    out[at++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[at++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[at++] = n & 255;
  }
  return out;
}
