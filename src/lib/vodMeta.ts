import AsyncStorage from '@react-native-async-storage/async-storage';
import { tmdbGet } from './tmdb';
import { titleKey } from './vodNames';

/**
 * Linking a film or show from a provider to the databases the rest of Orbit speaks: TMDB ids (Radarr, Seerr) and TVDB ids
 * (Sonarr's Coming soon). Providers that send ids are taken at their word; for the rest the title and year are looked up
 * once, on TMDB for films (needs the TMDB key in Settings) and on Sonarr's Skyhook for series (no key), and the answer is
 * remembered on the device, including "not found", so each title is only ever looked up once.
 */

export type VodIds = { tmdb?: string; tvdb?: string; imdb?: string };
export type VodMeta = { ids: VodIds; overview?: string; poster?: string; backdrop?: string; year?: number; genres?: string[] };

const KEY = 'orbit.vodmeta.v1';
const IMG = 'https://image.tmdb.org/t/p';
const cache = new Map<string, VodMeta | null>();
let loaded: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const inflight = new Map<string, Promise<VodMeta | null>>();

const load = () => (loaded ??= AsyncStorage.getItem(KEY).then((raw) => {
  if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, VodMeta | null>)) cache.set(k, v);
}).catch(() => {}));
function save() {
  if (timer) return;
  timer = setTimeout(() => { timer = null; AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(cache))).catch(() => {}); }, 2000);
  (timer as { unref?: () => void }).unref?.();
}

const str = (v: unknown) => (typeof v === 'number' ? String(v) : typeof v === 'string' && v.trim() ? v.trim() : undefined);
const yr = (v: unknown) => { const m = /^(\d{4})/.exec(str(v) ?? ''); return m ? Number(m[1]) : undefined; };
/** Within a year of each other, or one side unknown: release dates differ between sources. */
const yearOk = (a?: number, b?: number) => !a || !b || Math.abs(a - b) <= 1;

type SkyhookShow = { tvdbId?: number; tmdbId?: number; imdbId?: string; title?: string; overview?: string; firstAired?: string; genres?: string[]; images?: { coverType: string; url: string }[] };

/** Sonarr's Skyhook: free, no key. Search by name, accept a hit only when the title (and year, if known) agree. */
async function skyhookShow(title: string, year?: number, ids: VodIds = {}): Promise<VodMeta | null | undefined> {
  try {
    const res = await fetch(`https://skyhook.sonarr.tv/v1/tvdb/search/en/?term=${encodeURIComponent(ids.tvdb ? `tvdb:${ids.tvdb}` : title)}`);
    if (!res.ok) return undefined;
    const hits = (await res.json()) as SkyhookShow[];
    const want = titleKey(title);
    // Skyhook can only search by name or TVDB id, so a TMDB/IMDB id the provider gave is used to confirm the hit, not to find it.
    const hit = ids.tvdb ? hits[0]
      : hits.find((h) => (ids.tmdb && String(h.tmdbId) === ids.tmdb) || (ids.imdb && h.imdbId === ids.imdb))
        ?? hits.find((h) => h.title && titleKey(h.title) === want && yearOk(year, yr(h.firstAired)));
    if (!hit) return null;
    const img = (t: string) => hit.images?.find((i) => i.coverType === t)?.url;
    return {
      ids: { tvdb: str(hit.tvdbId), tmdb: str(hit.tmdbId), imdb: str(hit.imdbId) }, overview: str(hit.overview), poster: img('Poster'), backdrop: img('Fanart'),
      year: yr(hit.firstAired), genres: hit.genres?.length ? hit.genres : undefined,
    };
  } catch {
    return undefined;
  }
}

type TmdbMovie = { id: number; title?: string; release_date?: string; overview?: string; poster_path?: string | null; backdrop_path?: string | null; genres?: { name: string }[]; imdb_id?: string | null };

async function tmdbMovie(title: string, year?: number, ids: VodIds = {}): Promise<VodMeta | null | undefined> {
  let id = ids.tmdb;
  if (!id) {
    const r = (await tmdbGet('/search/movie', `query=${encodeURIComponent(title)}&include_adult=false${year ? `&year=${year}` : ''}`)) as { results?: TmdbMovie[] } | undefined;
    if (!r) return undefined;
    const want = titleKey(title);
    const hit = r.results?.find((m) => m.title && titleKey(m.title) === want && yearOk(year, yr(m.release_date)));
    if (!hit) return null;
    id = String(hit.id);
  }
  const m = (await tmdbGet(`/movie/${id}`)) as TmdbMovie | undefined;
  if (!m) return undefined;
  return {
    ids: { tmdb: String(m.id), imdb: str(m.imdb_id) }, overview: str(m.overview), poster: m.poster_path ? `${IMG}/w500${m.poster_path}` : undefined,
    backdrop: m.backdrop_path ? `${IMG}/w1280${m.backdrop_path}` : undefined, year: yr(m.release_date), genres: m.genres?.length ? m.genres.map((g) => g.name) : undefined,
  };
}

/**
 * Look a title up (or answer from what was remembered). Resolves to null when nothing matched or no source is available
 * right now; a failed lookup is not remembered, so it is tried again next time.
 */
export async function lookupVod(kind: 'movie' | 'series', title: string, year?: number, ids: VodIds = {}): Promise<VodMeta | null> {
  await load();
  const k = `${kind}:${ids.tmdb ?? ids.tvdb ?? ids.imdb ?? titleKey(title)}:${year ?? ''}`;
  if (cache.has(k)) return cache.get(k)!;
  let p = inflight.get(k);
  if (!p) {
    p = (async () => {
      const r = kind === 'series' ? await skyhookShow(title, year, ids) : await tmdbMovie(title, year, ids);
      if (r === undefined) return null;
      cache.set(k, r);
      save();
      return r;
    })().finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}
