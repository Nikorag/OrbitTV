import { backgroundResume, BackgroundPlayer } from '../backgroundResume';

const fake = (over: Partial<BackgroundPlayer> = {}) => {
  const p = { playing: true, currentTime: 120, play: jest.fn(() => { p.playing = true; }), pause: jest.fn(() => { p.playing = false; }), ...over };
  return p;
};

describe('backgroundResume', () => {
  it('pauses on the way out, then seeks back to the same spot and carries on playing', () => {
    const p = fake();
    const onLeave = jest.fn();
    const b = backgroundResume(p, { started: () => true, onLeave });
    b.leave();
    expect(p.pause).toHaveBeenCalledTimes(1);
    expect(onLeave).toHaveBeenCalledWith(120, true);
    p.currentTime = 119.2; // the player drifts or loses its place while away
    b.back();
    expect(p.currentTime).toBe(120);
    expect(p.play).toHaveBeenCalledTimes(1);
  });

  it('stays paused on return if it was paused when the viewer left', () => {
    const p = fake({ playing: false });
    const b = backgroundResume(p, { started: () => true });
    b.leave();
    b.back();
    expect(p.currentTime).toBe(120);
    expect(p.play).not.toHaveBeenCalled();
  });

  it('does nothing before the video has started', () => {
    const p = fake({ currentTime: 0 });
    const b = backgroundResume(p, { started: () => false });
    b.leave();
    b.back();
    expect(p.pause).not.toHaveBeenCalled();
    expect(p.play).not.toHaveBeenCalled();
  });

  it('ignores a return without a departure, and a second departure while already away', () => {
    const p = fake();
    const b = backgroundResume(p, { started: () => true });
    b.back();
    expect(p.play).not.toHaveBeenCalled();
    b.leave();
    p.currentTime = 500;
    b.leave(); // still the first departure: keeps the first position
    b.back();
    expect(p.currentTime).toBe(120);
    b.back();
    expect(p.play).toHaveBeenCalledTimes(1);
  });
});
