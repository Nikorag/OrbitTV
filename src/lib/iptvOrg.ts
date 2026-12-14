import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchText } from './xmltv';

/**
 * IPTV-org presets, discovered from the upstream repository rather than listed by hand.
 *
 * The repo publishes PLAYLISTS.md, generated from its data on every build, listing every playlist it serves: by
 * category, language, country (with subdivisions) and region. We read that index, so new countries, languages and
 * categories appear without an app update and removed ones disappear. The result is cached (a week; a stale copy
 * is used when the network or the page layout lets us down) and each preset is the *smallest* playlist for that
 * choice, never the 2.6 MB all-channels list.
 */
export const IPTV_ORG_INDEX_URL = 'https://raw.githubusercontent.com/iptv-org/iptv/master/PLAYLISTS.md';
const PLAYLIST_BASE = 'https://iptv-org.github.io/iptv/';
const CACHE_KEY = 'orbit.iptvorg.catalogue';
export const CATALOGUE_TTL_MS = 7 * 24 * 3600 * 1000;
/** A parse that finds fewer playlists than this means the page changed shape: don't replace a good cache with it. */
const MIN_PRESETS = 20;

export type PresetKind = 'category' | 'language' | 'country' | 'region' | 'subdivision';
export const PRESET_KINDS: { kind: PresetKind; label: string; hint: string }[] = [
  { kind: 'country', label: 'Countries', hint: 'Channels broadcast from a country, e.g. United Kingdom.' },
  { kind: 'region', label: 'Regions', hint: 'Groups of countries, e.g. Europe.' },
  { kind: 'language', label: 'Languages', hint: 'Channels in a language, e.g. English.' },
  { kind: 'category', label: 'Categories', hint: 'Sports, Kids, News, Movies and more.' },
  { kind: 'subdivision', label: 'States and provinces', hint: 'Smaller areas inside a country.' },
];

export type Preset = {
  /** `${kind}:${key}`, unique and stable across catalogue refreshes. */
  id: string;
  kind: PresetKind;
  key: string;
  name: string;
  url: string;
  /** Channel count where the index states one (categories and languages). */
  count?: number;
  flag?: string;
  /** For subdivisions: the country they are in. */
  parent?: string;
};
export type Catalogue = { fetchedAt: number; presets: Preset[] };

const DIR_KIND: Record<string, PresetKind> = { categories: 'category', languages: 'language', countries: 'country', regions: 'region', subdivisions: 'subdivision' };
const FLAG = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const URL_RE = /<code>(https:\/\/iptv-org\.github\.io\/iptv\/(categories|languages|countries|regions|subdivisions)\/([\w-]+)\.m3u)<\/code>/;
const ROW_RE = /<tr><td[^>]*>([^<]+)<\/td><td[^>]*>(\d+)<\/td>/;

/** Read the upstream PLAYLISTS.md into presets. Tolerant: lines it doesn't understand are skipped. */
export function parsePlaylistsIndex(md: string): Preset[] {
  const out: Preset[] = [];
  const seen = new Set<string>();
  let country: string | undefined;
  for (let pos = 0; pos < md.length; ) {
    let eol = md.indexOf('\n', pos);
    if (eol < 0) eol = md.length;
    const line = md.slice(pos, eol);
    pos = eol + 1;
    const u = URL_RE.exec(line);
    if (!u) continue;
    const kind = DIR_KIND[u[2]];
    const key = u[3];
    if (key === 'undefined' || seen.has(`${kind}:${key}`)) continue; // "Undefined" lists channels nobody has classified
    let name: string | undefined, count: number | undefined, flag: string | undefined;
    const row = ROW_RE.exec(line); // category and language tables
    if (row) { name = decode(row[1].trim()); count = parseInt(row[2], 10); }
    else {
      // "- 🇬🇧 United Kingdom <code>…" (countries, regions) and indented subdivisions
      const m = /^\s*-\s+(.*?)\s*<code>/.exec(line);
      if (m) {
        let label = m[1];
        const sp = label.indexOf(' ');
        if (sp > 0 && FLAG.test(label.slice(0, sp))) { flag = label.slice(0, sp); label = label.slice(sp + 1); }
        name = decode(label.trim());
      }
    }
    if (!name) continue;
    if (kind === 'country') country = key;
    seen.add(`${kind}:${key}`);
    out.push({ id: `${kind}:${key}`, kind, key, name, url: u[1], ...(count !== undefined ? { count } : {}), ...(flag ? { flag } : {}), ...(kind === 'subdivision' && country ? { parent: country } : {}) });
  }
  return out;
}

/** The playlist address for a preset, for a catalogue entry that has gone missing from a newer index but was added before. */
export const presetUrl = (kind: PresetKind, key: string) => `${PLAYLIST_BASE}${Object.keys(DIR_KIND).find((d) => DIR_KIND[d] === kind)}/${key}.m3u`;

export const sortPresets = (list: readonly Preset[]) => list.slice().sort((a, b) => a.name.localeCompare(b.name));

export type CatalogueResult = { catalogue: Catalogue | null; /** Served from an old cache because a fresh download failed. */ stale: boolean; error?: string };

async function readCache(): Promise<Catalogue | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const c = raw ? (JSON.parse(raw) as Catalogue) : null;
    return c && Array.isArray(c.presets) && c.presets.length >= MIN_PRESETS ? c : null;
  } catch { return null; }
}

/**
 * The preset catalogue: the cache if it is fresh, else a download (kept for next time). When the download fails
 * (offline, GitHub down, page layout changed) an older cache is returned flagged `stale`; with none, `catalogue` is
 * null and `error` says why.
 */
export async function loadCatalogue(opts: { force?: boolean; now?: number; fetcher?: (url: string) => Promise<string> } = {}): Promise<CatalogueResult> {
  const now = opts.now ?? Date.now();
  const cached = await readCache();
  if (cached && !opts.force && now - cached.fetchedAt < CATALOGUE_TTL_MS) return { catalogue: cached, stale: false };
  try {
    const presets = parsePlaylistsIndex(await (opts.fetcher ?? fetchText)(IPTV_ORG_INDEX_URL));
    if (presets.length < MIN_PRESETS) throw new Error('The IPTV-org playlist index has changed and could not be read');
    const catalogue: Catalogue = { fetchedAt: now, presets };
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(catalogue)).catch(() => {});
    return { catalogue, stale: false };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    return cached ? { catalogue: cached, stale: true, error } : { catalogue: null, stale: false, error };
  }
}

/** Explain a failed preset download in the viewer's terms. */
export function presetError(message: string): string {
  return /HTTP 404/.test(message) ? 'No longer published by IPTV-org. Remove it or pick another.' : message;
}
