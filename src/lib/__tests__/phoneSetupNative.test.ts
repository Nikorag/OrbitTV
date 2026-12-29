import { phoneSetupAvailable, SetupHost, startPhoneSetup } from '../phoneSetupNative';
import { fromBase64Url, seal } from '../setupSeal';

jest.mock('react-native', () => ({ Platform: { OS: 'web' }, NativeModules: {} }));

const g = globalThis as { ZontoLauncher?: { phoneSetup?: SetupHost } };
const nonce = new Uint8Array(24).fill(3);
afterEach(() => { delete g.ZontoLauncher; });

describe('phone setup in a browser', () => {
  it('is only offered when the launcher can host the page', async () => {
    expect(phoneSetupAvailable()).toBe(false);
    g.ZontoLauncher = {};
    expect(phoneSetupAvailable()).toBe(false);
    await expect(startPhoneSetup(() => '', () => {})).rejects.toThrow('not available');
    g.ZontoLauncher = { phoneSetup: { start: async () => '', stop: () => {} } };
    expect(phoneSetupAvailable()).toBe(true);
  });
  it('puts the key after the #, ignores what does not open, and is used up by the first save that does', async () => {
    let arrive: (b: string) => void = () => {};
    const stop = jest.fn(), saved = jest.fn(), keys: Uint8Array[] = [];
    const start = jest.fn(async (_page: string, cb: (b: string) => void) => { arrive = cb; return 'http://192.168.1.9:5000/?t=ab'; });
    g.ZontoLauncher = { phoneSetup: { start, stop } };
    const s = await startPhoneSetup((k) => { keys.push(k); return 'PAGE'; }, saved);
    expect(start.mock.calls[0][0]).toBe('PAGE');
    const [address, hash] = s.url.split('#');
    expect(address).toBe('http://192.168.1.9:5000/?t=ab');
    expect(Array.from(fromBase64Url(hash))).toEqual(Array.from(keys[0]));

    arrive('{"settings":{"jfUrl":"http://evil"}}');
    arrive(seal(new Uint8Array(32), 'phone', '{}', nonce));
    arrive(seal(keys[0], 'tv', '{}', nonce));
    expect(saved).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();

    const real = seal(keys[0], 'phone', '{"settings":{}}', nonce);
    arrive(real);
    arrive(real);
    expect(saved.mock.calls).toEqual([['{"settings":{}}']]);
    expect(stop).toHaveBeenCalledTimes(1);
    s.stop();
    expect(stop).toHaveBeenCalledTimes(1);

    await startPhoneSetup((k) => { keys.push(k); return ''; }, saved);
    expect(keys[1]).not.toEqual(keys[0]);
  });
});
