import { useEffect, useState } from 'react';
import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage';
import { useApp } from '../state/AppState';
import type { LiveChannel } from './m3u';
import type { EpgProgramme } from './xmltv';

export type Category = 'entertainment' | 'sport' | 'news' | 'kids';

/** Generic artwork per category, used when the show can't be found online. Replace the PNGs in assets/placeholders. */
export const PLACEHOLDERS: Record<Category, number> = {
  entertainment: require('../../assets/placeholders/entertainment.jpg'),
  sport: require('../../assets/placeholders/sport.jpg'),
  news: require('../../assets/placeholders/news.jpg'),
  kids: require('../../assets/placeholders/kids.jpg'),
};

const RE = {
  kids: /\b(kids?|child(ren)?|cartoon|animation|animated|junior|toddler|pre-?school|cbbc|cbeebies|nick(elodeon)?|disney|boomerang)\b/i,
  sport: /\b(sports?|football|soccer|cricket|rugby|golf|tennis|racing|f1|formula|boxing|ufc|wrestling|nba|nfl|nhl|mlb|olympics?|athletics|darts|snooker|premier league|motogp)\b/i,
  news: /\b(news|weather|current affairs|politics|bulletin|headlines|business|finance|documentary)\b/i,
};

/** Pick a category from the guide's own <category> tag, then the title, then the channel's name/group. */
export function categoryFor(p: EpgProgramme | undefined, ch: LiveChannel): Category {
  return categoryOfText(p?.category, p?.title, `${ch.group} ${ch.name}`);
}

export function categoryOfText(...texts: (string | undefined)[]): Category {
  for (const text of texts) {
    if (!text) continue;
    if (RE.kids.test(text)) return 'kids';
    if (RE.sport.test(text)) return 'sport';
    if (RE.news.test(text)) return 'news';
  }
  return 'entertainment';
}

// ---- online lookup (TVMaze: free, no API key) ---------------------------------

const KEY = 'orbit.art.v2';
const cache = new Map<string, string | null>(); // "source:title" -> image url, or null when not found
let loaded: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const inflight = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();

let tmdbKey = '';
let tmdbRejected = false; // the key was refused: stop asking until it changes
export function setTmdbKey(k: string) {
  k = k.trim();
  if (k !== tmdbKey) {
    tmdbKey = k;
    tmdbRejected = false;
    inflight.clear();
  }
}

function load() {
  return (loaded ??= AsyncStorage.getItem(KEY).then((raw) => {
    if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string | null>)) cache.set(k, v);
  }).catch(() => {}));
}
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(cache))).catch(() => {});
  }, 2000);
}

/** "New: The Simpsons (S12 E4) [HD]" -> "the simpsons" */
export function normaliseTitle(t: string) {
  return t
    .replace(/^\s*(new|final|live|repeat)\s*[:\-]\s*/i, '')
    .replace(/[\[(].*?[\])]/g, ' ')
    .replace(/\b(s\d+\s*e\d+|series \d+|season \d+|ep(isode)? \d+)\b.*$/i, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Names must agree closely, so a loose search hit doesn't put the wrong picture on a programme. */
function closeMatch(found: string, q: string) {
  const name = normaliseTitle(found);
  return name === q || ((name.includes(q) || q.includes(name)) && Math.min(name.length, q.length) / Math.max(name.length, q.length) > 0.7);
}

/** Lookups run one after another, so one that never answers (Wi-Fi dropping mid-request) would stop all artwork until the app restarts. */
export const LOOKUP_TIMEOUT_MS = 8000;
/** The status and parsed JSON body; the time limit covers reading the body too, not just the headers. */
async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; ok: boolean; data: unknown }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    return { status: res.status, ok: res.ok, data: res.ok ? await res.json() : undefined };
  } finally {
    clearTimeout(timer);
  }
}

/** undefined = temporary failure (don't cache); null = definitely nothing found. */
type Found = string | null | undefined;

async function lookupTmdb(q: string, wide = true): Promise<Found> {
  try {
    const bearer = tmdbKey.length > 40; // v4 read-access tokens are long JWTs; v3 keys are 32 hex chars
    const url = `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(q)}&include_adult=false${bearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`}`;
    const res = await fetchJson(url, bearer ? { headers: { Authorization: `Bearer ${tmdbKey}` } } : undefined);
    if (res.status === 401) { tmdbRejected = true; return undefined; }
    if (!res.ok) return undefined;
    const data = res.data as { results?: { media_type: string; name?: string; title?: string; backdrop_path?: string | null; poster_path?: string | null }[] };
    const hit = data.results?.find((r) => (r.media_type === 'tv' || r.media_type === 'movie') && (r.backdrop_path || r.poster_path) && closeMatch(r.name ?? r.title ?? '', q));
    const path = wide ? hit?.backdrop_path ?? hit?.poster_path : hit?.poster_path ?? hit?.backdrop_path;
    return path ? `https://image.tmdb.org/t/p/w500${path}` : null;
  } catch {
    return undefined;
  }
}

