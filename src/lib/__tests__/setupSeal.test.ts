import * as app from '../setupSeal';
import { SETUP_SEAL_JS } from '../setupSeal.generated';

/** The copy that runs in the phone's page. */
const phone = new Function(`${SETUP_SEAL_JS};return OrbitSeal;`)() as typeof app;
const key = Uint8Array.from({ length: 32 }, (_, i) => i * 7 + 1);
const nonce = Uint8Array.from({ length: 24 }, (_, i) => 255 - i);
const MESSAGE = JSON.stringify({ password: 'pä55 wörd 🔑', url: 'http://10.0.0.2:8096' });

describe('setupSeal', () => {
  it('round-trips between the app and the copy in the phone page (run npm run build:setup-seal if this fails)', () => {
    expect(phone.open(key, 'tv', app.seal(key, 'tv', MESSAGE, nonce))).toBe(MESSAGE);
    expect(app.open(key, 'phone', phone.seal(key, 'phone', MESSAGE, nonce))).toBe(MESSAGE);
    expect(phone.seal(key, 'tv', MESSAGE, nonce)).toBe(app.seal(key, 'tv', MESSAGE, nonce));
  });
  it('does not open with another key, from the wrong side, changed, cut short or not base64url', () => {
    const s = app.seal(key, 'phone', MESSAGE, nonce);
    expect(app.open(key.map((x) => x ^ 1), 'phone', s)).toBeNull();
    expect(app.open(key, 'tv', s)).toBeNull();
    for (const at of [0, 40, s.length - 2]) expect(app.open(key, 'phone', s.slice(0, at) + (s[at] === 'A' ? 'B' : 'A') + s.slice(at + 1))).toBeNull();
    for (const bad of ['', 'abc', s.slice(0, 50), `${s}!`, '{"settings":{}}']) expect(app.open(key, 'phone', bad)).toBeNull();
  });
  it('is base64url of any length', () => {
    for (let n = 0; n < 9; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => 250 + i);
      expect(app.toBase64Url(b)).toBe(Buffer.from(b).toString('base64url'));
      expect(Array.from(app.fromBase64Url(app.toBase64Url(b)))).toEqual(Array.from(b));
    }
  });
});
