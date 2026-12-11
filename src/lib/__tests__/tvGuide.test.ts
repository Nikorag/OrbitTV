import { buildGuideFeed, MAX_GUIDE_CHANNELS, GUIDE_HOURS } from '../tvGuide';
import type { LiveChannel } from '../m3u';
import type { EpgProgramme } from '../xmltv';

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 1, 12, 0);
const chan = (id: string, num: number): LiveChannel => ({ id, name: id, num, group: 'g', url: `http://x/${id}` });
const prog = (title: string, startH: number, stopH: number): EpgProgramme => ({ title, start: NOW + startH * H, stop: NOW + stopH * H });

describe('buildGuideFeed', () => {
  it('puts favourites first and caps the channel count', () => {
    const chans = Array.from({ length: MAX_GUIDE_CHANNELS + 50 }, (_, i) => chan(`c${i}`, i + 1));
    const feed = buildGuideFeed({ channels: chans, programmesFor: () => [], favourites: ['c340'], now: NOW });
    expect(feed).toHaveLength(MAX_GUIDE_CHANNELS);
    expect(feed[0].id).toBe('c340');
  });

  it('keeps only programmes that have not ended and start within the window', () => {
    const progs = [prog('Done', -2, -1), prog('Now', -1, 1), prog('Next', 1, 2), prog('Far', GUIDE_HOURS + 1, GUIDE_HOURS + 2), prog('Bad', 3, 3)];
    const [c] = buildGuideFeed({ channels: [chan('a', 1)], programmesFor: () => progs, favourites: [], now: NOW });
    expect(c.programmes.map((p) => p.title)).toEqual(['Now', 'Next']);
  });

  it('gives channels with a clashing number a free one', () => {
    const feed = buildGuideFeed({ channels: [chan('a', 5), chan('b', 5)], programmesFor: () => [], favourites: [], now: NOW });
    expect(feed.map((c) => c.num)).toEqual([5, 6]);
  });
});
