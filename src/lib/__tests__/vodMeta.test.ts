import { lookupVod } from '../vodMeta';
import { tmdbState } from '../tmdb';

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe('lookupVod', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; tmdbState.key = ''; tmdbState.rejected = false; });

  it('links a series to TVDB / TMDB / IMDB through Skyhook, remembering the answer', async () => {
    const f = jest.fn(async () => json([
      { tvdbId: 1, title: 'Other Show', firstAired: '2001-01-01' },
      { tvdbId: 81189, tmdbId: 1396, imdbId: 'tt0903747', title: 'Breaking Bad', firstAired: '2008-01-20', overview: 'Chemistry', genres: ['Crime'], images: [{ coverType: 'Poster', url: 'http://p.jpg' }, { coverType: 'Fanart', url: 'http://f.jpg' }] },
    ]));
    global.fetch = f as unknown as typeof fetch;
    const m = await lookupVod('series', 'Breaking Bad', 2008);
    expect(m).toMatchObject({ ids: { tvdb: '81189', tmdb: '1396', imdb: 'tt0903747' }, poster: 'http://p.jpg', backdrop: 'http://f.jpg', overview: 'Chemistry' });
    await lookupVod('series', 'Breaking Bad', 2008);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('does not accept a different show or the wrong year', async () => {
    global.fetch = jest.fn(async () => json([{ tvdbId: 5, title: 'Heat', firstAired: '1999-01-01' }])) as unknown as typeof fetch;
    expect(await lookupVod('series', 'Heat', 2023)).toBeNull();
  });
  it('uses the TMDB key for films, and does nothing without one', async () => {
    const f = jest.fn(async (url: string) => (url.includes('/search/movie')
      ? json({ results: [{ id: 949, title: 'Heat', release_date: '1995-12-15' }] })
      : json({ id: 949, title: 'Heat', release_date: '1995-12-15', imdb_id: 'tt0113277', overview: 'Cops', poster_path: '/p.jpg', genres: [{ name: 'Crime' }] })));
    global.fetch = f as unknown as typeof fetch;
    expect(await lookupVod('movie', 'Heat', 1995)).toBeNull();
    expect(f).not.toHaveBeenCalled();
    tmdbState.key = 'k'.repeat(32);
    const m = await lookupVod('movie', 'Heat', 1995);
    expect(m).toMatchObject({ ids: { tmdb: '949', imdb: 'tt0113277' }, poster: 'https://image.tmdb.org/t/p/w500/p.jpg', genres: ['Crime'] });
  });
  it('does not remember a lookup that failed', async () => {
    const f = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(json([{ tvdbId: 9, title: 'Lost', firstAired: '2004-09-22' }]));
    global.fetch = f as unknown as typeof fetch;
    expect(await lookupVod('series', 'Lost', 2004)).toBeNull();
    expect((await lookupVod('series', 'Lost', 2004))?.ids.tvdb).toBe('9');
  });
});
