import { JellyfinClient, signIn } from '../jellyfin';
import { PlexClient, plexItem, plexSignIn } from '../plex';
import { createClient } from '../mediaServer';

const BASE = 'http://srv:1234';
type Call = { url: string; headers: Record<string, string>; method?: string };
let calls: Call[];
let reply: (url: string) => unknown;

beforeEach(() => {
  calls = [];
  reply = () => ({});
  (global as any).fetch = jest.fn(async (url: string, init: any) => {
    calls.push({ url, headers: init?.headers ?? {}, method: init?.method });
    const body = reply(url);
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  });
});

describe('Emby', () => {
  const s = { baseUrl: BASE, token: 'tok', userId: 'u1', userName: 'me', deviceId: 'dev', kind: 'emby' as const };

  it('signs in under /emby with the X-Emby headers', async () => {
    reply = () => ({ AccessToken: 'abc', User: { Id: 'u9', Name: 'Jamie' } });
    const sess = await signIn(BASE, 'jamie', 'pw', 'dev', 'emby');
    expect(sess).toMatchObject({ kind: 'emby', token: 'abc', userId: 'u9' });
    expect(calls[0].url).toBe(`${BASE}/emby/Users/AuthenticateByName`);
    expect(calls[0].headers['X-Emby-Authorization']).toContain('MediaBrowser Client="Orbit TV"');
  });

  it('prefixes API calls and image/stream URLs with /emby, and sends the token', async () => {
    reply = () => ({ Items: [] });
    const c = new JellyfinClient(s);
    await c.views();
    expect(calls[0].url).toBe(`${BASE}/emby/Users/u1/Views`);
    expect(calls[0].headers['X-Emby-Token']).toBe('tok');
    expect(c.poster({ Id: 'i1', Name: 'x', Type: 'Movie', ImageTags: { Primary: 't' } })).toContain(`${BASE}/emby/Items/i1/Images/Primary`);
    expect(c.hlsUrl('i1', 'ps', 8_000_000)).toContain(`${BASE}/emby/Videos/i1/master.m3u8`);
  });

  it('Jellyfin is unchanged: no prefix', async () => {
    reply = () => ({ Items: [] });
    await new JellyfinClient({ ...s, kind: 'jellyfin' }).views();
    expect(calls[0].url).toBe(`${BASE}/Users/u1/Views`);
    expect(calls[0].headers.Authorization).toContain('MediaBrowser');
  });
});

