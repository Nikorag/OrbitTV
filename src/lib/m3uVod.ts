import { parseM3U } from './m3u';
import type { LiveChannel } from './m3u';
import { JfError, normalizeUrl } from './jellyfin';
import type { JfItem, JfLiveChannel, JfProgram, JfSeriesTimer, JfSession, JfTimer, JfView, MediaClient } from './jellyfin';
import type { JfStream } from './tracks';

/**
 * An M3U playlist that carries films and series (VOD), adapted to the app's media-server shape so the library, search
 * and player work unchanged. There is no server behind it: no sign-in, no watched state or Continue watching, no
 * recording and no transcoding (streams play as they are).
 *
 * Which entries are VOD is guessed from the playlist: an Xtream-style /movie/ or /series/ address, a group such as
 * "Movies" or "Series", or an "S01E02" in the name. Everything else is treated as live TV and left out.
 */

type Entry = { id: string; name: string; year?: number; group: string; logo?: string; url: string; show?: string; season?: number; episode?: number };
type Library = { movies: Entry[]; shows: { id: string; name: string; logo?: string; episodes: Entry[] }[]; byId: Map<string, Entry | { id: string }> };

const MOVIE_GROUP = /\b(movies?|films?|vod|cinema|filmes|pel[ií]culas)\b/i;
const SERIES_GROUP = /\b(series|tv shows?|shows|episodes?|box ?sets?|s[eé]ries)\b/i;
const EPISODE = /^(.*?)[\s._-]+S(\d{1,2})[\s._-]*E(\d{1,3})\b[\s._-]*(.*)$/i;
const YEAR = /^(.*?)\s*[([](19\d\d|20\d\d)[)\]]\s*$/;

/** A short stable id from text (the stream address), so ids survive the playlist being reordered. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Split a playlist into films and series; non-VOD entries are dropped. */
export function parseVod(text: string): Library {
  const movies: Entry[] = [];
  const shows = new Map<string, Library['shows'][number]>();
  const byId = new Map<string, Entry | { id: string }>();
  const used = new Set<string>();
  const unique = (base: string) => { let id = base, n = 1; while (used.has(id)) id = `${base}-${n++}`; used.add(id); return id; };

  for (const ch of parseM3U(text) as LiveChannel[]) {
    const url = ch.url;
    const path = url.toLowerCase();
    const isSeriesUrl = path.includes('/series/');
    const isMovieUrl = path.includes('/movie/');
    const ep = EPISODE.exec(ch.name);
    const seriesGroup = SERIES_GROUP.test(ch.group);
    const movieGroup = MOVIE_GROUP.test(ch.group);
    if (ep && (isSeriesUrl || seriesGroup || !isMovieUrl)) {
      const show = ep[1].trim();
      if (!show) continue;
      const key = show.toLowerCase();
      let s = shows.get(key);
      if (!s) { s = { id: `s${hash(key)}`, name: show, logo: ch.logo, episodes: [] }; shows.set(key, s); byId.set(s.id, { id: s.id }); }
      const e: Entry = { id: unique(`e${hash(url)}`), name: ep[4].trim() || `Episode ${Number(ep[3])}`, group: ch.group, logo: ch.logo, url, show: s.name, season: Number(ep[2]), episode: Number(ep[3]) };
      s.episodes.push(e);
      byId.set(e.id, e);
    } else if (isMovieUrl || movieGroup) {
      const y = YEAR.exec(ch.name);
      const e: Entry = { id: unique(`m${hash(url)}`), name: (y ? y[1] : ch.name).trim(), year: y ? Number(y[2]) : undefined, group: ch.group, logo: ch.logo, url };
      movies.push(e);
      byId.set(e.id, e);
    }
  }
  const list = [...shows.values()];
  for (const s of list) s.episodes.sort((a, b) => (a.season! - b.season!) || (a.episode! - b.episode!));
  return { movies, shows: list, byId };
}

const cache = new Map<string, Promise<Library>>();
async function loadLibrary(url: string): Promise<Library> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 60000);
      try {
        const res = await fetch(url, { signal: ctl.signal });
        if (!res.ok) throw new JfError(`Playlist returned ${res.status}`, res.status);
        return parseVod(await res.text());
      } catch (e) {
        if (e instanceof JfError) throw e;
        throw new JfError((e as Error).name === 'AbortError' ? 'Playlist did not respond' : 'Cannot load the playlist. Check the address.');
      } finally {
        clearTimeout(timer);
      }
    })();
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

const movieItem = (e: Entry): JfItem => ({ Id: e.id, Name: e.name, Type: 'Movie', ProductionYear: e.year, Genres: e.group ? [e.group] : undefined, ImageTags: e.logo ? { Primary: e.logo } : undefined, MediaSources: [{ Id: e.id }], UserData: {} });
const showItem = (s: Library['shows'][number]): JfItem => ({ Id: s.id, Name: s.name, Type: 'Series', ImageTags: s.logo ? { Primary: s.logo } : undefined, UserData: {} });
const episodeItem = (e: Entry, seriesId: string): JfItem => ({ Id: e.id, Name: e.name, Type: 'Episode', SeriesId: seriesId, SeriesName: e.show, ParentIndexNumber: e.season, IndexNumber: e.episode, ImageTags: e.logo ? { Primary: e.logo } : undefined, MediaSources: [{ Id: e.id }], UserData: {} });