async function lookupTvmaze(q: string): Promise<Found> {
  try {
    const res = await fetchJson(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(q)}`);
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    const show = res.data as { name: string; image?: { medium?: string; original?: string } };
    return closeMatch(show.name, q) ? show.image?.medium ?? show.image?.original ?? null : null;
  } catch {
    return undefined;
  }
}

/** Ask one source, using and filling the cache. */
async function ask(source: 'tmdb' | 'tv', q: string, fn: (q: string) => Promise<Found>, shape = ''): Promise<string | null> {
  const k = `${source}${shape}:${q}`;
  if (cache.has(k)) return cache.get(k)!;
  const r = await fn(q);
  if (r === undefined) return null;
  cache.set(k, r);
  save();
  return r;
}

/** The answer if every source that would be asked has already answered (undefined = a lookup is still needed). */
function cached(q: string, wide: boolean): string | null | undefined {
  if (tmdbKey && !tmdbRejected) {
    const t = cache.get(`tmdb${wide ? '' : ':p'}:${q}`);
    if (t === undefined) return undefined;
    if (t) return t;
  }
  return cache.get(`tv:${q}`);
}

/** Resolve artwork for a programme title: TMDB first (when a key is set), then TVMaze. Queued ~2 requests/sec. */
export function findArtwork(title: string, wide = true): Promise<string | null> {
  const q = normaliseTitle(title);
  if (q.length < 3) return Promise.resolve(null);
  const id = `${tmdbKey ? 1 : 0}|${wide ? 'w' : 'p'}|${q}`;
  return (
    inflight.get(id) ??
    (() => {
      const p = load().then(() => {
        // Already known: answer straight away. Only lookups that go to the network wait their turn (and pace themselves),
        // so a screen of cached tiles no longer fills in one picture every half second.
        const known = cached(q, wide);
        if (known !== undefined) return known;
        const run = chain.then(async () => {
          let r: string | null = null;
          if (tmdbKey && !tmdbRejected) r = await ask('tmdb', q, (x) => lookupTmdb(x, wide), wide ? '' : ':p');
          if (!r) r = await ask('tv', q, lookupTvmaze);
          await new Promise((res) => setTimeout(res, 500));
          return r;
        });
        chain = run.catch(() => {});
        return run;
      });
      inflight.set(id, p);
      p.finally(() => inflight.delete(id));
      return p;
    })()
  );
}

/** Artwork for a programme: online image if found, otherwise the category placeholder. */
export function useProgrammeArt(p: EpgProgramme | undefined, ch: LiveChannel): { uri?: string; placeholder: number; category: Category } {
  const { settings } = useApp();
  setTmdbKey(settings.tmdbKey);
  const category = categoryFor(p, ch);
  const title = p?.title;
  const [uri, setUri] = useState<string | undefined>();
  useEffect(() => {
    setUri(undefined);
    // Live sport and news bulletins aren't TV "shows": skip the lookup and use the category art.
    if (!title || category === 'sport' || category === 'news') return;
    let alive = true;
    findArtwork(title).then((u) => alive && u && setUri(u));
    return () => { alive = false; };
  }, [title, category, settings.tmdbKey]);
  return { uri, placeholder: PLACEHOLDERS[category], category };
}

/** Artwork for a plain title (e.g. a recording): online lookup, then the category placeholder. `wide` = 16:9 vs poster. */
export function useTitleArt(title: string | undefined, hint = '', wide = true): { uri?: string; placeholder: number; category: Category } {
  const { settings } = useApp();
  setTmdbKey(settings.tmdbKey);
  const category = categoryOfText(title, hint);
  const [uri, setUri] = useState<string | undefined>();
  useEffect(() => {
    setUri(undefined);
    if (!title || category === 'sport' || category === 'news') return;
    let alive = true;
    findArtwork(title, wide).then((u) => alive && u && setUri(u));
    return () => { alive = false; };
  }, [title, category, wide, settings.tmdbKey]);
  return { uri, placeholder: PLACEHOLDERS[category], category };
}
