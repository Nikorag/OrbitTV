import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { colors, fonts } from '../theme';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { PAD, Thumb } from './ui';

/** Search your channels and your library. */
export function PhoneSearch({ onOpen, onChannel }: { onOpen: (id: string) => void; onChannel: (c: LiveChannel) => void }) {
  const { jf, store } = useApp();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<JfItem[]>([]);
  const term = q.trim();
  const chans = useMemo(() => store.search(term, 8), [store, term]);

  useEffect(() => {
    if (!jf || !term) { setItems([]); return; }
    let alive = true;
    const t = setTimeout(() => jf.search(term).then((r) => alive && setItems(r), () => alive && setItems([])), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [jf, term]);

  return (
    <View style={{ flex: 1 }}>
      <TextInput
        autoFocus
        value={q}
        onChangeText={setQ}
        placeholder="Search channels, films and shows"
        placeholderTextColor="rgba(255,255,255,0.55)"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{ margin: PAD, marginTop: 8, height: 46, paddingHorizontal: 16, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', color: colors.white, fontFamily: fonts[400], fontSize: 17 } as any}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        {chans.length > 0 && <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginBottom: 6 }}>Channels</T>}
        {chans.map((c) => (
          <Pressable key={c.id} onPress={() => onChannel(c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: PAD, height: 56, borderTopWidth: 1, borderTopColor: colors.line }}>
            {c.logo ? <Image source={{ uri: c.logo }} style={{ width: 48, height: 32 }} resizeMode="contain" /> : <View style={{ width: 48 }} />}
            <T size={16} weight={500} numberOfLines={1} style={{ flex: 1 }}>{c.name}</T>
            <T size={13} weight={300} color={colors.textSoft}>{c.num}</T>
          </Pressable>
        ))}
        {jf && items.length > 0 && <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginTop: 16, marginBottom: 10 }}>Films and shows</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: PAD, gap: 10 }}>
          {jf && items.map((it) => <Thumb key={it.Id} style={{ width: '31.5%' }} ratio={2 / 3} title={it.Name} subtitle={it.ProductionYear ? String(it.ProductionYear) : undefined} uri={jf.poster(it, 300)} onPress={() => onOpen(it.Id)} />)}
        </View>
        {!!term && chans.length === 0 && items.length === 0 && <T size={16} weight={300} color={colors.textSoft} style={{ padding: PAD }}>No results for “{term}”.</T>}
      </ScrollView>
    </View>
  );
}
