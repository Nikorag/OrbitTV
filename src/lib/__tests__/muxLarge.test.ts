// picks -> artwork -> AppState (for a hook): not needed here, and AppState pulls in react-native
jest.mock('../../state/AppState', () => ({ useApp: () => ({ settings: {} }) }));
import { parseM3U, tagSource } from '../m3u';
import { ChannelStore, packChannels, unpackChannels } from '../channelStore';
import { muxChannels, streamsOf } from '../mux';
import { guideLookup } from '../epgMerge';
import { m3u } from '../../testing/iptvFixtures';
import { bigEpg } from '../../testing/bigPlaylist';

/**
 * Three realistic large sources: a 60,000-channel provider, a 20,000-channel one that overlaps it on a third of its
 * channels (same tvg-id, different URLs), and a 15,000-channel one with no tvg-ids that overlaps by name.
 */
const N1 = 60_000, N2 = 20_000, N3 = 15_000;
const base = (i: number) => `Channel Name ${i}`;
const p1 = m3u(Array.from({ length: N1 }, (_, i) => ({ name: `${base(i)} HD`, url: `http://one.invalid/${i}.m3u8`, tvg: `ch${i}.xx@SD`, group: `Group ${i % 120}`, chno: i + 1, logo: `http://l.invalid/${i}.png` })));
const p2 = m3u(Array.from({ length: N2 }, (_, i) => { const k = i % 3 === 0 ? i : N1 + i; return { name: base(k), url: `http://two.invalid/${i}.m3u8`, tvg: `ch${k}.xx@HD`, group: `group ${i % 120}`, chno: i + 1 }; }));
const p3 = m3u(Array.from({ length: N3 }, (_, i) => { const k = i % 5 === 0 ? i : N1 + N2 + i; return { name: `${base(k)} 1080p`, url: `http://three.invalid/${i}.ts`, group: `GROUP ${i % 120}` }; }));
const sources = [{ id: '1', channels: tagSource(parseM3U(p1), '1') }, { id: '2', channels: tagSource(parseM3U(p2), '2') }, { id: '3', channels: tagSource(parseM3U(p3), '3') }];

describe('muxing large sources', () => {
  const t0 = Date.now();
  const out = muxChannels(sources);
  const took = Date.now() - t0;
  const total = N1 + N2 + N3;

  it('combines 95,000 entries into the right number of logical channels, quickly', () => {
    const overlap2 = Math.ceil(N2 / 3), overlap3 = Math.ceil(N3 / 5);
    expect(out).toHaveLength(total - overlap2 - overlap3);
    expect(took).toBeLessThan(5000);
  });
  it('gives overlapping channels all their streams, in source priority order', () => {
    const c = out.find((x) => x.tvgId === 'ch0.xx@SD')!;
    expect(streamsOf(c).map((s) => s.sourceId)).toEqual(['1', '2', '3']);
    const c3 = out.find((x) => x.tvgId === 'ch3.xx@SD')!;
    expect(streamsOf(c3).map((s) => s.sourceId)).toEqual(['1', '2']);
  });
  it('keeps one logical channel per tvg-id: no duplicates, no accidental merges', () => {
    const seen = new Set<string>();
    for (const c of out) if (c.tvgId) { const k = c.tvgId.split('@')[0]; expect(seen.has(k)).toBe(false); seen.add(k); }
    expect(out.every((c) => !c.streams || new Set(c.streams.map((s) => s.url)).size === c.streams.length)).toBe(true);
  });
  it('reuses the parsed channel objects instead of copying them (memory)', () => {
    const own = new Set(sources[0].channels);
    const reused = out.filter((c) => own.has(c)).length;
    const muxedFromOne = Math.ceil(N2 / 3) + Math.ceil(N3 / 5) - Math.ceil(N3 / 15); // these gained extra streams, so they are new objects (every 15th is on all three sources)
    expect(reused).toBeGreaterThanOrEqual(N1 - muxedFromOne - 5);
    expect(out.filter((c) => c.streams).length).toBe(muxedFromOne);
  });
  it('numbers later sources\' new channels after the first source\'s, without clashes', () => {
    const nums = new Set(out.map((c) => c.num));
    expect(nums.size).toBe(out.length);
  });
  it('unifies the 360 case-variant group names into 120', () => {
    const store = new ChannelStore(out);
    expect(store.groups()).toHaveLength(120);
  });
  it('browses the unified catalogue through views like before: pages, not the whole list', () => {
    const store = new ChannelStore(out);
    const v = store.view({ sort: 'number' });
    expect(v.length).toBe(out.length);
    const page = v.slice(1000, 1020);
    expect(page).toHaveLength(20);
    expect(store.get('http://two.invalid/3.m3u8')?.id).toBe('http://one.invalid/3.m3u8'); // an old id still finds its merged channel
    expect(store.search('Channel Name 5000 ', 5).length).toBeGreaterThan(0);
  });
  it('looks up merged guide data for thousands of channels quickly, and once per channel', () => {
    const now = Date.now();
    const g1 = bigEpg(0, now); // shape only
    const byChannel: Record<string, { start: number; stop: number; title: string }[]> = {};
    for (let i = 0; i < N1; i += 2) byChannel[`ch${i}.xx@SD`] = [{ start: now - 1000, stop: now + 1000, title: `A ${i}` }];
    const lookup = guideLookup([{ sourceId: '1', epg: { ...g1, byChannel } }, { sourceId: '2', epg: { ...g1, byChannel: { 'ch3.xx@HD': [{ start: now + 2000, stop: now + 3000, title: 'B 3' }] } } }]);
    const t = Date.now();
    let found = 0;
    for (const c of out) if (lookup(c).length) found++;
    expect(Date.now() - t).toBeLessThan(5000);
    expect(found).toBeGreaterThan(N1 / 2 - 5);
    expect(lookup(out[0])).toBe(lookup(out[0]));
  });
});

describe('caching parsed sources', () => {
  it('the packed per-source cache round-trips country and language and stays compact', () => {
    const channels = parseM3U(m3u([{ name: 'A', url: 'http://x/1', tvg: 'a.uk', country: 'GB', lang: 'eng' }, { name: 'B', url: 'http://x/2' }]));
    const back = unpackChannels(JSON.parse(JSON.stringify(packChannels(channels))));
    expect(back).toEqual(channels);
    expect(back[0]).toMatchObject({ country: 'gb', lang: 'eng' });
    const big = sources[0].channels;
    expect(JSON.stringify(packChannels(big)).length).toBeLessThan(JSON.stringify(big).length * 0.8);
  });
  it('still reads the older (v2) cache files written before sources existed', () => {
    const v2 = { v: 2, groups: ['G'], name: ['One'], url: ['http://x/1'], group: [0], num: [1], id: [0], tvg: ['one'], logo: [0] };
    expect(unpackChannels(v2)).toEqual([{ id: 'http://x/1', tvgId: 'one', name: 'One', num: 1, group: 'G', logo: undefined, url: 'http://x/1' }]);
  });
});
