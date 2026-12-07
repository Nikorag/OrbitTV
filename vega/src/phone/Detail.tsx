import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { itemTitle, runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import { allPlayed, countUnplayed, isResumable, patchItems, positionOf, withClearedProgress, withPlayed } from '../lib/watchState';
import { ComingItem, episodeCode, releaseLabel, sameSeries } from '../lib/arr';
import { useComingSoon } from '../lib/useComingSoon';
import { colors } from '../theme';
import { Back, Chip, Pill, PAD, safeTop, Sheet, SheetRow, Thumb } from './ui';

/** A film or show, as on the TV: Play / Resume / Start over, watched controls (film, episode, season, series), seasons and episodes, and a Coming soon tab for episodes Sonarr knows about. */
export function PhoneDetail({ id, onBack, onPlay }: { id: string; onBack: () => void; onPlay: (item: JfItem, resumeTicks: number) => void }) {
  const { jf, reloadHome } = useApp();
  const [item, setItem] = useState<JfItem | null>(null);
  const [episodes, setEpisodes] = useState<JfItem[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [tab, setTab] = useState<'now' | 'soon'>('now');
  const [soonSeason, setSoonSeason] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ title: string; rows: { label: string; run: () => void }[] } | null>(null);
  const coming = useComingSoon();

  useEffect(() => {
    if (!jf) return;
    let alive = true;
    setItem(null); setEpisodes([]); setError(null);
    (async () => {
      try {
        const it = await jf.item(id);
        if (!alive) return;
        setItem(it);
        const seriesId = it.Type === 'Series' ? it.Id : it.Type === 'Episode' ? it.SeriesId : undefined;
        if (seriesId) { const eps = await jf.episodes(seriesId); if (alive) setEpisodes(eps); }
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { alive = false; };
  }, [jf, id]);

  // Update what's on screen straight away, then tell the server; put it back if it refuses.
  const applyWatch = async (ids: string[], serverCall: () => Promise<unknown>, fn: (it: JfItem) => JfItem) => {
    const set = new Set(ids);
    const before = { item, episodes };
    setItem((it) => (it && set.has(it.Id) ? fn(it) : it));
    setEpisodes((list) => patchItems(list, set, fn));
    try { await serverCall(); reloadHome(); } catch { setItem(before.item); setEpisodes(before.episodes); }
  };
  const markPlayed = (t: JfItem, played: boolean) => applyWatch([t.Id], () => jf!.setPlayed(t.Id, played), (it) => withPlayed(it, played));
  const clearProgress = (t: JfItem) => applyWatch([t.Id], () => jf!.clearProgress(t.Id), withClearedProgress);
  const markMany = (eps: JfItem[], played: boolean, serverId?: string) =>
    applyWatch([...eps.map((e) => e.Id), ...(serverId ? [serverId] : [])], () => (serverId ? jf!.setPlayed(serverId, played) : Promise.all(eps.map((e) => jf!.setPlayed(e.Id, played)))), (it) => withPlayed(it, played));

  const seasons = useMemo(() => {
    const m = new Map<number, JfItem[]>();
    for (const e of episodes) { const n = e.ParentIndexNumber ?? 0; (m.get(n) ?? m.set(n, []).get(n)!).push(e); }
    return [...m.keys()].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b)).map((k) => ({ n: k, label: k === 0 ? 'Other' : `Series ${k}`, eps: m.get(k)! }));
  }, [episodes]);
  const soonEps = useMemo(() => (item?.Type === 'Series' ? coming.episodes.filter((e) => sameSeries(e, item)) : []), [item, coming.episodes]);
  const soonSeasons = useMemo(() => {
    const m = new Map<number, ComingItem[]>();
    for (const e of soonEps) (m.get(e.season ?? 0) ?? m.set(e.season ?? 0, []).get(e.season ?? 0)!).push(e);
    return [...m.keys()].sort((a, b) => a - b).map((k) => ({ n: k, label: k === 0 ? 'Other' : `Series ${k}`, eps: m.get(k)! }));
  }, [soonEps]);

  if (!jf) return null;
  const isSeries = item?.Type === 'Series';
  const target = isSeries ? episodes.find((e) => !e.UserData?.Played) ?? episodes[0] : item;
  const pos = positionOf(target ?? undefined);
  const resumable = isResumable(target ?? undefined);
  const seriesWatched = isSeries && allPlayed(episodes);
  const watched = isSeries ? seriesWatched : !!item?.UserData?.Played;
  const playLabel = resumable ? `Resume from ${Math.floor(pos / TICKS / 60)}m` : isSeries && target ? `Play ${itemTitle(target)}` : 'Play';

  const hasSoon = soonEps.length > 0;
  const showSoon = hasSoon && (tab === 'soon' || episodes.length === 0);
  const firstUnplayed = episodes.find((e) => !e.UserData?.Played) ?? episodes[0];
  const wanted = season ?? firstUnplayed?.ParentIndexNumber ?? 0;
  const cur = seasons.find((x) => x.n === wanted) ?? seasons[0];
  const curSoon = soonSeasons.find((x) => x.n === soonSeason) ?? soonSeasons[0];

  const episodeMenu = (m: JfItem) => {
    const seasonEps = episodes.filter((e) => (e.ParentIndexNumber ?? 0) === (m.ParentIndexNumber ?? 0));
    const seasonDone = allPlayed(seasonEps);
    setMenu({
      title: itemTitle(m),
      rows: [
        { label: m.UserData?.Played ? 'Mark episode as unwatched' : 'Mark episode as watched', run: () => markPlayed(m, !m.UserData?.Played) },
        ...(isResumable(m) ? [{ label: 'Clear resume point', run: () => clearProgress(m) }] : []),
        { label: `Mark Series ${m.ParentIndexNumber ?? ''} ${seasonDone ? 'unwatched' : 'watched'}`.replace('  ', ' '), run: () => markMany(seasonEps, !seasonDone) },
      ],
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Art uri={item ? jf.backdrop(item, 900) ?? jf.landscape(item, 900) : undefined} colors={gradFor(item?.Name ?? id)} style={{ width: '100%', aspectRatio: 16 / 9 }}>
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 100 }} />
          <LinearGradient colors={['transparent', colors.bgB]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 }} />
          <View style={{ position: 'absolute', left: 4, top: safeTop }}><Back onPress={onBack} /></View>
        </Art>
        {error ? <T size={16} color={colors.errorText} style={{ padding: PAD }}>{error}</T> : !item ? <T size={16} color={colors.textSoft} style={{ padding: PAD }}>Loading…</T> : (
          <View style={{ paddingHorizontal: PAD, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <T size={28} weight={500} numberOfLines={3} style={{ flex: 1 }}>{item.Name}</T>
              <Pressable accessibilityLabel="More" onPress={() => setMenu({
                title: item.Name,
                rows: [
                  ...(!isSeries || episodes.length ? [{ label: isSeries ? (watched ? 'Mark series unwatched' : 'Mark series watched') : watched ? 'Mark as unwatched' : 'Mark as watched', run: () => (isSeries ? markMany(episodes, !watched, item.Id) : markPlayed(item, !watched)) }] : []),
                  ...(!isSeries && isResumable(item) ? [{ label: 'Clear progress', run: () => clearProgress(item) }] : []),
                ],
              })} style={{ width: 44, height: 32, borderWidth: 1, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}>
                <T size={18} weight={600}>•••</T>
              </Pressable>
            </View>
            <T size={14} weight={300} color={colors.textSoft}>{[isSeries ? 'Series' : item.ProductionYear, item.Genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</T>
            {item.Overview ? <T size={15} weight={300} style={{ lineHeight: 22 }}>{item.Overview}</T> : null}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {item.RunTimeTicks ? <T size={14} weight={300}>{runtimeLabel(item.RunTimeTicks)}</T> : null}
              {item.OfficialRating ? <Pill label={item.OfficialRating} /> : null}
              {watched ? <Pill label="Watched" /> : null}
            </View>
            <Pressable disabled={!target} onPress={() => target && onPlay(target, resumable ? pos : 0)} style={{ marginTop: 6, height: 50, borderRadius: 25, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', opacity: target ? 1 : 0.5 }}>
              <T size={17} weight={600} color={colors.bgB}>{playLabel}</T>
            </Pressable>
            {target && resumable && (
              <Pressable onPress={() => onPlay(target, 0)} style={{ height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}>
                <T size={16} weight={600}>Start over</T>
              </Pressable>
            )}

            {(episodes.length > 0 || hasSoon) && (
              <View style={{ marginTop: 14, gap: 10 }}>
                {hasSoon && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Chip label="Available now" active={!showSoon} onPress={() => setTab('now')} />
                    <Chip label="Coming soon" active={showSoon} onPress={() => setTab('soon')} />
                  </View>
                )}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {(showSoon ? soonSeasons : seasons).map((s) => <Chip key={s.n} label={s.label} active={s.n === (showSoon ? curSoon?.n : cur?.n)} onPress={() => (showSoon ? setSoonSeason(s.n) : setSeason(s.n))} />)}
                </ScrollView>
                {showSoon ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {curSoon?.eps.map((e) => <Thumb key={e.id} style={{ width: '47.8%' }} title={`${episodeCode(e)} - ${e.episodeTitle ?? 'TBA'}`} subtitle={releaseLabel(e.date)} uri={e.fanart ?? e.poster} onPress={() => {}} />)}
                  </View>
                ) : (
                  <>
                    {cur && <T size={13} weight={300} color={colors.textSoft}>{`${countUnplayed(cur.eps)} unwatched`}</T>}
                    {cur?.eps.map((e) => {
                      const p = positionOf(e);
                      return (
                        <Pressable key={e.Id} onPress={() => onPlay(e, p > 30 * TICKS ? p : 0)} onLongPress={() => episodeMenu(e)} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
                          <View>
                            <Art uri={jf.landscape(e, 320)} colors={gradFor(e.Name)} style={{ width: 120, aspectRatio: 16 / 9 }} />
                            {e.RunTimeTicks && p ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(0,0,0,0.5)' }}><View style={{ width: `${Math.min(100, (p / e.RunTimeTicks) * 100)}%`, height: 3, backgroundColor: colors.accent }} /></View> : null}
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <T size={15} weight={500} numberOfLines={2}>{e.IndexNumber != null ? `${e.IndexNumber}. ` : ''}{e.Name}</T>
                            <T size={13} weight={300} color={colors.textSoft}>{[runtimeLabel(e.RunTimeTicks), e.UserData?.Played ? 'Watched' : p > 30 * TICKS ? `Stopped at ${Math.floor(p / TICKS / 60)}m` : undefined].filter(Boolean).join(' · ')}</T>
                          </View>
                          <Pressable accessibilityLabel="Episode options" onPress={() => episodeMenu(e)} hitSlop={8} style={{ width: 36, justifyContent: 'center', alignItems: 'center' }}><T size={18} weight={600}>⋯</T></Pressable>
                        </Pressable>
                      );
                    })}
                  </>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          <T size={15} weight={500} color={colors.textSoft} numberOfLines={1} style={{ padding: PAD, paddingBottom: 8 }}>{menu.title}</T>
          {menu.rows.map((r) => <SheetRow key={r.label} label={r.label} onPress={() => { setMenu(null); r.run(); }} />)}
          <SheetRow label="Close" onPress={() => setMenu(null)} />
        </Sheet>
      )}
    </View>
  );
}
