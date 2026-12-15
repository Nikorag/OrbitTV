import { parseM3U } from './m3u';
import type { LiveChannel } from './m3u';
import { JfError, normalizeUrl } from './jellyfin';
import type { JfSession } from './jellyfin';
import { VodClient } from './vodClient';
import type { Entry, Library, Show } from './vodClient';
import { cacheName, clearVodCache, indexLibrary, saveVodCache } from './vodCache';
import { cleanTitle, isJunkTitle, titleKey } from './vodNames';

/**
 * An M3U playlist that carries films and series (VOD), adapted to the app's media-server shape so the library, search
 * and player work unchanged. There is no server behind it: no sign-in, no watched state or Continue watching, no
 * recording and no transcoding (streams play as they are).
 *
 * Which entries are VOD is guessed from the playlist: an Xtream-style /movie/ or /series/ address, a group such as
 * "Movies" or "Series", or an "S01E02" in the name. Divider rows ("###### MOVIES ######") and 24/7 loops are dropped,
 * and titles are cleaned of language, quality and year tags so they can be matched to TMDB / TVDB (see vodMeta.ts).
 */

const MOVIE_GROUP = /\b(movies?|films?|vod|cinema|filmes|pel[ií]culas)\b/i;
const SERIES_GROUP = /\b(series|tv shows?|shows|episodes?|box ?sets?|s[eé]ries)\b/i;
const EPISODE = /^(.*?)[\s._-]+S(\d{1,2})[\s._-]*E(\d{1,3})\b[\s._-]*(.*)$/i;

/** A short stable id from text (the stream address), so ids survive the playlist being reordered. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Split a playlist into films and series; live channels, dividers and loops are dropped. */
export function parseVod(text: string): Library {
  const movies: Entry[] = [];
  const shows = new Map<string, Show>();
  const used = new Set<string>();
  const unique = (base: string) => { let id = base, n = 1; while (used.has(id)) id = `${base}-${n++}`; used.add(id); return id; };

  for (const ch of parseM3U(text) as LiveChannel[]) {
    if (isJunkTitle(ch.name) || isJunkTitle(ch.group)) continue;
    const url = ch.url;
    const path = url.toLowerCase();
    const isSeriesUrl = path.includes('/series/');
    const isMovieUrl = path.includes('/movie/');
    const ep = EPISODE.exec(ch.name);
    const seriesGroup = SERIES_GROUP.test(ch.group);
    const movieGroup = MOVIE_GROUP.test(ch.group);
    if (ep && (isSeriesUrl || seriesGroup || !isMovieUrl)) {
      const show = cleanTitle(ep[1]);
      if (!show.title || isJunkTitle(show.title)) continue;
      const key = titleKey(show.title) + (show.year ?? '');
      let s = shows.get(key);
      if (!s) { s = { id: `s${hash(key)}`, name: show.title, year: show.year, logo: ch.logo, episodes: [] }; shows.set(key, s); }
      s.episodes.push({ id: unique(`e${hash(url)}`), name: ep[4].trim() || `Episode ${Number(ep[3])}`, group: ch.group, logo: ch.logo, url, show: s.name, season: Number(ep[2]), episode: Number(ep[3]) });
    } else if (isMovieUrl || movieGroup) {
      const t = cleanTitle(ch.name);
      movies.push({ id: unique(`m${hash(url)}`), name: t.title, year: t.year, group: ch.group, logo: ch.logo, url });
    }
  }
  const list = [...shows.values()];
  for (const s of list) s.episodes.sort((a, b) => (a.season! - b.season!) || (a.episode! - b.episode!));
  return indexLibrary(movies, list);
}

async function download(url: string): Promise<Library> {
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
}

export class M3uVodClient extends VodClient {
  readonly kind = 'm3u' as const;
  constructor(s: JfSession) { super(s); this.warm(); }
  protected fetchLibrary() { return download(this.s.baseUrl); }
  protected cacheName() { return cacheName('m3u', this.s.baseUrl); }
}

/** Check the playlist loads and has films or series, and make a session. There is no account: the address is all there is. The fresh catalogue replaces the cached one. */
export async function m3uSignIn(playlistUrl: string, deviceId: string): Promise<JfSession> {
  const base = normalizeUrl(playlistUrl);
  const name = cacheName('m3u', base);
  await clearVodCache(name);
  const l = await download(base);
  if (!l.movies.length && !l.shows.length) throw new JfError('No movies or series found in that playlist');
  await saveVodCache(name, l);
  return { baseUrl: base, token: '', userId: 'm3u', userName: `${l.movies.length} movies, ${l.shows.length} shows`, deviceId, kind: 'm3u' };
}
