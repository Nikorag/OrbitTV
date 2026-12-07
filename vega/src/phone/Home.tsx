import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { useApp } from '../state/AppState';
import { fmtTime, gradFor } from '../data';
import { itemTitle, runtimeLabel, TICKS } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { HeroData, useHeroSlides, useLiveNow, useSoon } from '../lib/homeFeed';
import { useProgrammeArt } from '../lib/artwork';
import { nextUpRow } from '../lib/nextUp';
import { ComingItem, episodeCode, sameSeries } from '../lib/arr';
import { useSeerrRequests } from '../lib/useSeerrRequests';
import type { SeerrResult } from '../lib/seerr';
import { colors } from '../theme';
import { Hint, PAD, Thumb } from './ui';
import { RequestSheet } from './RequestSheet';

/** A programme tile: its artwork (or the category picture) with the channel and time. */
function LiveThumb({ c, title, onPress }: { c: LiveChannel; title: string; onPress: () => void }) {
  const { programmesFor } = useApp();
  const p = useMemo(() => programmesFor(c).find((x) => x.start <= Date.now() && Date.now() < x.stop), [programmesFor, c]);
  const art = useProgrammeArt(p, c);
  return (
    <Pressable onPress={onPress} style={{ width: TILE, gap: 6 }}>
      <Art uri={art.uri} placeholder={art.placeholder} colors={gradFor(title)} style={{ width: TILE, height: TILE * 9 / 16 }}>
        <View style={{ position: 'absolute', left: 6, top: 6, backgroundColor: colors.live, paddingHorizontal: 5, height: 16, justifyContent: 'center' }}><T size={10} weight={600}>LIVE</T></View>
      </Art>
      <T size={14} weight={500} numberOfLines={1}>{title}</T>
      <T size={12} weight={300} color={colors.textSoft} numberOfLines={1} style={{ marginTop: -4 }}>{`${c.name}${p ? ` · ${fmtTime(p.start)}` : ''}`}</T>
    </Pressable>
  );
}

const TILE = 168;

function Shelf({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <T size={20} weight={500} style={{ paddingHorizontal: PAD, marginBottom: 10 }}>{title}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, gap: 12 }}>{children}</ScrollView>
    </View>
  );
}

const sel = (it: JfItem) => it.SeriesId ?? it.Id;

/** The rotating hero: a random title or a programme on now, changing every 10 seconds (Settings > Display > Home hero). */
function Hero({ slides, onOpen, onPlayChannel }: { slides: HeroData[]; onOpen: (id: string) => void; onPlayChannel: (c: LiveChannel) => void }) {
  const { jf } = useApp();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return;
    const t = setInterval(() => setI((x) => x + 1), 10000);
    return () => clearInterval(t);
  }, [slides.length, i]);
  const cur = slides[((i % slides.length) + slides.length) % slides.length];
  const liveArt = useProgrammeArt(cur?.kind === 'live' ? cur.p : undefined, cur?.kind === 'live' ? cur.c : ({ id: '', name: '', num: 0, group: '', url: '' } as LiveChannel));
  if (!cur) return null;
  const jfItem = cur.kind === 'jf' ? cur.item : undefined;
  const title = cur.kind === 'jf' ? cur.item.SeriesName ?? cur.item.Name : cur.p.title;
  const line = cur.kind === 'jf'
    ? [cur.item.Type === 'Episode' ? itemTitle(cur.item) : undefined, cur.item.ProductionYear, runtimeLabel(cur.item.RunTimeTicks)].filter(Boolean).join(' · ')
    : `${cur.c.num} ${cur.c.name} · ${fmtTime(cur.p.start)} – ${fmtTime(cur.p.stop)}`;
  return (
    <Pressable onPress={() => (cur.kind === 'jf' ? onOpen(sel(cur.item)) : onPlayChannel(cur.c))}>
      <Art uri={jfItem && jf ? jf.backdrop(jfItem, 900) ?? jf.landscape(jfItem, 900) : liveArt.uri} placeholder={liveArt.placeholder} colors={gradFor(title)} style={{ width: '100%', aspectRatio: 16 / 9 }}>
        <LinearGradient colors={['transparent', colors.bgB]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} />
        {cur.kind === 'live' && <View style={{ position: 'absolute', left: PAD, top: 12, backgroundColor: colors.live, paddingHorizontal: 6, height: 18, justifyContent: 'center' }}><T size={11} weight={600}>ON NOW</T></View>}
        {slides.length > 1 && (
          <View style={{ position: 'absolute', right: PAD, bottom: 14, flexDirection: 'row', gap: 6 }}>
            {slides.map((_, k) => <View key={k} style={{ width: k === ((i % slides.length) + slides.length) % slides.length ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k === ((i % slides.length) + slides.length) % slides.length ? colors.white : 'rgba(255,255,255,0.45)' }} />)}
          </View>
        )}
      </Art>
      <View style={{ paddingHorizontal: PAD, marginTop: -8 }}>
        <T size={28} weight={500} numberOfLines={2}>{title}</T>
        <T size={14} weight={300} color={colors.textSoft} numberOfLines={1}>{line}</T>
      </View>
    </Pressable>
  );
}

