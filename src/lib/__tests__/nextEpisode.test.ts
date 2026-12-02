import { hasEnded, inNextWindow, nextEpisode } from '../nextEpisode';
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
