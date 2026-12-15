import { deleteVodCache, readVodCache, writeVodCache } from './vodCacheFile';
import type { Entry, Library, Show } from './vodClient';

/**
 * The parsed catalogue is kept on the device so opening the app (or refreshing the page) shows it straight away instead of
 * downloading tens of thousands of titles again. A cached catalogue is used as it is and refreshed behind the scenes once
 * it is older than MAX_AGE_MS; signing in again (Reload playlist) throws it away.
 */
export const MAX_AGE_MS = 12 * 3600_000;
const VERSION = 1;

type PackedEntry = [id: string, name: string, year: number, group: string, logo: string, url: string, tmdb: string, imdb: string, show: string, season: number, episode: number, overview: string];
type PackedShow = [id: string, name: string, logo: string, backdrop: string, overview: string, year: number, genres: string, tmdb: string, tvdb: string, imdb: string, episodes: PackedEntry[]];
type Packed = { v: number; at: number; movies: PackedEntry[]; shows: PackedShow[] };

const packEntry = (e: Entry): PackedEntry => [e.id, e.name, e.year ?? 0, e.group, e.logo ?? '', e.url, e.ids?.tmdb ?? '', e.ids?.imdb ?? '', e.show ?? '', e.season ?? -1, e.episode ?? -1, e.overview ?? ''];
function unpackEntry(p: PackedEntry): Entry {
  const [id, name, year, group, logo, url, tmdb, imdb, show, season, episode, overview] = p;
  return {
    id, name, group, url, ...(year ? { year } : {}), ...(logo ? { logo } : {}), ...(overview ? { overview } : {}),
    ...(tmdb || imdb ? { ids: { ...(tmdb ? { tmdb } : {}), ...(imdb ? { imdb } : {}) } } : {}),
    ...(show ? { show } : {}), ...(season >= 0 ? { season } : {}), ...(episode >= 0 ? { episode } : {}),
  };
}
const packShow = (s: Show): PackedShow => [s.id, s.name, s.logo ?? '', s.backdrop ?? '', s.overview ?? '', s.year ?? 0, (s.genres ?? []).join('|'), s.ids?.tmdb ?? '', s.ids?.tvdb ?? '', s.ids?.imdb ?? '', s.episodes.map(packEntry)];
function unpackShow(p: PackedShow): Show {
  const [id, name, logo, backdrop, overview, year, genres, tmdb, tvdb, imdb, episodes] = p;
  return {
    id, name, episodes: episodes.map(unpackEntry), ...(logo ? { logo } : {}), ...(backdrop ? { backdrop } : {}), ...(overview ? { overview } : {}), ...(year ? { year } : {}),
    ...(genres ? { genres: genres.split('|') } : {}), ...(tmdb || tvdb || imdb ? { ids: { ...(tmdb ? { tmdb } : {}), ...(tvdb ? { tvdb } : {}), ...(imdb ? { imdb } : {}) } } : {}),
  };
}

/** Rebuild the id lookup, which is not stored. */
export function indexLibrary(movies: Entry[], shows: Show[]): Library {
  const byId: Library['byId'] = new Map();
  for (const m of movies) byId.set(m.id, m);
  for (const s of shows) { byId.set(s.id, { id: s.id }); for (const e of s.episodes) byId.set(e.id, e); }
  return { movies, shows, byId };
}

/** A file name for one library: the address and login identify it, and none of that goes in the name itself. */
export function cacheName(kind: string, address: string, user = ''): string {
  let h = 5381;
  for (const ch of `${address}\n${user}`) h = ((h << 5) + h + ch.codePointAt(0)!) | 0;
  return `orbit-vod-${kind}-${(h >>> 0).toString(36)}.json`;
}

export async function loadVodCache(name: string): Promise<{ library: Library; at: number } | null> {
  try {
    const text = await readVodCache(name);
    if (!text) return null;
    const p = JSON.parse(text) as Packed;
    if (p.v !== VERSION) return null;
    return { library: indexLibrary(p.movies.map(unpackEntry), p.shows.map(unpackShow)), at: p.at };
  } catch {
    return null;
  }
}

export async function saveVodCache(name: string, l: Library, at = Date.now()): Promise<void> {
  try {
    const p: Packed = { v: VERSION, at, movies: l.movies.map(packEntry), shows: l.shows.map(packShow) };
    await writeVodCache(name, JSON.stringify(p));
  } catch { /* best effort: it is only a cache */ }
}

export const clearVodCache = (name: string) => deleteVodCache(name).catch(() => {});
