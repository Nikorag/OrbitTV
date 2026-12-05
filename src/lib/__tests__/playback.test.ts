import { playbackPosition } from '../playback';

describe('playbackPosition', () => {
  it('is the resume point while the video is still loading, never 0', () => {
    expect(playbackPosition({ started: false, current: 0, pendingSeek: null, resumeSecs: 3720 })).toBe(3720);
  });
  it('is the position being switched from while audio or subtitles are changed', () => {
    expect(playbackPosition({ started: false, current: 0, pendingSeek: 1500, resumeSecs: 3720 })).toBe(1500);
  });
  it('is the player clock once playback has started', () => {
    expect(playbackPosition({ started: true, current: 3800, pendingSeek: null, resumeSecs: 3720 })).toBe(3800);
    expect(playbackPosition({ started: true, current: 0, pendingSeek: null, resumeSecs: 0 })).toBe(0);
  });
});
