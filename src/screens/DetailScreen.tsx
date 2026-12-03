import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Tile } from '../components/molecules/Tile/Tile';
import { FocusStrip } from '../components/molecules/FocusStrip/FocusStrip';
import { Empty } from '../components/molecules/Empty/Empty';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { itemTitle, JfItem, runtimeLabel, TICKS } from '../lib/jellyfin';
import { colors } from '../theme';
import { useComingSoon } from '../lib/useComingSoon';
import { ComingItem, episodeCode, releaseLabel, sameSeries } from '../lib/arr';
import { WatchMenu } from '../components/molecules/WatchMenu/WatchMenu';
import { useTVEventHandler } from '../lib/tv';
import { allPlayed, countUnplayed, isResumable, patchItems, positionOf, withClearedProgress, withPlayed } from '../lib/watchState';

type Props = { id: string; onPlay: (item: JfItem, resumeTicks: number) => void; onSoon: (item: ComingItem) => void };

function Btn({ label, onPress, preferred, onFocusChange }: { label: string; onPress: () => void; preferred?: boolean; onFocusChange?: (f: boolean) => void }) {
  return (
    <Focusable
      onPress={onPress}
      hasTVPreferredFocus={preferred}
      onFocusChange={onFocusChange}
      style={{ height: 48, paddingHorizontal: 28, justifyContent: 'center', borderWidth: 1, borderColor: colors.outline }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      <T size={19} weight={500}>{label}</T>
    </Focusable>
  );
}

export function DetailScreen({ id, onPlay, onSoon }: Props) {
  const { jf, reloadHome } = useApp();
  const [item, setItem] = useState<JfItem | null>(null);
  const [episodes, setEpisodes] = useState<JfItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);
  const [tab, setTab] = useState<'now' | 'soon'>('now');
  const [soonSeason, setSoonSeason] = useState<number | null>(null);
  const coming = useComingSoon();
  const [menu, setMenu] = useState<JfItem | null>(null); // watched-state actions for one episode
  const focusedEp = useRef<JfItem | null>(null);
  const scroller = useRef<any>(null);
  const epsY = useRef(0);
  // Bring the episode strip fully into view when it takes focus; return to the top for the buttons.
  const native = Platform.OS !== 'web'; // the browser preview centres focus itself (webRemote)
  const scrollToEpisodes = () => native && scroller.current?.scrollTo({ y: Math.max(0, epsY.current - 70), animated: true });
  const scrollToTop = () => native && scroller.current?.scrollTo({ y: 0, animated: true });

  useEffect(() => {
    if (!jf) return;
    let alive = true;
    setItem(null);
    setEpisodes([]);
    (async () => {
      try {
        const it = await jf.item(id);
        if (!alive) return;
        setItem(it);
        const seriesId = it.Type === 'Series' ? it.Id : it.Type === 'Episode' ? it.SeriesId : undefined;
        if (seriesId) {
          const eps = await jf.episodes(seriesId);
          if (alive) setEpisodes(eps);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [jf, id]);

  // ---- watched state -----------------------------------------------------
  // Update what's on screen straight away, then tell Jellyfin; put it back if the server refuses.
  const applyWatch = async (ids: string[], serverCall: () => Promise<unknown>, fn: (it: JfItem) => JfItem) => {
    const set = new Set(ids);
    const before = { item, episodes };
    setItem((it) => (it && set.has(it.Id) ? fn(it) : it));
    setEpisodes((list) => patchItems(list, set, fn));
    try {
      await serverCall();
      reloadHome(); // Continue watching may have changed
    } catch {
      setItem(before.item);
      setEpisodes(before.episodes);
      setError(null);
    }
  };
  const markPlayed = (target: JfItem, played: boolean) => applyWatch([target.Id], () => jf!.setPlayed(target.Id, played), (it) => withPlayed(it, played));
  const clearProgress = (target: JfItem) => applyWatch([target.Id], () => jf!.clearProgress(target.Id), withClearedProgress);
  /** A whole series or one season: every episode in it. */
  const markMany = (eps: JfItem[], played: boolean, serverId?: string) =>
    applyWatch(
      [...eps.map((e) => e.Id), ...(serverId ? [serverId] : [])],
      () => (serverId ? jf!.setPlayed(serverId, played) : Promise.all(eps.map((e) => jf!.setPlayed(e.Id, played)))),
      (it) => withPlayed(it, played),
    );

  // Long-press OK (R or O in the browser) on an episode opens its watched-state menu.
  useTVEventHandler((e) => {
    if (e.eventType === 'longSelect' && !menu && focusedEp.current) setMenu(focusedEp.current);
  });

  // Series tabs: episodes grouped by season number; specials (season 0 / none) go under "Other".
  const seasons = useMemo(() => {
    const m = new Map<number, JfItem[]>();
    for (const e of episodes) {
      const n = e.ParentIndexNumber ?? 0;
      (m.get(n) ?? m.set(n, []).get(n)!).push(e);
    }
    const keys = [...m.keys()].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
    return keys.map((k) => ({ n: k, label: k === 0 ? 'Other' : `Series ${k}`, eps: m.get(k)! }));
  }, [episodes]);

  // Upcoming episodes (Sonarr) of this series, grouped by season for the Coming soon tab.
  const soonEps = useMemo(() => (item?.Type === 'Series' ? coming.episodes.filter((e) => sameSeries(e, item)) : []), [item, coming.episodes]);
  const soonSeasons = useMemo(() => {
    const m = new Map<number, ComingItem[]>();
    for (const e of soonEps) (m.get(e.season ?? 0) ?? m.set(e.season ?? 0, []).get(e.season ?? 0)!).push(e);
    return [...m.keys()].sort((a, b) => a - b).map((k) => ({ n: k, label: k === 0 ? 'Other' : `Series ${k}`, eps: m.get(k)! }));
  }, [soonEps]);

  if (!jf) return <Empty title="Not signed in" body="Sign in to Jellyfin in Sources." />;
  if (error) return <Empty title="Could not load" body={error} />;
  if (!item) return <Empty title="Loading…" body="" />;

  const isSeries = item.Type === 'Series';
  // For a series, "Play" resumes the first unfinished episode.
  const target = isSeries ? episodes.find((e) => !e.UserData?.Played) ?? episodes[0] : item;
  const pos = target?.UserData?.PlaybackPositionTicks ?? 0;
  const resumable = pos > 30 * TICKS;
  const art = jf.backdrop(item, 1280) ?? jf.landscape(item, 1280);
  const seriesWatched = isSeries && allPlayed(episodes);
  const watched = isSeries ? seriesWatched : !!item.UserData?.Played;
  const watchBtn = isSeries && !episodes.length ? null : (
    <Btn
      label={isSeries ? (watched ? 'Mark series unwatched' : 'Mark series watched') : watched ? 'Mark as unwatched' : 'Mark as watched'}
      onFocusChange={(f) => f && scrollToTop()}
      onPress={() => (isSeries ? markMany(episodes, !watched, item.Id) : markPlayed(item, !watched))}
    />
  );
  const meta = [item.ProductionYear, item.OfficialRating, runtimeLabel(item.RunTimeTicks), item.Genres?.slice(0, 3).join(', ')].filter(Boolean).join(' · ');

  return (
    <>
    <ScrollView ref={scroller} style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} showsVerticalScrollIndicator={false}>
      <View style={{ width: 960, height: 300, overflow: 'hidden' }}>
        <Art uri={art} colors={gradFor(item.Name)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
        <LinearGradient colors={['rgba(11,54,212,0.1)', colors.heroBlue]} locations={[0.3, 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 36, right: 36, bottom: 8, gap: 8 }}>
          <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>{(item.Type === 'Series' ? 'TV SHOW' : item.Type).toUpperCase()}</T>
          <T size={46} weight={600} numberOfLines={2}>{itemTitle(item)}</T>
          {item.SeriesName && item.Type === 'Episode' ? <T size={18} color={colors.textSoft}>{item.SeriesName}</T> : null}
          <T size={18} color={colors.textSoft}>{meta}</T>
        </View>
      </View>

      <View style={{ paddingHorizontal: 36, paddingTop: 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {target && (
            <Btn
              preferred
              onFocusChange={(f) => f && scrollToTop()}
              label={resumable ? `Resume from ${Math.floor(pos / TICKS / 60)}m` : isSeries ? `Play ${itemTitle(target)}` : 'Play'}
              onPress={() => onPlay(target, resumable ? pos : 0)}
            />
          )}
          {target && resumable && <Btn label="Start over" onFocusChange={(f) => f && scrollToTop()} onPress={() => onPlay(target, 0)} />}
          {watchBtn}
          {!isSeries && resumable && <Btn label="Clear progress" onFocusChange={(f) => f && scrollToTop()} onPress={() => clearProgress(item)} />}
        </View>
        {item.Overview ? <T size={19} weight={300} color="#eef3ff" style={{ lineHeight: 27, maxWidth: 860 }} numberOfLines={5}>{item.Overview}</T> : null}
      </View>

      {(episodes.length > 0 || soonEps.length > 0) && (() => {
        const hasSoon = soonEps.length > 0;
        const showSoon = hasSoon && (tab === 'soon' || episodes.length === 0);
        const firstUnplayed = episodes.find((e) => !e.UserData?.Played) ?? episodes[0];
        const wanted = season ?? firstUnplayed?.ParentIndexNumber ?? 0;
        const cur = seasons.find((x) => x.n === wanted) ?? seasons[0];
        const curSoon = soonSeasons.find((x) => x.n === soonSeason) ?? soonSeasons[0];
        const tabs = showSoon ? soonSeasons : seasons;
        const activeN = showSoon ? curSoon?.n : cur?.n;
        const tabBox = { height: 48, minWidth: 130, paddingHorizontal: 22, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1, borderColor: 'transparent' };
        return (
          <View onLayout={(e) => { epsY.current = e.nativeEvent.layout.y; }}>
            {hasSoon ? (
              // Available now | Coming soon
              <View style={{ flexDirection: 'row', gap: 8, marginLeft: 28, marginTop: 18 }}>
                {(['now', 'soon'] as const).map((t) => {
                  const on = (t === 'soon') === showSoon;
                  return (
                    <Focusable
                      key={t}
                      onFocusChange={(f) => { if (f) { setTab(t); scrollToEpisodes(); } }}
                      onPress={() => setTab(t)}
                      style={{ height: 48, paddingHorizontal: 8, justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' }}
                      focusedStyle={{ backgroundColor: '#0a1f78', borderColor: '#6f95ff' }}
                    >
                      <T size={27} weight={on ? 600 : 400} color={on ? colors.white : colors.textSoft}>{t === 'now' ? 'Available now' : 'Coming soon'}</T>
                    </Focusable>
                  );
                })}
              </View>
            ) : (
              <T size={27} weight={600} style={{ marginLeft: 36, marginTop: 22 }}>Available now</T>
            )}
            <FocusStrip style={{ marginTop: 10, backgroundColor: 'rgba(5,20,110,0.55)' }} contentStyle={{ gap: 8, height: 64, alignItems: 'center', paddingVertical: 0 }}>
              {tabs.map((x) => {
                const on = x.n === activeN;
                return (
                  <Focusable
                    key={x.n}
                    onFocusChange={(f) => { if (f) { (showSoon ? setSoonSeason : setSeason)(x.n); scrollToEpisodes(); } }}
                    onPress={() => (showSoon ? setSoonSeason : setSeason)(x.n)}
                    style={tabBox}
                    focusedStyle={{ backgroundColor: '#0a1f78', borderColor: '#6f95ff' }}
                  >
                    <T size={21} weight={on ? 600 : 400} color={on ? colors.white : colors.textSoft}>{x.label}</T>
                  </Focusable>
                );
              })}
            </FocusStrip>
            <FocusStrip style={{ marginTop: 10 }}>
              {showSoon
                ? curSoon?.eps.map((e) => (
                    <Tile key={e.id} dim width={282} height={158} title={`${episodeCode(e)} - ${e.episodeTitle ?? 'TBA'}`} subtitle={releaseLabel(e.date)} colors={gradFor(e.title)} uri={e.fanart ?? e.poster} onFocusChange={(f) => f && scrollToEpisodes()} onPress={() => onSoon(e)} />
                  ))
                : cur?.eps.map((e) => {
                    const p = e.UserData?.PlaybackPositionTicks ?? 0;
                    const code = `S${e.ParentIndexNumber ?? 0}:E${e.IndexNumber ?? '?'}`;
                    return (
                      <Tile key={e.Id} width={282} height={158} title={`${code} - ${e.Name}`} subtitle={e.UserData?.Played ? 'Watched' : undefined} colors={gradFor(e.Name)} uri={jf.landscape(e)} onFocusChange={(f) => { if (f) { focusedEp.current = e; scrollToEpisodes(); } else if (focusedEp.current?.Id === e.Id) focusedEp.current = null; }} progress={e.RunTimeTicks && p ? p / e.RunTimeTicks : undefined} onPress={() => onPlay(e, p > 30 * TICKS ? p : 0)} onLongPress={() => setMenu(e)} />
                    );
                  })}
            </FocusStrip>
          </View>
        );
      })()}
      <View style={{ height: 24 }} />
    </ScrollView>
      {menu && (() => {
        const m = episodes.find((x) => x.Id === menu.Id) ?? menu; // latest copy
        const seasonEps = episodes.filter((x) => x.ParentIndexNumber === m.ParentIndexNumber);
        const seasonDone = allPlayed(seasonEps);
        const code = `S${m.ParentIndexNumber ?? 0}:E${m.IndexNumber ?? '?'}`;
        return (
          <WatchMenu
            title={`${code} - ${m.Name}`}
            subtitle={m.UserData?.Played ? 'Watched' : isResumable(m) ? `Stopped at ${Math.floor(positionOf(m) / TICKS / 60)}m` : `${countUnplayed(seasonEps)} unwatched in Series ${m.ParentIndexNumber ?? ''}`.trim()}
            actions={[
              { label: m.UserData?.Played ? 'Mark episode as unwatched' : 'Mark episode as watched', onPress: () => markPlayed(m, !m.UserData?.Played) },
              ...(isResumable(m) ? [{ label: 'Clear resume point', onPress: () => clearProgress(m) }] : []),
              { label: `${seasonDone ? 'Mark Series' : 'Mark Series'} ${m.ParentIndexNumber ?? ''} ${seasonDone ? 'unwatched' : 'watched'}`.replace('  ', ' '), onPress: () => markMany(seasonEps, !seasonDone) },
            ]}
            onClose={() => setMenu(null)}
          />
        );
      })()}
    </>
  );
}
