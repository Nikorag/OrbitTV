import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteLiveCacheFile, readLiveCacheText, writeLiveCacheText } from './liveCacheFile';
import type { JfSession, MediaServerKind } from './jellyfin';
import type { EpgData } from './xmltv';
import type { LiveChannel } from './m3u';
import { packChannels, unpackChannels } from './channelStore';
import type { TrackPref } from './tracks';
import { AppsChoice, NO_CHOICE } from './apps';
import { IptvSource, LEGACY_SOURCE_ID, migrateLegacySettings } from './sources';

export type Settings = {
  /** Which media server the address below is: Jellyfin, Emby or Plex. */
  serverKind: MediaServerKind;
  jfUrl: string;
  jfUser: string;
  m3uUrl: string;
  epgUrl: string;
  /** Which kind of IPTV provider details to use. */
  iptvSource: 'M3U' | 'Xtream';
  /** Xtream Codes login; when complete it replaces the playlist and guide URLs. */
  xtreamUrl: string;
  xtreamUser: string;
  xtreamPass: string;
  /** Optional TMDB API key (v3 key or v4 read token) for programme artwork. */
  tmdbKey: string;
  refresh: 'Manual' | 'Daily' | 'Weekly';
  groupBy: 'Playlist group' | 'Channel number';
  hideEmpty: 'On' | 'Off';
  directPlay: 'On' | 'Off';
  maxQuality: 'Auto' | '1080p' | '720p';
  /** Offer the next episode near the end of a series episode and start it automatically. */
  autoplayNext: 'On' | 'Off';
  showClock: 'On' | 'Off';
  /** When tuning to a programme that is also in the Jellyfin library, offer to watch it from the start. */
  offerFromStart: 'On' | 'Off';
  /** Ask before tuning a channel that would take a tuner/connection away from a recording in progress. */
  recordingGuard: 'Auto' | '1' | '2' | '3' | '4' | 'Off';
  /** Start the last watched channel in the preview window when the app opens. */
  resumeLast: 'On' | 'Off';
  /** Radarr / Sonarr for "Coming soon" (upcoming films and episodes). */
  radarrUrl: string;
  radarrKey: string;
  sonarrUrl: string;
  sonarrKey: string;
  /** Seerr / Jellyseerr / Overseerr for requesting films and shows. */
  seerrUrl: string;
  seerrKey: string;
  /** Language (a TMDB code like en, en-GB or de) for Seerr search results and titles. */
  seerrLanguage: string;
  /** What the Home hero shows. */
  heroSource: 'Mixed' | 'Jellyfin' | 'On Now';
  /** Publish Orbit to an MQTT broker as a Home Assistant device (see lib/homeAssistant.ts). */
  mqttEnabled: 'On' | 'Off';
  mqttHost: string;
  /** Text, like the other fields the settings editor edits; empty means the default, 1883. */
  mqttPort: string;
  mqttUser: string;
  mqttPass: string;
  /** The device's name in Home Assistant (empty = Orbit). */
  mqttName: string;
};

export const DEFAULT_SETTINGS: Settings = {
  serverKind: 'jellyfin',
  jfUrl: '',
  jfUser: '',
  m3uUrl: '',
  epgUrl: '',
  iptvSource: 'M3U',
  xtreamUrl: '',
  xtreamUser: '',
  xtreamPass: '',
  tmdbKey: '',
  refresh: 'Daily',
  groupBy: 'Playlist group',
  hideEmpty: 'On',
  directPlay: 'On',
  maxQuality: 'Auto',
  autoplayNext: 'On',
  showClock: 'On',
  offerFromStart: 'On',
  recordingGuard: 'Auto',
  resumeLast: 'Off',
  radarrUrl: '',
  radarrKey: '',
  sonarrUrl: '',
  sonarrKey: '',
  seerrUrl: '',
  seerrKey: '',
  seerrLanguage: 'en',
  heroSource: 'Mixed',
  mqttEnabled: 'Off',
  mqttHost: '',
  mqttPort: '1883',
  mqttUser: '',
  mqttPass: '',
  mqttName: 'Orbit',
};

const K = { settings: 'orbit.settings', session: 'orbit.session', favs: 'orbit.favourites', device: 'orbit.deviceId' };

async function getJson<T>(key: string): Promise<T | null> {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export const loadSettings = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...(await getJson<Partial<Settings>>(K.settings)) });
export const loadLastChannel = () => AsyncStorage.getItem('orbit.lastChannel').catch(() => null);
export const saveLastChannel = (id: string) => AsyncStorage.setItem('orbit.lastChannel', id).catch(() => {});