/** Home: the same rows as the TV (top picks, continue watching, next up, coming soon, your requests, recently added). */
export function PhoneHome({ onOpen, onOpenSoon, onPlayChannel, onSettings }: { onOpen: (id: string) => void; onOpenSoon: (c: ComingItem) => void; onPlayChannel: (c: LiveChannel) => void; onSettings: () => void }) {
  const { jf, home, homeError, channels, settings } = useApp();
  const liveNow = useLiveNow();
  const { slides } = useHeroSlides();
  const soon = useSoon();
  const { requests, reload } = useSeerrRequests();
  const [asking, setAsking] = useState<SeerrResult | null>(null);
  const cfg = { url: settings.seerrUrl, key: settings.seerrKey };

  // A series the server already has opens its own page; anything else opens the Coming soon page.
  const openSoon = async (c: ComingItem) => {
    if (jf && c.kind === 'series') {
      try { const hit = (await jf.search(c.title, 10)).find((i) => i.Type === 'Series' && sameSeries(c, i)); if (hit) return onOpen(hit.Id); } catch { /* fall through */ }
    }
    onOpenSoon(c);
  };

  if (!jf && channels.length === 0) return (
    <View>
      <Hint>Nothing here yet. Connect your media server and a playlist to fill this screen.</Hint>
      <Pressable onPress={onSettings} style={{ marginHorizontal: PAD, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
        <T size={16} weight={600} color={colors.bgB}>Open Settings</T>
      </Pressable>
    </View>
  );
  const nextUp = home ? nextUpRow(home.nextUp, home.resume) : [];
  const recent = home ? [...home.latestMovies, ...home.latestShows].slice(0, 14) : [];
  const picks = jf ? [...(home?.resume.filter((r) => r.Type === 'Episode').slice(0, 1) ?? []), ...(home?.latestMovies ?? [])].slice(0, 4) : [];
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Hero slides={slides} onOpen={onOpen} onPlayChannel={onPlayChannel} />
        {homeError && !home ? <Hint>{homeError}</Hint> : null}

        {(liveNow.length > 0 || picks.length > 0) && (
          <Shelf title="Today's top picks">
            {liveNow.map(({ c, title }) => <LiveThumb key={c.id} c={c} title={title} onPress={() => onPlayChannel(c)} />)}
            {jf && picks.map((m) => <Thumb key={m.Id} style={{ width: TILE }} title={m.Name} uri={jf.landscape(m, 480)} onPress={() => onOpen(sel(m))} />)}
          </Shelf>
        )}

        {jf && home && home.resume.length > 0 && (
          <Shelf title="Continue watching">
            {home.resume.map((it) => {
              const pos = it.UserData?.PlaybackPositionTicks ?? 0;
              const total = it.RunTimeTicks ?? 0;
              return (
                <View key={it.Id} style={{ width: TILE }}>
                  <Thumb title={it.SeriesName ?? it.Name} subtitle={it.Type === 'Episode' ? itemTitle(it) : `${Math.max(1, Math.round((total - pos) / TICKS / 60))} min left`} uri={jf.landscape(it, 480)} onPress={() => onOpen(it.Id)} />
                  {total > 0 && <View style={{ position: 'absolute', left: 0, right: 0, top: TILE * 9 / 16 - 4, height: 4, backgroundColor: 'rgba(0,0,0,0.5)' }}><View style={{ width: `${Math.min(100, (pos / total) * 100)}%`, height: 4, backgroundColor: colors.accent }} /></View>}
                </View>
              );
            })}
          </Shelf>
        )}

        {jf && nextUp.length > 0 && (
          <Shelf title="Next up">
            {nextUp.map((it) => <Thumb key={it.Id} style={{ width: TILE }} title={it.SeriesName ?? it.Name} subtitle={itemTitle(it)} uri={jf.landscape(it, 480)} onPress={() => onOpen(it.Id)} />)}
          </Shelf>
        )}

        {soon.length > 0 && (
          <Shelf title="Coming soon">
            {soon.map((c) => <Thumb key={c.id} style={{ width: TILE }} title={c.title} subtitle={c.kind === 'movie' ? c.year?.toString() : `${episodeCode(c)}${c.season !== undefined && c.episode === 1 ? ' · new season' : ''}`} uri={c.fanart ?? c.poster} onPress={() => openSoon(c)} />)}
          </Shelf>
        )}

        {requests.length > 0 && (
          <Shelf title="Your requests">
            {requests.map(({ item, label }) => <Thumb key={`${item.kind}${item.id}`} style={{ width: 110 }} ratio={2 / 3} title={item.title} subtitle={label} uri={item.poster} onPress={() => setAsking(item)} />)}
          </Shelf>
        )}

        {jf && recent.length > 0 && (
          <Shelf title="Recently added">
            {recent.map((it) => <Thumb key={it.Id} style={{ width: 110 }} ratio={2 / 3} title={it.Name} uri={jf.poster(it, 300)} onPress={() => onOpen(it.Id)} />)}
          </Shelf>
        )}
      </ScrollView>
      {asking && <RequestSheet item={asking} cfg={cfg} onClose={() => setAsking(null)} onRequested={reload} />}
    </>
  );
}
