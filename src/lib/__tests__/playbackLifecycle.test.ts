import { playbackLifecycle } from '../playbackLifecycle';

const member = () => ({ suspend: jest.fn(), resume: jest.fn(), shutdown: jest.fn() });

describe('playbackLifecycle', () => {
  beforeEach(() => playbackLifecycle.foregrounded());

  it('silences every player once when the app leaves, and resumes each once when it returns', () => {
    const a = member(), b = member();
    playbackLifecycle.register(a);
    playbackLifecycle.register(b);
    playbackLifecycle.background();
    playbackLifecycle.background();
    expect(playbackLifecycle.foreground).toBe(false);
    expect(a.suspend).toHaveBeenCalledTimes(1);
    expect(b.suspend).toHaveBeenCalledTimes(1);
    playbackLifecycle.foregrounded();
    playbackLifecycle.foregrounded();
    expect(a.resume).toHaveBeenCalledTimes(1);
    expect(b.resume).toHaveBeenCalledTimes(1);
  });

  it('a player that throws does not stop the others being silenced or shut down', () => {
    const bad = { suspend: jest.fn(() => { throw new Error('player gone'); }), resume: jest.fn(), shutdown: jest.fn(() => { throw new Error('player gone'); }) };
    const good = member();
    playbackLifecycle.register(bad);
    playbackLifecycle.register(good);
    expect(() => playbackLifecycle.background()).not.toThrow();
    expect(good.suspend).toHaveBeenCalledTimes(1);
    expect(() => playbackLifecycle.shutdown()).not.toThrow();
    expect(good.shutdown).toHaveBeenCalledTimes(1);
  });

  it('lets a screen save its position before the players are silenced, and stops telling it once removed', () => {
    const order: string[] = [];
    const m = { suspend: () => { order.push('suspend'); }, resume: () => {}, shutdown: () => {} };
    playbackLifecycle.register(m);
    const off = playbackLifecycle.onBackground(() => order.push('save'));
    playbackLifecycle.background();
    expect(order).toEqual(['save', 'suspend']);
    off();
    playbackLifecycle.foregrounded();
    playbackLifecycle.background();
    expect(order).toEqual(['save', 'suspend', 'suspend']);
  });

  it('sync() puts the players where the app is', () => {
    const m = member();
    playbackLifecycle.register(m);
    playbackLifecycle.sync(false);
    expect(m.suspend).toHaveBeenCalledTimes(1);
    playbackLifecycle.sync(true);
    expect(m.resume).toHaveBeenCalledTimes(1);
  });
});
