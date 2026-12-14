import { muxChannels, nameKey, orderStreams, streamsOf, tvgKey } from '../mux';
import { SOURCE_A, SOURCE_B, source, names } from '../../testing/iptvFixtures';

const mux = (...s: ReturnType<typeof source>[]) => muxChannels(s);

describe('muxing the example from the brief', () => {
  const out = mux(source('A', SOURCE_A), source('B', SOURCE_B));
  it('builds one unified catalogue', () => {
    expect(names(out)).toEqual(['BBC One', 'BBC Two', 'ITV1', 'BBC News', 'Channel 4']);
  });
  it('keeps both playback streams of the merged channel, preferred source first', () => {
    const bbc1 = out[0];
    expect(streamsOf(bbc1).map((s) => [s.sourceId, s.url])).toEqual([['A', 'http://a.invalid/bbc1'], ['B', 'http://b.invalid/bbc1']]);
    expect(bbc1.url).toBe('http://a.invalid/bbc1'); // the primary stream is what plays by default
    expect(out[1].streams).toBeUndefined(); // a one-stream channel carries no extra objects
  });
  it('is deterministic: same input, same output', () => {
    expect(mux(source('A', SOURCE_A), source('B', SOURCE_B))).toEqual(out);
  });
  it('lets the higher priority source lead', () => {
    const flipped = mux(source('B', SOURCE_B), source('A', SOURCE_A));
    expect(flipped.find((c) => c.tvgId?.startsWith('BBCOne'))!.url).toBe('http://b.invalid/bbc1');
    expect(streamsOf(flipped.find((c) => c.tvgId?.startsWith('BBCOne'))!).map((s) => s.sourceId)).toEqual(['B', 'A']);
  });
  it('unifies group spellings across sources', () => {
    expect(out.filter((c) => c.group.toLowerCase() === 'uk').map((c) => c.group)).toEqual(['UK', 'UK', 'UK', 'UK']);
  });
});

describe('matching by tvg-id', () => {
  it('ignores the IPTV-org @feed suffix and case', () => {
    expect(tvgKey('BBCOne.uk@SD')).toBe('bbcone.uk');
    expect(tvgKey('bbcone.UK@HD')).toBe('bbcone.uk');
    const out = mux(source('A', [{ name: 'Totally Different Name', url: 'http://a/1', tvg: 'BBCOne.uk@SD' }]), source('B', [{ name: 'BBC 1', url: 'http://b/1', tvg: 'bbcone.uk@HD' }]));
    expect(out).toHaveLength(1);
    expect(streamsOf(out[0])).toHaveLength(2);
  });
  it('does not trust placeholder ids', () => {
    const out = mux(source('A', [{ name: 'One', url: 'http://a/1', tvg: 'none' }, { name: 'Two', url: 'http://a/2', tvg: 'none' }, { name: 'Three', url: 'http://a/3', tvg: '0' }]));
    expect(out).toHaveLength(3);
  });
  it('does not trust an id one provider reuses for many different channels', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ name: `Movie ${['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'][i]}`, url: `http://a/${i}`, tvg: 'epg-1' }));
    expect(mux(source('A', many))).toHaveLength(8);
  });
  it('keeps a +1 channel apart from the main channel even with the same tvg-id', () => {
    const out = mux(source('A', [{ name: 'ITV1', url: 'http://a/1', tvg: 'ITV1.uk' }, { name: 'ITV1 +1', url: 'http://a/2', tvg: 'ITV1.uk' }]));
    expect(names(out)).toEqual(['ITV1', 'ITV1 +1']);
  });
  it('keeps regional variants with the same tvg-id apart', () => {
    const out = mux(
      source('A', [{ name: 'BBC One London', url: 'http://a/l', tvg: 'BBCOne.uk' }, { name: 'BBC One Wales', url: 'http://a/w', tvg: 'BBCOne.uk' }]),
      source('B', [{ name: 'BBC One Wales HD', url: 'http://b/w', tvg: 'BBCOne.uk' }]),
    );
    expect(names(out)).toEqual(['BBC One London', 'BBC One Wales']);
    expect(streamsOf(out[1]).map((s) => s.sourceId)).toEqual(['A', 'B']);
  });
  it('merges duplicates inside one source too, as alternative streams', () => {
    const out = mux(source('A', [{ name: 'CNN', url: 'http://a/1', tvg: 'CNN.us@SD' }, { name: 'CNN HD', url: 'http://a/2', tvg: 'CNN.us@HD' }]));
    expect(out).toHaveLength(1);
    expect(streamsOf(out[0]).map((s) => s.url)).toEqual(['http://a/1', 'http://a/2']);
  });
});

