import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { itemTitle, runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import { colors } from '../theme';
import { Back, Chip, Pill, PAD, safeTop, Sheet, SheetRow } from './ui';

/** A film or show: big picture, title, summary, Play / Resume, and (for a show) its episodes by season. */
export function PhoneDetail({ id, onBack, onPlay }: { id: string; onBack: () => void; onPlay: (item: JfItem, resumeTicks: number) => void }) {
  const { jf } = useApp();
  const [item, setItem] = useState<JfItem | null>(null);
  const [episodes, setEpisodes] = useState<JfItem[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (!jf) return;
    let alive = true;
    setError(null);
    jf.item(id).then(async (it) => {
      if (!alive) return;
      setItem(it);
      if (it.Type === 'Series') {
        const eps = await jf.episodes(it.Id).catch(() => []);
        if (!alive) return;
        setEpisodes(eps);
        const next = eps.find((e) => !e.UserData?.Played) ?? eps[0];
        setSeason(next?.ParentIndexNumber ?? null);
      }
    }, (e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => { alive = false; };
  }, [jf, id, rev]);

  const seasons = useMemo(() => [...new Set(episodes.map((e) => e.ParentIndexNumber ?? 0))].sort((a, b) => a - b), [episodes]);
  if (!jf) return null;
  const resumeAt = (it: JfItem) => it.UserData?.PlaybackPositionTicks ?? 0;
  const target = item?.Type === 'Series' ? (episodes.find((e) => resumeAt(e) > 0) ?? episodes.find((e) => !e.UserData?.Played) ?? episodes[0]) : item;
  const playLabel = !target ? 'Play' : resumeAt(target) > 0 ? 'Resume' : item?.Type === 'Series' ? `Play ${itemTitle(target).split(' · ')[0]}` : 'Play';
  const watched = !!item?.UserData?.Played;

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
              <Pressable accessibilityLabel="More" onPress={() => setMenu(true)} style={{ width: 44, height: 32, borderWidth: 1, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}>
                <T size={18} weight={600}>•••</T>
              </Pressable>
            </View>
            <T size={14} weight={300} color={colors.textSoft}>{[item.Type === 'Series' ? 'Series' : item.ProductionYear, item.Genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</T>
            {item.Overview ? <T size={15} weight={300} style={{ lineHeight: 22 }}>{item.Overview}</T> : null}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {item.RunTimeTicks ? <T size={14} weight={300}>{runtimeLabel(item.RunTimeTicks)}</T> : null}
              {item.OfficialRating ? <Pill label={item.OfficialRating} /> : null}
              {watched ? <Pill label="Watched" /> : null}
            </View>
            <Pressable disabled={!target} onPress={() => target && onPlay(target, resumeAt(target))} style={{ marginTop: 6, height: 50, borderRadius: 25, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', opacity: target ? 1 : 0.5 }}>
              <T size={17} weight={600} color={colors.bgB}>{playLabel}</T>
            </Pressable>
            {item.Type === 'Series' && seasons.length > 0 && (
              <View style={{ marginTop: 14, gap: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {seasons.map((s) => <Chip key={s} label={s === 0 ? 'Specials' : `Season ${s}`} active={s === season} onPress={() => setSeason(s)} />)}
                </ScrollView>
                {episodes.filter((e) => (e.ParentIndexNumber ?? 0) === season).map((e) => (
                  <Pressable key={e.Id} onPress={() => onPlay(e, resumeAt(e))} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
                    <Art uri={jf.landscape(e, 320)} colors={gradFor(e.Name)} style={{ width: 120, aspectRatio: 16 / 9 }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight={500} numberOfLines={2}>{e.IndexNumber != null ? `${e.IndexNumber}. ` : ''}{e.Name}</T>
                      <T size={13} weight={300} color={colors.textSoft}>{[runtimeLabel(e.RunTimeTicks), e.UserData?.Played ? 'Watched' : resumeAt(e) > 0 ? `${Math.round(resumeAt(e) / TICKS / 60)} min in` : undefined].filter(Boolean).join(' · ')}</T>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
      {menu && item && (
        <Sheet onClose={() => setMenu(false)}>
          <SheetRow label={watched ? 'Mark as unwatched' : 'Mark as watched'} onPress={() => { setMenu(false); jf.setPlayed(item.Id, !watched).then(() => setRev((r) => r + 1), () => {}); }} />
          {resumeAt(item) > 0 && <SheetRow label="Clear resume point" onPress={() => { setMenu(false); jf.clearProgress(item.Id).then(() => setRev((r) => r + 1), () => {}); }} />}
          <SheetRow label="Close" onPress={() => setMenu(false)} />
        </Sheet>
      )}
    </View>
  );
}
