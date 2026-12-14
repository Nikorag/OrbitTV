import { guideFromPlaylist, liveUrls, xtreamReady, xtreamUrls } from './xtream';
import type { LiveUrls } from './xtream';

/**
 * IPTV sources. A source is *configuration plus lifecycle* (where a playlist comes from, whether it is switched on,
 * when it was last refreshed). It is not a channel list: channels live in the unified catalogue (mux.ts) and each
 * keeps references to the streams of the sources that offer it. Source list order is source priority.
 */
export type SourceKind = 'm3u' | 'xtream' | 'iptvorg';

export type IptvSource = {
  id: string;
  kind: SourceKind;
  /** What the viewer calls it (renamable). */
  name: string;
  /** Off = keeps its configuration and cached data on disk but contributes nothing. */
  enabled: boolean;
  /** M3U / IPTV-org: the playlist. Xtream: ignored (built from the login). */
  m3uUrl: string;
  /** XMLTV guide address; '' = none. */
  epgUrl: string;
  /** Also use the guide address the playlist advertises in its #EXTM3U header, when `epgUrl` is empty. */
  epgFromPlaylist?: boolean;
  xtreamUrl?: string;
  xtreamUser?: string;
  xtreamPass?: string;
  /** IPTV-org presets: which dimension and entry of the upstream catalogue this came from. */
  preset?: { kind: string; key: string };
};

/** The one source an existing single-playlist install is migrated into. Its cache file is the old one, so nothing is re-downloaded. */
export const LEGACY_SOURCE_ID = 'default';

export const isIptvOrg = (s: IptvSource) => s.kind === 'iptvorg';

/** The playlist and guide to download for a source ('' playlist = not configured yet). */
export function sourceUrls(s: IptvSource): LiveUrls {
  if (s.kind === 'xtream') {
    const login = { xtreamUrl: s.xtreamUrl ?? '', xtreamUser: s.xtreamUser ?? '', xtreamPass: s.xtreamPass ?? '' };
    return xtreamReady(login) ? xtreamUrls(login) : { m3uUrl: '', epgUrl: '' };
  }
  const m3uUrl = s.m3uUrl.trim();
  return { m3uUrl, epgUrl: s.epgUrl.trim() || (s.kind === 'm3u' ? guideFromPlaylist(m3uUrl) : '') };
}

/** A short readable name for a playlist address. */
export function nameFromUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    const file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '').replace(/\.(m3u8?|php)$/i, '');
    return file && !/^(get|playlist|index)$/i.test(file) ? `${u.hostname} · ${file}` : u.hostname;
  } catch {
    return 'Playlist';
  }
}

let counter = 0;
export function newSourceId(): string {
  counter = (counter + 1) % 1e6;
  return `s${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** Name for a source that doesn't have one, avoiding clashes ("Playlist 2"). */
export function uniqueName(base: string, existing: readonly IptvSource[]): string {
  const taken = new Set(existing.map((s) => s.name));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** The legacy single-source settings, as far as migration needs them. */
export type LegacyIptvSettings = {
  m3uUrl?: string; epgUrl?: string; iptvSource?: 'M3U' | 'Xtream';
  xtreamUrl?: string; xtreamUser?: string; xtreamPass?: string;
};

/**
 * Existing users have one playlist in Settings. Turn it into the first source, keeping every detail (URLs, Xtream
 * login, guide address). Returns [] for someone who never configured one. The old settings fields are left alone,
 * so downgrading still works.
 */
export function migrateLegacySettings(s: LegacyIptvSettings): IptvSource[] {
  const kind: SourceKind = s.iptvSource === 'Xtream' ? 'xtream' : 'm3u';
  const probe = liveUrls({ iptvSource: s.iptvSource ?? 'M3U', m3uUrl: s.m3uUrl ?? '', epgUrl: s.epgUrl ?? '', xtreamUrl: s.xtreamUrl ?? '', xtreamUser: s.xtreamUser ?? '', xtreamPass: s.xtreamPass ?? '' });
  if (!probe.m3uUrl) return [];
  return [{
    id: LEGACY_SOURCE_ID, kind, name: kind === 'xtream' ? 'Xtream provider' : nameFromUrl(s.m3uUrl ?? ''), enabled: true,
    m3uUrl: (s.m3uUrl ?? '').trim(), epgUrl: (s.epgUrl ?? '').trim(),
    ...(kind === 'xtream' ? { xtreamUrl: s.xtreamUrl ?? '', xtreamUser: s.xtreamUser ?? '', xtreamPass: s.xtreamPass ?? '' } : {}),
  }];
}

/** What the app knows about a source's last attempts (kept apart from its configuration). */
export type SourceStatus = {
  kind: 'idle' | 'busy' | 'ok' | 'error';
  message?: string;
  channelCount?: number;
  guideCount?: number;
  /** Last time the playlist was downloaded successfully. */
  lastSuccessAt?: number;
  /** Last time any download was tried. */
  lastAttemptAt?: number;
  /** The last error, kept while a later attempt is running or when cached data is still being served. */
  lastError?: string;
};

/** "3 min ago", "yesterday"... for the status rows. */
export function ago(at: number | undefined, now = Date.now()): string {
  if (!at) return 'never';
  const m = Math.max(0, Math.floor((now - at) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** Summary line for a source row. */
export function statusLine(s: IptvSource, st: SourceStatus | undefined, now = Date.now()): string {
  if (!s.enabled) return 'Off';
  if (!st || st.kind === 'idle') return sourceUrls(s).m3uUrl ? 'Not loaded yet' : 'Not set up';
  if (st.kind === 'busy') return st.message ?? 'Loading…';
  if (st.kind === 'error') return st.channelCount ? `${st.channelCount} channels (cached) · ${st.message}` : st.message ?? 'Failed';
  return `${st.channelCount ?? 0} channels · ${ago(st.lastSuccessAt, now)}`;
}

export function moveSource(list: readonly IptvSource[], id: string, delta: -1 | 1): IptvSource[] {
  const i = list.findIndex((s) => s.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return list.slice();
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