describe('fallback matching by name', () => {
  it('normalises case, accents, "&" and quality tags', () => {
    expect(nameKey('  Sky Sports Main Event HD [Geo-blocked] ')).toBe('sky sports main event');
    expect(nameKey('Sky SPORTS Main-Event (1080p)')).toBe('sky sports main event');
    expect(nameKey('Canal+ Séries')).toBe(nameKey('canal+ series'));
    expect(nameKey('Dave & Gold')).toBe(nameKey('Dave and Gold'));
  });
  it('merges entries without tvg-id whose names match', () => {
    const out = mux(source('A', [{ name: 'Sky News', url: 'http://a/1' }]), source('B', [{ name: 'SKY NEWS HD', url: 'http://b/1' }]));
    expect(out).toHaveLength(1);
    expect(streamsOf(out[0])).toHaveLength(2);
  });
  it('lets a name-only entry join a tvg-id channel with the same name', () => {
    const out = mux(source('A', [{ name: 'Quest', url: 'http://a/1', tvg: 'Quest.uk' }]), source('B', [{ name: 'Quest HD', url: 'http://b/1' }]));
    expect(out).toHaveLength(1);
  });
  it('but not when two different tvg-id channels share that name (ambiguous)', () => {
    const out = mux(source('A', [{ name: 'CNN', url: 'http://a/us', tvg: 'CNN.us' }, { name: 'CNN', url: 'http://a/ar', tvg: 'CNN.ar' }]), source('B', [{ name: 'CNN', url: 'http://b/1' }]));
    expect(out).toHaveLength(3);
  });
  it('does not merge similar-but-different names', () => {
    const out = mux(source('A', [
      { name: 'ITV1', url: 'http://a/1' }, { name: 'ITV2', url: 'http://a/2' }, { name: 'ITV', url: 'http://a/3' },
      { name: 'Sky Sports News', url: 'http://a/4' }, { name: 'Sky Sports', url: 'http://a/5' }, { name: 'Sky Sports F1', url: 'http://a/6' },
      { name: 'BBC One', url: 'http://a/7' }, { name: 'BBC One Scotland', url: 'http://a/8' }, { name: 'BBC Two', url: 'http://a/9' },
      { name: 'Channel 4', url: 'http://a/10' }, { name: 'Channel 4+1', url: 'http://a/11' }, { name: 'Film4', url: 'http://a/12' },
    ]));
    expect(out).toHaveLength(12);
  });
  it('keeps country-prefixed names apart from the unprefixed channel', () => {
    const out = mux(source('A', [{ name: 'UK: BBC One', url: 'http://a/1' }, { name: 'US: BBC One', url: 'http://a/2' }, { name: 'BBC One', url: 'http://a/3' }]));
    expect(out).toHaveLength(3);
  });
  it('does not merge the same name in different declared countries or languages', () => {
    const out = mux(
      source('A', [{ name: 'Euronews', url: 'http://a/en', lang: 'eng' }, { name: 'Euronews', url: 'http://a/fr', lang: 'fra' }]),
      source('B', [{ name: 'Euronews', url: 'http://b/en', lang: 'eng' }, { name: 'TV5', url: 'http://b/uk', country: 'GB' }, { name: 'TV5', url: 'http://b/fr', country: 'FR' }]),
    );
    expect(names(out)).toEqual(['Euronews', 'Euronews', 'TV5', 'TV5']);
    expect(streamsOf(out[0]).map((s) => s.url)).toEqual(['http://a/en', 'http://b/en']);
  });
  it('does not merge on a logo alone, but a logo-less channel borrows one', () => {
    const logo = 'http://logos.invalid/shared.png';
    const out = mux(source('A', [{ name: 'Alpha', url: 'http://a/1', logo }, { name: 'Beta', url: 'http://a/2', logo }, { name: 'Gamma', url: 'http://a/3', tvg: 'g.uk' }]), source('B', [{ name: 'Gamma', url: 'http://b/3', tvg: 'g.uk', logo: 'http://logos.invalid/g.png' }]));
    expect(out).toHaveLength(3);
    expect(out[2].logo).toBe('http://logos.invalid/g.png');
  });
  it('does not name-match digits-only or one-letter names', () => {
    expect(mux(source('A', [{ name: '1', url: 'http://a/1' }, { name: '1', url: 'http://a/2' }, { name: 'X', url: 'http://a/3' }, { name: 'X', url: 'http://a/4' }]))).toHaveLength(4);
  });
});

