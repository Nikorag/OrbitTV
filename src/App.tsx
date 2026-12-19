import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState, BackHandler, Platform, StatusBar, useWindowDimensions, View } from 'react-native';
import { BACK, useBack } from './lib/back';
import { FocusLayer } from './lib/focusLayer';
import { playbackLifecycle } from './lib/playbackLifecycle';
import { useAppFonts } from './lib/useAppFonts';
import { useAppStartup } from './lib/useAppStartup';
import { Backdrop } from './components/atoms/Backdrop/Backdrop';
import { Sidebar } from './components/organisms/Sidebar/Sidebar';
import { AppProvider, useApp } from './state/AppState';
import { HomeScreen } from './screens/HomeScreen';
import { GuideScreen } from './screens/GuideScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { DetailScreen } from './screens/DetailScreen';
import { PlayerScreen, PlaySource } from './screens/PlayerScreen';
import { SourcesNav, SourcesScreen } from './screens/SourcesScreen';
import { PhoneApp } from './phone/PhoneApp';
import { useIsPhone } from './phone/useIsPhone';
import { SearchScreen } from './screens/SearchScreen';
import { AppsScreen } from './screens/AppsScreen';
import { ComingSoonScreen } from './screens/ComingSoonScreen';
import type { ComingItem } from './lib/arr';
import { FAVOURITES_FILTER, GuideNav, guideFilters } from './components/molecules/GuideNav/GuideNav';
import { RecordingsScreen } from './screens/RecordingsScreen';
import { loadLastChannel, saveLastChannel } from './lib/storage';
import { warmLibraries } from './lib/library';
import { liveStream } from './lib/liveStream';
import { useRecordingGuard } from './hooks/useRecordingGuard';
import { useRecordingNotice } from './hooks/useRecordingNotice';
import { useHomeAssistant } from './hooks/useHomeAssistant';
import type { Command } from './lib/homeAssistant';
import { useTvGuideSync } from './lib/useTvGuideSync';
import { checkRecordingGuard } from './lib/recordingGuard';
import { vodSession } from './lib/vodSession';
import { dbg } from './lib/dbg';
import { gradFor, MenuKey, Preview } from './data';
import type { LiveChannel } from './lib/m3u';
import { playPlan } from './lib/streamChoice';
import { settingsNav } from './lib/settingsNav';
import { IPTV_TREE, nodeAt, pageFor } from './screens/iptvRows';
import type { JfItem } from './lib/jellyfin';
import { colors, H, W } from './theme';
import { LinearGradient } from 'expo-linear-gradient';
import { ContentFocus, ContentFocusContext } from './lib/contentFocus';

type Route = { name: 'detail'; id: string } | { name: 'soon'; item: ComingItem } | { name: 'player'; source: PlaySource };

/** What the sidebar preview plays for a channel: its first-choice stream, with the others as fallbacks. */
const liveTarget = (c: LiveChannel) => { const p = playPlan(c); return { liveUrl: p.url, liveAlternates: p.alternates }; };

export default function App() {
  const onReady = useAppStartup();
  return (
    <AppProvider>
      <Shell onReady={onReady} />
    </AppProvider>
  );
}

