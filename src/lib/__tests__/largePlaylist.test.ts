// picks -> artwork -> AppState (for a hook): not needed here, and AppState pulls in react-native
jest.mock('../../state/AppState', () => ({ useApp: () => ({ settings: {} }) }));
import { parseM3U } from '../m3u';
import { ChannelStore, packChannels, unpackChannels } from '../channelStore';
import { pickLive } from '../picks';
import { BIG, bigChannels, bigEpg, bigM3U } from '../../testing/bigPlaylist';

const text = bigM3U();
const channels = parseM3U(text);
const store = new ChannelStore(channels);

describe('loading a 60,000-channel playlist', () => {
  it('parses every channel with its data intact', () => {
    expect(channels).toHaveLength(BIG);
    expect(channels[0]).toMatchObject({ id: 'http://stream.invalid/live/1.m3u8', tvgId: 'ch.1', name: 'Channel 1', group: 'Group 1', logo: 'http://logos.invalid/1.png' });
    expect(channels[BIG - 1]).toMatchObject({ tvgId: `ch.${BIG}`, name: `Channel ${BIG} HD`, url: `http://stream.invalid/live/${BIG}.m3u8` });
    expect(new Set(channels.map((c) => c.id)).size).toBe(BIG);
  });
  it('parses in reasonable time', () => {
    const t = Date.now();
    parseM3U(text);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it('handles CRLF line endings and a missing final newline', () => {
    const crlf = parseM3U(text.slice(0, 20000).replace(/\n/g, '\r\n'));
    expect(crlf.length).toBeGreaterThan(50);
    expect(crlf[0].url).toBe('http://stream.invalid/live/1.m3u8');
    expect(parseM3U('#EXTM3U\n#EXTINF:-1,One\nhttp://x/1').map((c) => c.name)).toEqual(['One']);
  });
});

describe('ChannelStore', () => {
  it('counts and finds channels by id in O(1)', () => {
    expect(store.count).toBe(BIG);
    expect(store.indexOf(channels[41234].id)).toBe(41234);
    expect(store.get(channels[59999].id)).toBe(channels[59999]);
    expect(store.indexOf('nope')).toBe(-1);
  });
  it('keeps one copy of the channels: the store and the app share the same array', () => {
    expect(store.all).toBe(channels);
    expect(store.view().at(5)).toBe(channels[5]);
  });
  it('lists groups in order of first appearance and groups every channel exactly once', () => {
    const groups = store.groups();
    expect(groups).toHaveLength(120);
    let total = 0;
    const seen = new Set<string>();
    for (const g of groups) {
      const v = store.view({ group: g });
      total += v.length;
      for (let i = 0; i < v.length; i++) { const c = v.at(i)!; expect(c.group).toBe(g); seen.add(c.id); }
    }
    expect(total).toBe(BIG);
    expect(seen.size).toBe(BIG);
  });
  it('orders by channel number, with playlist order breaking ties', () => {
    const v = store.view({ sort: 'number' });
    expect(v.length).toBe(BIG);
    for (let i = 1; i < v.length; i++) {
      const a = v.at(i - 1)!, b = v.at(i)!;
      expect(a.num <= b.num).toBe(true);
    }
    expect(store.view({ group: 'Group 3', sort: 'number' }).at(0)!.group).toBe('Group 3');
  });
  it('keeps playlist order by default', () => {
    const v = store.view();
    for (let i = 0; i < 2000; i++) expect(v.at(i)).toBe(channels[i]);
  });
  it('scrolling through the whole list page by page misses and repeats nothing', () => {
    const v = store.view({ sort: 'number' });
    const ids: string[] = [];
    const PAGE = 40;
    for (let start = 0; start < v.length; start += PAGE) ids.push(...v.slice(start, start + PAGE).map((c) => c.id));
    expect(ids).toHaveLength(BIG);
    expect(new Set(ids).size).toBe(BIG);
    expect(v.slice(BIG - 3, BIG + 50)).toHaveLength(3);
    expect(v.slice(-5, 2)).toHaveLength(2);
  });
  it('wraps around for channel up/down', () => {
    const v = store.view();
    expect(v.wrap(-1)).toBe(channels[BIG - 1]);
    expect(v.wrap(BIG)).toBe(channels[0]);
  });
  it('searches the whole playlist, not just what has been shown', () => {
    expect(store.search('channel 59999')[0].id).toBe(channels[59998].id);
    expect(store.search('CHANNEL 31337')[0].name).toBe('Channel 31337');
    expect(store.search('nothing like this')).toEqual([]);
    expect(store.search('')).toEqual([]);
    expect(store.search('channel', 12)).toHaveLength(12);
    expect(store.search('HD', 100)).toHaveLength(60); // every 1000th channel
  });
  it('searching stays fast across all channels', () => {
    store.search('zzz'); // builds the lower-case index
    const t = Date.now();
    for (let i = 0; i < 20; i++) store.search('no such channel');
    expect(Date.now() - t).toBeLessThan(2000);
  });
  it('filters favourites out of the whole playlist', () => {
    const favs = new Set([channels[0].id, channels[30000].id, channels[59999].id, 'not-in-playlist']);
    const v = store.view({ ids: favs });
    expect(v.length).toBe(3);
    expect([0, 1, 2].map((i) => v.at(i)!.id)).toEqual([channels[0].id, channels[30000].id, channels[59999].id]);
    expect(v.indexOf(channels[30000].id)).toBe(1);
  });
  it('applies a custom filter across the whole playlist', () => {
    expect(store.view({ keep: (c) => c.name.endsWith('7') }).length).toBe(BIG / 10);
  });
  it('caches views by key', () => {
    const a = store.view({ group: 'Group 1', cacheKey: 'x' });
    expect(store.view({ group: 'Group 1', cacheKey: 'x' })).toBe(a);
  });
  it('indexOf on a view', () => {
    const sorted = store.view({ sort: 'number' });
    const c = channels[12345];
    expect(sorted.at(sorted.indexOf(c.id))).toBe(c);
    expect(store.view({ group: 'Group 1' }).indexOf(channels[0].id)).toBe(0);
    expect(store.view({ group: 'Group 1' }).indexOf(channels[1].id)).toBe(-1);
  });
});

describe('EPG association at scale', () => {
  it('finds the right guide entry for channels across the playlist', () => {
    const now = Date.now();
    const epg = bigEpg(BIG, now, 2); // only odd channels have a guide
    const programmesFor = (c: { tvgId?: string }) => (c.tvgId && epg.byChannel[c.tvgId]) || [];
    expect(programmesFor(channels[0])[0].title).toBe('Now on 1');
    expect(programmesFor(channels[59998])[0].title).toBe('Now on 59999');
    expect(programmesFor(channels[1])).toEqual([]);
    expect(store.view({ keep: (c) => programmesFor(c).length > 0 }).length).toBe(BIG / 2);
  });
  it('picks live programmes from 60,000 channels without keeping them all', () => {
    const now = Date.now();
    const epg = bigEpg(BIG, now);
    const t = Date.now();
    const picks = pickLive({ channels, programmesFor: (c) => epg.byChannel[c.tvgId!] ?? [], favourites: [channels[777].id], lastChannelId: undefined, now, limit: 4 });
    expect(Date.now() - t).toBeLessThan(5000);
    expect(picks).toHaveLength(4);
    expect(picks[0].c.id).toBe(channels[777].id); // favourites still rank first
  });
});

describe('the cache format', () => {
  it('round-trips 60,000 channels unchanged', () => {
    const withExtras = channels.map((c, i) => (i % 3 ? c : { ...c, tvgId: undefined, logo: undefined }));
    const back = unpackChannels(JSON.parse(JSON.stringify(packChannels(withExtras))));
    expect(back).toEqual(withExtras);
  });
  it('is much smaller than the plain list', () => {
    expect(JSON.stringify(packChannels(channels)).length).toBeLessThan(JSON.stringify(channels).length * 0.8);
  });
  it('still reads the original cache format', () => {
    const small = bigChannels(5);
    expect(unpackChannels(JSON.parse(JSON.stringify(small)))).toEqual(small);
    expect(unpackChannels(null)).toEqual([]);
  });
});

describe('small and empty playlists', () => {
  it('works with no channels', () => {
    const s = new ChannelStore([]);
    expect(s.count).toBe(0);
    expect(s.groups()).toEqual([]);
    expect(s.view().length).toBe(0);
    expect(s.view().at(0)).toBeUndefined();
    expect(s.view().wrap(3)).toBeUndefined();
    expect(s.search('x')).toEqual([]);
    expect(parseM3U('')).toEqual([]);
  });
  it('behaves the same as before for a handful of channels', () => {
    const small = parseM3U('#EXTM3U\n#EXTINF:-1 tvg-chno="5" group-title="News",B\nhttp://b\n#EXTINF:-1 tvg-chno="2" group-title="Film",A\nhttp://a\n#EXTINF:-1,C\nhttp://c');
    const s = new ChannelStore(small);
    expect(s.groups()).toEqual(['News', 'Film', 'Other']);
    expect(s.view().slice(0, 9).map((c) => c.name)).toEqual(['B', 'A', 'C']);
    expect(s.view({ sort: 'number' }).slice(0, 9).map((c) => c.name)).toEqual(['A', 'C', 'B']); // A is #2, C is #3 by playlist position, B is #5
  });
  it('tolerates duplicate ids', () => {
    const s = new ChannelStore([{ id: 'x', name: 'a', num: 1, group: 'g', url: 'x' }, { id: 'x', name: 'b', num: 2, group: 'g', url: 'x' }]);
    expect(s.indexOf('x')).toBe(0);
    expect(s.view().length).toBe(2);
  });
});