export const saveSettings = (s: Settings) => AsyncStorage.setItem(K.settings, JSON.stringify(s));

export const loadSession = () => getJson<JfSession>(K.session);
export const saveSession = (s: JfSession | null) => (s ? AsyncStorage.setItem(K.session, JSON.stringify(s)) : AsyncStorage.removeItem(K.session));

/** Remembered audio/subtitle languages per series (see tracks.ts). */
export const loadTrackPrefs = async () => (await getJson<Record<string, TrackPref>>('orbit.trackPrefs')) ?? {};
export const saveTrackPref = async (seriesId: string, pref: TrackPref) => {
  const all = await loadTrackPrefs();
  all[seriesId] = pref;
  await AsyncStorage.setItem('orbit.trackPrefs', JSON.stringify(all)).catch(() => {});
};

export const loadFavourites = async () => (await getJson<string[]>(K.favs)) ?? [];
export const saveFavourites = (ids: string[]) => AsyncStorage.setItem(K.favs, JSON.stringify(ids));

export async function deviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(K.device);
  if (existing) return existing;
  const id = 'orbit-' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  await AsyncStorage.setItem(K.device, id);
  return id;
}

// Parsed playlists + guides are too big for AsyncStorage; each source keeps its own file in the cache dir, so
// refreshing (or removing) one never rewrites another.
export type LiveCache = { channels: LiveChannel[]; epg: EpgData | null; m3uUrl: string; epgUrl: string; fetchedAt: number };

/** The legacy single-playlist file belongs to the source migrated from it. */
export const cacheName = (sourceId: string) => (sourceId === LEGACY_SOURCE_ID ? 'orbit-live.json' : `orbit-live-${sourceId}.json`);

export async function loadLiveCache(sourceId: string = LEGACY_SOURCE_ID): Promise<LiveCache | null> {
  try {
    const text = await readLiveCacheText(cacheName(sourceId));
    if (!text) return null;
    const raw = JSON.parse(text) as Omit<LiveCache, 'channels'> & { channels: unknown };
    return { ...raw, channels: unpackChannels(raw.channels) };
  } catch {
    return null;
  }
}

export async function saveLiveCache(sourceId: string, c: LiveCache) {
  try {
    await writeLiveCacheText(JSON.stringify({ ...c, channels: packChannels(c.channels) }), cacheName(sourceId));
  } catch {
    /* cache is best-effort */
  }
}

export const deleteLiveCache = (sourceId: string) => deleteLiveCacheFile(cacheName(sourceId)).catch(() => {});

/** The sources list (order = priority). `null` when the user has never had one saved: the caller migrates. */
export async function loadSources(settings: Settings): Promise<{ sources: IptvSource[]; migrated: boolean }> {
  const saved = await getJson<{ v: 1; sources: IptvSource[] }>('orbit.sources');
  if (saved && Array.isArray(saved.sources)) return { sources: saved.sources, migrated: false };
  return { sources: migrateLegacySettings(settings), migrated: true };
}
export const saveSources = (sources: IptvSource[]) => AsyncStorage.setItem('orbit.sources', JSON.stringify({ v: 1, sources }));

/** Last failure per source, so "last error" survives a restart (the last success is the cache's own timestamp). */
export type SourceMeta = Record<string, { lastError?: string; lastAttemptAt?: number }>;
export const loadSourceMeta = async () => (await getJson<SourceMeta>('orbit.sourceMeta')) ?? {};
export const saveSourceMeta = (m: SourceMeta) => AsyncStorage.setItem('orbit.sourceMeta', JSON.stringify(m)).catch(() => {});

/** The stream a viewer picked per channel (channel id -> the stream entry's id). */
export const loadStreamPrefs = async () => (await getJson<Record<string, string>>('orbit.streamPrefs')) ?? {};
export const saveStreamPrefs = (p: Record<string, string>) => AsyncStorage.setItem('orbit.streamPrefs', JSON.stringify(p)).catch(() => {});

/** Which apps the Apps screen shows beyond the automatic ones, and which automatic ones were removed. */
export const loadApps = async (): Promise<AppsChoice> => ({ ...NO_CHOICE, ...(await getJson<Partial<AppsChoice>>('orbit.apps')) });
export const saveApps = (c: AppsChoice) => AsyncStorage.setItem('orbit.apps', JSON.stringify(c)).catch(() => {});
