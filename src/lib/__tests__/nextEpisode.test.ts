import { hasEnded, inNextWindow, nextEpisode, nextSecsLeft, NEXT_WINDOW_S } from '../nextEpisode';
import type { JfItem } from '../jellyfin';

const ep = (Id: string, s: number, e: number): JfItem => ({ Id, Name: Id, Type: 'Episode', ParentIndexNumber: s, IndexNumber: e });

describe('nextEpisode', () => {
  const eps = [ep('s1e2', 1, 2), ep('s0e1', 0, 1), ep('s1e1', 1, 1), ep('s2e1', 2, 1)];
  it('returns the next episode in order, whatever order the server listed them', () => {
    expect(nextEpisode(eps, 's1e1')?.Id).toBe('s1e2');
  });
  it('rolls over into the next season', () => {
    expect(nextEpisode(eps, 's1e2')?.Id).toBe('s2e1');
  });
  it('is null after the last episode', () => {
    expect(nextEpisode(eps, 's2e1')).toBeNull();
  });
  it('skips specials unless watching one', () => {
    expect(nextEpisode([ep('a', 1, 1), ep('sp', 0, 1)], 'a')).toBeNull();
    expect(nextEpisode([ep('sp1', 0, 1), ep('sp2', 0, 2)], 'sp1')?.Id).toBe('sp2');
  });
  it('is null for an unknown episode', () => {
    expect(nextEpisode(eps, 'nope')).toBeNull();
  });
});

describe('playback windows', () => {
  it('shows the card only in the last 30 seconds', () => {
    expect(inNextWindow(2000, 2400)).toBe(false);
    expect(inNextWindow(2380, 2400)).toBe(true);
  });
  it('does not show a card for very short clips or before playback starts', () => {
    expect(inNextWindow(40, 50)).toBe(false);
    expect(inNextWindow(0, 2400)).toBe(false);
  });
  it('detects the end', () => {
    expect(hasEnded(2399.5, 2400)).toBe(true);
    expect(hasEnded(1000, 2400)).toBe(false);
    expect(hasEnded(0, 0)).toBe(false);
  });
});

describe('nextSecsLeft', () => {
  it('counts down the time left in the episode, reaching zero as it ends', () => {
    expect(nextSecsLeft(2370, 2400)).toBe(30);
    expect(nextSecsLeft(2370.4, 2400)).toBe(30);
    expect(nextSecsLeft(2399.2, 2400)).toBe(1);
    expect(nextSecsLeft(2400, 2400)).toBe(0);
  });
  it('never goes negative or NaN', () => {
    expect(nextSecsLeft(2401, 2400)).toBe(0);
    expect(nextSecsLeft(5, NaN)).toBe(0);
  });
  it('starts the countdown at the card window, so the card and the episode end together', () => {
    // the card appears when NEXT_WINDOW_S remain, and its first reading is that same number
    expect(inNextWindow(2400 - NEXT_WINDOW_S, 2400)).toBe(true);
    expect(nextSecsLeft(2400 - NEXT_WINDOW_S, 2400)).toBe(NEXT_WINDOW_S);
  });
});

describe('playerNeedsClock', () => {
  const { playerNeedsClock } = require('../nextEpisode') as typeof import('../nextEpisode');
  const hidden = { overlay: false, offer: false, vod: false, cur: 0, dur: 0 };
  it('is off while nothing time-dependent is on screen (live TV or a film with the overlay hidden)', () => {
    expect(playerNeedsClock(hidden)).toBe(false);
    expect(playerNeedsClock({ ...hidden, vod: true, cur: 600, dur: 3000 })).toBe(false);
  });
  it('is on while the overlay or the Watch from start card shows', () => {
    expect(playerNeedsClock({ ...hidden, overlay: true })).toBe(true);
    expect(playerNeedsClock({ ...hidden, offer: true })).toBe(true);
  });
  it('comes on for the last 30 seconds of a video so the Up next card can appear, but never for live TV', () => {
    expect(playerNeedsClock({ ...hidden, vod: true, cur: 2975, dur: 3000 })).toBe(true);
    expect(playerNeedsClock({ ...hidden, vod: false, cur: 2975, dur: 3000 })).toBe(false);
  });
});
