import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Tile } from '../components/molecules/Tile/Tile';
import { LiveTile } from '../components/molecules/LiveTile/LiveTile';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { useDebounced } from '../lib/useDebounced';
import { useApp } from '../state/AppState';
import { ContentFocusContext } from '../lib/contentFocus';
import { useTVEventHandler } from '../lib/tv';
import { gradFor } from '../data';
import { colors } from '../theme';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { RequestDialog } from '../components/organisms/RequestDialog/RequestDialog';
import { searchSeerr, seerrConfig, seerrReady, SeerrResult, statusLabel } from '../lib/seerr';
import { norm } from '../lib/recording';

const KEYS = ['DEL', 'SPACE', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('')];
const STRIP_X = 340;
const ROW = 54;
const CENTER_Y = 330;

type Props = { onOpen: (id: string) => void; onPlay: (c: LiveChannel) => void };

/** Letter/number strip on the left; results on the right. Up/Down scrolls the strip, OK types. */
export function SearchScreen({ onOpen, onPlay }: Props) {
  const { jf, store, channels, programmesFor, settings } = useApp();
  const seerrCfg = seerrConfig(settings);
  const seerrOn = seerrReady(seerrCfg);
  const [requestable, setRequestable] = useState<SeerrResult[]>([]);
  const [asking, setAsking] = useState<SeerrResult | null>(null);
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(2); // start on "A"
  const [stripFocused, setStripFocused] = useState(false);
  const [items, setItems] = useState<JfItem[]>([]);
  const [busy, setBusy] = useState(false);

  const press = (k: string) =>
    setQuery((q) => (k === 'DEL' ? q.slice(0, -1) : k === 'SPACE' ? (q && !q.endsWith(' ') ? q + ' ' : q) : q.length < 40 ? q + k : q));

  useTVEventHandler((e) => {
    if (!stripFocused) return;
    if (e.eventType === 'up') setIdx((i) => Math.max(0, i - 1));
    else if (e.eventType === 'down') setIdx((i) => Math.min(KEYS.length - 1, i + 1));
  });

  // Hardware keyboard (browser): type straight into the search.
  const queryRef = useRef(query);
  queryRef.current = query;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 && /[a-z0-9 ]/i.test(e.key)) {
        press(e.key === ' ' ? 'SPACE' : e.key.toUpperCase());
      } else if (e.key === 'Backspace' && queryRef.current) {
        press('DEL'); // delete a letter instead of going Back
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const term = query.trim();
  useEffect(() => {
    if (!jf || term.length < 1) {
      setItems([]);
      return;
    }
    let alive = true;
    setBusy(true);
    const id = setTimeout(() => {
      jf.search(term).then(
        (r) => alive && (setItems(r), setBusy(false)),
        () => alive && (setItems([]), setBusy(false)),
      );
    }, 250);
    return () => { alive = false; clearTimeout(id); };
  }, [jf, term]);

  // Films and shows that aren't in the library: offer to request them through Seerr.
  useEffect(() => {
    if (!seerrOn || term.length < 2) { setRequestable([]); return; }
    let alive = true;
    const id = setTimeout(() => {
      searchSeerr(seerrCfg, term).then((r) => { if (alive) setRequestable(r.filter((x) => x.status !== 5).slice(0, 10)); }, () => { if (alive) setRequestable([]); });
    }, 400);
    return () => { alive = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seerrOn, settings.seerrUrl, settings.seerrKey, settings.seerrLanguage, term]);
  const inLibrary = new Set(items.map((i) => norm(i.Name)));
  const toRequest = requestable.filter((r) => !inLibrary.has(norm(r.title)));

  // Channel names are matched as you type (an index lookup). Looking through every programme of every channel is far
  // heavier, so it waits until typing pauses rather than running on each letter.
  const guideTerm = useDebounced(term, 350);
  const chans = useMemo(() => {
    if (!term) return [];
    const q = term.toLowerCase();
    const out: { c: LiveChannel; why?: string }[] = store.search(q, 12).map((c) => ({ c }));
    if (out.length < 12 && term.length >= 3 && guideTerm === term) {
      const now = Date.now();
      for (const c of channels) {
        if (out.some((o) => o.c.id === c.id)) continue;
        const p = programmesFor(c).find((x) => x.stop > now && x.title.toLowerCase().includes(q));
        if (p) out.push({ c, why: p.title });
        if (out.length >= 12) break;
      }
    }
    return out;
  }, [term, guideTerm, store, channels, programmesFor]);

  const strip = (
    <Focusable
      hasTVPreferredFocus
      trap={['up', 'down']}
      onFocusChange={setStripFocused}
      onPress={() => press(KEYS[idx])}
      style={{ position: 'absolute', left: STRIP_X, top: 0, width: 64, height: 720, backgroundColor: 'rgba(5,20,100,0.35)' }}
    >
      {KEYS.map((k, i) => {
        const d = i - idx;
        if (Math.abs(d) > 6) return null;
        const sel = d === 0;
        const small = k.length > 1;
        return (
          <View
            key={k}
            style={{
              position: 'absolute', left: sel ? 4 : 0, width: sel ? 56 : 64, top: CENTER_Y + d * ROW - ROW / 2, height: ROW, alignItems: 'center', justifyContent: 'center',
              backgroundColor: sel ? (stripFocused ? colors.white : 'rgba(255,255,255,0.55)') : 'transparent',
              opacity: sel ? 1 : Math.max(0.25, 1 - Math.abs(d) * 0.15),
            }}
          >
            <T size={small ? 13 : 26} weight={sel ? 600 : 400} color={sel ? colors.bgB : colors.white}>{k}</T>
          </View>
        );
      })}
    </Focusable>
  );

  return (
    <>
      {strip}
      <View style={{ position: 'absolute', left: 430, top: 26, width: 820, height: 70, justifyContent: 'center' }}>
        {term ? (
          <T size={40} weight={500} numberOfLines={1}>{query}<T size={40} weight={300} color={colors.accent}>|</T></T>
        ) : (
          <T size={32} weight={500}>Search</T>
        )}
      </View>

      {!term ? (
        <View style={{ position: 'absolute', left: 430, top: 150, width: 640, gap: 14 }}>
          <T size={24} weight={600}>Find something to watch</T>
          <T size={19} weight={300} color={colors.textSoft} style={{ lineHeight: 27 }}>
            Use the letter and number strip on the left: press up or down to scroll it and OK to pick a letter. Search covers your Jellyfin movies and shows and your live channels.
          </T>
          {Platform.OS === 'web' && <T size={17} weight={300} color={colors.textSoft}>On a keyboard you can also just start typing.</T>}
        </View>
      ) : (
        // Results appear while you type: they must not claim "first focusable on this screen", or focus jumps off the strip.
        <ContentFocusContext.Provider value={null}>
        <ScrollView style={{ position: 'absolute', left: 430, top: 110, width: 850, height: 610 }} contentContainerStyle={{ paddingBottom: 40, gap: 18 }} showsVerticalScrollIndicator={false}>
          {chans.length > 0 && (
            <View style={{ gap: 10 }}>
              <T size={20} weight={600}>Channels</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {chans.map(({ c, why }) => (
                  <LiveTile key={c.id} c={c} width={196} height={110} title={why} subtitle={why ? c.name : undefined} onPress={() => onPlay(c)} />
                ))}
              </View>
            </View>
          )}
          {jf && items.length > 0 && (
            <View style={{ gap: 10 }}>
              <T size={20} weight={600}>Movies and shows</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {items.map((it) => (
                  <Tile key={it.Id} width={150} height={225} title={it.Name} subtitle={it.Type === 'Series' ? 'Series' : it.ProductionYear ? String(it.ProductionYear) : undefined} colors={gradFor(it.Name)} uri={jf.poster(it)} onPress={() => onOpen(it.Id)} />
                ))}
              </View>
            </View>
          )}
          {toRequest.length > 0 && (
            <View style={{ gap: 10 }}>
              <T size={20} weight={600}>Not in your library</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {toRequest.map((r) => (
                  <Tile key={`${r.kind}${r.id}`} width={150} height={225} title={r.title} subtitle={[r.kind === 'tv' ? 'Series' : 'Film', r.year].filter(Boolean).join(' · ')} colors={gradFor(r.title)} uri={r.poster} badge={{ label: statusLabel(r.status) || 'request', color: r.status > 1 ? '#2b6fd9' : '#c77a1c' }} onPress={() => setAsking(r)} />
                ))}
              </View>
            </View>
          )}
          {!busy && chans.length === 0 && items.length === 0 && toRequest.length === 0 && <T size={20} weight={300} color={colors.textSoft}>No results for “{term}”.</T>}
          {busy && items.length === 0 && chans.length === 0 && <T size={20} weight={300} color={colors.textSoft}>Searching…</T>}
        </ScrollView>
        </ContentFocusContext.Provider>
      )}
      {asking && <RequestDialog item={asking} cfg={seerrCfg} onClose={() => setAsking(null)} />}
    </>
  );
}
