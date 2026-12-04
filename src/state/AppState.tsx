import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { dbg } from '../lib/dbg';
import { DEFAULT_SETTINGS, deviceId, loadFavourites, loadLiveCache, loadSession, loadSettings, saveFavourites, saveLiveCache, saveSession, saveSettings, Settings } from '../lib/storage';
import { JfError } from '../lib/jellyfin';
import type { JfItem, JfSession, MediaClient } from '../lib/jellyfin';
import { createClient, signInTo } from '../lib/mediaServer';
import { LiveChannel, parseM3U } from '../lib/m3u';
import { ChannelStore } from '../lib/channelStore';
import { liveUrls } from '../lib/xtream';
import { EpgData, EpgProgramme, fetchText, parseXmltv } from '../lib/xmltv';

export type Status = { kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string };

export type HomeData = { resume: JfItem[]; nextUp: JfItem[]; latestMovies: JfItem[]; latestShows: JfItem[] };

export type AppValue = {
  ready: boolean;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;

  jf: MediaClient | null;
  jfStatus: Status;
  connectJellyfin: (password: string) => Promise<void>;
  disconnectJellyfin: () => void;
  home: HomeData | null;
  homeError: string | null;
  reloadHome: () => void;

  /** The playlist and its indexes: the one copy of the channels. Screens query it instead of copying it. */
  store: ChannelStore;
  /** Same array as `store.all`, for code that only reads small slices. Don't map or filter it per render. */
  channels: readonly LiveChannel[];
  epg: EpgData | null;
  liveStatus: Status;
  refreshLive: () => Promise<void>;
  /** Programmes for a channel (matched by tvg-id, then display-name). */
  programmesFor: (c: LiveChannel) => EpgProgramme[];

  favourites: string[];
  toggleFavourite: (id: string) => void;
};

/** The context itself, exported so stories and tests can provide a fake app (see src/testing). */
export const AppCtx = createContext<AppValue | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};

