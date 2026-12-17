/** The native live player: retries a dropped stream before reporting an error. expo-video is replaced by a mockPlayer player. */
type Listener = (e: { status: string; error?: { message: string } }) => void;
const mockPlayer = { replace: jest.fn(), play: jest.fn(), pause: jest.fn(), release: jest.fn(), listener: undefined as Listener | undefined, loop: true, muted: true };
jest.mock('expo-video', () => ({
  createVideoPlayer: () => ({
    get loop() { return mockPlayer.loop; }, set loop(v: boolean) { mockPlayer.loop = v; },
    get muted() { return mockPlayer.muted; }, set muted(v: boolean) { mockPlayer.muted = v; },
    replace: (...a: unknown[]) => mockPlayer.replace(...a), play: () => mockPlayer.play(), pause: () => mockPlayer.pause(), release: () => mockPlayer.release(),
    addListener: (_: string, l: Listener) => { mockPlayer.listener = l; return { remove() {} }; },
  }),
}));
jest.mock('react', () => ({ useSyncExternalStore: (_sub: unknown, get: () => unknown) => get() }));

import { liveStream, RETRY_DELAYS_MS, useLiveStatus } from '../liveStream';
import { FAIL_COOLDOWN_MS, streamHealth } from '../streamHealth';

const emit = (status: string, message?: string) => mockPlayer.listener!({ status, error: message ? { message } : undefined });
const state = () => useLiveStatus().state;
const URL_A = 'http://tv.invalid/a.m3u8';
const URL_B = 'http://tv.invalid/b.ts';

beforeEach(() => { jest.useFakeTimers(); liveStream.stop(); liveStream.resume(); /* back in front */ streamHealth.reset(); mockPlayer.replace.mockClear(); mockPlayer.play.mockClear(); mockPlayer.pause.mockClear(); });
afterEach(() => { jest.useRealTimers(); });

