import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Platform } from 'react-native';
import { Empty } from '../components/molecules/Empty/Empty';
import { HeroGridLayout } from '../components/templates/HeroGridLayout/HeroGridLayout';
import { HeroBanner, HeroInfo } from '../components/organisms/HeroBanner/HeroBanner';
import { RecTile } from '../components/molecules/RecTile/RecTile';
import { useApp } from '../state/AppState';
import { CARD_H, CARD_W, COLS, GAP, PAD_BOTTOM, PAD_TOP, ROW_H, TvGrid } from '../components/organisms/TvGrid/TvGrid';
import { JellyfinClient, runtimeLabel } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import { cachedLibrary, Loaded, loadMoreLibrary, prefetchPosters } from '../lib/library';

export type LibraryKind = 'movies' | 'shows';

const QUERY: Record<LibraryKind, { title: string; types: string; maxRating?: string }> = {
  movies: { title: 'Movies', types: 'Movie' },
  shows: { title: 'TV shows', types: 'Series' },
};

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
    <HeroGridLayout hero={<HeroBanner info={{ ...shown, label: `${q.title.toUpperCase()} · ${data.total}` }} />}>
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
    </HeroGridLayout>
  );
}
