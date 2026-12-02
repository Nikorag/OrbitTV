import React, { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { T } from '../components/T';
import { Tile } from '../components/Tile';
import { Empty } from '../components/Empty';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import type { JfItem } from '../lib/jellyfin';
import { getLibrary, prefetchPosters } from '../lib/library';

export type LibraryKind = 'movies' | 'shows' | 'kids';

const QUERY: Record<LibraryKind, { title: string; types: string; maxRating?: string }> = {
  movies: { title: 'Movies', types: 'Movie' },
  shows: { title: 'TV shows', types: 'Series' },
  kids: { title: 'Kids', types: 'Movie,Series', maxRating: 'PG' },
};

const COLS = 5;
const CARD_W = 160;
const CARD_H = 240;

export function LibraryScreen({ kind, onOpen, onGoSources }: { kind: LibraryKind; onOpen: (id: string) => void; onGoSources: () => void }) {
  const { jf } = useApp();
  const q = QUERY[kind];
  const [items, setItems] = useState<JfItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jf) return;
    let alive = true;
    setItems(null);
    setError(null);
    getLibrary(jf, { types: q.types, maxRating: q.maxRating }).then(
      (r) => {
        if (!alive) return;
        setItems(r);
        prefetchPosters(jf, r, () => !alive); // load every poster in the background
      },
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [jf, q.types, q.maxRating]);

  if (!jf) {
    return <Empty title={q.title} body="Sign in to your Jellyfin server to browse your library." action="Open Sources" onAction={onGoSources} />;
  }
  if (error) return <Empty title={q.title} body={`Could not load the library: ${error}`} />;
  if (!items) return <Empty title={q.title} body="Loading…" />;
  if (!items.length) return <Empty title={q.title} body={kind === 'kids' ? 'No items rated PG or lower were found.' : 'Nothing found in this library.'} />;

  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: 912, height: 720 }}>
      <T size={32} weight={500} style={{ marginTop: 26, marginBottom: 6, marginLeft: 12 }}>{q.title}</T>
      <FlatList
        key={kind}
        data={items}
        numColumns={COLS}
        keyExtractor={(i) => i.Id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 30, paddingTop: 8, paddingHorizontal: 12 }}
        columnWrapperStyle={{ gap: 14, marginBottom: 14 }}
        initialNumToRender={15}
        windowSize={7}
        renderItem={({ item }) => (
          <Tile width={CARD_W} height={CARD_H} title={item.Name} colors={gradFor(item.Name)} uri={jf.poster(item)} onPress={() => onOpen(item.Id)} />
        )}
      />
    </View>
  );
}
