const mockPlayer = { currentTime: 42, pause: jest.fn(), replace: jest.fn(), loop: true };
jest.mock('expo-video', () => ({ createVideoPlayer: () => mockPlayer }));
import { vodSession } from '../vodSession';

beforeEach(() => { vodSession.stop(); mockPlayer.currentTime = 42; });

describe('vodSession.refresh', () => {
  it('re-seeks a parked video to where it is so its frame is redrawn after the app was away', () => {
    vodSession.player;
    vodSession.park({ id: 'a', sessionId: 's', mode: 'direct' });
    const seeks: number[] = [];
    Object.defineProperty(mockPlayer, 'currentTime', { configurable: true, get: () => 42, set: (v: number) => { seeks.push(v); } });
    vodSession.refresh();
    expect(seeks).toEqual([42]);
  });

  it('leaves the player alone when nothing is parked', () => {
    vodSession.player;
    const seeks: number[] = [];
    Object.defineProperty(mockPlayer, 'currentTime', { configurable: true, get: () => 42, set: (v: number) => { seeks.push(v); } });
    vodSession.refresh();
    expect(seeks).toEqual([]);
  });
});
