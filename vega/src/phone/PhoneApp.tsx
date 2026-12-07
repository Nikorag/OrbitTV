import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { OrbitMark } from '../components/atoms/OrbitMark/OrbitMark';
import { colors } from '../theme';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { Menu, PAD, safeBottom, safeTop, SearchIcon } from './ui';
import { useApp } from '../state/AppState';
import { T } from '../components/atoms/T/T';
import { Airing, WatchNow } from './WatchNow';
import { ProgrammeSheet } from './ProgrammeSheet';
import { PhoneHome } from './Home';
import { PhoneComingSoon } from './ComingSoon';
import { ChannelGuide } from './ChannelGuide';
import type { ComingItem } from '../lib/arr';
import { PhoneLibrary } from './Library';
import { PhoneDetail } from './Detail';
import { PhoneRecordings } from './Recordings';
import { PhoneSearch } from './Search';
import { PhoneSettings } from './Settings';
import { PhonePlayer, PhoneSource } from './Player';
import { useRecordingGuard } from '../hooks/useRecordingGuard';
import { saveLastChannel } from '../lib/storage';

export type PhoneTab = 'watch' | 'home' | 'movies' | 'shows' | 'recordings' | 'search' | 'settings';
const TABS: { key: PhoneTab; label: string }[] = [
  { key: 'watch', label: 'Watch Now' },
  { key: 'home', label: 'Home' },
  { key: 'movies', label: 'Movies' },
  { key: 'shows', label: 'TV Shows' },
  { key: 'recordings', label: 'Recordings' },
  { key: 'search', label: 'Search' },
  { key: 'settings', label: 'Settings' },
];

type Route = { name: 'detail'; id: string } | { name: 'guide'; channel: LiveChannel } | { name: 'soon'; item: ComingItem } | { name: 'player'; source: PhoneSource };

/** The phone layout: a header with a menu and search, one screen at a time, detail pages and the player on top. */
export function PhoneApp({ initialTab = 'watch' }: { initialTab?: PhoneTab }) {
  const [tab, setTab] = useState<PhoneTab>(initialTab);
  const [stack, setStack] = useState<Route[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [airing, setAiring] = useState<Airing | null>(null);
  const guard = useRecordingGuard();
  const { settings } = useApp();
  const [clockNow, setClockNow] = useState(() => new Date());
  useEffect(() => { if (settings.showClock !== 'On') return; const t = setInterval(() => setClockNow(new Date()), 30000); return () => clearInterval(t); }, [settings.showClock]);
  const route = stack[stack.length - 1];
  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const openItem = useCallback((id: string) => push({ name: 'detail', id }), [push]);
  const playItem = useCallback((item: JfItem, resumeTicks: number) => push({ name: 'player', source: { kind: 'vod', item, resumeTicks } }), [push]);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  // Starting a channel can take a stream from a recording that is running: ask first.
  const playChannel = useCallback((channel: LiveChannel) => {
    setAiring(null);
    guard.ask(channel, () => { saveLastChannel(channel.id); push({ name: 'player', source: { kind: 'live', channel } }); });
  }, [push, guard]);
  const zapChannel = useCallback((channel: LiveChannel) => guard.ask(channel, () => { saveLastChannel(channel.id); replace({ name: 'player', source: { kind: 'live', channel } }); }), [replace, guard]);
  const playNext = useCallback((item: JfItem) => replace({ name: 'player', source: { kind: 'vod', item, resumeTicks: item.UserData?.PlaybackPositionTicks ?? 0 } }), [replace]);
  const playFromStart = useCallback((item: JfItem) => replace({ name: 'player', source: { kind: 'vod', item, resumeTicks: 0 } }), [replace]);
  const go = (t: PhoneTab) => { setTab(t); setStack([]); setDrawer(false); setAiring(null); };

  // Back (Android browsers, installed apps): close what is on top, then go to Watch Now.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (airing) { setAiring(null); return true; }
      if (drawer) { setDrawer(false); return true; }
      if (stack.length) { pop(); return true; }
      if (tab !== 'watch') { setTab('watch'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [airing, drawer, stack.length, tab, pop]);

  let body: React.ReactNode;
  if (route?.name === 'detail') body = <PhoneDetail id={route.id} onBack={pop} onPlay={playItem} />;
  else if (route?.name === 'guide') body = <ChannelGuide channel={route.channel} onBack={pop} onOpen={setAiring} />;
  else if (route?.name === 'soon') body = <PhoneComingSoon item={route.item} onBack={pop} />;
  else if (tab === 'home') body = <PhoneHome onOpen={openItem} onOpenSoon={(item) => push({ name: 'soon', item })} onPlayChannel={playChannel} onSettings={() => go('settings')} />;
  else if (tab === 'movies' || tab === 'shows') body = <PhoneLibrary key={tab} kind={tab} onOpen={openItem} />;
  else if (tab === 'recordings') body = <PhoneRecordings onPlay={playItem} onSettings={() => go('settings')} />;
  else if (tab === 'search') body = <PhoneSearch onOpen={openItem} onChannel={playChannel} />;
  else if (tab === 'settings') body = <PhoneSettings />;
  else body = <WatchNow onOpen={setAiring} />;

  const detail = route?.name === 'detail' || route?.name === 'soon' || route?.name === 'guide';
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgB }}>
      <LinearGradient colors={[colors.bgA, colors.bgB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View style={{ paddingTop: detail ? 0 : safeTop, flex: 1 }}>
        {!detail && (
          <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD - 8 }}>
            <Menu onPress={() => setDrawer(true)} />
            {settings.showClock === 'On' ? <T size={16} weight={500}>{clockNow.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</T> : <OrbitMark height={24} />}
            <SearchIcon onPress={() => go('search')} />
          </View>
        )}
        <View style={{ flex: 1, paddingBottom: safeBottom }}>{body}</View>
      </View>

      {airing && <ProgrammeSheet airing={airing} onWatch={() => playChannel(airing.channel)} onGuide={route?.name === 'guide' ? undefined : () => { const channel = airing.channel; setAiring(null); push({ name: 'guide', channel }); }} onClose={() => setAiring(null)} />}

      {drawer && (
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 20, flexDirection: 'row' }}>
          <View style={{ width: '72%', maxWidth: 320, backgroundColor: colors.sideB, paddingTop: safeTop, paddingBottom: safeBottom }}>
            <View style={{ height: 52, justifyContent: 'center', paddingHorizontal: PAD }}><OrbitMark height={24} /></View>
            {TABS.map((t) => (
              <Pressable key={t.key} onPress={() => go(t.key)} style={{ height: 52, justifyContent: 'center', paddingHorizontal: PAD, backgroundColor: t.key === tab && !route ? 'rgba(255,255,255,0.14)' : 'transparent' }}>
                <T size={19} weight={t.key === tab ? 600 : 400}>{t.label}</T>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityLabel="Close menu" onPress={() => setDrawer(false)} style={{ flex: 1, backgroundColor: 'rgba(0,10,50,0.55)' }} />
        </View>
      )}

      {route?.name === 'player' && (
        <PhonePlayer
          key={route.source.kind === 'vod' ? route.source.item.Id : `live:${route.source.channel.id}`}
          source={route.source}
          onExit={pop}
          onPlayNext={playNext}
          onWatchFromStart={playFromStart}
          onSwitchChannel={zapChannel}
        />
      )}
      {guard.dialog}
    </View>
  );
}
