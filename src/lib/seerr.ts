import { baseOf } from './arr';

/**
 * Seerr (also Jellyseerr and Overseerr, which share the v1 API): search for films and shows that aren't in
 * the library and request them.
 */
export type SeerrConfig = { url: string; key: string; /** TMDB language code for titles and search results (en, de, ...). */ language?: string };

export type MediaKind = 'movie' | 'tv';

/** Seerr's media status: 1 unknown, 2 pending, 3 processing, 4 partially available, 5 available. */
export type SeerrResult = {
  kind: MediaKind;
  id: number; // TMDB id
  title: string;
  year?: string;
  overview?: string;
  poster?: string;
  status: number; // 0 = never requested
};

export type SeerrSeason = { number: number; episodes: number; status: number };

export type SeerrRequestRow = { id: number; kind: MediaKind; tmdbId: number; state: 'Pending' | 'Approved' | 'Declined'; mediaStatus: number };

const TMDB_IMG = 'https://image.tmdb.org/t/p/w342';

/** The Seerr connection from the saved settings. */
export const seerrConfig = (s: { seerrUrl: string; seerrKey: string; seerrLanguage?: string }): SeerrConfig => ({ url: s.seerrUrl, key: s.seerrKey, language: s.seerrLanguage });

/** The cfg's language as a query parameter after `sep` (`?` or `&`), or '' when it isn't set (the server then uses its own default). */
const langParam = (cfg: SeerrConfig, sep: '?' | '&') => (cfg.language?.trim() ? `${sep}language=${encodeURIComponent(cfg.language.trim())}` : '');

export const seerrReady = (c: Partial<SeerrConfig>): c is SeerrConfig => !!c.url?.trim() && !!c.key?.trim();

/** A short label for a media status, or '' when it hasn't been requested. */
export function statusLabel(status: number): string {
  switch (status) {
    case 2: return 'Requested';
    case 3: return 'Processing';
    case 4: return 'Partly available';
    case 5: return 'Available';
    default: return '';
  }
}

/** Can this still be requested? Not when it's already requested, being processed or available. */
export const canRequest = (status: number) => status === 0 || status === 1;

async function call<T>(cfg: SeerrConfig, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(`${baseOf(cfg.url)}${path}`, {
      method: init?.method ?? 'GET',
      headers: { 'X-Api-Key': cfg.key, Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: ctl.signal,
    });
    if (res.status === 401 || res.status === 403) throw new Error(res.status === 401 ? 'API key rejected' : "You don't have permission to request this (or your quota is used up)");
    if (res.status === 409) throw new Error('Already requested');
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    if (m.startsWith('Server returned') || m === 'API key rejected' || m === 'Already requested' || m.startsWith("You don't")) throw e;
    if ((e as Error).name === 'AbortError') throw new Error('Server did not respond');
    throw new Error('Cannot reach server. Check the address.');
  } finally {
    clearTimeout(timer);
  }
}

type RawResult = { id: number; mediaType: string; title?: string; name?: string; releaseDate?: string; firstAirDate?: string; overview?: string; posterPath?: string | null; mediaInfo?: { status?: number } };

/** Keep films and shows (not people) and flatten them. */
export function normaliseResults(raw: RawResult[]): SeerrResult[] {
  const out: SeerrResult[] = [];
  for (const r of raw) {
    if (r.mediaType !== 'movie' && r.mediaType !== 'tv') continue;
    const title = r.mediaType === 'movie' ? r.title : r.name;
    if (!title) continue;
    out.push({
      kind: r.mediaType,
      id: r.id,
      title,
      year: (r.releaseDate ?? r.firstAirDate ?? '').slice(0, 4) || undefined,
      overview: r.overview || undefined,
      poster: r.posterPath ? `${TMDB_IMG}${r.posterPath}` : undefined,
      status: r.mediaInfo?.status ?? 0,
    });
  }
  return out;
}

export async function searchSeerr(cfg: SeerrConfig, query: string): Promise<SeerrResult[]> {
  const r = await call<{ results?: RawResult[] }>(cfg, `/api/v1/search?query=${encodeURIComponent(query)}&page=1${langParam(cfg, '&')}`);
  return normaliseResults(r.results ?? []);
}

/** Seasons of a show with what has already been requested or is available. */
export async function seerrSeasons(cfg: SeerrConfig, tmdbId: number): Promise<SeerrSeason[]> {
  const r = await call<{ seasons?: { seasonNumber: number; episodeCount?: number }[]; mediaInfo?: { seasons?: { seasonNumber: number; status: number }[] } }>(cfg, `/api/v1/tv/${tmdbId}${langParam(cfg, '?')}`);
  const st = new Map((r.mediaInfo?.seasons ?? []).map((s) => [s.seasonNumber, s.status]));
  return (r.seasons ?? []).filter((s) => s.seasonNumber > 0).map((s) => ({ number: s.seasonNumber, episodes: s.episodeCount ?? 0, status: st.get(s.seasonNumber) ?? 0 }));
}

/** Request a film, or the given seasons of a show. */
export function requestMedia(cfg: SeerrConfig, kind: MediaKind, tmdbId: number, seasons?: number[]) {
  return call<unknown>(cfg, '/api/v1/request', {
    method: 'POST',
    body: kind === 'tv' ? { mediaType: 'tv', mediaId: tmdbId, seasons: seasons ?? [] } : { mediaType: 'movie', mediaId: tmdbId },
  });
}

type RawRequest = { id: number; status: number; media?: { mediaType?: string; tmdbId?: number; status?: number } };

export function normaliseRequests(raw: RawRequest[]): SeerrRequestRow[] {
  const out: SeerrRequestRow[] = [];
  for (const r of raw) {
    const kind = r.media?.mediaType;
    if ((kind !== 'movie' && kind !== 'tv') || !r.media?.tmdbId) continue;
    out.push({ id: r.id, kind, tmdbId: r.media.tmdbId, state: r.status === 1 ? 'Pending' : r.status === 3 ? 'Declined' : 'Approved', mediaStatus: r.media.status ?? 0 });
  }
  return out;
}

/** The most recent requests (needs a key that can see them). */
export async function listRequests(cfg: SeerrConfig, take = 12): Promise<SeerrRequestRow[]> {
  const r = await call<{ results?: RawRequest[] }>(cfg, `/api/v1/request?take=${take}&sort=added&filter=all`);
  return normaliseRequests(r.results ?? []);
}

/** A request's title and artwork (the request list only has ids). */
export async function seerrDetails(cfg: SeerrConfig, kind: MediaKind, tmdbId: number): Promise<SeerrResult> {
  const r = await call<RawResult & { posterPath?: string | null; mediaInfo?: { status?: number } }>(cfg, `/api/v1/${kind}/${tmdbId}${langParam(cfg, '?')}`);
  return normaliseResults([{ ...r, id: tmdbId, mediaType: kind }])[0] ?? { kind, id: tmdbId, title: `#${tmdbId}`, status: 0 };
}

/** Check the address and key: a request listing needs a valid key. Returns the number of requests. */
export async function checkSeerr(cfg: SeerrConfig): Promise<number> {
  const r = await call<{ pageInfo?: { results?: number } }>(cfg, '/api/v1/request?take=1');
  return r.pageInfo?.results ?? 0;
}
