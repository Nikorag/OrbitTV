const mockPlayer = { currentTime: 42, play: jest.fn(), pause: jest.fn(), replace: jest.fn(), release: jest.fn(), loop: true };
let mockCreated = 0;
jest.mock('expo-video', () => ({ createVideoPlayer: () => { mockCreated++; return mockPlayer; } }));
import { vodSession } from '../vodSession';
import { playbackLifecycle } from '../playbackLifecycle';

beforeEach(() => {
  playbackLifecycle.foregrounded();
  vodSession.resume();
  vodSession.stop();
  Object.defineProperty(mockPlayer, 'currentTime', { configurable: true, writable: true, value: 42 });
  for (const k of ['play', 'pause', 'replace', 'release'] as const) mockPlayer[k].mockClear();
});

/** Record every seek (assignment to currentTime) the session makes. */
function watchSeeks() {
  const seeks: number[] = [];
  Object.defineProperty(mockPlayer, 'currentTime', { configurable: true, get: () => 42, set: (v: number) => { seeks.push(v); } });
  return seeks;
}

describe('vodSession.refresh', () => {
  it('re-seeks a parked video to where it is so its frame is redrawn after the app was away', () => {
    vodSession.player;
    vodSession.park({ id: 'a', sessionId: 's', mode: 'direct' });
    const seeks = watchSeeks();
    vodSession.refresh();
    expect(seeks).toEqual([42]);
  });

  it('leaves the player alone when nothing is parked', () => {
    vodSession.player;
    const seeks = watchSeeks();
    vodSession.refresh();
    expect(seeks).toEqual([]);
  });
});

describe('vodSession in the background', () => {
  it('pauses a video that is still loading, so it cannot start with sound once it has buffered', () => {
    vodSession.play(); // asked to play, nothing has loaded yet: the player itself is not "playing"
    mockPlayer.pause.mockClear();
    playbackLifecycle.background();
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
  });

  it('holds a play() made while away (a fallback after an error, a video becoming ready) until the app is back', () => {
    vodSession.player;
    playbackLifecycle.background();
    mockPlayer.play.mockClear();
    vodSession.play();
    expect(mockPlayer.play).not.toHaveBeenCalled();
    const seeks = watchSeeks();
    playbackLifecycle.foregrounded();
    expect(seeks).toEqual([42]); // redraw the frame
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('carries on only if it was meant to be playing: a paused or parked video stays paused on return', () => {
    vodSession.play();
    vodSession.pause();
    playbackLifecycle.background();
    mockPlayer.play.mockClear();
    playbackLifecycle.foregrounded();
    expect(mockPlayer.play).not.toHaveBeenCalled();

    vodSession.play();
    vodSession.park({ id: 'a', sessionId: 's', mode: 'direct' });
    playbackLifecycle.background();
    mockPlayer.play.mockClear();
    playbackLifecycle.foregrounded();
    expect(mockPlayer.play).not.toHaveBeenCalled();
    expect(vodSession.parked?.id).toBe('a');
  });

  it('is safe to send to the background, and bring back, more than once', () => {
    vodSession.play();
    playbackLifecycle.background();
    playbackLifecycle.background();
    mockPlayer.play.mockClear();
    playbackLifecycle.foregrounded();
    playbackLifecycle.foregrounded();
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });
});

describe('vodSession ownership', () => {
  it('stop() empties the player and forgets both the parked video and the wish to play', () => {
    vodSession.play();
    vodSession.park({ id: 'a', sessionId: 's', mode: 'hls' });
    vodSession.stop();
    vodSession.stop(); // safe to repeat
    expect(mockPlayer.replace).toHaveBeenCalledWith(null);
    expect(vodSession.parked).toBeNull();
    expect(vodSession.wantsPlay).toBe(false);
  });

  it('release() tells the server a parked video stopped, once', () => {
    const jf = { reportStopped: jest.fn() };
    vodSession.player;
    vodSession.park({ id: 'a', sessionId: 's', mode: 'direct' });
    vodSession.release(jf as any);
    vodSession.release(jf as any);
    expect(jf.reportStopped).toHaveBeenCalledTimes(1);
    expect(jf.reportStopped).toHaveBeenCalledWith('a', 's', 42 * 10_000_000);
  });

  it('shutdown() releases the player, and the next use makes a new one', () => {
    jest.useFakeTimers();
    vodSession.play();
    const before = mockCreated;
    playbackLifecycle.shutdown();
    playbackLifecycle.shutdown(); // safe to repeat
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    expect(mockPlayer.replace).toHaveBeenCalledWith(null);
    expect(mockPlayer.release).toHaveBeenCalledTimes(1);
    vodSession.player;
    expect(mockCreated).toBe(before + 1);
  });
});
