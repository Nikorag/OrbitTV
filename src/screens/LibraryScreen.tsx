import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, View } from 'react-native';
import { T } from '../components/T';
import { Tile } from '../components/Tile';
import { Empty } from '../components/Empty';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import type { JfItem } from '../lib/jellyfin';
import { cachedLibrary, Loaded, loadMoreLibrary, prefetchPosters } from '../lib/library';

export type LibraryKind = 'movies' | 'shows';

const QUERY: Record<LibraryKind, { title: string; types: string; maxRating?: string }> = {
  movies: { title: 'Movies', types: 'Movie' },
  shows: { title: 'TV shows', types: 'Series' },
};

const COLS = 5;
const CARD_W = 160;
const CARD_H = 240;
const GAP = 14;
const ROW_H = CARD_H + GAP; // every row is the same height, so the list can jump to any offset without measuring
const PAD_TOP = 8;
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
      <View key={r} style={{ position: 'absolute', left: 12, top: PAD_TOP + r * ROW_H, height: CARD_H, flexDirection: 'row', gap: 14 }}>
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

export function LibraryScreen({ kind, onOpen, onGoSources }: { kind: LibraryKind; onOpen: (id: string) => void; onGoSources: () => void }) {
  const { jf } = useApp();
  const q = QUERY[kind];
  const key = { types: q.types, maxRating: q.maxRating };
  const [data, setData] = useState<Loaded | null>(() => (jf ? cachedLibrary(jf, key) ?? null : null));
  const [error, setError] = useState<string | null>(null);
  const loadingMore = useRef(false);
  const list = useRef<any>(null);
  const scrollY = useRef(0);
  const viewH = useRef(560);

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

  // Keep the focused row fully on screen. Focus alone left the bottom row half cut off after scrolling back and forth.
  const reveal = (index: number) => {
    const row = Math.floor(index / COLS);
    const top = PAD_TOP + row * ROW_H;
    const bottom = top + CARD_H;
    const y = scrollY.current;
    let target: number | null = null;
    if (top - 14 < y) target = Math.max(0, top - 14);
    else if (bottom + PAD_BOTTOM > y + viewH.current) target = bottom + PAD_BOTTOM - viewH.current;
    if (target !== null && Math.abs(target - y) > 1) list.current?.scrollToOffset({ offset: target, animated: true });
  };

  if (!jf) {
    return <Empty title={q.title} body="Sign in to your Jellyfin server to browse your library." action="Open Sources" onAction={onGoSources} />;
  }
  if (error) return <Empty title={q.title} body={`Could not load the library: ${error}`} />;
  if (!data) return <Empty title={q.title} body="Loading…" />;
  if (!data.items.length) return <Empty title={q.title} body={'Nothing found in this library.'} />;

  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14, marginTop: 26, marginBottom: 6, marginLeft: 12 }}>
        <T size={32} weight={500}>{q.title}</T>
        <T size={17} weight={300} color="#b9c9f5">{data.total}</T>
      </View>
      {Platform.OS !== 'web' ? (
        <TvGrid
          key={kind}
          items={data.items}
          onNearEnd={loadMore}
          renderTile={(item, onFocus) => (
            <Tile width={CARD_W} height={CARD_H} title={item.Name} colors={gradFor(item.Name)} uri={jf.poster(item)} onFocusChange={(f) => f && onFocus()} onPress={() => onOpen(item.Id)} />
          )}
        />
      ) : (
        <FlatList
        ref={list}
        key={kind}
        data={data.items}
        numColumns={COLS}
        keyExtractor={(i: JfItem) => i.Id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: PAD_BOTTOM, paddingTop: PAD_TOP, paddingHorizontal: 12 }}
        columnWrapperStyle={{ gap: 14, marginBottom: GAP }}
        getItemLayout={(_: unknown, index: number) => ({ length: ROW_H, offset: PAD_TOP + ROW_H * index, index })}
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        windowSize={5}
        onEndReached={loadMore}
        onEndReachedThreshold={2}
        scrollEventThrottle={16}
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }}
        renderItem={({ item, index }: { item: JfItem; index: number }) => (
          <Tile width={CARD_W} height={CARD_H} title={item.Name} colors={gradFor(item.Name)} uri={jf.poster(item)} onFocusChange={(f) => f && reveal(index)} onPress={() => onOpen(item.Id)} />
        )}
      />
      )}
    </View>
  );
}
