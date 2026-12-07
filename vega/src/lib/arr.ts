import { proxied } from './proxy';
/**
 * Radarr and Sonarr "coming soon": upcoming films and episodes from their calendars, normalised into one shape
 * the Home carousel, the Jellyfin series page and the Coming soon detail page all share.
 */
export type ArrConfig = { url: string; key: string };

export type ComingItem = {
  id: string;
  source: 'radarr' | 'sonarr';
  kind: 'movie' | 'series' | 'episode';
  /** Film title, or the series title for episodes and series. */
  title: string;
  episodeTitle?: string;
  season?: number;
  episode?: number;
  /** When it becomes available (ms). */
  date: number;
  /** For films: which date `date` is. */
  releaseKind?: 'digital' | 'physical' | 'cinema';
  overview?: string;
  year?: number;
  runtime?: number; // minutes
  certification?: string;
  genres?: string[];
  network?: string;
  poster?: string;
  fanart?: string;
  tvdbId?: number;
  tmdbId?: number;
  /** For a series: its upcoming episodes, soonest first. */
  upcoming?: ComingItem[];
};

const DAY = 86_400_000;

type Img = { coverType?: string; url?: string; remoteUrl?: string };

export const baseOf = (url: string) => {
  const u = url.trim().replace(/\/+$/, '');
  return proxied(/^https?:\/\//i.test(u) ? u : `http://${u}`);
};

/** A picture's address: the public (TMDB/TVDB) one when there is one, else the server's own with the API key. */
function pickImage(images: Img[] | undefined, type: string, cfg?: ArrConfig): string | undefined {
  const i = images?.find((x) => x.coverType === type);
  if (!i) return undefined;
  if (i.remoteUrl) return i.remoteUrl;
  if (i.url && cfg) return `${baseOf(cfg.url)}${i.url}${i.url.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(cfg.key)}`;
  return undefined;
}

const ms = (iso?: string | null) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

// ---- Radarr ----------------------------------------------------------------

export type RadarrMovie = {
  id: number; title: string; overview?: string; year?: number; runtime?: number; certification?: string; genres?: string[];
  images?: Img[]; inCinemas?: string; physicalRelease?: string; digitalRelease?: string; hasFile?: boolean; monitored?: boolean; tmdbId?: number;
};

/** Films not yet downloaded whose release is still ahead (or only just passed). Availability is the digital or disc date, else the cinema date. */
export function normaliseMovies(raw: RadarrMovie[], now = Date.now(), cfg?: ArrConfig): ComingItem[] {
  const out: ComingItem[] = [];
  for (const m of raw) {
    if (m.hasFile) continue;
    const digital = ms(m.digitalRelease);
    const physical = ms(m.physicalRelease);
    const cinema = ms(m.inCinemas);
    let date: number | undefined;
    let releaseKind: ComingItem['releaseKind'];
    if (digital !== undefined && (physical === undefined || digital <= physical)) { date = digital; releaseKind = 'digital'; }
    else if (physical !== undefined) { date = physical; releaseKind = 'physical'; }
    else if (cinema !== undefined) { date = cinema; releaseKind = 'cinema'; }
    if (date === undefined || date < now - DAY) continue;
    out.push({
      id: `radarr:${m.id}`, source: 'radarr', kind: 'movie', title: m.title, date, releaseKind,
      overview: m.overview, year: m.year, runtime: m.runtime || undefined, certification: m.certification, genres: m.genres,
      poster: pickImage(m.images, 'poster', cfg), fanart: pickImage(m.images, 'fanart', cfg), tmdbId: m.tmdbId,
    });
  }
  return out.sort((a, b) => a.date - b.date);
}

// ---- Sonarr ----------------------------------------------------------------

export type SonarrEpisode = {
  id: number; seriesId: number; seasonNumber: number; episodeNumber: number; title?: string; overview?: string; airDateUtc?: string;
  hasFile?: boolean; runtime?: number; images?: Img[];
  series?: { id?: number; title: string; overview?: string; year?: number; runtime?: number; certification?: string; genres?: string[]; network?: string; images?: Img[]; tvdbId?: number };
};

/** Episodes not yet downloaded that air soon (or aired within the last few hours). */
export function normaliseEpisodes(raw: SonarrEpisode[], now = Date.now(), cfg?: ArrConfig): ComingItem[] {
  const out: ComingItem[] = [];
  for (const e of raw) {
    const date = ms(e.airDateUtc);
    if (e.hasFile || date === undefined || date < now - 6 * 3_600_000 || !e.series) continue;
    const s = e.series;
    out.push({
      id: `sonarr:ep:${e.id}`, source: 'sonarr', kind: 'episode', title: s.title, episodeTitle: e.title, season: e.seasonNumber, episode: e.episodeNumber, date,
      overview: e.overview || s.overview, year: s.year, runtime: e.runtime || s.runtime || undefined, certification: s.certification, genres: s.genres, network: s.network,
      poster: pickImage(s.images, 'poster', cfg),
      fanart: pickImage(e.images, 'screenshot', cfg) ?? pickImage(s.images, 'fanart', cfg),
      tvdbId: s.tvdbId,
    });
  }
  return out.sort((a, b) => a.date - b.date || (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
}

const seriesKey = (e: ComingItem) => (e.tvdbId ? `tvdb:${e.tvdbId}` : `t:${normTitle(e.title)}`);

/** One entry per series, dated by its next episode, carrying all its upcoming episodes. */
export function groupBySeries(episodes: ComingItem[]): ComingItem[] {
  const m = new Map<string, ComingItem[]>();
  for (const e of episodes) (m.get(seriesKey(e)) ?? m.set(seriesKey(e), []).get(seriesKey(e))!).push(e);
  return [...m.values()]
    .map((eps): ComingItem => {
      const first = eps[0];
      return { ...first, id: `sonarr:series:${seriesKey(first)}`, kind: 'series', fanart: eps.find((x) => x.fanart)?.fanart ?? first.fanart, upcoming: eps };
    })
    .sort((a, b) => a.date - b.date);
}

// ---- matching against Jellyfin ----------------------------------------------------

export const normTitle = (s: string) =>
  s.toLowerCase().replace(/\(\d{4}\)/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');

/** Is this upcoming episode/series the same show as a Jellyfin series? Matches on TVDB id when both have one, else the title. */
export function sameSeries(c: ComingItem, jf: { Name: string; ProviderIds?: Record<string, string> }): boolean {
  const tvdb = jf.ProviderIds?.Tvdb ?? jf.ProviderIds?.tvdb;
  if (c.tvdbId && tvdb) return String(c.tvdbId) === String(tvdb);
  return normTitle(c.title) === normTitle(jf.Name);
}

// ---- display -----------------------------------------------------------------

/** "Fri 12 Dec" (with the year when it is not this year). */
export function releaseLabel(date: number, now = Date.now()): string {
  const d = new Date(date);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export const RELEASE_TEXT = { digital: 'Digital release', physical: 'Disc release', cinema: 'In cinemas' } as const;

/** "S2:E1" */
export const episodeCode = (c: ComingItem) => `S${c.season ?? 0}:E${c.episode ?? '?'}`;

// ---- fetching ----------------------------------------------------------------

async function getJson<T>(cfg: ArrConfig, path: string): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(`${baseOf(cfg.url)}${path}`, { headers: { 'X-Api-Key': cfg.key, Accept: 'application/json' }, signal: ctl.signal });
    if (res.status === 401) throw new Error('API key rejected');
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof Error && (e.message.startsWith('Server returned') || e.message === 'API key rejected')) throw e;
    if ((e as Error).name === 'AbortError') throw new Error('Server did not respond');
    throw new Error('Cannot reach server. Check the address.');
  } finally {
    clearTimeout(timer);
  }
}

const dateStr = (t: number) => new Date(t).toISOString().slice(0, 10);

export async function fetchRadarr(cfg: ArrConfig, now = Date.now()): Promise<ComingItem[]> {
  const raw = await getJson<RadarrMovie[]>(cfg, `/api/v3/calendar?start=${dateStr(now - DAY)}&end=${dateStr(now + 270 * DAY)}&unmonitored=false`);
  return normaliseMovies(raw, now, cfg);
}

export async function fetchSonarr(cfg: ArrConfig, now = Date.now()): Promise<ComingItem[]> {
  const raw = await getJson<SonarrEpisode[]>(cfg, `/api/v3/calendar?start=${dateStr(now - DAY)}&end=${dateStr(now + 120 * DAY)}&unmonitored=false&includeSeries=true`);
  return normaliseEpisodes(raw, now, cfg);
}

export type ComingData = { movies: ComingItem[]; episodes: ComingItem[]; errors: { radarr?: string; sonarr?: string } };

let cache: { key: string; at: number; data: ComingData } | null = null;
let inflight: { key: string; p: Promise<ComingData> } | null = null;
/** A result with a failure in it is only reused this long, so a TV that woke before its Wi-Fi isn't left empty for 15 minutes. */
const ERROR_TTL = 30_000;
const TTL = 15 * 60_000;
const configured = (c?: ArrConfig) => (c && c.url.trim() && c.key.trim() ? c : undefined);

/** Upcoming films and episodes from whichever of Radarr/Sonarr is configured; cached for 15 minutes. */
export async function loadComingSoon(radarr?: ArrConfig, sonarr?: ArrConfig, force = false): Promise<ComingData> {
  const r = configured(radarr);
  const s = configured(sonarr);
  const key = `${r?.url}|${r?.key}|${s?.url}|${s?.key}`;
  const failed = (d: ComingData) => !!(d.errors.radarr || d.errors.sonarr);
  if (!force && cache && cache.key === key && Date.now() - cache.at < (failed(cache.data) ? ERROR_TTL : TTL)) return cache.data;
  if (!force && inflight?.key === key) return inflight.p; // Home and a detail page asking together share one download
  const p = fetchComingSoon(r, s).then((data) => { cache = { key, at: Date.now(), data }; return data; }).finally(() => { if (inflight?.p === p) inflight = null; });
  inflight = { key, p };
  return p;
}

async function fetchComingSoon(r?: ArrConfig, s?: ArrConfig): Promise<ComingData> {
  const data: ComingData = { movies: [], episodes: [], errors: {} };
  await Promise.all([
    r ? fetchRadarr(r).then((v) => { data.movies = v; }).catch((e) => { data.errors.radarr = e instanceof Error ? e.message : String(e); }) : undefined,
    s ? fetchSonarr(s).then((v) => { data.episodes = v; }).catch((e) => { data.errors.sonarr = e instanceof Error ? e.message : String(e); }) : undefined,
  ]);
  return data;
}
