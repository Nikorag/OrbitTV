import { M3uVodClient, m3uSignIn, parseVod } from '../m3uVod';
import { createClient, signInTo } from '../mediaServer';

const PLAYLIST = `#EXTM3U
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
    expect(lib.movies.map((m) => m.name)).toEqual(['Heat', 'Xtream Film']);
    expect(lib.movies[0].year).toBe(1995);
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
    expect(films.total).toBe(2);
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
