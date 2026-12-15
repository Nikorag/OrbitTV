import { JfError } from './jellyfin';
import type { JfSession } from './jellyfin';
import { xtreamBase } from './xtream';
import { cacheName, clearVodCache, indexLibrary } from './vodCache';
import { cleanTitle, idFrom, isJunkCategory, isJunkTitle, titleKey, yearFrom } from './vodNames';
import { VodClient } from './vodClient';
import type { Entry, Library, Show } from './vodClient';

/**
 * An Xtream Codes provider's films and series, read through its player API (player_api.php). The login is the
 * session: the address is `baseUrl`, the username `userId` and the password `token`.
 */

type Raw = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown) => { const n = parseInt(text(v), 10); return Number.isFinite(n) ? n : undefined; };
const img = (v: unknown) => { const t = Array.isArray(v) ? text(v[0]) : text(v); return /^https?:\/\//i.test(t) ? t : undefined; };
const genres = (v: unknown) => { const g = text(v).split(/[,/]/).map((x) => x.trim()).filter(Boolean); return g.length ? g : undefined; };
const q = encodeURIComponent;

async function api(s: JfSession, action?: string, extra = ''): Promise<unknown> {
  const url = `${s.baseUrl}/player_api.php?username=${q(s.userId)}&password=${q(s.token)}${action ? `&action=${action}` : ''}${extra}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 60000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (res.status === 401 || res.status === 403) throw new JfError('That login was not accepted', res.status);
    if (!res.ok) throw new JfError(`Server returned ${res.status}`, res.status);
    return JSON.parse(await res.text());
  } catch (e) {
    if (e instanceof JfError) throw e;
    throw new JfError((e as Error).name === 'AbortError' ? 'Server did not respond' : 'Cannot reach the provider. Check the address.');
  } finally {
    clearTimeout(timer);
  }
}
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

export class XtreamVodClient extends VodClient {
  readonly kind = 'xtream' as const;
  constructor(s: JfSession) { super(s); this.warm(); }
  protected cacheName() { return cacheName('xtream', this.s.baseUrl, this.s.userId); }

  private path(kind: 'movie' | 'series', id: string, ext: string) {
    return `${this.s.baseUrl}/${kind}/${q(this.s.userId)}/${q(this.s.token)}/${id}.${ext || 'mp4'}`;
  }

  /**
   * Films and series come straight from the provider's lists, so there is no guessing which is which. As in Dispatcharr:
   * the provider's own TMDB / IMDB ids are kept, the year is taken from the year field, the release date or the title, and
   * the same film listed several times (different qualities, languages or categories) is one entry, matched on TMDB id,
   * then IMDB id, then name and year. Divider rows and 24/7 loops, and categories that are only dividers, are left out.
   */
  protected async fetchLibrary(): Promise<Library> {
    const [cats, vods, series, scats] = await Promise.all([
      api(this.s, 'get_vod_categories'), api(this.s, 'get_vod_streams'), api(this.s, 'get_series'), api(this.s, 'get_series_categories'),
    ]);
    const names = (cs: unknown) => new Map(list(cs).map((c) => [text(c.category_id), text(c.category_name)]));
    const vcat = names(cats), scat = names(scats);

    const movies: Entry[] = [];
    const seen = new Set<string>();
    for (const v of list(vods)) {
      const id = text(v.stream_id), group = vcat.get(text(v.category_id)) ?? '';
      if (!id || isJunkTitle(text(v.name)) || (group && isJunkCategory(group))) continue;
      const t = cleanTitle(text(v.name));
      const year = yearFrom(v.year, v.releaseDate, v.release_date, v.releasedate) ?? t.year;
      const ids = { tmdb: idFrom(v.tmdb_id ?? v.tmdb), imdb: idFrom(v.imdb_id ?? v.imdb) };
      const key = ids.tmdb ? `t${ids.tmdb}` : ids.imdb ? `i${ids.imdb}` : `n${titleKey(t.title)}${year ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      movies.push({
        id: `m${id}`, name: t.title, year, group, logo: img(v.stream_icon), url: this.path('movie', id, text(v.container_extension)),
        ...(ids.tmdb || ids.imdb ? { ids: { ...(ids.tmdb ? { tmdb: ids.tmdb } : {}), ...(ids.imdb ? { imdb: ids.imdb } : {}) } } : {}),
      });
    }

    const shows: Show[] = [];
    const seenShows = new Set<string>();
    for (const v of list(series)) {
      const id = text(v.series_id), group = scat.get(text(v.category_id)) ?? '';
      if (!id || isJunkTitle(text(v.name)) || (group && isJunkCategory(group))) continue;
      const t = cleanTitle(text(v.name));
      const year = yearFrom(v.year, v.releaseDate, v.release_date) ?? t.year;
      const ids = { tmdb: idFrom(v.tmdb_id ?? v.tmdb), tvdb: idFrom(v.tvdb_id ?? v.tvdb), imdb: idFrom(v.imdb_id ?? v.imdb) };
      const key = ids.tmdb ? `t${ids.tmdb}` : ids.tvdb ? `v${ids.tvdb}` : ids.imdb ? `i${ids.imdb}` : `n${titleKey(t.title)}${year ?? ''}`;
      if (seenShows.has(key)) continue;
      seenShows.add(key);
      shows.push({
        id: `s${id}`, name: t.title, year, logo: img(v.cover), backdrop: img(v.backdrop_path), overview: text(v.plot) || undefined,
        genres: genres(v.genre) ?? genres(group), episodes: [],
        ...(ids.tmdb || ids.tvdb || ids.imdb ? { ids: { ...(ids.tmdb ? { tmdb: ids.tmdb } : {}), ...(ids.tvdb ? { tvdb: ids.tvdb } : {}), ...(ids.imdb ? { imdb: ids.imdb } : {}) } } : {}),
      });
    }
    return indexLibrary(movies, shows);
  }

  protected async fetchDetail(id: string) {
    const l = await this.lib();
    if (id.startsWith('m')) {
      const e = l.byId.get(id) as Entry | undefined;
      if (!e || e.overview !== undefined) return;
      e.overview = '';
      try {
        const d = (await api(this.s, 'get_vod_info', `&vod_id=${id.slice(1)}`)) as Raw;
        const info = (d.info ?? {}) as Raw;
        e.overview = text(info.plot ?? info.description);
        e.genres = genres(info.genre) ?? e.genres;
        e.backdrop = img(info.backdrop_path) ?? e.backdrop;
        e.logo = img(info.movie_image) ?? e.logo;
        e.year = yearFrom(info.releasedate, info.release_date) ?? e.year;
        e.ids = { ...e.ids, ...(idFrom(info.tmdb_id) ? { tmdb: idFrom(info.tmdb_id) } : {}) };
      } catch { /* the listing is enough to play */ }
    }
  }

  protected async fetchEpisodes(show: Show) {
    const l = await this.lib();
    const d = (await api(this.s, 'get_series_info', `&series_id=${show.id.slice(1)}`)) as Raw;
    const info = (d.info ?? {}) as Raw;
    show.overview ??= text(info.plot) || undefined;
    show.backdrop ??= img(info.backdrop_path);
    const seasons = (d.episodes ?? {}) as Record<string, unknown>;
    const out: Entry[] = [];
    for (const [season, eps] of Object.entries(seasons)) {
      for (const ep of list(eps)) {
        const id = text(ep.id);
        if (!id) continue;
        const ei = (ep.info ?? {}) as Raw;
        const n = num(ep.episode_num);
        out.push({
          id: `e${id}`, name: text(ep.title) || (n ? `Episode ${n}` : 'Episode'), group: '', show: show.name, season: num(ep.season) ?? num(season), episode: n,
          logo: img(ei.movie_image) ?? show.logo, overview: text(ei.plot) || undefined, url: this.path('series', id, text(ep.container_extension)),
        });
      }
    }
    out.sort((a, b) => ((a.season ?? 0) - (b.season ?? 0)) || ((a.episode ?? 0) - (b.episode ?? 0)));
    show.episodes = out;
    for (const e of out) l.byId.set(e.id, e);
  }
}

/** Log in to the provider and make a session. There is no token: the password is kept, as the stream addresses need it. */
export async function xtreamSignIn(address: string, user: string, pass: string, deviceId: string): Promise<JfSession> {
  const base = xtreamBase(address);
  if (!base) throw new JfError('Enter the provider address first.');
  await clearVodCache(cacheName('xtream', base, user)); // signing in again means "reload the catalogue"
  const session: JfSession = { baseUrl: base, token: pass, userId: user, userName: user, deviceId, kind: 'xtream' };
  const r = (await api(session)) as { user_info?: { auth?: number | string; status?: string; message?: string } };
  const u = r?.user_info;
  if (!u || String(u.auth) === '0') throw new JfError('That login was not accepted', 401);
  if (u.status && !/^active$/i.test(u.status)) throw new JfError(`Account is ${u.status.toLowerCase()}`, 403);
  return session;
}