describe('liveStream', () => {
  it('starts a stream once and treats a repeat of the same address as a no-op', () => {
    liveStream.play(URL_A);
    liveStream.play(URL_A);
    expect(mockPlayer.replace).toHaveBeenCalledTimes(1);
    expect(mockPlayer.replace).toHaveBeenCalledWith({ uri: URL_A, contentType: 'hls' });
    expect(state()).toBe('loading');
    emit('readyToPlay');
    expect(state()).toBe('ready');
  });

  it('resume() loads the current stream again so it rejoins live, and does nothing when idle', () => {
    liveStream.resume();
    expect(mockPlayer.replace).not.toHaveBeenCalled();
    liveStream.play(URL_A);
    emit('readyToPlay');
    mockPlayer.replace.mockClear(); mockPlayer.play.mockClear();
    liveStream.resume();
    expect(mockPlayer.replace).toHaveBeenCalledWith({ uri: URL_A, contentType: 'hls' });
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(state()).toBe('loading');
    emit('readyToPlay');
    expect(state()).toBe('ready');
  });

  it('pause() silences the player and drops the stream, and resume() rejoins the same channel', () => {
    liveStream.play(URL_A);
    emit('readyToPlay');
    mockPlayer.pause.mockClear(); mockPlayer.replace.mockClear();
    liveStream.pause();
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    expect(mockPlayer.replace).toHaveBeenCalledWith(null);
    expect(liveStream.url).toBe(URL_A);
    expect(state()).toBe('idle');
    mockPlayer.replace.mockClear();
    liveStream.resume();
    expect(mockPlayer.replace).toHaveBeenCalledWith({ uri: URL_A, contentType: 'hls' });
  });

  describe('while the app is in the background', () => {
    const background = () => { liveStream.pause(); mockPlayer.replace.mockClear(); mockPlayer.play.mockClear(); };
    const started = () => mockPlayer.replace.mock.calls.filter(([src]) => src !== null).length + mockPlayer.play.mock.calls.length;

    it('a late error from the emptied player does not schedule a retry that would start it again', () => {
      liveStream.play(URL_A);
      emit('readyToPlay');
      background();
      emit('error', 'connection closed'); // the socket being torn down
      jest.advanceTimersByTime(60_000);
      expect(started()).toBe(0);
      expect(state()).toBe('idle');
    });

    it('a retry that was already waiting is cancelled', () => {
      liveStream.play(URL_A);
      emit('error', 'dropped'); // retry scheduled
      background();
      jest.advanceTimersByTime(60_000);
      expect(started()).toBe(0);
    });

    it('tuning a channel only records it: nothing loads until the app is back, then that channel plays', () => {
      liveStream.play(URL_A);
      emit('readyToPlay');
      background();
      liveStream.play(URL_B); // e.g. a recording notice or a restore finishing after Home was pressed
      expect(started()).toBe(0);
      expect(liveStream.url).toBe(URL_B);
      liveStream.resume();
      expect(mockPlayer.replace).toHaveBeenCalledWith({ uri: URL_B, contentType: 'auto' });
      expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    });

    it('going to the background twice, or with nothing tuned, is harmless, and so is coming back twice', () => {
      liveStream.pause();
      liveStream.pause();
      liveStream.resume();
      liveStream.resume();
      expect(mockPlayer.replace.mock.calls.every(([src]) => src === null)).toBe(true);
      expect(state()).toBe('idle');
    });

    it('stop while away means nothing plays on return', () => {
      liveStream.play(URL_A);
      background();
      liveStream.stop();
      liveStream.resume();
      expect(started()).toBe(0);
    });
  });

  it('shutdown() stops the stream and releases the player, and a later play() gets a new one', () => {
    liveStream.play(URL_A);
    emit('readyToPlay');
    mockPlayer.release.mockClear();
    liveStream.shutdown();
    liveStream.shutdown(); // safe to repeat
    expect(liveStream.url).toBeNull();
    expect(state()).toBe('idle');
    jest.runOnlyPendingTimers();
    expect(mockPlayer.release).toHaveBeenCalledTimes(1);
    mockPlayer.replace.mockClear();
    liveStream.play(URL_A);
    expect(mockPlayer.replace).toHaveBeenCalledWith({ uri: URL_A, contentType: 'hls' });
  });

  it('resume() also recovers a stream that had run out of retries', () => {
    liveStream.play(URL_A);
    for (const d of RETRY_DELAYS_MS) { emit('error', 'down'); jest.advanceTimersByTime(d); }
    emit('error', 'down');
    expect(state()).toBe('error');
    mockPlayer.replace.mockClear();
    liveStream.resume();
    expect(mockPlayer.replace).toHaveBeenCalledTimes(1);
    expect(state()).toBe('loading');
  });

  it('reloads a stream that drops, without showing an error', () => {
    liveStream.play(URL_A);
    emit('readyToPlay');
    emit('error', 'connection reset');
    expect(state()).toBe('loading'); // not 'error': it is being retried
    expect(mockPlayer.replace).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    expect(mockPlayer.replace).toHaveBeenCalledTimes(2);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: URL_A, contentType: 'hls' });
    emit('readyToPlay');
    expect(state()).toBe('ready');
  });

  it('gives up after the last retry and reports the player error', () => {
    liveStream.play(URL_A);
    for (const d of RETRY_DELAYS_MS) { emit('error', 'HTTP 404'); jest.advanceTimersByTime(d); }
    expect(mockPlayer.replace).toHaveBeenCalledTimes(1 + RETRY_DELAYS_MS.length);
    emit('error', 'HTTP 404');
    expect(useLiveStatus()).toEqual({ state: 'error', message: 'HTTP 404' });
    jest.advanceTimersByTime(60_000);
    expect(mockPlayer.replace).toHaveBeenCalledTimes(1 + RETRY_DELAYS_MS.length); // no more attempts on its own
  });

  it('a stream that recovers gets its full set of retries back', () => {
    liveStream.play(URL_A);
    emit('error'); jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    emit('error'); jest.advanceTimersByTime(RETRY_DELAYS_MS[1]);
    emit('readyToPlay');
    for (const d of RETRY_DELAYS_MS) { emit('error'); expect(state()).toBe('loading'); jest.advanceTimersByTime(d); }
  });

  it('does not reload the old channel if the viewer changed channel while a retry was pending', () => {
    liveStream.play(URL_A);
    emit('error');
    liveStream.play(URL_B);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: URL_B, contentType: 'auto' });
    jest.advanceTimersByTime(60_000);
    expect(mockPlayer.replace).toHaveBeenCalledTimes(2);
  });

  it('stopping cancels a pending retry', () => {
    liveStream.play(URL_A);
    emit('error');
    liveStream.stop();
    expect(state()).toBe('idle');
    jest.advanceTimersByTime(60_000);
    expect(mockPlayer.replace).toHaveBeenCalledTimes(2); // the stream, then replace(null) from stop
    expect(mockPlayer.replace).toHaveBeenLastCalledWith(null);
  });

  it('pressing the channel again after a final error starts afresh', () => {
    liveStream.play(URL_A);
    for (const d of RETRY_DELAYS_MS) { emit('error'); jest.advanceTimersByTime(d); }
    emit('error');
    expect(state()).toBe('error');
    liveStream.play(URL_A);
    expect(state()).toBe('loading');
    emit('error');
    expect(state()).toBe('loading'); // retries are available again
  });

  describe('channels with several streams', () => {
    const FAIL = (n: number) => { for (let i = 0; i < n; i++) { emit('error', 'HTTP 404'); jest.advanceTimersByTime(10_000); } };

    it('falls back to the next stream by itself when the first keeps failing, with one quick retry', () => {
      liveStream.play(URL_A, [URL_B]);
      emit('error', 'HTTP 404');
      jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
      expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: URL_A, contentType: 'hls' }); // retried once
      emit('error', 'HTTP 404');
      expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: URL_B, contentType: 'auto' }); // then on to the next
      expect(useLiveStatus()).toMatchObject({ state: 'loading', index: 1, total: 2, url: URL_B });
      emit('readyToPlay');
      expect(useLiveStatus()).toMatchObject({ state: 'ready', index: 1, url: URL_B });
      expect(liveStream.url).toBe(URL_A); // still tuned to the first choice
      expect(liveStream.activeUrl).toBe(URL_B);
    });
    it('reports an error only after every stream has failed', () => {
      liveStream.play(URL_A, [URL_B]);
      FAIL(2); // A: one retry, then B
      expect(useLiveStatus().state).toBe('loading');
      FAIL(1 + RETRY_DELAYS_MS.length); // B is the last resort, so it gets the full back-off
      expect(useLiveStatus()).toMatchObject({ state: 'error', message: 'HTTP 404', index: 1, total: 2 });
      mockPlayer.replace.mockClear();
      jest.advanceTimersByTime(60_000);
      expect(mockPlayer.replace).not.toHaveBeenCalled(); // and then stops
    });
    it('a lone stream still gets the full back-off and reports no stream numbers', () => {
      liveStream.play(URL_A);
      expect(useLiveStatus()).toEqual({ state: 'loading' });
    });
    it('a repeat play() of the tuned stream is a no-op, even while a fallback is playing, but may add alternatives', () => {
      liveStream.play(URL_A); // the sidebar preview knows no alternatives
      liveStream.play(URL_A, [URL_B]); // the full-screen player does
      expect(mockPlayer.replace).toHaveBeenCalledTimes(1);
      FAIL(2); // A fails: B takes over
      expect(liveStream.activeUrl).toBe(URL_B);
      mockPlayer.replace.mockClear();
      liveStream.play(URL_A, [URL_B]);
      expect(mockPlayer.replace).not.toHaveBeenCalled(); // does not jump back to the broken stream
    });
    it('switchTo() moves to the stream the viewer picked and keeps the others as fallbacks', () => {
      liveStream.play(URL_A, [URL_B]);
      liveStream.switchTo(URL_B);
      expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: URL_B, contentType: 'auto' });
      expect(liveStream.url).toBe(URL_B);
      liveStream.switchTo('http://not.in/the/list');
      expect(liveStream.activeUrl).toBe(URL_B);
      FAIL(2); // B fails: back to A
      expect(liveStream.activeUrl).toBe(URL_A);
    });
    it('remembers which stream failed, then tries it normally again after the cool-down or a success', () => {
      liveStream.play(URL_A, [URL_B]);
      FAIL(2);
      expect(streamHealth.isFailing(URL_A)).toBe(true);
      expect(streamHealth.isFailing(URL_B)).toBe(false);
      expect(streamHealth.isFailing(URL_A, Date.now() + FAIL_COOLDOWN_MS + 1)).toBe(false);
      emit('readyToPlay'); // B works
      streamHealth.ok(URL_A);
      expect(streamHealth.isFailing(URL_A)).toBe(false);
    });
  });
});
