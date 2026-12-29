import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';

/**
 * What the TV and the phone say to each other during phone setup is encrypted with a key that is only in the QR code.
 * The setup page is plain http on the home network (a TV has no certificate), so the browser's own crypto.subtle is
 * switched off there and anyone on the network could otherwise read a password going past. The key sits after the # of
 * the address, which a browser never sends.
 *
 * This file runs in both places: the app imports it, and scripts/build-setup-seal.mjs bundles it into the text that the
 * phone's page carries (setupSeal.generated.ts). Run that script after changing it.
 */
export const KEY_BYTES = 32;
export const NONCE_BYTES = 24;

/** Who wrote a message. It is checked on opening, so one side's message can't be played back to it as the other's. */
export type From = 'tv' | 'phone';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += ABC[n >> 18] + ABC[(n >> 12) & 63] + (i + 1 < b.length ? ABC[(n >> 6) & 63] : '') + (i + 2 < b.length ? ABC[n & 63] : '');
  }
  return s;
}

export function fromBase64Url(s: string): Uint8Array {
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let bits = 0, n = 0, at = 0;
  for (const c of s) {
    const v = ABC.indexOf(c);
    if (v < 0) throw new Error('Not base64url');
    n = ((n << 6) | v) & 0xffff;
    bits += 6;
    if (bits >= 8) { bits -= 8; out[at++] = (n >> bits) & 255; }
  }
  return out;
}

// encodeURIComponent rather than TextEncoder / TextDecoder: the TV's JavaScript engine may lack the second.
const utf8 = (s: string) => Uint8Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0));
const text = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return decodeURIComponent(escape(s)); };

/** `nonce` must be fresh random bytes every time. */
export function seal(key: Uint8Array, from: From, message: string, nonce: Uint8Array): string {
  const box = xchacha20poly1305(key, nonce, utf8(`orbit-setup-1:${from}`)).encrypt(utf8(message));
  const out = new Uint8Array(nonce.length + box.length);
  out.set(nonce);
  out.set(box, nonce.length);
  return toBase64Url(out);
}

/** The message, or null if it was not sealed with this key by that side (or was changed on the way). */
export function open(key: Uint8Array, from: From, sealed: string): string | null {
  try {
    const all = fromBase64Url(sealed);
    return text(xchacha20poly1305(key, all.slice(0, NONCE_BYTES), utf8(`orbit-setup-1:${from}`)).decrypt(all.slice(NONCE_BYTES)));
  } catch {
    return null;
  }
}
