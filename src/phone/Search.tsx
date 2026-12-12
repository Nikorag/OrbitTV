import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { useDebounced } from '../lib/useDebounced';
import { norm } from '../lib/recording';
import { searchSeerr, seerrConfig, seerrReady, SeerrResult, statusLabel } from '../lib/seerr';
import { RequestSheet } from './RequestSheet';
import { colors, fonts } from '../theme';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { PAD, Thumb } from './ui';

/** Search your channels and your library. */
export function PhoneSearch({ onOpen, onChannel }: { onOpen: (id: string) => void; onChannel: (c: LiveChannel) => void }) {
  const { jf, store, channels, programmesFor, settings } = useApp();
  const seerrCfg = seerrConfig(settings);
  const seerrOn = seerrReady(seerrCfg);
  const [requestable, setRequestable] = useState<SeerrResult[]>([]);
  const [asking, setAsking] = useState<SeerrResult | null>(null);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<JfItem[]>([]);
  const term = q.trim();
  // Channels by name, then programmes on now or later whose title matches (the same as the TV search)
  const guideTerm = useDebounced(term, 350); // the scan of every programme waits for a pause in typing
  const chans = useMemo(() => {
    if (!term) return [];
    const out: { c: LiveChannel; why?: string }[] = store.search(term, 8).map((c) => ({ c }));
    if (out.length < 8 && term.length >= 3 && guideTerm === term) {
      const now = Date.now();
      const needle = term.toLowerCase();
      for (const c of channels) {
        if (out.some((o) => o.c.id === c.id)) continue;
        const p = programmesFor(c).find((x) => x.stop > now && x.title.toLowerCase().includes(needle));
        if (p) out.push({ c, why: p.title });
        if (out.length >= 8) break;
      }
    }
    return out;
  }, [store, channels, programmesFor, term, guideTerm]);

  // Films and shows that aren't in the library: offer to request them through Seerr.
  useEffect(() => {
    if (!seerrOn || term.length < 2) { setRequestable([]); return; }
    let alive = true;
    const t = setTimeout(() => searchSeerr(seerrCfg, term).then((r) => { if (alive) setRequestable(r.filter((x) => x.status !== 5).slice(0, 10)); }, () => { if (alive) setRequestable([]); }), 400);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seerrOn, settings.seerrUrl, settings.seerrKey, settings.seerrLanguage, term]);
  const inLibrary = new Set(items.map((i) => norm(i.Name)));
  const toRequest = requestable.filter((r) => !inLibrary.has(norm(r.title)));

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
        {chans.map(({ c, why }) => (
          <Pressable key={c.id} onPress={() => onChannel(c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: PAD, height: 56, borderTopWidth: 1, borderTopColor: colors.line }}>
            {c.logo ? <Image source={{ uri: c.logo }} style={{ width: 48, height: 32 }} resizeMode="contain" /> : <View style={{ width: 48 }} />}
            <View style={{ flex: 1 }}>
              <T size={16} weight={500} numberOfLines={1}>{why ?? c.name}</T>
              {why ? <T size={12} weight={300} color={colors.textSoft} numberOfLines={1}>{c.name}</T> : null}
            </View>
            <T size={13} weight={300} color={colors.textSoft}>{c.num}</T>
          </Pressable>
        ))}
        {jf && items.length > 0 && <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginTop: 16, marginBottom: 10 }}>Films and shows</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: PAD, gap: 10 }}>
          {jf && items.map((it) => <Thumb key={it.Id} style={{ width: '31.5%' }} ratio={2 / 3} title={it.Name} subtitle={it.ProductionYear ? String(it.ProductionYear) : undefined} uri={jf.poster(it, 300)} onPress={() => onOpen(it.Id)} />)}
        </View>
        {toRequest.length > 0 && <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginTop: 16, marginBottom: 10 }}>Not in your library</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: PAD, gap: 10 }}>
          {toRequest.map((r) => <Thumb key={`${r.kind}${r.id}`} style={{ width: '31.5%' }} ratio={2 / 3} title={r.title} subtitle={[r.kind === 'tv' ? 'Series' : 'Film', statusLabel(r.status) || 'request'].filter(Boolean).join(' · ')} uri={r.poster} onPress={() => setAsking(r)} />)}
        </View>
        {!!term && chans.length === 0 && items.length === 0 && toRequest.length === 0 && <T size={16} weight={300} color={colors.textSoft} style={{ padding: PAD }}>No results for “{term}”.</T>}
      </ScrollView>
      {asking && <RequestSheet item={asking} cfg={seerrCfg} onClose={() => setAsking(null)} />}
    </View>
  );
}
