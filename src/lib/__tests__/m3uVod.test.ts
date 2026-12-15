import { M3uVodClient, m3uSignIn, parseVod } from '../m3uVod';
import { createClient, signInTo } from '../mediaServer';

// An in-memory stand-in for the cache folder, so the tests can see what was kept.
const mockFiles = new Map<string, string>();
jest.mock('../vodCacheFile', () => ({
  readVodCache: async (n: string) => mockFiles.get(n) ?? null,
  writeVodCache: async (n: string, t: string) => { mockFiles.set(n, t); },
  deleteVodCache: async (n: string) => { mockFiles.delete(n); },
}));
beforeEach(() => mockFiles.clear());

const PLAYLIST = `#EXTM3U
#EXTINF:-1 group-title="Movies",###### MOVIES HD ######
http://p.example/movie/u/p/1.mkv
#EXTINF:-1 group-title="Movies",24/7 Friends
http://p.example/movie/u/p/2.mkv
#EXTINF:-1 group-title="Movies",UK: Dune (2021) [4K]
http://p.example/movie/u/p/3.mkv
#EXTINF:-1 tvg-id="bbc1" group-title="UK",BBC One
http://p.example/live/u/p/1.ts
#EXTINF:-1 tvg-logo="http://i/heat.jpg" group-title="Movies",Heat (1995)
http://p.example/movie/u/p/100.mkv
#EXTINF:-1 group-title="Misc",Xtream Film
http://p.example/movie/u/p/101.mp4
#EXTINF:-1 group-title="Series",Show A S01E02 Second
http://p.example/series/u/p/12.mkv
#EXTINF:-1 group-title="Series",Show A S01E01 First
http://p.example/series/u/p/11.mkv
#EXTINF:-1 group-title="Series",Show A S02E01
http://p.example/series/u/p/21.mkv
#EXTINF:-1 group-title="Sport",Match S01E01
http://p.example/live/u/p/9.ts
`;

describe('parseVod', () => {
  const lib = parseVod(PLAYLIST);
  it('keeps films and series and drops live channels', () => {
    expect(lib.movies.map((m) => m.name)).toEqual(['Dune', 'Heat', 'Xtream Film']);
    expect(lib.movies[0].year).toBe(2021);
    expect(lib.movies[1].year).toBe(1995);
    expect(lib.shows.map((s) => s.name)).toEqual(['Show A', 'Match']);
  });
  it('orders episodes by season and episode', () => {
    expect(lib.shows[0].episodes.map((e) => `${e.season}x${e.episode} ${e.name}`)).toEqual(['1x1 First', '1x2 Second', '2x1 Episode 1']);
  });
});

describe('M3uVodClient', () => {
  const realFetch = global.fetch;
  beforeEach(() => { global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => PLAYLIST })) as unknown as typeof fetch; });
  afterEach(() => { global.fetch = realFetch; });

  it('signs in by loading the playlist and lists a library', async () => {
    const s = await signInTo('m3u', 'http://p.example/vod.m3u', '', '', 'dev');
    expect(s.kind).toBe('m3u');
    const c = createClient(s);
    expect(c).toBeInstanceOf(M3uVodClient);
    expect((await c.views()).map((v) => v.CollectionType)).toEqual(['movies', 'tvshows']);
    const films = await c.libraryPage({ types: 'Movie' });
    expect(films.total).toBe(3);
    const heat = films.items.find((i) => i.Name === 'Heat')!;
    expect(c.poster(heat)).toBe('http://i/heat.jpg');
    expect(c.directUrl(heat.Id)).toBe('http://p.example/movie/u/p/100.mkv');
    expect(c.hlsUrl(heat.Id, 's', 1)).toBe(c.directUrl(heat.Id));
    const shows = await c.library({ types: 'Series' });
    const eps = await c.episodes(shows.find((x) => x.Name === 'Show A')!.Id);
    expect(eps.map((e) => e.Name)).toEqual(['First', 'Second', 'Episode 1']);
    expect((await c.search('heat')).map((i) => i.Name)).toEqual(['Heat']);
    expect((await c.item(eps[0].Id)).SeriesName).toBe('Show A');
  });
  it('refuses a playlist with no films or series', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => '#EXTM3U\n#EXTINF:-1 group-title="UK",BBC\nhttp://x/1.ts\n' })) as unknown as typeof fetch;
    await expect(m3uSignIn('http://q.example/live.m3u', 'dev')).rejects.toThrow('No movies or series');
  });
});

