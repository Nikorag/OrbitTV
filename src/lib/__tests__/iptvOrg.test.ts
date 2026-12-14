import AsyncStorage from '@react-native-async-storage/async-storage';
import { CATALOGUE_TTL_MS, loadCatalogue, parsePlaylistsIndex, presetError, presetUrl, sortPresets } from '../iptvOrg';
import { bigPlaylistsMd, PLAYLISTS_MD } from '../../testing/playlistsIndex';

describe('IPTV-org preset discovery', () => {
  const presets = parsePlaylistsIndex(PLAYLISTS_MD);
  const find = (id: string) => presets.find((p) => p.id === id);

  it('reads categories and languages from the tables, with channel counts', () => {
    expect(find('category:sports')).toMatchObject({ kind: 'category', name: 'Sports', count: 513, url: 'https://iptv-org.github.io/iptv/categories/sports.m3u' });
    expect(find('category:kids')).toMatchObject({ name: 'Kids', count: 453 });
    expect(find('language:eng')).toMatchObject({ kind: 'language', name: 'English', url: 'https://iptv-org.github.io/iptv/languages/eng.m3u' });
  });
  it('reads countries with flags and the right file code (UK is uk.m3u)', () => {
    expect(find('country:uk')).toMatchObject({ kind: 'country', name: 'United Kingdom', flag: '🇬🇧', url: 'https://iptv-org.github.io/iptv/countries/uk.m3u' });
  });
  it('reads regions, which have no flag', () => {
    expect(find('region:eur')).toMatchObject({ kind: 'region', name: 'Europe', url: 'https://iptv-org.github.io/iptv/regions/eur.m3u' });
    expect(find('region:eur')!.flag).toBeUndefined();
  });
  it('attaches subdivisions to the country above them', () => {
    expect(find('subdivision:gb-wls')).toMatchObject({ name: 'Wales', parent: 'uk' });
    expect(find('subdivision:us-ak')).toMatchObject({ name: 'Alaska', parent: 'us' });
  });
  it('offers the small, specific playlists only: no all-channels list, no "undefined" buckets', () => {
    expect(presets.every((p) => !/index/.test(p.url))).toBe(true);
    expect(presets.some((p) => p.key === 'undefined')).toBe(false);
    expect(presets.every((p) => /^https:\/\/iptv-org\.github\.io\/iptv\/(categories|languages|countries|regions|subdivisions)\/[\w-]+\.m3u$/.test(p.url))).toBe(true);
  });
  it('does not list a playlist twice and tolerates junk lines', () => {
    const again = parsePlaylistsIndex(`${PLAYLISTS_MD}\nrandom text\n- <code>broken\n${PLAYLISTS_MD}`);
    expect(again).toHaveLength(presets.length);
    expect(parsePlaylistsIndex('')).toEqual([]);
  });
  it('sorts by name', () => {
    expect(sortPresets(presets.filter((p) => p.kind === 'category')).map((p) => p.name)).toEqual(['Animation', 'Kids', 'News', 'Sports']);
  });
  it('can rebuild a preset address from its kind and key', () => {
    expect(presetUrl('country', 'uk')).toBe('https://iptv-org.github.io/iptv/countries/uk.m3u');
    expect(presetUrl('subdivision', 'gb-wls')).toBe('https://iptv-org.github.io/iptv/subdivisions/gb-wls.m3u');
  });
});

describe('the cached catalogue', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });
  const serve = (md = bigPlaylistsMd()) => jest.fn(async () => md);

  it('downloads once, then serves the cache until it is a week old', async () => {
    const fetcher = serve();
    const a = await loadCatalogue({ fetcher, now: 1000 });
    expect(a.catalogue!.presets.length).toBeGreaterThan(40);
    await loadCatalogue({ fetcher, now: 1000 + CATALOGUE_TTL_MS - 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await loadCatalogue({ fetcher, now: 1000 + CATALOGUE_TTL_MS + 1 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('refreshes on demand', async () => {
    const fetcher = serve();
    await loadCatalogue({ fetcher, now: 1 });
    await loadCatalogue({ fetcher, now: 2, force: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('picks up upstream changes: new playlists appear, removed ones go', async () => {
    await loadCatalogue({ fetcher: serve(), now: 1 });
    const changed = bigPlaylistsMd(40).replace('categories/extra0.m3u', 'categories/brandnew.m3u');
    const res = await loadCatalogue({ fetcher: serve(changed), now: 2, force: true });
    const ids = res.catalogue!.presets.map((p) => p.id);
    expect(ids).toContain('category:brandnew');
    expect(ids).not.toContain('category:extra0');
  });
  it('serves the old list, flagged stale, when the network fails', async () => {
    await loadCatalogue({ fetcher: serve(), now: 1 });
    const res = await loadCatalogue({ fetcher: async () => { throw new Error('offline'); }, now: 1 + CATALOGUE_TTL_MS * 2 });
    expect(res.stale).toBe(true);
    expect(res.error).toBe('offline');
    expect(res.catalogue!.presets.length).toBeGreaterThan(40);
  });
  it('reports an error, not an empty list, when there is no cache and no network', async () => {
    const res = await loadCatalogue({ fetcher: async () => { throw new Error('HTTP 503'); } });
    expect(res).toEqual({ catalogue: null, stale: false, error: 'HTTP 503' });
  });
  it('does not replace a good cache with a page it can no longer read', async () => {
    await loadCatalogue({ fetcher: serve(), now: 1 });
    const res = await loadCatalogue({ fetcher: serve('<html>New layout</html>'), now: 2, force: true });
    expect(res.stale).toBe(true);
    expect(res.catalogue!.presets.length).toBeGreaterThan(40);
    expect((await loadCatalogue({ fetcher: serve('x'), now: 3 })).catalogue!.fetchedAt).toBe(1); // still the good one
  });
  it('explains a playlist that upstream no longer publishes', () => {
    expect(presetError('HTTP 404')).toMatch(/No longer published/);
    expect(presetError('HTTP 500')).toBe('HTTP 500');
  });
});
