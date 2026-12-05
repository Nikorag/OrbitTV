import { groupBySeries, normaliseEpisodes, normaliseMovies, normTitle, sameSeries, RadarrMovie, SonarrEpisode } from '../arr';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const iso = (days: number) => new Date(NOW + days * 86_400_000).toISOString();

const movie = (o: Partial<RadarrMovie>): RadarrMovie => ({ id: 1, title: 'Film', ...o });

describe('normaliseMovies', () => {
  it('uses the earliest of the digital and disc dates, else the cinema date', () => {
    const [a] = normaliseMovies([movie({ digitalRelease: iso(20), physicalRelease: iso(30), inCinemas: iso(-10) })], NOW);
    expect(a.releaseKind).toBe('digital');
    expect(a.date).toBe(Date.parse(iso(20)));
    const [b] = normaliseMovies([movie({ physicalRelease: iso(10), digitalRelease: iso(40) })], NOW);
    expect(b.releaseKind).toBe('physical');
    const [c] = normaliseMovies([movie({ inCinemas: iso(5) })], NOW);
    expect(c.releaseKind).toBe('cinema');
  });
  it('drops films already downloaded, long past, or with no date; sorts soonest first', () => {
    const out = normaliseMovies([
      movie({ id: 1, title: 'Have it', digitalRelease: iso(3), hasFile: true }),
      movie({ id: 2, title: 'Old', digitalRelease: iso(-30) }),
      movie({ id: 3, title: 'Undated' }),
      movie({ id: 4, title: 'Later', digitalRelease: iso(50) }),
      movie({ id: 5, title: 'Sooner', digitalRelease: iso(5) }),
    ], NOW);
    expect(out.map((m) => m.title)).toEqual(['Sooner', 'Later']);
  });
  it('prefers a public image address and falls back to the server with the key', () => {
    const [m] = normaliseMovies([movie({ digitalRelease: iso(5), images: [{ coverType: 'poster', url: '/MediaCover/1/poster.jpg', remoteUrl: 'https://img/p.jpg' }, { coverType: 'fanart', url: '/MediaCover/1/fanart.jpg' }] })], NOW, { url: 'radarr.lan:7878/', key: 'k e y' });
    expect(m.poster).toBe('https://img/p.jpg');
    expect(m.fanart).toBe('http://radarr.lan:7878/MediaCover/1/fanart.jpg?apikey=k%20e%20y');
  });
});

const ep = (o: Partial<SonarrEpisode> & { id: number }): SonarrEpisode => ({
  seriesId: 10, seasonNumber: 1, episodeNumber: 1, airDateUtc: iso(3), series: { title: 'The Show', tvdbId: 555 }, ...o,
});

describe('normaliseEpisodes and groupBySeries', () => {
  it('keeps only undownloaded upcoming episodes', () => {
    const out = normaliseEpisodes([ep({ id: 1 }), ep({ id: 2, hasFile: true }), ep({ id: 3, airDateUtc: iso(-5) }), ep({ id: 4, airDateUtc: undefined })], NOW);
    expect(out.map((e) => e.id)).toEqual(['sonarr:ep:1']);
  });
  it('groups by series, dated by the next episode, listing upcoming ones in order', () => {
    const eps = normaliseEpisodes([
      ep({ id: 1, episodeNumber: 2, airDateUtc: iso(10) }),
      ep({ id: 2, episodeNumber: 1, airDateUtc: iso(3) }),
      ep({ id: 3, seriesId: 11, series: { title: 'Other', tvdbId: 777 }, airDateUtc: iso(1) }),
    ], NOW);
    const groups = groupBySeries(eps);
    expect(groups.map((g) => g.title)).toEqual(['Other', 'The Show']);
    const show = groups[1];
    expect(show.kind).toBe('series');
    expect(show.episode).toBe(1);
    expect(show.upcoming?.map((e) => e.episode)).toEqual([1, 2]);
  });
});

describe('matching', () => {
  const c = normaliseEpisodes([ep({ id: 1 })], NOW)[0];
  it('matches on TVDB id when both sides have one', () => {
    expect(sameSeries(c, { Name: 'Totally Different', ProviderIds: { Tvdb: '555' } })).toBe(true);
    expect(sameSeries(c, { Name: 'The Show', ProviderIds: { Tvdb: '999' } })).toBe(false);
  });
  it('falls back to a forgiving title match', () => {
    expect(sameSeries(c, { Name: 'the show' })).toBe(true);
    expect(sameSeries(c, { Name: 'The Show (2019)' })).toBe(true);
    expect(sameSeries(c, { Name: 'Another Show' })).toBe(false);
    expect(normTitle('Mr. & Mrs. Smith')).toBe('mrandmrssmith');
  });
});

describe('loadComingSoon caching', () => {
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  afterEach(() => { globalThis.fetch = realFetch; Date.now = realNow; });
  const { loadComingSoon } = require('../arr') as typeof import('../arr');

  it('shares one download between callers, and does not keep a failure for the full 15 minutes', async () => {
    let t = NOW;
    Date.now = () => t;
    let ok = false;
    const fetchMock = jest.fn(async () => { if (!ok) throw new Error('offline'); return { ok: true, status: 200, json: async () => [], text: async () => '[]' }; });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const cfg = { url: 'http://radarr.invalid', key: 'k' };

    const [a, b] = await Promise.all([loadComingSoon(cfg), loadComingSoon(cfg)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
    expect(a.errors.radarr).toBeTruthy();

    ok = true;
    t += 10_000; // straight away: the failure is still reused, so a broken server isn't hammered
    expect((await loadComingSoon(cfg)).errors.radarr).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    t += 31_000; // half a minute later it is tried again
    expect((await loadComingSoon(cfg)).errors.radarr).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    t += 5 * 60_000; // a good answer is kept for 15 minutes
    await loadComingSoon(cfg);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
