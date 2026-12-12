import { canRequest, checkSeerr, listRequests, normaliseRequests, normaliseResults, requestMedia, searchSeerr, seerrReady, seerrSeasons, statusLabel } from '../seerr';

const cfg = { url: 'seerr.local:5055/', key: 'k' };
function mock(status: number, body: unknown) {
  const calls: { url: string; init: any }[] = [];
  (globalThis as any).fetch = jest.fn(async (url: string, init: any) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
  });
  return calls;
}

describe('normalising', () => {
  it('keeps films and shows, drops people, and flattens', () => {
    const r = normaliseResults([
      { id: 1, mediaType: 'movie', title: 'Dune', releaseDate: '2021-10-22', posterPath: '/p.jpg', mediaInfo: { status: 5 } },
      { id: 2, mediaType: 'tv', name: 'Severance', firstAirDate: '2022-02-17' },
      { id: 3, mediaType: 'person', name: 'Someone' },
      { id: 4, mediaType: 'movie' },
    ]);
    expect(r).toEqual([
      { kind: 'movie', id: 1, title: 'Dune', year: '2021', overview: undefined, poster: 'https://image.tmdb.org/t/p/w342/p.jpg', status: 5 },
      { kind: 'tv', id: 2, title: 'Severance', year: '2022', overview: undefined, poster: undefined, status: 0 },
    ]);
  });
  it('flattens requests and maps their state', () => {
    expect(normaliseRequests([
      { id: 1, status: 1, media: { mediaType: 'movie', tmdbId: 10, status: 2 } },
      { id: 2, status: 2, media: { mediaType: 'tv', tmdbId: 11, status: 3 } },
      { id: 3, status: 3, media: { mediaType: 'tv', tmdbId: 12 } },
      { id: 4, status: 2, media: { mediaType: 'music' as any, tmdbId: 1 } },
    ])).toEqual([
      { id: 1, kind: 'movie', tmdbId: 10, state: 'Pending', mediaStatus: 2 },
      { id: 2, kind: 'tv', tmdbId: 11, state: 'Approved', mediaStatus: 3 },
      { id: 3, kind: 'tv', tmdbId: 12, state: 'Declined', mediaStatus: 0 },
    ]);
  });
  it('labels statuses and knows what can be requested', () => {
    expect([0, 2, 3, 4, 5].map(statusLabel)).toEqual(['', 'Requested', 'Processing', 'Partly available', 'Available']);
    expect([0, 1].every(canRequest)).toBe(true);
    expect([2, 3, 4, 5].some(canRequest)).toBe(false);
    expect(seerrReady({ url: ' ', key: 'k' })).toBe(false);
    expect(seerrReady(cfg)).toBe(true);
  });
});

describe('requests', () => {
  it('searches with the API key and an encoded query', async () => {
    const calls = mock(200, { results: [{ id: 1, mediaType: 'movie', title: 'Dune' }] });
    const r = await searchSeerr(cfg, 'the matrix & co');
    expect(calls[0].url).toBe('http://seerr.local:5055/api/v1/search?query=the%20matrix%20%26%20co&page=1');
    expect(calls[0].init.headers['X-Api-Key']).toBe('k');
    expect(r[0].title).toBe('Dune');
  });
  it('asks for results in the configured language', async () => {
    const calls = mock(200, { results: [], seasons: [], id: 1, mediaType: 'tv', name: 'x' });
    await searchSeerr({ ...cfg, language: 'en-GB' }, 'jumanji');
    await seerrSeasons({ ...cfg, language: 'de' }, 5);
    await searchSeerr({ ...cfg, language: ' ' }, 'jumanji');
    expect(calls[0].url).toBe('http://seerr.local:5055/api/v1/search?query=jumanji&page=1&language=en-GB');
    expect(calls[1].url).toBe('http://seerr.local:5055/api/v1/tv/5?language=de');
    expect(calls[2].url).toBe('http://seerr.local:5055/api/v1/search?query=jumanji&page=1');
  });
  it('requests a film, and chosen seasons of a show', async () => {
    const calls = mock(201, { id: 5 });
    await requestMedia(cfg, 'movie', 603);
    await requestMedia(cfg, 'tv', 1399, [1, 2]);
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(calls[0].init.body)).toEqual({ mediaType: 'movie', mediaId: 603 });
    expect(JSON.parse(calls[1].init.body)).toEqual({ mediaType: 'tv', mediaId: 1399, seasons: [1, 2] });
  });
  it('lists seasons with their status and skips specials', async () => {
    mock(200, { seasons: [{ seasonNumber: 0, episodeCount: 3 }, { seasonNumber: 1, episodeCount: 10 }, { seasonNumber: 2, episodeCount: 8 }], mediaInfo: { seasons: [{ seasonNumber: 1, status: 5 }] } });
    expect(await seerrSeasons(cfg, 1)).toEqual([{ number: 1, episodes: 10, status: 5 }, { number: 2, episodes: 8, status: 0 }]);
  });
  it('lists requests and checks the connection', async () => {
    mock(200, { pageInfo: { results: 7 }, results: [{ id: 1, status: 2, media: { mediaType: 'movie', tmdbId: 9 } }] });
    expect(await listRequests(cfg)).toHaveLength(1);
    expect(await checkSeerr(cfg)).toBe(7);
  });
});

describe('errors', () => {
  it('explains the common failures', async () => {
    mock(401, undefined);
    await expect(checkSeerr(cfg)).rejects.toThrow('API key rejected');
    mock(409, undefined);
    await expect(requestMedia(cfg, 'movie', 1)).rejects.toThrow('Already requested');
    mock(403, undefined);
    await expect(requestMedia(cfg, 'movie', 1)).rejects.toThrow(/permission/);
    mock(500, undefined);
    await expect(checkSeerr(cfg)).rejects.toThrow('Server returned 500');
    (globalThis as any).fetch = jest.fn(async () => { throw new TypeError('network'); });
    await expect(checkSeerr(cfg)).rejects.toThrow('Cannot reach server');
  });
});
