import AsyncStorage from '@react-native-async-storage/async-storage';
import { readLiveCacheText, writeLiveCacheText } from './liveCacheFile';
import type { JfSession, MediaServerKind } from './jellyfin';
import type { EpgData } from './xmltv';
import type { LiveChannel } from './m3u';
import { packChannels, unpackChannels } from './channelStore';
import type { TrackPref } from './tracks';
import { AppsChoice, NO_CHOICE } from './apps';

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

// Parsed playlist + guide are too big for AsyncStorage; keep them as a file in the cache dir.
export type LiveCache = { channels: LiveChannel[]; epg: EpgData | null; m3uUrl: string; epgUrl: string; fetchedAt: number };

export async function loadLiveCache(): Promise<LiveCache | null> {
  try {
    const text = await readLiveCacheText();
    if (text == null) return null;
    const raw = JSON.parse(text) as Omit<LiveCache, 'channels'> & { channels: unknown };
    return { ...raw, channels: unpackChannels(raw.channels) };
  } catch {
    return null;
  }
}

export async function saveLiveCache(c: LiveCache) {
  try {
    await writeLiveCacheText(JSON.stringify({ ...c, channels: packChannels(c.channels) }));
  } catch {
    /* cache is best-effort */
  }
}

/** Which apps the Apps screen shows beyond the automatic ones, and which automatic ones were removed. */
export const loadApps = async (): Promise<AppsChoice> => ({ ...NO_CHOICE, ...(await getJson<Partial<AppsChoice>>('orbit.apps')) });
export const saveApps = (c: AppsChoice) => AsyncStorage.setItem('orbit.apps', JSON.stringify(c)).catch(() => {});