describe('Plex', () => {
  const s = { baseUrl: BASE, token: 'ptok', userId: 'plex', userName: 'me', deviceId: 'dev', kind: 'plex' as const };
  const movie = { ratingKey: '10', title: 'Alien', type: 'movie', year: 1979, duration: 7_000_000, summary: 'In space', contentRating: '18', art: '/library/metadata/10/art/1', thumb: '/library/metadata/10/thumb/1', viewOffset: 60_000, viewCount: 0, Genre: [{ tag: 'Sci-Fi' }], Media: [{ Part: [{ key: '/library/parts/77/file.mkv', Stream: [{ id: 1, streamType: 1 }, { id: 2, streamType: 2, languageCode: 'eng', codec: 'ac3', channels: 6, default: true }, { id: 3, streamType: 3, languageCode: 'eng', codec: 'srt' }] }] }] };

  it('maps a Plex movie to the app item', () => {
    expect(plexItem(movie)).toMatchObject({ Id: '10', Name: 'Alien', Type: 'Movie', ProductionYear: 1979, RunTimeTicks: 7_000_000 * 10_000, OfficialRating: '18', Genres: ['Sci-Fi'], UserData: { PlaybackPositionTicks: 60_000 * 10_000, Played: false } });
  });

  it('maps an episode with its show and season numbers', () => {
    const e = plexItem({ ratingKey: '5', title: 'Pilot', type: 'episode', grandparentRatingKey: '2', grandparentTitle: 'Show', parentIndex: 1, index: 3, viewCount: 1, thumb: '/t', grandparentThumb: '/gp' });
    expect(e).toMatchObject({ Type: 'Episode', SeriesId: '2', SeriesName: 'Show', ParentIndexNumber: 1, IndexNumber: 3, UserData: { Played: true } });
  });

  it('createClient picks the client for the session kind', () => {
    expect(createClient(s)).toBeInstanceOf(PlexClient);
    expect(createClient({ ...s, kind: 'emby' })).toBeInstanceOf(JellyfinClient);
    expect(createClient({ ...s, kind: undefined })).toBeInstanceOf(JellyfinClient);
  });

  it('sends the token and client headers, and reads the library list', async () => {
    reply = () => ({ MediaContainer: { Directory: [{ key: '1', title: 'Films', type: 'movie' }, { key: '2', title: 'TV', type: 'show' }] } });
    const v = await new PlexClient(s).views();
    expect(v).toEqual([{ Id: '1', Name: 'Films', CollectionType: 'movies' }, { Id: '2', Name: 'TV', CollectionType: 'tvshows' }]);
    expect(calls[0].headers['X-Plex-Token']).toBe('ptok');
    expect(calls[0].headers.Accept).toBe('application/json');
  });

  it('plexSignIn rejects a bad token', async () => {
    (global as any).fetch = jest.fn(async () => ({ ok: false, status: 401, text: async () => '' }));
    await expect(plexSignIn(BASE, '', 'bad', 'dev')).rejects.toThrow('token was not accepted');
  });

  it('pages a library, asking only for the window it needs', async () => {
    reply = (url) => url.includes('/library/sections/1/all')
      ? { MediaContainer: { totalSize: 500, size: 2, Metadata: [movie, { ...movie, ratingKey: '11' }] } }
      : { MediaContainer: { Directory: [{ key: '1', title: 'Films', type: 'movie' }] } };
    const r = await new PlexClient(s).libraryPage({ types: 'Movie', startIndex: 200, limit: 2 });
    expect(r.total).toBe(500);
    expect(r.items.map((i) => i.Id)).toEqual(['10', '11']);
    expect(calls.some((c) => c.url.includes('X-Plex-Container-Start=200&X-Plex-Container-Size=2'))).toBe(true);
  });

  it('splits On Deck into Continue watching and Next up', async () => {
    reply = () => ({ MediaContainer: { Metadata: [movie, { ratingKey: '5', title: 'Pilot', type: 'episode', grandparentRatingKey: '2' }] } });
    const c = new PlexClient(s);
    expect((await c.resume()).map((i) => i.Id)).toEqual(['10']);
    expect((await c.nextUp()).map((i) => i.Id)).toEqual(['5']);
  });

  it('reads audio and subtitle tracks and hands their ids to the transcoder', async () => {
    reply = () => ({ MediaContainer: { Metadata: [movie] } });
    const c = new PlexClient(s);
    const st = await c.mediaStreams('10');
    expect(st.map((x) => x.Type)).toEqual(['Video', 'Audio', 'Subtitle']);
    expect(st[1]).toMatchObject({ Index: 2, Language: 'eng', IsDefault: true });
    const url = c.hlsUrl('10', 'sess', 8_000_000, false, { audio: 2, subtitle: 3 });
    expect(url).toContain('/video/:/transcode/universal/start.m3u8');
    expect(url).toContain('audioStreamID=2');
    expect(url).toContain('subtitleStreamID=3');
    expect(url).toContain('maxVideoBitrate=8000');
    expect(c.hlsUrl('10', 's', 1_000_000, false, { subtitle: null })).toContain('subtitleStreamID=0');
    expect(c.directUrl('10')).toBe(`${BASE}/library/parts/77/file.mkv?download=0&X-Plex-Token=ptok`);
  });

  it('builds artwork URLs through the photo transcoder', () => {
    const c = new PlexClient(s);
    expect(c.poster(plexItem(movie))).toContain(`${BASE}/photo/:/transcode?width=400&height=600`);
    expect(c.poster(plexItem(movie))).toContain('X-Plex-Token=ptok');
  });

  it('marks watched via scrobble and reports playback through the timeline', async () => {
    const c = new PlexClient(s);
    await c.setPlayed('10', true);
    await c.setPlayed('10', false);
    await c.reportProgress('10', 'sess', 30 * 10_000_000, true);
    expect(calls[0].url).toContain('/:/scrobble?key=10');
    expect(calls[1].url).toContain('/:/unscrobble?key=10');
    expect(calls[2].url).toContain('state=paused');
    expect(calls[2].url).toContain('time=30000');
  });

  it('has no live TV or recording', async () => {
    const c = new PlexClient(s);
    expect(await c.recordings()).toEqual([]);
    expect(await c.timers()).toEqual([]);
    await expect(c.recordProgram()).rejects.toThrow('not available with Plex');
  });
});