describe('numbers, favourites ids and stream order', () => {
  it('keeps a single source untouched, number for number', () => {
    const s = source('A', [{ name: 'One', url: 'http://a/1', chno: 7 }, { name: 'Two', url: 'http://a/2', chno: 3 }]);
    const out = muxChannels([s]);
    expect(out[0]).toBe(s.channels[0]); // same object, no copy
    expect(out.map((c) => c.num)).toEqual([7, 3]);
  });
  it('keeps the first source\'s numbers and numbers later channels after them, without clashes', () => {
    const out = mux(source('A', [{ name: 'One', url: 'http://a/1', chno: 1 }, { name: 'Two', url: 'http://a/2', chno: 2 }]), source('B', [{ name: 'Two', url: 'http://b/2', chno: 1 }, { name: 'Three', url: 'http://b/3', chno: 2 }, { name: 'Four', url: 'http://b/4', chno: 3 }]));
    expect(out.map((c) => [c.name, c.num])).toEqual([['One', 1], ['Two', 2], ['Three', 3], ['Four', 4]]);
  });
  it('remembers every member\'s old id as an alias, so favourites saved under any of them still resolve', () => {
    const out = mux(source('A', SOURCE_A), source('B', SOURCE_B));
    expect(out[0].id).toBe('http://a.invalid/bbc1');
    expect(out[0].aliases).toEqual(['http://b.invalid/bbc1']);
  });
  it('lists a stream once even when two sources carry the identical url', () => {
    const out = mux(source('A', [{ name: 'X1', url: 'http://same/1', tvg: 'x.uk' }]), source('B', [{ name: 'X1', url: 'http://same/1', tvg: 'x.uk' }]));
    expect(out).toHaveLength(1);
    expect(streamsOf(out[0])).toHaveLength(1);
  });
  it('orders streams: the viewer\'s pick first, recently failed ones last', () => {
    const c = mux(source('A', SOURCE_A), source('B', SOURCE_B))[0];
    expect(orderStreams(c).map((s) => s.sourceId)).toEqual(['A', 'B']);
    expect(orderStreams(c, { prefer: 'http://b.invalid/bbc1' }).map((s) => s.sourceId)).toEqual(['B', 'A']);
    expect(orderStreams(c, { failed: (u) => u === 'http://a.invalid/bbc1' }).map((s) => s.sourceId)).toEqual(['B', 'A']);
    expect(orderStreams(c, { prefer: 'http://a.invalid/bbc1', failed: (u) => u === 'http://a.invalid/bbc1' }).map((s) => s.sourceId)).toEqual(['A', 'B']); // a pick beats a failure
  });
});