describe('XtreamVodClient', () => {
  const realFetch = global.fetch;
  const reply = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
  beforeEach(() => {
    global.fetch = jest.fn(async (url: string) => {
      const a = /action=(\w+)/.exec(url)?.[1];
      switch (a) {
        case undefined: return reply({ user_info: { auth: 1, status: 'Active' } });
        case 'get_vod_categories': return reply([{ category_id: '1', category_name: 'Action' }, { category_id: '3', category_name: 'Drama' }, { category_id: '4', category_name: '##### MOVIES HD #####' }]);
        case 'get_series_categories': return reply([{ category_id: '2', category_name: 'Drama' }]);
        case 'get_vod_streams': return reply([
          { stream_id: 1, name: '###### 24/7 MOVIES ######', category_id: '1' },
          { stream_id: 2, name: '24/7 Friends', category_id: '1' },
          { stream_id: 7, name: 'UK: Heat (1995)', stream_icon: 'http://i/heat.jpg', category_id: '1', container_extension: 'mkv', tmdb: '949', imdb: 'tt0113277' },
          { stream_id: 8, name: 'Heat 4K', category_id: '1', container_extension: 'mp4', tmdb_id: 949 },
          { stream_id: 9, name: 'Dune', year: '2021', category_id: '1' },
          { stream_id: 10, name: 'Dune (2021)', category_id: '3' },
          { stream_id: 11, name: 'Dune (1984)', category_id: '1', tmdb: '0' },
          { stream_id: 12, name: 'Loop', category_id: '4' },
        ]);
        case 'get_series': return reply([{ series_id: 3, name: 'Show A (2010)', cover: 'http://i/a.jpg', plot: 'Plot', category_id: '2', tmdb: '555', tvdb: '321' }]);
        case 'get_vod_info': return reply({ info: { plot: 'Cops and robbers', genre: 'Crime, Thriller' } });
        case 'get_series_info': return reply({ episodes: { '2': [{ id: '22', episode_num: 1, title: 'Two', container_extension: 'mp4' }], '1': [{ id: '11', episode_num: 1, season: 1, title: 'One', container_extension: 'mkv' }] } });
        default: return reply([]);
      }
    }) as unknown as typeof fetch;
  });
  afterEach(() => { global.fetch = realFetch; });

  it('lists films and series and builds stream addresses', async () => {
    const s = await signInTo('xtream', 'provider.example:8080/c', 'u', 'p w', 'dev');
    expect(s).toMatchObject({ kind: 'xtream', baseUrl: 'http://provider.example:8080' });
    const c = createClient(s);
    const films = await c.library({ types: 'Movie' });
    // dividers, loops and the divider category are gone; the two Heat listings sharing a TMDB id are one, and the two 2021 Dune listings are one
    expect(films.map((f) => [f.Name, f.ProductionYear])).toEqual([['Dune', 2021], ['Dune', 1984], ['Heat', 1995]]);
    expect(films.find((f) => f.Name === 'Heat')!.ProviderIds).toEqual({ Tmdb: '949', Imdb: 'tt0113277' });
    expect(c.directUrl('m7')).toBe('http://provider.example:8080/movie/u/p%20w/7.mkv');
    expect((await c.item('m7')).Overview).toBe('Cops and robbers');
    const [show] = await c.library({ types: 'Series' });
    expect(show.Genres).toEqual(['Drama']);
    expect(show.Name).toBe('Show A');
    expect(show.ProviderIds).toEqual({ Tmdb: '555', Tvdb: '321' });
    const eps = await c.episodes(show.Id);
    expect(eps.map((e) => `${e.ParentIndexNumber}x${e.IndexNumber} ${e.Name}`)).toEqual(['1x1 One', '2x1 Two']);
    expect(c.directUrl(eps[1].Id)).toBe('http://provider.example:8080/series/u/p%20w/22.mp4');
  });
  it('rejects a login the provider refuses', async () => {
    global.fetch = jest.fn(async () => reply({ user_info: { auth: 0 } })) as unknown as typeof fetch;
    await expect(signInTo('xtream', 'http://x.example', 'u', 'bad', 'dev')).rejects.toThrow('not accepted');
  });
});

describe('catalogue cache', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; });
  it('does not download the playlist again once it is cached', async () => {
    const f = jest.fn(async () => ({ ok: true, status: 200, text: async () => PLAYLIST }));
    global.fetch = f as unknown as typeof fetch;
    const s = await signInTo('m3u', 'http://p.example/cached.m3u', '', '', 'dev');
    expect(f).toHaveBeenCalledTimes(1);
    const c = createClient(s); // a fresh client, as after restarting the app
    expect((await c.libraryPage({ types: 'Movie' })).total).toBe(3);
    const eps = await c.episodes((await c.library({ types: 'Series' })).find((x) => x.Name === 'Show A')!.Id);
    expect(eps).toHaveLength(3);
    expect(c.directUrl(eps[0].Id)).toBe('http://p.example/series/u/p/11.mkv');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('signing in again replaces the cached catalogue', async () => {
    const f = jest.fn(async () => ({ ok: true, status: 200, text: async () => PLAYLIST }));
    global.fetch = f as unknown as typeof fetch;
    await signInTo('m3u', 'http://p.example/again.m3u', '', '', 'dev');
    await signInTo('m3u', 'http://p.example/again.m3u', '', '', 'dev');
    expect(f).toHaveBeenCalledTimes(2);
  });
});
