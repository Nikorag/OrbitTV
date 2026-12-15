import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { recordingState } from '../lib/recording';
import type { JfTimer } from '../lib/jellyfin';
import { fmtTime } from '../data';
import { colors } from '../theme';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { Chip, Hint, PAD, Title } from './ui';
import { canRecord } from '../lib/mediaServer';

export type Airing = { channel: LiveChannel; prog?: EpgProgramme };

/** What's on now and next on a channel. */
export function nowNext(list: EpgProgramme[], at: number): { now?: EpgProgramme; next?: EpgProgramme } {
  const i = list.findIndex((p) => p.stop > at);
  if (i < 0) return {};
  const cur = list[i];
  return cur.start <= at ? { now: cur, next: list[i + 1] } : { next: cur };
}

/** "Watch Now": every channel with what's on and what's next. Tap a row for Watch / Record. */
export function WatchNow({ onOpen }: { onOpen: (a: Airing) => void }) {
  const { jf, store, programmesFor, favourites, epg, settings } = useApp();
  const [only, setOnly] = useState<'all' | 'favs'>('all');
  const [group, setGroup] = useState('All');
  const [timers, setTimers] = useState<JfTimer[]>([]);
  useEffect(() => { if (jf && canRecord(jf.kind)) jf.timers().then(setTimers, () => {}); }, [jf]);
  const byGroup = settings.groupBy === 'Playlist group';
  const groups = useMemo(() => (byGroup ? ['All', ...store.groups()] : ['All']), [store, byGroup]);
  const activeGroup = groups.includes(group) ? group : 'All';
  const [at] = useState(() => Date.now());
  const favSet = useMemo(() => new Set(favourites), [favourites]);
  const hasGuide = !!epg;

  // With a guide, list the channels that have programmes (a 60,000-channel playlist is mostly without); otherwise list them all.
  // The same list as the TV guide: grouped per Settings > IPTV playlist, optionally hiding channels without guide data.
  const view = useMemo(() => {
    const base = { group: byGroup ? activeGroup : 'All', sort: byGroup ? 'playlist' : 'number', ids: only === 'favs' ? favSet : undefined, cacheKey: `watch:${only}:${only === 'favs' ? favourites.join() : ''}` } as const;
    const all = store.view(base);
    if (settings.hideEmpty === 'On' && hasGuide) {
      const withData = store.view({ ...base, keep: (c) => programmesFor(c).length > 0, cacheKey: `${base.cacheKey}:guide` });
      if (withData.length) return withData; // never hide everything just because ids don't match
    }
    return all;
  }, [store, only, favSet, favourites, hasGuide, programmesFor, byGroup, activeGroup, settings.hideEmpty]);

  return (
    <View style={{ flex: 1 }}>
      <Title>Watch Now</Title>
      {(favourites.length > 0 || groups.length > 1) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, height: 46 }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8, paddingBottom: 12 }}>
          <Chip label="All channels" active={only === 'all' && activeGroup === 'All'} onPress={() => { setOnly('all'); setGroup('All'); }} />
          {favourites.length > 0 && <Chip label="Favourites" active={only === 'favs'} onPress={() => setOnly('favs')} />}
          {groups.filter((g) => g !== 'All').map((g) => <Chip key={g} label={g} active={only === 'all' && activeGroup === g} onPress={() => { setOnly('all'); setGroup(g); }} />)}
        </ScrollView>
      )}
      {view.length === 0 ? (
        <Hint>{store.count === 0 ? 'No channels yet. Add a playlist in Settings.' : only === 'favs' ? 'No favourite channels yet. Open a programme and add its channel.' : 'No guide data yet.'}</Hint>
      ) : (
        <FlatList
          data={view.positions as unknown as number[]}
          keyExtractor={(p) => String(p)}
          initialNumToRender={14}
          windowSize={7}
          getItemLayout={(_d, i) => ({ length: ROW, offset: ROW * i, index: i })}
          renderItem={({ item: pos }) => {
            const c = store.at(pos)!;
            const { now, next } = nowNext(programmesFor(c), at);
            return <Row c={c} now={now} next={next} rec={timers.length > 0 && (now ?? next) ? recordingState(timers, c, (now ?? next)!) : 0} fav={favSet.has(c.id)} onPress={() => onOpen({ channel: c, prog: now ?? next })} />;
          }}
        />
      )}
    </View>
  );
}

const ROW = 78;

function Row({ c, now, next, rec, fav, onPress }: { c: LiveChannel; now?: EpgProgramme; next?: EpgProgramme; rec: 0 | 1 | 2; fav: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, gap: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
      <View style={{ width: 58, alignItems: 'center', gap: 2 }}>
        {c.logo ? <Image source={{ uri: c.logo }} style={{ width: 52, height: 34 }} resizeMode="contain" /> : <T size={13} weight={600} numberOfLines={2} style={{ textAlign: 'center' }}>{c.name}</T>}
        <T size={12} weight={300} color={colors.textSoft}>{fav ? '★ ' : ''}{c.num}</T>
      </View>
      <View style={{ width: 62 }}>
        <T size={15} weight={600}>{now ? fmtTime(now.start) : next ? fmtTime(next.start) : ''}</T>
        {now && next ? <T size={14} weight={300} color={colors.textSoft}>{fmtTime(next.start)}</T> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T size={15} weight={500} numberOfLines={1}>{now?.title ?? next?.title ?? c.name}</T>
        {now && next ? <T size={14} weight={300} color={colors.textSoft} numberOfLines={1}>{next.title}</T> : null}
      </View>
      {rec ? (
        <View style={{ flexDirection: 'row' }}>
          {rec === 2 && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.live, borderWidth: 1.5, borderColor: colors.white, marginRight: -6 }} />}
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.live, borderWidth: 1.5, borderColor: colors.white }} />
        </View>
      ) : null}
    </Pressable>
  );
}
