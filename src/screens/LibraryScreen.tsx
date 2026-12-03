import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, View } from 'react-native';
import { Tile } from '../components/molecules/Tile/Tile';
import { Empty } from '../components/molecules/Empty/Empty';
import { HeroBanner, HeroInfo, HERO_H } from '../components/organisms/HeroBanner/HeroBanner';
import { RecTile } from '../components/molecules/RecTile/RecTile';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { JellyfinClient, runtimeLabel } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import { cachedLibrary, Loaded, loadMoreLibrary, prefetchPosters } from '../lib/library';

export type LibraryKind = 'movies' | 'shows';

const QUERY: Record<LibraryKind, { title: string; types: string; maxRating?: string }> = {
  movies: { title: 'Movies', types: 'Movie' },
  shows: { title: 'TV shows', types: 'Series' },
};

const COLS = 3; // landscape tiles, three to a row (same as Recordings)
const CARD_W = 282;
const CARD_H = 158;
const GAP = 16;
const ROW_H = CARD_H + GAP; // every row is the same height, so the list can jump to any offset without measuring
const PAD_TOP = 12;
const PAD_BOTTOM = 30;

/**
 * The TV version of the grid. Android's own scroll-to-focus jumps instantly, so any scrolling we add on top of it
 * produced a visible jump on every row. Here nothing scrolls natively: the rows live in a view that is moved by one
 * smooth animation, and the focused row is kept vertically centred (the first row rests at the top). Only the rows
 * around the cursor are mounted, which is all the D-pad can reach in one move.
 */
function TvGrid({ items, onNearEnd, renderTile }: { items: JfItem[]; onNearEnd: () => void; renderTile: (item: JfItem, onFocus: () => void) => React.ReactElement }) {
  const rows = Math.ceil(items.length / COLS);
  const offset = useRef(new Animated.Value(0)).current;
  const viewH = useRef(560);
  const shown = useRef(0);
  const [near, setNear] = useState(0); // the row the cursor is on; rows around it are mounted
  const contentH = PAD_TOP + rows * ROW_H + PAD_BOTTOM;

  const focusRow = (row: number) => {
    setNear(row);
    const mid = PAD_TOP + row * ROW_H + CARD_H / 2;
    const max = Math.max(0, contentH - viewH.current);
    const target = row === 0 ? 0 : Math.min(max, Math.max(0, mid - viewH.current / 2));
    if (Math.abs(target - shown.current) > 0.5) {
      shown.current = target;
      Animated.timing(offset, { toValue: -target, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    if (row >= rows - 4) onNearEnd();
  };

  const first = Math.max(0, near - 3);
  const last = Math.min(rows - 1, near + 4);
  const out: React.ReactNode[] = [];
  for (let r = first; r <= last; r++) {
    out.push(
      <View key={r} style={{ position: 'absolute', left: 12, top: PAD_TOP + r * ROW_H, height: CARD_H, flexDirection: 'row', gap: GAP }}>
        {items.slice(r * COLS, r * COLS + COLS).map((it) => (
          <React.Fragment key={it.Id}>{renderTile(it, () => focusRow(r))}</React.Fragment>
        ))}
      </View>,
    );
  }
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }}>
      <Animated.View style={{ height: contentH, transform: [{ translateY: offset }] }}>{out}</Animated.View>
    </View>
  );
}

function heroFor(it: JfItem, jf: JellyfinClient, kind: LibraryKind): HeroInfo {
  return {
    label: kind === 'movies' ? 'FILM' : 'SERIES',
    title: it.Name,
    meta: [it.ProductionYear, runtimeLabel(it.RunTimeTicks), it.OfficialRating, it.Genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · '),
    overview: it.Overview,
    jfUri: jf.backdrop(it, 800) ?? jf.landscape(it, 800),
    lookup: it.Name,
  };
}

export function LibraryScreen({ kind, onOpen, onGoSources }: { kind: LibraryKind; onOpen: (id: string) => void; onGoSources: () => void }) {
  const { jf } = useApp();
  const q = QUERY[kind];
  const key = { types: q.types, maxRating: q.maxRating };
  const [data, setData] = useState<Loaded | null>(() => (jf ? cachedLibrary(jf, key) ?? null : null));
  const [error, setError] = useState<string | null>(null);
  const loadingMore = useRef(false);
  const [hero, setHero] = useState<HeroInfo | null>(null);

  // First page.
  useEffect(() => {
    if (!jf) return;
    let alive = true;
    setError(null);
    const have = cachedLibrary(jf, key);
    if (have) { setData(have); return; }
    setData(null);
    loadMoreLibrary(jf, key).then(
      (r) => { if (alive) { setData(r); prefetchPosters(jf, r.items, () => !alive); } },
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jf, q.types, q.maxRating]);

  // The rest arrives a page at a time as you near the end, so the whole library is reachable without loading it all up front.
  const loadMore = useCallback(() => {
    if (!jf || loadingMore.current || !data || data.items.length >= data.total) return;
    loadingMore.current = true;
    loadMoreLibrary(jf, key)
      .then((r) => { setData(r); prefetchPosters(jf, r.items); })
      .catch(() => {})
      .finally(() => { loadingMore.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jf, data, q.types, q.maxRating]);

  if (!jf) {
    return <Empty title={q.title} body="Sign in to your Jellyfin server to browse your library." action="Open Sources" onAction={onGoSources} />;
  }
  if (error) return <Empty title={q.title} body={`Could not load the library: ${error}`} />;
  if (!data) return <Empty title={q.title} body="Loading…" />;
  if (!data.items.length) return <Empty title={q.title} body={'Nothing found in this library.'} />;

  const shown = hero ?? heroFor(data.items[0], jf, kind);
  const tile = (item: JfItem, onFocus?: () => void) => (
    <RecTile
      width={CARD_W}
      height={CARD_H}
      wide
      title={item.Name}
      subtitle={item.ProductionYear ? String(item.ProductionYear) : undefined}
      jfUri={jf.landscape(item)}
      onFocusChange={(f) => { if (f) { onFocus?.(); setHero(heroFor(item, jf, kind)); } }}
      onPress={() => onOpen(item.Id)}
    />
  );

  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
      <HeroBanner info={{ ...shown, label: `${q.title.toUpperCase()} · ${data.total}` }} />
      <View style={{ position: 'absolute', left: 0, top: HERO_H, width: 912, height: 720 - HERO_H }}>
        {Platform.OS !== 'web' ? (
          <TvGrid key={kind} items={data.items} onNearEnd={loadMore} renderTile={(item, onFocus) => tile(item, onFocus)} />
        ) : (
          <FlatList
            key={kind}
            data={data.items}
            numColumns={COLS}
            keyExtractor={(i: JfItem) => i.Id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: PAD_BOTTOM, paddingTop: PAD_TOP, paddingHorizontal: 12 }}
            columnWrapperStyle={{ gap: GAP, marginBottom: GAP }}
            getItemLayout={(_: unknown, index: number) => ({ length: ROW_H, offset: PAD_TOP + ROW_H * index, index })}
            initialNumToRender={9}
            maxToRenderPerBatch={9}
            windowSize={5}
            onEndReached={loadMore}
            onEndReachedThreshold={2}
            renderItem={({ item }: { item: JfItem }) => tile(item)}
          />
        )}
      </View>
    </View>
  );
}
