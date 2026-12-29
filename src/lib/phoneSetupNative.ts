import { NativeEventEmitter, NativeModules } from 'react-native';
import { native } from './launcherNative';
import { KEY_BYTES, NONCE_BYTES, open, toBase64Url } from './setupSeal';

/** How long a code works for. The host closes the page itself after the same time (SetupServer.kt, Volcano OS's webhost). */
export const LIFETIME_MS = 10 * 60_000;

/**
 * A web page can't listen for a phone, so in a browser the launcher that opened Orbit has to do it. Volcano OS adds this
 * to the page (`window.ZontoLauncher.phoneSetup`); an ordinary browser has nothing there and the option isn't offered.
 */
export type SetupHost = {
  /** Serve `page` on the home network until stop(), or ten minutes. Resolves with the address, one-time token included. */
  start(page: string, onSaved: (body: string) => void): Promise<string>;
  stop(): void;
};

const launcherHost = (): SetupHost | undefined => {
  const h = (globalThis as { ZontoLauncher?: { phoneSetup?: SetupHost } }).ZontoLauncher?.phoneSetup;
  return typeof h?.start === 'function' && typeof h.stop === 'function' ? h : undefined;
};

/** Can this device host the phone-setup page? The Android app can (SetupServer.kt), and so can a browser opened by Volcano OS. */
export const phoneSetupAvailable = (): boolean => !!native?.startSetupServer || !!launcherHost();

async function randomBytes(n: number): Promise<Uint8Array> {
  if (native?.randomHex) return Uint8Array.from((await native.randomHex(n)).match(/../g) ?? [], (h) => parseInt(h, 16));
  return crypto.getRandomValues(new Uint8Array(n));
}

const androidHost: SetupHost = {
  async start(page, onSaved) {
    const sub = new NativeEventEmitter(NativeModules.OrbitLauncher).addListener('OrbitSetupSaved', (body: unknown) => onSaved(String(body)));
    androidHost.stop = () => { sub.remove(); native?.stopSetupServer(); };
    try {
      return await native!.startSetupServer(page);
    } catch (e) {
      sub.remove();
      throw e;
    }
  },
  stop() {},
};

/**
 * Serve the setup page and call `onSaved` once, with the JSON the phone sent. `buildPage` gets a new key (and a nonce to
 * seal the page's contents with). The code is used up by the first save that opens with that key; anything else that
 * arrives is ignored, so somebody else on the network can neither read it nor use it up.
 */
export async function startPhoneSetup(buildPage: (key: Uint8Array, nonce: Uint8Array) => string, onSaved: (json: string) => void): Promise<{ url: string; stop: () => void }> {
  const host = native?.startSetupServer ? androidHost : launcherHost();
  if (!host) throw new Error('Phone setup is not available on this device');
  const random = await randomBytes(KEY_BYTES + NONCE_BYTES);
  if (random.length !== KEY_BYTES + NONCE_BYTES) throw new Error('No secure random numbers on this device');
  const key = random.slice(0, KEY_BYTES);
  let over = false;
  const stop = () => { if (!over) { over = true; host.stop(); } };
  const url = await host.start(buildPage(key, random.slice(KEY_BYTES)), (body) => {
    const json = over ? null : open(key, 'phone', body);
    if (json === null) return;
    stop();
    onSaved(json);
  });
  return { url: `${url}#${toBase64Url(key)}`, stop };
}

