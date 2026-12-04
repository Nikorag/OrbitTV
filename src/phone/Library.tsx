import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useApp } from '../state/AppState';
import { cachedLibrary, loadMoreLibrary } from '../lib/library';
import type { JfItem } from '../lib/jellyfin';
import { Hint, PAD, Thumb, Title } from './ui';

const QUERY = { movies: { title: 'Movies', types: 'Movie' }, shows: { title: 'TV Shows', types: 'Series' } };

/** Movies or TV shows as a 3-up poster grid that loads more as you scroll. */
export function PhoneLibrary({ kind, onOpen }: { kind: 'movies' | 'shows'; onOpen: (id: string) => void }) {
  const { jf } = useApp();
  const q = QUERY[kind];
  const key = { types: q.types };
  const [data, setData] = useState(() => (jf ? cachedLibrary(jf, key) : undefined));
  const [error, setError] = useState<string | null>(null);
  const more = useCallback(() => {
    if (!jf) return;
    loadMoreLibrary(jf, key).then(setData, (e) => setError(e instanceof Error ? e.message : String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jf, q.types]);
  useEffect(() => { setData(jf ? cachedLibrary(jf, key) : undefined); if (jf && !cachedLibrary(jf, key)) more(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jf, q.types]);

  return (
    <View style={{ flex: 1 }}>
      <Title>{q.title}</Title>
      {!jf ? <Hint>Connect your media server in Settings first.</Hint> : error ? <Hint>{error}</Hint> : !data ? <Hint>Loading…</Hint> : (
        <FlatList<JfItem>
          data={data.items}
          numColumns={3}
          keyExtractor={(i) => i.Id}
          columnWrapperStyle={{ gap: 10, paddingHorizontal: PAD, marginBottom: 14 }}
          onEndReachedThreshold={1.5}
          onEndReached={() => { if (data.items.length < data.total) more(); }}
          renderItem={({ item }) => <Thumb style={{ flex: 1 }} ratio={2 / 3} title={item.Name} subtitle={item.ProductionYear ? String(item.ProductionYear) : undefined} uri={jf.poster(item, 300)} onPress={() => onOpen(item.Id)} />}
        />
      )}
    </View>
  );
}
