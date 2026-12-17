/** Back is offered to the innermost kind of handler first, whatever order they were registered in. */
const mockListeners: (() => boolean)[] = [];
jest.mock('react-native', () => ({
  BackHandler: {
    addEventListener: (_: string, fn: () => boolean) => { mockListeners.push(fn); return { remove: () => { mockListeners.splice(mockListeners.indexOf(fn), 1); } }; },
  },
}));
jest.mock('react', () => ({ useEffect: () => {}, useRef: (v: unknown) => ({ current: v }) }));

import { addBackHandler, BACK, dispatchBack } from '../back';

describe('back', () => {
  it('asks the player before the app shell even when the shell registered later', () => {
    const calls: string[] = [];
    const offPlayer = addBackHandler(BACK.player, () => { calls.push('player'); });
    // What used to go wrong: starting a film re-rendered the shell, which re-added its listener after the player's.
    const offApp = addBackHandler(BACK.app, () => { calls.push('app'); });
    expect(dispatchBack()).toBe(true);
    expect(calls).toEqual(['player']);
    offPlayer(); offApp();
  });

  it('goes overlay, player, screen, app, and falls through handlers that return false', () => {
    const calls: string[] = [];
    const offs = [
      addBackHandler(BACK.app, () => { calls.push('app'); }),
      addBackHandler(BACK.overlay, () => { calls.push('overlay'); return false; }),
      addBackHandler(BACK.screen, () => { calls.push('screen'); return false; }),
      addBackHandler(BACK.player, () => { calls.push('player'); return false; }),
    ];
    dispatchBack();
    expect(calls).toEqual(['overlay', 'player', 'screen', 'app']);
    offs.forEach((off) => off());
  });

  it('within one level the most recently opened is asked first (a dialog over a dialog)', () => {
    const calls: string[] = [];
    const offA = addBackHandler(BACK.overlay, () => { calls.push('first'); });
    const offB = addBackHandler(BACK.overlay, () => { calls.push('second'); });
    dispatchBack();
    offB();
    dispatchBack();
    expect(calls).toEqual(['second', 'first']);
    offA();
  });

  it('reports false when nobody takes it, so the platform can leave the app', () => {
    const off = addBackHandler(BACK.app, () => false);
    expect(dispatchBack()).toBe(false);
    off();
    expect(dispatchBack()).toBe(false);
  });

  it('holds exactly one platform listener while there are handlers and none otherwise; removing twice is harmless', () => {
    expect(mockListeners).toHaveLength(0);
    const a = addBackHandler(BACK.app, () => {});
    const b = addBackHandler(BACK.overlay, () => {});
    expect(mockListeners).toHaveLength(1);
    a(); a(); b();
    expect(mockListeners).toHaveLength(0);
  });
});
