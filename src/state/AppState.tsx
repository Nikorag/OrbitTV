import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import { dbg } from '../lib/dbg';
import { DEFAULT_SETTINGS, deviceId, loadFavourites, loadLiveCache, loadSession, loadSettings, saveFavourites, saveLiveCache, saveSession, saveSettings, Settings } from '../lib/storage';
import { JfError } from '../lib/jellyfin';
import type { JfItem, JfSession, MediaClient } from '../lib/jellyfin';
import { createClient, signInTo } from '../lib/mediaServer';
import { LiveChannel, parseM3U } from '../lib/m3u';
import { ChannelStore } from '../lib/channelStore';
import { liveUrls } from '../lib/xtream';
import { EpgData, EpgProgramme, fetchText, parseXmltv } from '../lib/xmltv';
import { GUIDE_RETRY_AFTER, LiveMeta, liveStaleness, STALE_CHECK_EVERY } from '../lib/liveRefresh';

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
  /** Download the playlist and guide again ('guide': keep the playlist, renew only the guide). Calls made while one is running share it. */
  refreshLive: (what?: 'all' | 'guide') => Promise<void>;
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
  // What the live refresh needs to see without being re-created: the channels and guide in memory and where they came from.
  const storeRef = useRef(store);
  storeRef.current = store;
  const epgRef = useRef(epg);
  epgRef.current = epg;
  const liveMeta = useRef<LiveMeta | null>(null);
  const refreshing = useRef<{ p: Promise<void>; what: 'all' | 'guide'; urls: string } | null>(null);
  /** When an automatic refresh last ran, so a playlist that keeps failing isn't downloaded again on every check. */
  const autoTried = useRef({ at: 0, urls: '' });

  const jf = useMemo(() => (session ? createClient(session) : null), [session]);

  // ---- boot -----------------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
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
          const cached = new ChannelStore(cache.channels);
          setStore(cached);
          storeRef.current = cached;
          setEpg(cache.epg);
          epgRef.current = cache.epg;
          liveMeta.current = { m3uUrl: cache.m3uUrl, epgUrl: cache.epgUrl, fetchedAt: cache.fetchedAt, guideAt: cache.epg?.fetchedAt };
          setLiveStatus({ kind: 'ok', message: `${cache.channels.length} channels` });
        }
      } catch (e) {
        // Storage that can't be read must not leave a blank screen: start with defaults and let Settings show what is missing.
        dbg(`boot: failed (${msg(e)}); starting with defaults`);
      } finally {
        setReady(true);
      }
      refreshIfStale(); // in the background
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next).catch(() => {}); // best-effort: the setting still applies for this session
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
        saveSession(null).catch(() => {});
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
    saveSession(null).catch(() => {});
    setSession(null);
    setJfStatus({ kind: 'idle' });
  }, []);

  // ---- Live TV --------------------------------------------------------
  const runRefresh = useCallback(async (what: 'all' | 'guide') => {
    const { m3uUrl, epgUrl } = liveUrls(settingsRef.current);
    if (!m3uUrl) {
      setLiveStatus({ kind: 'error', message: 'Set a playlist URL or Xtream login first.' });
      return;
    }
    const prev = liveMeta.current;
    // Renewing only the guide needs the playlist it belongs to already in memory.
    const guideOnly = what === 'guide' && !!prev && prev.m3uUrl === m3uUrl && storeRef.current.count > 0;
    setLiveStatus({ kind: 'busy', message: guideOnly ? 'Updating guide…' : 'Loading playlist…' });
    try {
      let chs = storeRef.current.all;
      if (!guideOnly) {
        dbg('refresh: playlist download');
        chs = parseM3U(await fetchText(m3uUrl));
        dbg(`refresh: playlist parsed, ${chs.length} channels`);
        if (!chs.length) throw new Error('No channels found in playlist');
        const next = new ChannelStore(chs);
        setStore(next);
        storeRef.current = next;
      }
      // If the guide can't be downloaded this time, the one already in memory (from the same address) stays:
      // a server hiccup must not blank a guide that still has a day of programmes in it.
      const kept = prev && prev.epgUrl === epgUrl ? epgRef.current : null;
      let guide: EpgData | null = epgUrl ? kept : null;
      let guideError: string | null = null;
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
          dbg('refresh: guide parsed');
        } catch (e) {
          guideError = msg(e);
          dbg(`refresh: guide failed (${guideError})${kept ? '; keeping the previous guide' : ''}`);
        }
      }
      setEpg(guide);
      epgRef.current = guide;
      const fetchedAt = guideOnly ? prev!.fetchedAt : Date.now();
      liveMeta.current = { m3uUrl, epgUrl, fetchedAt, guideAt: guide?.fetchedAt, guideTriedAt: epgUrl ? Date.now() : undefined };
      await saveLiveCache({ channels: chs as LiveChannel[], epg: guide, m3uUrl, epgUrl, fetchedAt });
      dbg('refresh: saved');
      setLiveStatus(
        guideError
          ? { kind: 'error', message: `${chs.length} channels loaded. Guide failed: ${guideError}${guide ? ' (showing the previous guide)' : ''}` }
          : { kind: 'ok', message: `${chs.length} channels${guide ? `, ${Object.keys(guide.byChannel).length} with guide data` : ''}` },
      );
    } catch (e) {
      setLiveStatus({ kind: 'error', message: msg(e) });
    }
  }, []);

  // One refresh at a time: the automatic check and "Refresh now" used to be able to run together, and whichever
  // finished last overwrote the other's channels and cache.
  const refreshLive = useCallback((what: 'all' | 'guide' = 'all'): Promise<void> => {
    const urlsNow = () => { const u = liveUrls(settingsRef.current); return `${u.m3uUrl}\n${u.epgUrl}`; };
    const start = (): Promise<void> => {
      const run = { p: Promise.resolve(), what, urls: urlsNow() };
      run.p = runRefresh(what).finally(() => { if (refreshing.current === run) refreshing.current = null; });
      refreshing.current = run;
      return run.p;
    };
    const cur = refreshing.current;
    if (!cur) return start();
    // The one in progress already covers this request: share it.
    if (cur.urls === urlsNow() && (cur.what === 'all' || what === 'guide')) return cur.p;
    // It doesn't (the addresses changed in Settings, or it is only fetching the guide and "Refresh now" wants both):
    // run again once it has finished, rather than pretending the request was done.
    return cur.p.catch(() => {}).then(() => refreshLive(what));
  }, [runRefresh]);

  const refreshIfStale = useCallback(() => {
    const s = settingsRef.current;
    const stale = liveStaleness(liveMeta.current, liveUrls(s), s.refresh, Date.now());
    if (stale === 'none') return;
    // A failed playlist download leaves everything stale: without this it was fetched again on every check and
    // every return to the foreground (in a browser, every time the tab was looked at).
    const urls = `${liveUrls(s).m3uUrl}\n${liveUrls(s).epgUrl}`;
    if (stale === 'all' && autoTried.current.urls === urls && Date.now() - autoTried.current.at < GUIDE_RETRY_AFTER) return;
    autoTried.current = { at: Date.now(), urls };
    dbg(`live: stale=${stale}`);
    refreshLive(stale).catch(() => {});
  }, [refreshLive]);

  // The app can stay open for days on a TV: re-check while it runs and whenever it comes back to the front.
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(refreshIfStale, STALE_CHECK_EVERY);
    const sub = RNAppState.addEventListener('change', (state) => { if (state === 'active') refreshIfStale(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [ready, refreshIfStale]);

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
      saveFavourites(next).catch(() => {});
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