const EMPTY_STORE = new ChannelStore([]);
const DAY = 24 * 3600 * 1000;
const intervalMs = (r: Settings['refresh']) => (r === 'Daily' ? DAY : r === 'Weekly' ? 7 * DAY : Infinity);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<JfSession | null>(null);
  const [jfStatus, setJfStatus] = useState<Status>({ kind: 'idle' });
  const [home, setHome] = useState<HomeData | null>(null);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [store, setStore] = useState<ChannelStore>(EMPTY_STORE);
  const [epg, setEpg] = useState<EpgData | null>(null);
  const [liveStatus, setLiveStatus] = useState<Status>({ kind: 'idle' });
  const [favourites, setFavourites] = useState<string[]>([]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const jf = useMemo(() => (session ? createClient(session) : null), [session]);

  // ---- boot -----------------------------------------------------------
  useEffect(() => {
    (async () => {
      dbg('boot: loading settings/session/favourites/cache');
      const [s, sess, favs, cache] = await Promise.all([loadSettings(), loadSession(), loadFavourites(), loadLiveCache()]);
      dbg(`boot: loaded; cache=${cache ? `${cache.channels.length} channels, ${cache.epg ? Object.keys(cache.epg.byChannel).length : 0} guide channels` : 'none'}`);
      setSettings(s);
      settingsRef.current = s;
      setSession(sess);
      setFavourites(favs);
      if (sess) setJfStatus({ kind: 'ok', message: `Connected as ${sess.userName}` });
      const urls = liveUrls(s);
      if (cache && cache.m3uUrl === urls.m3uUrl) {
        setStore(new ChannelStore(cache.channels));
        setEpg(cache.epg);
        setLiveStatus({ kind: 'ok', message: `${cache.channels.length} channels` });
      }
      setReady(true);
      // refresh in the background when stale
      if (urls.m3uUrl) {
        const stale = !cache || cache.m3uUrl !== urls.m3uUrl || cache.epgUrl !== urls.epgUrl || Date.now() - cache.fetchedAt > intervalMs(s.refresh);
        dbg(`boot: stale=${stale}`);
        if (stale) refreshLive().catch(() => {});
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  // ---- Jellyfin -------------------------------------------------------
  const loadHome = useCallback(async (client: MediaClient) => {
    try {
      setHomeError(null);
      const [resume, latestMovies, latestShows] = await Promise.all([client.resume(), client.latest('Movie'), client.latest('Series')]);
      const nextUp = await client.nextUp().catch(() => []); // optional: an older server without it just has no row
      setHome({ resume, nextUp, latestMovies, latestShows });
    } catch (e) {
      if (e instanceof JfError && e.status === 401) {
        setSession(null);
        saveSession(null);
        setJfStatus({ kind: 'error', message: 'Session expired. Sign in again.' });
      }
      setHomeError(msg(e));
    }
  }, []);

  useEffect(() => {
    if (jf) loadHome(jf);
    else setHome(null);
  }, [jf, loadHome]);

  const connectJellyfin = useCallback(async (password: string) => {
    const { jfUrl, jfUser, serverKind } = settingsRef.current;
    if (!jfUrl || (!jfUser && serverKind !== 'plex')) {
      setJfStatus({ kind: 'error', message: serverKind === 'plex' ? 'Enter the server address first.' : 'Enter the server address and username first.' });
      return;
    }
    setJfStatus({ kind: 'busy', message: 'Signing in…' });
    try {
      const sess = await signInTo(serverKind, jfUrl, jfUser, password, await deviceId());
      await saveSession(sess);
      setSession(sess);
      update({ jfUrl: sess.baseUrl });
      setJfStatus({ kind: 'ok', message: `Connected as ${sess.userName}` });
    } catch (e) {
      setJfStatus({ kind: 'error', message: msg(e) });
    }
  }, [update]);

  const disconnectJellyfin = useCallback(() => {
    saveSession(null);
    setSession(null);
    setJfStatus({ kind: 'idle' });
  }, []);

  // ---- Live TV --------------------------------------------------------
  const refreshLive = useCallback(async () => {
    const { m3uUrl, epgUrl } = liveUrls(settingsRef.current);
    if (!m3uUrl) {
      setLiveStatus({ kind: 'error', message: 'Set a playlist URL or Xtream login first.' });
      return;
    }
    setLiveStatus({ kind: 'busy', message: 'Loading playlist…' });
    try {
      dbg('refresh: playlist download');
      const chs = parseM3U(await fetchText(m3uUrl));
      dbg(`refresh: playlist parsed, ${chs.length} channels`);
      if (!chs.length) throw new Error('No channels found in playlist');
      setStore(new ChannelStore(chs));
      let guide: EpgData | null = null;
      if (epgUrl) {
        setLiveStatus({ kind: 'busy', message: `${chs.length} channels. Loading guide…` });
        try {
          const wanted = new Set(chs.map((c) => c.tvgId).filter((x): x is string => !!x));
          const now = Date.now();
          dbg('refresh: guide download');
          const xml = await fetchText(epgUrl);
          dbg(`refresh: guide downloaded, ${(xml.length / 1e6).toFixed(1)} MB; parsing`);
          guide = await parseXmltv(xml, {
            from: now - 3 * 3600 * 1000,
            until: now + 36 * 3600 * 1000,
            // without tvg-ids we have to keep everything and match by name
            wanted: wanted.size === chs.length ? wanted : undefined,
          });
        } catch (e) {
          setLiveStatus({ kind: 'error', message: `${chs.length} channels loaded. Guide failed: ${msg(e)}` });
        }
      }
      dbg('refresh: guide parsed');
      setEpg(guide);
      await saveLiveCache({ channels: chs, epg: guide, m3uUrl, epgUrl, fetchedAt: Date.now() });
      dbg('refresh: saved');
      setLiveStatus((s) => (s.kind === 'error' ? s : { kind: 'ok', message: `${chs.length} channels${guide ? `, ${Object.keys(guide.byChannel).length} with guide data` : ''}` }));
    } catch (e) {
      setLiveStatus({ kind: 'error', message: msg(e) });
    }
  }, []);

  const programmesFor = useCallback(
    (c: LiveChannel): EpgProgramme[] => {
      if (!epg) return [];
      const id = (c.tvgId && epg.byChannel[c.tvgId] ? c.tvgId : undefined) ?? epg.names[c.name.toLowerCase()];
      return (id && epg.byChannel[id]) || [];
    },
    [epg],
  );

  // ---- favourites -----------------------------------------------------
  const toggleFavourite = useCallback((id: string) => {
    setFavourites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavourites(next);
      return next;
    });
  }, []);

  const value: AppValue = {
    ready, settings, update,
    jf, jfStatus, connectJellyfin, disconnectJellyfin, home, homeError, reloadHome: () => jf && loadHome(jf),
    store, channels: store.all, epg, liveStatus, refreshLive, programmesFor,
    favourites, toggleFavourite,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
