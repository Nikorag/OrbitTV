import React, { useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import { colors } from '../theme';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { Chip, Hint, PAD, Title } from './ui';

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
  const { store, programmesFor, favourites, epg } = useApp();
  const [only, setOnly] = useState<'all' | 'favs'>('all');
  const [at] = useState(() => Date.now());
  const favSet = useMemo(() => new Set(favourites), [favourites]);
  const hasGuide = !!epg;

  // With a guide, list the channels that have programmes (a 60,000-channel playlist is mostly without); otherwise list them all.
  const view = useMemo(
    () => store.view({ sort: 'number', ids: only === 'favs' ? favSet : undefined, keep: hasGuide ? (c) => programmesFor(c).length > 0 : undefined, cacheKey: `watch:${only}:${hasGuide}:${only === 'favs' ? favourites.join() : ''}` }),
    [store, only, favSet, favourites, hasGuide, programmesFor],
  );

  return (
    <View style={{ flex: 1 }}>
      <Title>Watch Now</Title>
      {favourites.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8, paddingBottom: 12 }}>
          <Chip label="All channels" active={only === 'all'} onPress={() => setOnly('all')} />
          <Chip label="Favourites" active={only === 'favs'} onPress={() => setOnly('favs')} />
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
            return <Row c={c} now={now} next={next} onPress={() => onOpen({ channel: c, prog: now ?? next })} />;
          }}
        />
      )}
    </View>
  );
}

const ROW = 78;

function Row({ c, now, next, onPress }: { c: LiveChannel; now?: EpgProgramme; next?: EpgProgramme; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, gap: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
      <View style={{ width: 58, alignItems: 'center', gap: 2 }}>
        {c.logo ? <Image source={{ uri: c.logo }} style={{ width: 52, height: 34 }} resizeMode="contain" /> : <T size={13} weight={600} numberOfLines={2} style={{ textAlign: 'center' }}>{c.name}</T>}
        <T size={12} weight={300} color={colors.textSoft}>{c.num}</T>
      </View>
      <View style={{ width: 62 }}>
        <T size={15} weight={600}>{now ? fmtTime(now.start) : next ? fmtTime(next.start) : ''}</T>
        {now && next ? <T size={14} weight={300} color={colors.textSoft}>{fmtTime(next.start)}</T> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T size={15} weight={500} numberOfLines={1}>{now?.title ?? next?.title ?? c.name}</T>
        {now && next ? <T size={14} weight={300} color={colors.textSoft} numberOfLines={1}>{next.title}</T> : null}
      </View>
    </Pressable>
  );
}