let renders = 0;
function Shell({ onReady }: { onReady: () => void }) {
  if (++renders % 25 === 0) dbg(`Shell render #${renders}`);
  const loaded = useAppFonts();
  const { width, height } = useWindowDimensions();
  const app = useApp();
  const readyReported = useRef(false);
  useEffect(() => {
    if (loaded && app.ready && !readyReported.current) { readyReported.current = true; onReady(); }
  }, [loaded, app.ready, onReady]);
  const phone = useIsPhone();
  const guard = useRecordingGuard();
  useTvGuideSync(); // publish channels and guide to the Fire TV Live tab
  const [menu, setMenu] = useState<MenuKey>('home');
  const [stack, setStack] = useState<Route[]>([]);
  const [lastPlayed, setLastPlayed] = useState<Preview | null>(null);
  const [section, setSection] = useState('jellyfin');
  // Settings > IPTV sources is a menu tree: `trail` = branches entered (['iptv', 'sources', ...]; [] = the sections list), `cur` = the highlighted item.
  const [trail, setTrail] = useState<string[]>([]);
  const [cur, setCur] = useState('status');
  const [guideGroup, setGuideGroup] = useState('All');
  const [guideNav, setGuideNav] = useState(false); // sidebar shows the guide's filter menu instead of the main menu
  const [navTick, setNavTick] = useState(0); // bump to remount the filter menu so it takes focus
  const [gridTick, setGridTick] = useState(0); // bump to remount the guide so the grid takes focus
  const [navHidden, setNavHidden] = useState(false); // briefly unmount the filter menu so focus moves to the grid
  const navFocus = useRef(0); // how many filter-menu items hold focus (0 = focus is elsewhere)
  const [zone, setZone] = useState<'menu' | 'content'>('menu');
  const contentFocus = useRef<ContentFocus>({ active: false, taken: false });

  const route = stack[stack.length - 1];
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);

  // What the guide can be narrowed to. With only "All channels" there is no filter menu to show: the guide opens on the grid.
  const filters = guideFilters(app.store.groups(), app.settings.groupBy === 'Playlist group', app.favourites.length > 0);
  const hasFilters = filters.length > 1;
  const activeFilter = filters.includes(guideGroup) ? guideGroup : 'All';

  // Back, once nothing inside the current screen wants it (dialogs, the player and a screen's own sub-pages are asked
  // first: see lib/back). One step at a time: close the page on top; leave a submenu; then return to what is playing;
  // then Home; and on Home, leave the app.
  useBack(BACK.app, () => {
    if (stack.length) {
      pop();
      return true;
    }
    if (menu === 'guide' && guideNav) {
      if (navFocus.current > 0) { setGuideNav(false); setZone('menu'); } // filter menu -> main menu
      else { setZone('menu'); setNavTick((t) => t + 1); setGridTick((t) => t + 1); } // guide -> filter menu (remounting the grid releases its focus)
      return true;
    }
    // Settings is where you set things up, so Back always leaves it for Home, even with something playing
    // (otherwise Back reopened the player, whose Back returned here: a loop).
    if (menu === 'sources') {
      if (settingsNav.back()) return true; // out of a source's own page first
      if (zone === 'content') { // from a page's rows back to the menu beside them
        setZone('menu');
        setNavTick((t) => t + 1);
        return true;
      }
      if (trail.length) { // then up one menu level, highlighting the branch we came out of
        setCur(trail[trail.length - 1]);
        setTrail(trail.slice(0, -1));
        setZone('menu');
        setNavTick((t) => t + 1);
        return true;
      }
      setMenu('home');
      return true;
    }
    // A Jellyfin video is parked (paused, still shown in the preview): Back brings it back full screen.
    if (lastPlayed?.vodItem && vodSession.parked?.id === lastPlayed.vodItem.Id) {
      push({ name: 'player', source: { kind: 'vod', item: lastPlayed.vodItem, resumeTicks: 0 } });
      return true;
    }
    // Something is playing in the preview window: Back from the menu returns to it full screen.
    if (lastPlayed?.channel && liveStream.url) {
      push({ name: 'player', source: { kind: 'live', channel: lastPlayed.channel } });
      return true;
    }
    if (menu !== 'home') {
      setMenu('home');
      return true;
    }
    return false;
  });

  const playChannel = useCallback((c: LiveChannel) => {
    // Tuning a channel can take a stream from a recording that is running: ask first.
    guard.ask(c, () => {
      vodSession.release(app.jf); // a parked film gives way to live TV
      setLastPlayed({ label: `${c.num} ${c.name}`, colors: gradFor(c.name), image: c.logo, ...liveTarget(c), channel: c });
      push({ name: 'player', source: { kind: 'live', channel: c } });
    });
  }, [push, app.jf, guard.ask]);

  const playItem = useCallback((item: JfItem, resumeTicks: number) => {
    setLastPlayed({ label: item.SeriesName ?? item.Name, colors: gradFor(item.Name), image: app.jf?.landscape(item, 400), vodItem: item });
    push({ name: 'player', source: { kind: 'vod', item, resumeTicks } });
  }, [push, app.jf]);

  // Playback has moved Continue watching and Next up, so refresh Home when leaving a video.
  const reloadHomeRef = useRef(app.reloadHome);
  reloadHomeRef.current = app.reloadHome;

  // Leaving a video returns to wherever it was started from (the film's page, the recording, the search results),
  // exactly as it was left; the video stays parked, paused, in the preview. Home is refreshed underneath, since
  // playback has moved Continue watching and Next up.
  const leavePlayer = useCallback(() => setStack((s) => s.filter((r) => r.name !== 'player')), []);
  const exitVod = useCallback(() => {
    reloadHomeRef.current();
    leavePlayer();
  }, [leavePlayer]);

  // A recording is about to start and needs the stream we are watching: switch to it, or stop watching.
  const notice = useRecordingNotice({
    channel: lastPlayed?.channel,
    onSwitch: (c) => {
      setLastPlayed({ label: `${c.num} ${c.name}`, colors: gradFor(c.name), image: c.logo, ...liveTarget(c), channel: c });
      if (route?.name === 'player' && route.source.kind === 'live') setStack((s) => [...s.slice(0, -1), { name: 'player', source: { kind: 'live', channel: c } }]);
      else push({ name: 'player', source: { kind: 'live', channel: c } });
    },
    onStop: () => {
      liveStream.stop();
      setLastPlayed(null);
      leavePlayer();
    },
  });

  // Home Assistant (over MQTT, if set up in Settings): what is playing goes out, and its Play / Pause / Stop buttons come in.
  // A library video is paused rather than stopped: leaving it any other way than Back would skip saving where it was.
  const videoOnScreen = route?.name === 'player' && route.source.kind === 'vod';
  const haCommand = (c: Command) => {
    const lp = lastPlayed;
    const video = !!lp?.vodItem && (videoOnScreen || vodSession.parked?.id === lp.vodItem.Id);
    if (c === 'play') {
      if (video) vodSession.play();
      else if (lp?.channel && !liveStream.url) {
        const ch = lp.channel;
        checkRecordingGuard(app.jf, app.settings.recordingGuard, ch).then((r) => { if (!r.block) { const t = liveTarget(ch); liveStream.play(t.liveUrl, t.liveAlternates); } });
      }
    } else if (video) vodSession.pause();
    else { // live TV cannot be paused: Pause and Stop both stop it (Play brings the channel back)
      liveStream.stop();
      if (route?.name === 'player' && route.source.kind === 'live') leavePlayer();
    }
  };
  useHomeAssistant({ lastPlayed, videoOnScreen, onCommand: haCommand });

  // Up next: swap the finished episode for the next one in place (no stack growth, no menu in between).
  const playNext = useCallback((item: JfItem) => {
    const p = item.UserData?.PlaybackPositionTicks ?? 0;
    setLastPlayed({ label: item.SeriesName ?? item.Name, colors: gradFor(item.Name), image: app.jf?.landscape(item, 400), vodItem: item });
    setStack((s) => [...s.slice(0, -1), { name: 'player', source: { kind: 'vod', item, resumeTicks: p > 30 * 10_000_000 ? p : 0 } }]);
  }, [app.jf]);

  // Watch from start: swap the live channel for the library copy (or recording) in place.
  const playFromStart = useCallback((item: JfItem) => {
    setLastPlayed({ label: item.SeriesName ?? item.Name, colors: gradFor(item.Name), image: app.jf?.landscape(item, 400), vodItem: item });
    setStack((s) => [...s.slice(0, -1), { name: 'player', source: { kind: 'vod', item, resumeTicks: 0 } }]);
  }, [app.jf]);

  const open = useCallback((id: string) => push({ name: 'detail', id }), [push]);
  const openSoon = useCallback((item: ComingItem) => push({ name: 'soon', item }), [push]);
  /** OK on a branch of the Settings menu: go into it and show its first page. */
  const enterBranch = useCallback((key: string) => {
    const rel = trail.slice(1);
    const node = trail.length ? nodeAt(rel, key) : undefined;
    setTrail([...trail, key]);
    setCur(trail.length ? node?.children?.[0]?.key ?? key : IPTV_TREE[0].key);
  }, [trail]);
  /** Jump the Settings menu (e.g. to the list after adding a source). */
  const goIptv = useCallback((rel: string[], key: string) => { setTrail(['iptv', ...rel]); setCur(key); setNavTick((t) => t + 1); }, []);
  const goSources = useCallback(() => { setStack([]); setMenu('sources'); }, []);
  const select = useCallback((k: MenuKey) => {
    if (k === 'quit') { BackHandler.exitApp(); return; }
    // Two screens have a menu of their own beside them, and open on it: the guide's channel filters (when there is more
    // than one to choose from) and Settings' sections. Every other screen hands focus straight to its content.
    const submenu = (k === 'guide' && hasFilters) || k === 'sources';
    contentFocus.current = { active: !submenu && k !== 'guide', taken: false };
    setZone(submenu ? 'menu' : 'content');
    if (submenu) { navFocus.current = 0; setNavTick((t) => t + 1); }
    setStack([]);
    setMenu(k);
    setGridTick((t) => t + 1); // remount so the screen's first focusable takes focus, even when re-selecting the current page
    setGuideNav(k === 'guide' && hasFilters);
  }, [hasFilters]);
  /** OK on a Settings section or page in the left-hand menu: move into its rows. */
  const enterPage = useCallback(() => {
    contentFocus.current = { active: true, taken: false };
    setZone('content');
    setGridTick((t) => t + 1);
  }, []);

  // Remember the last live channel; optionally restore it (in the preview) on startup.
  const lastId = lastPlayed?.channel?.id;
  useEffect(() => { if (lastId) saveLastChannel(lastId); }, [lastId]);

  // Nothing plays while the app is not in front, and nothing is left loaded once its screens are gone. Both players
  // are driven from here through playbackLifecycle, so it holds whichever screen is showing (or none): going to the
  // background silences them and keeps them silent; coming back rejoins the channel at the live edge and redraws a
  // film's frame. 'inactive' alone (a system overlay) is ignored.
  const jfRef = useRef(app.jf);
  jfRef.current = app.jf;
  useEffect(() => {
    playbackLifecycle.sync(RNAppState.currentState !== 'background');
    const sub = RNAppState.addEventListener('change', (next) => {
      if (next === 'background') playbackLifecycle.background();
      else if (next === 'active') playbackLifecycle.foregrounded();
    });
    return () => {
      sub.remove();
      // The screen tree is being torn down (Android destroyed the activity: held Back, swiped away, or reclaimed).
      // The JavaScript runtime can outlive it, and with it the players, so they are emptied and released here.
      vodSession.release(jfRef.current);
      playbackLifecycle.shutdown();
    };
  }, []);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !app.ready || !app.channels.length) return;
    restored.current = true;
    if (app.settings.resumeLast !== 'On') return;
    loadLastChannel().then((id) => {
      const c = id ? app.store.get(id) : undefined;
      // Restoring starts the preview stream, so it must not take one from a recording either.
      if (c) checkRecordingGuard(app.jf, app.settings.recordingGuard, c).then((r) => {
        if (!r.block) setLastPlayed((p) => p ?? { label: `${c.num} ${c.name}`, colors: gradFor(c.name), image: c.logo, ...liveTarget(c), channel: c });
      });
    });
  }, [app.ready, app.store, app.settings.resumeLast]);

  // Fetch the movie/TV listings and artwork in the background once signed in.
  useEffect(() => {
    if (!app.jf) return;
    let cancelled = false;
    const id = setTimeout(() => warmLibraries(app.jf!, () => cancelled), 1500);
    return () => { cancelled = true; clearTimeout(id); };
  }, [app.jf]);

  if (!loaded || !app.ready) return <View style={{ flex: 1, backgroundColor: colors.bgB }} />;
  // A narrow browser window (the iPhone PWA) gets the phone layout instead of the scaled 1280x720 TV stage.
  if (phone) return <PhoneApp />;

  const first = app.channels[0];
  // The parked film shows in the preview on every page beside the menu (leaving the player returns to the page it was
  // started from, not always Home); the player itself has no menu.
  const vodParked = route?.name !== 'player' && !!lastPlayed?.vodItem && vodSession.parked?.id === lastPlayed.vodItem.Id;
  const preview: Preview = lastPlayed ? { ...lastPlayed, vodParked } : (first ? { label: `${first.num} ${first.name}`, colors: gradFor(first.name), image: first.logo, channel: first } : { label: 'orbit', colors: [colors.focusBg, '#061a6e'] });

  // Layout is authored at 1280x720; scale it to the actual screen.
  // Fit the stage inside the window; when the window is only slightly off 16:9, fill it instead
  // (trimming a sliver of the edges) so there are no gutters.
  const fit = Math.min(width / W, height / H);
  const fill = Math.max(width / W, height / H);
  const stretch = fill / fit <= 1.12; // window close to 16:9: stretch a touch rather than crop or letterbox
  const scaleX = stretch ? width / W : fit;
  const scaleY = stretch ? height / H : fit;
  const stage = {
    position: 'absolute' as const,
    left: 0,
    top: 0,
    width: W,
    height: H,
    // 'clip', unlike 'hidden', can't be scrolled by the browser either: focusing something wider or lower than the
    // stage used to slide the whole page (sidebar included) sideways or up, exposing the gutters.
    overflow: (Platform.OS === 'web' ? 'clip' : 'hidden') as 'hidden',
    transform: [{ translateX: width / 2 - W / 2 }, { translateY: height / 2 - H / 2 }, { scaleX }, { scaleY }],
  };

  let content: React.ReactNode;
  if (menu === 'guide') content = <GuideScreen group={activeFilter === FAVOURITES_FILTER ? 'All' : activeFilter} favouritesOnly={activeFilter === FAVOURITES_FILTER} focusGrid={zone === 'content'} onPlay={playChannel} onGoSources={goSources} />;
  else if (menu === 'recordings') content = <RecordingsScreen onOpen={open} onPlay={playItem} onGoSources={goSources} />;
  else if (menu === 'search') content = <SearchScreen onOpen={open} onPlay={playChannel} />;
  else if (menu === 'apps') content = <AppsScreen />;
  else if (menu === 'sources') content = <SourcesScreen section={section} page={section === 'iptv' ? pageFor(trail.slice(1), trail.length ? cur : 'status') : undefined} navigate={goIptv} onRowFocus={() => setZone('content')} />;
  else if (menu === 'movies' || menu === 'shows') content = <LibraryScreen kind={menu} onOpen={open} onGoSources={goSources} />;
  else content = <HomeScreen onOpen={open} onOpenSoon={openSoon} onPlayChannel={playChannel} onGoSources={goSources} />;

  // The 16:9 stage is letterboxed in other window shapes: paint the gutters to continue the page
  // (gradient + sidebar column) instead of leaving flat bars. The player's gutters are plain black.
  const inPlayer = route?.name === 'player';
  const pages = stack.filter((r): r is Exclude<Route, { name: 'player' }> => r.name !== 'player');
  const offX = (width - W * scaleX) / 2;
  const offY = (height - H * scaleY) / 2;
  return (
    <View style={{ flex: 1, backgroundColor: inPlayer ? '#000' : colors.bgB }}>
      <StatusBar hidden />
      {!inPlayer && (
        <>
          <LinearGradient colors={[colors.bgA, colors.bgB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
          {offY > 0.5 && (
            <>
              <View style={{ position: 'absolute', left: offX, width: 320 * scaleX, top: 0, height: offY + 1, backgroundColor: colors.sideA }} />
              <View style={{ position: 'absolute', left: offX, width: 320 * scaleX, bottom: 0, height: offY + 1, backgroundColor: colors.sideB }} />
            </>
          )}
        </>
      )}
      <View style={stage}>
        {/* The browsing stack: the menu screen, then any pages opened on top of it. Only the top one shows; the ones
            beneath stay mounted but hidden, so Back finds them as they were (see FocusLayer). The player covers them all. */}
        {!inPlayer && <Backdrop disc2Top={menu === 'home' ? 150 : 120} />}
        <ContentFocusContext.Provider value={contentFocus}>
          <FocusLayer key={`${menu}:${gridTick}`} visible={!inPlayer && pages.length === 0}>{content}</FocusLayer>
          {pages.map((r, i) => (
            <FocusLayer key={`${menu}:${gridTick}:${i}:${r.name === 'detail' ? r.id : r.item.id}`} visible={!inPlayer && i === pages.length - 1}>
              {r.name === 'detail' ? <DetailScreen id={r.id} onPlay={playItem} onSoon={openSoon} /> : <ComingSoonScreen item={r.item} />}
            </FocusLayer>
          ))}
        </ContentFocusContext.Provider>
        {route?.name === 'player' ? (
          <PlayerScreen
            key={route.source.kind === 'vod' ? route.source.item.Id : `live:${route.source.channel.id}`}
            source={route.source}
            onExit={route.source.kind === 'vod' ? exitVod : leavePlayer}
            onPlayNext={playNext}
            onWatchFromStart={playFromStart}
            onChannelChange={(c) => setLastPlayed({ label: `${c.num} ${c.name}`, colors: gradFor(c.name), image: c.logo, ...liveTarget(c), channel: c })}
          />
        ) : (
          <Sidebar active={menu} onSelect={select} preview={preview} preferMenu={zone === 'menu'} showClock={app.settings.showClock === 'On'}>
            {menu === 'sources' && !route ? <SourcesNav key={`${navTick}:${trail.join('/')}`} section={section} onSection={(k) => { setSection(k); setZone('menu'); }} trail={trail} cur={cur} onCur={(k) => { setCur(k); setZone('menu'); }} onEnter={enterBranch} onOpenPage={enterPage} preferNav={zone === 'menu'} /> : menu === 'guide' && guideNav && !route ? <GuideNav key={navTick} hidden={navHidden} preferNav={zone === 'menu'} group={activeFilter} onGroup={(g) => { setGuideGroup(g); setZone('content'); setGridTick((t) => t + 1); navFocus.current = 0; setNavHidden(true); setTimeout(() => setNavHidden(false), 250); }} onFocusIn={(f) => { navFocus.current = Math.max(0, navFocus.current + (f ? 1 : -1)); }} /> : undefined}
          </Sidebar>
        )}
        {guard.dialog}
        {notice.dialog}
      </View>
    </View>
  );
}