export class M3uVodClient implements MediaClient {
  readonly kind = 'm3u' as const;
  /** The parsed playlist once it has loaded, so directUrl() can answer synchronously (an item can only be played after it was listed). */
  private loaded: Library | null = null;
  constructor(public s: JfSession) { this.lib().catch(() => {}); }
  private lib() { return loadLibrary(this.s.baseUrl).then((l) => (this.loaded = l)); }

  private async all(types: string): Promise<JfItem[]> {
    const l = await this.lib();
    return types.includes('Series') ? l.shows.map(showItem) : l.movies.map(movieItem);
  }

  // ---- no watched state or server-side features ---------------------------
  async setPlayed(): Promise<void> {}
  async clearProgress(): Promise<void> {}
  async liveChannels(): Promise<JfLiveChannel[]> { return []; }
  async livePrograms(_c: string, _f: number, _t: number): Promise<JfProgram[]> { return []; }
  async recordProgram(): Promise<void> { throw new JfError('Recording is not available with an M3U playlist.'); }
  async recordSeries(): Promise<void> { throw new JfError('Recording is not available with an M3U playlist.'); }
  async timers(): Promise<JfTimer[]> { return []; }
  async seriesTimers(): Promise<JfSeriesTimer[]> { return []; }
  async tunerCount(): Promise<number> { return 0; }
  async cancelTimer(): Promise<void> {}
  async cancelSeriesTimer(): Promise<void> {}
  async deleteRecording(): Promise<void> {}
  async recordings(): Promise<JfItem[]> { return []; }
  async nextUp(): Promise<JfItem[]> { return []; }
  async resume(): Promise<JfItem[]> { return []; }
  reportStart() { return Promise.resolve(); }
  reportProgress() { return Promise.resolve(); }
  reportStopped() { return Promise.resolve(); }

  // ---- library ------------------------------------------------------------
  async views(): Promise<JfView[]> {
    const l = await this.lib();
    return [
      ...(l.movies.length ? [{ Id: 'movies', Name: 'Movies', CollectionType: 'movies' }] : []),
      ...(l.shows.length ? [{ Id: 'shows', Name: 'TV Shows', CollectionType: 'tvshows' }] : []),
    ];
  }

  /** Newest first means last in the playlist, which is where providers add new titles. */
  async latest(types: string, limit = 16): Promise<JfItem[]> { return (await this.all(types)).reverse().slice(0, limit); }

  async libraryPage(opts: { types: string; maxRating?: string; startIndex?: number; limit?: number; sortBy?: string }): Promise<{ items: JfItem[]; total: number }> {
    let items = await this.all(opts.types);
    if (opts.sortBy === 'DateCreated') items = items.reverse();
    else items = items.sort((a, b) => a.Name.localeCompare(b.Name));
    const start = opts.startIndex ?? 0;
    return { items: items.slice(start, start + (opts.limit ?? 200)), total: items.length };
  }
  async library(opts: { types: string; maxRating?: string; limit?: number }): Promise<JfItem[]> { return (await this.libraryPage(opts)).items; }

  async search(term: string, limit = 30): Promise<JfItem[]> {
    const q = term.trim().toLowerCase();
    if (!q) return [];
    const l = await this.lib();
    return [...l.movies.filter((m) => m.name.toLowerCase().includes(q)).map(movieItem), ...l.shows.filter((s) => s.name.toLowerCase().includes(q)).map(showItem)].slice(0, limit);
  }

  async item(id: string): Promise<JfItem> {
    const l = await this.lib();
    const show = l.shows.find((s) => s.id === id);
    if (show) return showItem(show);
    const e = l.byId.get(id) as Entry | undefined;
    if (!e || !('url' in e)) throw new JfError('Not found', 404);
    if (e.show) return episodeItem(e, l.shows.find((s) => s.name === e.show)?.id ?? '');
    return movieItem(e);
  }

  async mediaStreams(): Promise<JfStream[]> { return []; }

  async episodes(seriesId: string): Promise<JfItem[]> {
    const s = (await this.lib()).shows.find((x) => x.id === seriesId);
    return s ? s.episodes.map((e) => episodeItem(e, s.id)) : [];
  }

  // ---- images and playback --------------------------------------------------
  poster(it: JfItem) { return it.ImageTags?.Primary; }
  landscape(it: JfItem) { return it.ImageTags?.Primary; }
  backdrop() { return undefined; }

  directUrl(id: string): string {
    const e = this.loaded?.byId.get(id);
    return e && 'url' in e ? e.url : '';
  }
  // No transcoder behind a playlist: the stream is played as it is.
  hlsUrl(id: string): string { return this.directUrl(id); }
}

/** Check the playlist loads and has films or series, and make a session. There is no account: the address is all there is. */
export async function m3uSignIn(playlistUrl: string, deviceId: string): Promise<JfSession> {
  const base = normalizeUrl(playlistUrl);
  cache.delete(base);
  const l = await loadLibrary(base);
  if (!l.movies.length && !l.shows.length) {
    cache.delete(base);
    throw new JfError('No movies or series found in that playlist');
  }
  return { baseUrl: base, token: '', userId: 'm3u', userName: `${l.movies.length} movies, ${l.shows.length} shows`, deviceId, kind: 'm3u' };
}
