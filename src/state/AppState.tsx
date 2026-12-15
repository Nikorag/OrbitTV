import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import { dbg } from '../lib/dbg';
import { DEFAULT_SETTINGS, deleteLiveCache, deviceId, loadFavourites, loadLiveCache, loadSession, loadSettings, loadSourceMeta, loadSources, loadStreamPrefs, saveFavourites, saveLiveCache, saveSession, saveSettings, saveSourceMeta, saveSources, Settings, SourceMeta } from '../lib/storage';
import { JfError } from '../lib/jellyfin';
import type { JfItem, JfSession, MediaClient } from '../lib/jellyfin';
import { createClient, signInTo } from '../lib/mediaServer';
import { LiveChannel, m3uGuideUrls, parseM3U, tagSource } from '../lib/m3u';
import { ChannelStore } from '../lib/channelStore';
import { muxChannels } from '../lib/mux';
import { guideLookup, SourceGuide } from '../lib/epgMerge';
import { IptvSource, isIptvOrg, moveSource as moveInList, newSourceId, SourceStatus, sourceUrls, uniqueName } from '../lib/sources';
import { presetError } from '../lib/iptvOrg';
import { expandFavourites, resolveFavourites, toggleFavouriteIds } from '../lib/favourites';
import { streamPrefs } from '../lib/streamChoice';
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

  /** IPTV sources in priority order (first = preferred) and what is known about each one's last refresh. */
  sources: IptvSource[];
  sourceStatus: Record<string, SourceStatus>;
  addSource: (init: Partial<IptvSource> & Pick<IptvSource, 'kind'>) => IptvSource;
  updateSource: (id: string, patch: Partial<IptvSource>) => void;
  removeSource: (id: string) => void;
  moveSource: (id: string, delta: -1 | 1) => void;
  /** Download one source again ('guide': only its guide). Other sources are not touched. */
  refreshSource: (id: string, what?: 'all' | 'guide') => Promise<void>;

  /** The unified channel catalogue (every enabled source, duplicates muxed) and its indexes: the one copy of the channels. Screens query it instead of copying it. */
  store: ChannelStore;
  /** Same array as `store.all`, for code that only reads small slices. Don't map or filter it per render. */
  channels: readonly LiveChannel[];
  /** Truthy when at least one enabled source has guide data (the highest priority one's data). Programmes come from `programmesFor`. */
  epg: EpgData | null;
  /** Overall: with one source, that source's status; with several, a summary where a failed source does not hide the others' channels. */
  liveStatus: Status;
  /** Download every enabled source's playlist and guide again ('guide': keep the playlists, renew only the guides). Calls made while one is running share it. */
  refreshLive: (what?: 'all' | 'guide') => Promise<void>;
  /** Programmes for a channel, from every source's guide (by tvg-id, then display-name) merged by source priority. */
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
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** One source's parsed playlist and guide, held in memory while the source is enabled. */
type SourceData = { channels: LiveChannel[]; epg: EpgData | null; meta: LiveMeta };

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<JfSession | null>(null);
  const [jfStatus, setJfStatus] = useState<Status>({ kind: 'idle' });
  const [home, setHome] = useState<HomeData | null>(null);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [store, setStore] = useState<ChannelStore>(EMPTY_STORE);
  const [guides, setGuides] = useState<SourceGuide[]>([]);
  const [sources, setSources] = useState<IptvSource[]>([]);
  const [statuses, setStatuses] = useState<Record<string, SourceStatus>>({});
  const [rawFavourites, setRawFavourites] = useState<string[]>([]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;
  // What the live refresh needs to see without being re-created.
  const storeRef = useRef(store);
  storeRef.current = store;
  /** Parsed data per enabled source. Kept outside React state: it is large and only the catalogue built from it is rendered. */
  const data = useRef(new Map<string, SourceData>());
  const metaRef = useRef<SourceMeta>({});
  const refreshing = useRef(new Map<string, { p: Promise<void>; what: 'all' | 'guide'; urls: string }>());
  /** When an automatic refresh last ran for each source, so a playlist that keeps failing isn't downloaded again on every check. */
  const autoTried = useRef(new Map<string, { at: number; urls: string }>());

  const jf = useMemo(() => (session ? createClient(session) : null), [session]);

  const setStatus = useCallback((id: string, patch: Partial<SourceStatus>, replace = false) => {
    setStatuses((prev) => ({ ...prev, [id]: replace ? (patch as SourceStatus) : { ...prev[id], kind: 'idle', ...patch } }));
  }, []);

  /** Rebuild the unified catalogue from the enabled sources' data (O(total channels)); only when channels or priorities change. */
  const rebuildCatalogue = useCallback(() => {
    const inputs = sourcesRef.current.filter((s) => s.enabled && data.current.has(s.id)).map((s) => ({ id: s.id, channels: data.current.get(s.id)!.channels }));
    const next = inputs.length ? new ChannelStore(muxChannels(inputs)) : EMPTY_STORE;
    setStore(next);
    storeRef.current = next;
  }, []);

  /** Guides are per source and merged at lookup time, so a guide-only refresh never rebuilds the catalogue. */
  const rebuildGuides = useCallback(() => {
    const gs: SourceGuide[] = [];
    for (const s of sourcesRef.current) {
      const d = s.enabled ? data.current.get(s.id) : undefined;
      if (d?.epg) gs.push({ sourceId: s.id, epg: d.epg });
    }
    setGuides(gs);
  }, []);

  const persistSources = useCallback((list: IptvSource[]) => {
    sourcesRef.current = list;
    setSources(list);
    saveSources(list).catch(() => {});
  }, []);

  /** Bring a source's cached playlist and guide into memory (no network). */
  const loadFromCache = useCallback(async (s: IptvSource): Promise<boolean> => {
    const urls = sourceUrls(s);
    const cache = await loadLiveCache(s.id);
    if (!cache || !urls.m3uUrl || cache.m3uUrl !== urls.m3uUrl || !cache.channels.length) return false;
    const d: SourceData = {
      channels: tagSource(cache.channels, s.id),
      epg: cache.epg,
      meta: { m3uUrl: cache.m3uUrl, epgUrl: cache.epgUrl, fetchedAt: cache.fetchedAt, guideAt: cache.epg?.fetchedAt },
    };
    data.current.set(s.id, d);
    const m = metaRef.current[s.id];
    setStatus(s.id, {
      kind: m?.lastError ? 'error' : 'ok', message: m?.lastError ?? `${cache.channels.length} channels`,
      channelCount: cache.channels.length, guideCount: cache.epg ? Object.keys(cache.epg.byChannel).length : undefined,
      lastSuccessAt: cache.fetchedAt, lastAttemptAt: m?.lastAttemptAt, lastError: m?.lastError,
    }, true);
    return true;
  }, [setStatus]);

  // ---- boot -----------------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        dbg('boot: loading settings/session/favourites');
        const [s, sess, favs, prefs, meta] = await Promise.all([loadSettings(), loadSession(), loadFavourites(), loadStreamPrefs(), loadSourceMeta()]);
        setSettings(s);
        settingsRef.current = s;
        setSession(sess);
        setRawFavourites(favs);
        streamPrefs.load(prefs);
        metaRef.current = meta;
        if (sess) setJfStatus({ kind: 'ok', message: `Connected as ${sess.userName}` });
        // Sources: saved list, or the single playlist from Settings turned into the first source (nothing re-downloaded: it keeps its cache file).
        const { sources: list, migrated } = await loadSources(s);
        if (migrated && list.length) saveSources(list).catch(() => {});
        sourcesRef.current = list;
        setSources(list);
        for (const src of list) if (src.enabled) await loadFromCache(src);
        if (data.current.size) { rebuildCatalogue(); rebuildGuides(); }
        dbg(`boot: ${list.length} sources, ${storeRef.current.count} channels`);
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
    const needsUser = serverKind === 'jellyfin' || serverKind === 'emby';
    if (!jfUrl || (!jfUser && needsUser)) {
      setJfStatus({ kind: 'error', message: needsUser ? 'Enter the server address and username first.' : serverKind === 'm3u' ? 'Enter the playlist address first.' : 'Enter the server address first.' });
      return;
    }
    setJfStatus({ kind: 'busy', message: serverKind === 'm3u' ? 'Loading playlist…' : 'Signing in…' });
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

  // ---- Live TV: one refresh pipeline per source -----------------------
  const noteAttempt = useCallback((id: string, error?: string) => {
    metaRef.current = { ...metaRef.current, [id]: { lastAttemptAt: Date.now(), lastError: error } };
    saveSourceMeta(metaRef.current);
  }, []);

  const runRefresh = useCallback(async (id: string, what: 'all' | 'guide'): Promise<void> => {
    const src = sourcesRef.current.find((x) => x.id === id);
    if (!src) return;
    const { m3uUrl } = sourceUrls(src);
    const prevData = data.current.get(id);
    const have = prevData?.channels.length ?? 0;
    if (!m3uUrl) {
      setStatus(id, { kind: 'error', message: src.kind === 'xtream' ? 'Enter the Xtream server, username and password.' : 'Set a playlist URL first.', channelCount: have || undefined });
      return;
    }
    const prev = prevData?.meta ?? null;
    // Renewing only the guide needs this source's playlist already in memory.
    const guideOnly = what === 'guide' && !!prev && prev.m3uUrl === m3uUrl && have > 0;
    const attemptAt = Date.now();
    setStatus(id, { kind: 'busy', message: guideOnly ? 'Updating guide…' : 'Loading playlist…', channelCount: have || undefined, lastSuccessAt: statusesRef.current[id]?.lastSuccessAt, lastAttemptAt: attemptAt });
    try {
      let chs = prevData?.channels ?? [];
      let headerGuide = prev?.epgUrl && !sourceUrls(src).epgUrl ? prev.epgUrl : '';
      if (!guideOnly) {
        dbg(`refresh[${src.name}]: playlist download`);
        const text = await fetchText(m3uUrl);
        chs = tagSource(parseM3U(text), id);
        dbg(`refresh[${src.name}]: playlist parsed, ${chs.length} channels`);
        if (!chs.length) throw new Error('No channels found in playlist');
        headerGuide = src.epgFromPlaylist ? m3uGuideUrls(text)[0] ?? '' : '';
        await tick(); // let the UI breathe between the download/parse and the guide
      }
      const epgUrl = sourceUrls(src).epgUrl || headerGuide;
      // If the guide can't be downloaded this time, the one already in memory (from the same address) stays:
      // a server hiccup must not blank a guide that still has a day of programmes in it.
      const kept = prev && prev.epgUrl === epgUrl ? prevData?.epg ?? null : null;
      let guide: EpgData | null = epgUrl ? kept : null;
      let guideError: string | null = null;
      if (epgUrl) {
        setStatus(id, { kind: 'busy', message: `${chs.length} channels. Loading guide…`, channelCount: chs.length });
        try {
          const wanted = new Set(chs.map((c) => c.tvgId).filter((x): x is string => !!x));
          const now = Date.now();
          const xml = await fetchText(epgUrl);
          dbg(`refresh[${src.name}]: guide downloaded, ${(xml.length / 1e6).toFixed(1)} MB; parsing`);
          guide = await parseXmltv(xml, {
            from: now - 3 * 3600 * 1000,
            until: now + 36 * 3600 * 1000,
            // without tvg-ids we have to keep everything and match by name
            wanted: wanted.size === chs.length ? wanted : undefined,
          });
        } catch (e) {
          guideError = msg(e);
          dbg(`refresh[${src.name}]: guide failed (${guideError})${kept ? '; keeping the previous guide' : ''}`);
        }
      }
      // Removed or switched off while it was downloading: drop the result rather than bring the source back.
      if (!sourcesRef.current.some((x) => x.id === id && x.enabled)) return;
      const fetchedAt = guideOnly ? prev!.fetchedAt : Date.now();
      const meta: LiveMeta = { m3uUrl, epgUrl, fetchedAt, guideAt: guide?.fetchedAt, guideTriedAt: epgUrl ? Date.now() : undefined };
      data.current.set(id, { channels: chs, epg: guide, meta });
      if (!guideOnly) rebuildCatalogue(); // channels changed
      rebuildGuides();
      await saveLiveCache(id, { channels: chs, epg: guide, m3uUrl, epgUrl, fetchedAt });
      noteAttempt(id, guideError ? `Guide failed: ${guideError}` : undefined);
      const guideCount = guide ? Object.keys(guide.byChannel).length : undefined;
      setStatus(id, guideError
        ? { kind: 'error', message: `${chs.length} channels loaded. Guide failed: ${guideError}${guide ? ' (showing the previous guide)' : ''}`, channelCount: chs.length, guideCount, lastSuccessAt: fetchedAt, lastAttemptAt: attemptAt, lastError: `Guide failed: ${guideError}` }
        : { kind: 'ok', message: `${chs.length} channels${guide ? `, ${guideCount} with guide data` : ''}`, channelCount: chs.length, guideCount, lastSuccessAt: fetchedAt, lastAttemptAt: attemptAt }, true);
    } catch (e) {
      const m = isIptvOrg(src) ? presetError(msg(e)) : msg(e);
      noteAttempt(id, m);
      // The channels already loaded stay in the catalogue: one failing source must not take the lineup down.
      setStatus(id, { kind: 'error', message: m, lastError: m, channelCount: have || undefined, guideCount: statusesRef.current[id]?.guideCount, lastSuccessAt: statusesRef.current[id]?.lastSuccessAt, lastAttemptAt: attemptAt }, true);
    }
  }, [setStatus, rebuildCatalogue, rebuildGuides, noteAttempt]);

  // One refresh per source at a time: the automatic check and "Refresh now" used to be able to run together, and
  // whichever finished last overwrote the other's channels and cache. Different sources refresh independently.
  const refreshSource = useCallback((id: string, what: 'all' | 'guide' = 'all'): Promise<void> => {
    const urlsNow = () => { const s = sourcesRef.current.find((x) => x.id === id); const u = s ? sourceUrls(s) : { m3uUrl: '', epgUrl: '' }; return `${u.m3uUrl}\n${u.epgUrl}`; };
    const start = (): Promise<void> => {
      const run = { p: Promise.resolve(), what, urls: urlsNow() };
      run.p = runRefresh(id, what).finally(() => { if (refreshing.current.get(id) === run) refreshing.current.delete(id); });
      refreshing.current.set(id, run);
      return run.p;
    };
    const cur = refreshing.current.get(id);
    if (!cur) return start();
    // The one in progress already covers this request: share it.
    if (cur.urls === urlsNow() && (cur.what === 'all' || what === 'guide')) return cur.p;
    // It doesn't (the addresses changed, or it is only fetching the guide and "Refresh now" wants both):
    // run again once it has finished, rather than pretending the request was done.
    return cur.p.catch(() => {}).then(() => refreshSource(id, what));
  }, [runRefresh]);

  // Every enabled source, one after the other (one big playlist in memory at a time keeps a TV stick alive).
  const allRefresh = useRef<{ p: Promise<void>; what: 'all' | 'guide' } | null>(null);
  const refreshLive = useCallback((what: 'all' | 'guide' = 'all'): Promise<void> => {
    const cur = allRefresh.current;
    if (cur && (cur.what === 'all' || what === 'guide')) return cur.p;
    const run = { what, p: Promise.resolve() };
    run.p = (async () => {
      if (cur) await cur.p.catch(() => {});
      for (const s of sourcesRef.current) if (s.enabled) await refreshSource(s.id, what);
    })().finally(() => { if (allRefresh.current === run) allRefresh.current = null; });
    allRefresh.current = run;
    return run.p;
  }, [refreshSource]);

  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;

  const refreshIfStale = useCallback(() => {
    const s = settingsRef.current;
    for (const src of sourcesRef.current) {
      if (!src.enabled) continue;
      const u = sourceUrls(src);
      const meta = data.current.get(src.id)?.meta ?? null;
      const stale = liveStaleness(meta, { m3uUrl: u.m3uUrl, epgUrl: u.epgUrl || meta?.epgUrl || '' }, s.refresh, Date.now());
      if (stale === 'none') continue;
      // A failed playlist download leaves everything stale: without this it was fetched again on every check and
      // every return to the foreground (in a browser, every time the tab was looked at).
      const urls = `${u.m3uUrl}\n${u.epgUrl}`;
      const tried = autoTried.current.get(src.id);
      if (stale === 'all' && tried && tried.urls === urls && Date.now() - tried.at < GUIDE_RETRY_AFTER) continue;
      autoTried.current.set(src.id, { at: Date.now(), urls });
      dbg(`live[${src.name}]: stale=${stale}`);
      refreshSource(src.id, stale).catch(() => {});
    }
  }, [refreshSource]);

  // The app can stay open for days on a TV: re-check while it runs and whenever it comes back to the front.
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(refreshIfStale, STALE_CHECK_EVERY);
    const sub = RNAppState.addEventListener('change', (state) => { if (state === 'active') refreshIfStale(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [ready, refreshIfStale]);

  // ---- source management ----------------------------------------------
  const addSource = useCallback((init: Partial<IptvSource> & Pick<IptvSource, 'kind'>): IptvSource => {
    const base: IptvSource = { id: newSourceId(), name: '', enabled: true, m3uUrl: '', epgUrl: '', ...init };
    const src = { ...base, name: uniqueName(base.name || (base.kind === 'xtream' ? 'Xtream provider' : 'Playlist'), sourcesRef.current) };
    persistSources([...sourcesRef.current, src]);
    if (src.enabled && sourceUrls(src).m3uUrl) refreshSource(src.id).catch(() => {});
    return src;
  }, [persistSources, refreshSource]);

  const updateSource = useCallback((id: string, patch: Partial<IptvSource>) => {
    const old = sourcesRef.current.find((x) => x.id === id);
    if (!old) return;
    const next = { ...old, ...patch };
    persistSources(sourcesRef.current.map((x) => (x.id === id ? next : x)));
    const addressChanged = sourceUrls(old).m3uUrl !== sourceUrls(next).m3uUrl || sourceUrls(old).epgUrl !== sourceUrls(next).epgUrl || old.epgFromPlaylist !== next.epgFromPlaylist;
    if (old.enabled && !next.enabled) { data.current.delete(id); rebuildCatalogue(); rebuildGuides(); return; } // off: contributes nothing, keeps its cache and configuration
    if (!old.enabled && next.enabled) {
      // back on: its cached data is enough if it is still fresh, otherwise refresh just this source
      loadFromCache(next).then((ok) => { if (ok) { rebuildCatalogue(); rebuildGuides(); } refreshIfStale(); if (!ok) refreshSource(id).catch(() => {}); });
      return;
    }
    if (next.enabled && addressChanged) refreshSource(id).catch(() => {});
  }, [persistSources, rebuildCatalogue, rebuildGuides, loadFromCache, refreshIfStale, refreshSource]);

  const removeSource = useCallback((id: string) => {
    persistSources(sourcesRef.current.filter((x) => x.id !== id));
    const had = data.current.delete(id);
    deleteLiveCache(id);
    setStatuses((prev) => { const { [id]: _gone, ...rest } = prev; return rest; });
    const { [id]: _m, ...meta } = metaRef.current;
    metaRef.current = meta;
    saveSourceMeta(meta);
    if (had) { rebuildCatalogue(); rebuildGuides(); }
  }, [persistSources, rebuildCatalogue, rebuildGuides]);

  const moveSource = useCallback((id: string, delta: -1 | 1) => {
    persistSources(moveInList(sourcesRef.current, id, delta));
    rebuildCatalogue(); // priority decides which stream is preferred and which source's numbers lead
    rebuildGuides();
  }, [persistSources, rebuildCatalogue, rebuildGuides]);

  /** Overall status for screens that show "the playlist": one source = its own status; several = a summary. */
  const liveStatus: Status = useMemo(() => {
    const on = sources.filter((s) => s.enabled);
    if (on.length === 0) return sources.length ? { kind: 'idle', message: 'All sources are off.' } : { kind: 'idle' };
    if (on.length === 1) { const st = statuses[on[0].id]; return st ? { kind: st.kind, message: st.message } : { kind: 'idle' }; }
    const sts = on.map((s) => statuses[s.id]);
    const busy = sts.some((x) => x?.kind === 'busy');
    const failed = sts.filter((x) => x?.kind === 'error').length;
    const n = store.count;
    if (busy) return { kind: 'busy', message: `Loading ${on.length} sources…` };
    if (n === 0) return failed ? { kind: 'error', message: `No channels: ${failed} of ${on.length} sources failed.` } : { kind: 'idle' };
    return { kind: failed ? 'error' : 'ok', message: `${n} channels from ${on.length} sources${failed ? `; ${failed} had problems` : ''}` };
  }, [sources, statuses, store]);

  const lookup = useMemo(() => guideLookup(guides), [guides]);
  const programmesFor = useCallback((c: LiveChannel): EpgProgramme[] => lookup(c), [lookup]);
  const epg = guides.length ? guides[0].epg : null;

  // ---- favourites -----------------------------------------------------
  // Stored as the ids channels had when they were starred. A muxed channel keeps its members' old ids as aliases, so
  // `favourites` (what screens read) is the stored list resolved to today's channel ids; stored ids that don't
  // resolve (a source switched off) are kept for when they do again.
  const favourites = useMemo(() => resolveFavourites(rawFavourites, store), [rawFavourites, store]);

  // When sources change, starred channels that are now muxed remember all their ids (see favourites.ts).
  useEffect(() => {
    const more = expandFavourites(rawFavourites, store);
    if (more) { setRawFavourites(more); saveFavourites(more).catch(() => {}); }
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFavourite = useCallback((id: string) => {
    setRawFavourites((prev) => {
      const next = toggleFavouriteIds(prev, storeRef.current, id);
      saveFavourites(next).catch(() => {});
      return next;
    });
  }, []);

  const value: AppValue = {
    ready, settings, update,
    jf, jfStatus, connectJellyfin, disconnectJellyfin, home, homeError, reloadHome: () => jf && loadHome(jf),
    sources, sourceStatus: statuses, addSource, updateSource, removeSource, moveSource, refreshSource,
    store, channels: store.all, epg, liveStatus, refreshLive, programmesFor,
    favourites, toggleFavourite,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
