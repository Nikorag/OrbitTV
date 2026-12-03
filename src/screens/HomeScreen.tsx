import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Tile } from '../components/molecules/Tile/Tile';
import { FocusStrip } from '../components/molecules/FocusStrip/FocusStrip';
import { LiveTile } from '../components/molecules/LiveTile/LiveTile';
import { Art } from '../components/atoms/Art/Art';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { useTVEventHandler } from '../lib/tv';
import { Empty } from '../components/molecules/Empty/Empty';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { nextUpRow } from '../lib/nextUp';
import { itemTitle, JfItem, runtimeLabel, TICKS } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { decodeBlurhash, averageRegion, contrastingText } from '../lib/blurhash';
import { useProgrammeArt } from '../lib/artwork';
import { fmtTime } from '../data';
import type { EpgProgramme } from '../lib/xmltv';
import { loadLastChannel } from '../lib/storage';
import { pickLive } from '../lib/picks';
import type { JellyfinClient } from '../lib/jellyfin';
import { ComingItem, episodeCode, groupBySeries, releaseLabel, sameSeries } from '../lib/arr';
import { useComingSoon } from '../lib/useComingSoon';
import { RequestDialog } from '../components/organisms/RequestDialog/RequestDialog';
import { useSeerrRequests } from '../lib/useSeerrRequests';
import { SeerrResult } from '../lib/seerr';
import { colors as palette } from '../theme';
import { Eyebrow } from '../components/atoms/Eyebrow/Eyebrow';

type Props = {
  onOpen: (id: string) => void;
  onOpenSoon: (item: ComingItem) => void;
  onPlayChannel: (c: LiveChannel) => void;
  onGoSources: () => void;
};

const KIND: Record<string, string> = { Movie: 'Movie', Series: 'Series', Episode: 'Episode' };

// A few random picks per session (re-rolled when the Jellyfin connection changes), so the hero doesn't reshuffle on every visit.
const heroPicks = new WeakMap<JellyfinClient, JfItem[]>();
const HERO_COUNT = 5;

/** Random films and series from the whole Jellyfin library that have a backdrop picture. */
function useRandomHeroes(jf: JellyfinClient | null): JfItem[] | undefined {
  const [items, setItems] = useState<JfItem[] | undefined>(() => (jf ? heroPicks.get(jf) : undefined));
  useEffect(() => {
    if (!jf) return;
    if (heroPicks.has(jf)) { setItems(heroPicks.get(jf)); return; }
    let alive = true;
    // A random sample from across the whole library (not just its first page alphabetically).
    Promise.all([jf.libraryPage({ types: 'Movie', limit: 60, sortBy: 'Random' }), jf.libraryPage({ types: 'Series', limit: 60, sortBy: 'Random' })])
      .then(([movies, shows]) => {
        const pool = [...movies.items, ...shows.items].filter((i) => i.BackdropImageTags?.length);
        for (let k = pool.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [pool[k], pool[r]] = [pool[r], pool[k]]; }
        const picks = pool.slice(0, HERO_COUNT);
        heroPicks.set(jf, picks);
        if (alive) setItems(picks);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [jf]);
  return items; // undefined while loading
}

export function HomeScreen({ onOpen, onOpenSoon, onPlayChannel, onGoSources }: Props) {
  const { jf, home, homeError, channels, programmesFor, favourites, settings } = useApp();

  const [lastId, setLastId] = useState<string | undefined>();
  useEffect(() => { loadLastChannel().then((v) => v && setLastId(v)); }, []);
  const liveNow = useMemo(
    () => pickLive({ channels, programmesFor, favourites, lastChannelId: lastId, limit: 4 }).map(({ c, p }) => ({ c, title: p.title })),
    [channels, favourites, programmesFor, lastId],
  );

  // Keep the focused row fully on screen. On the TV the page is moved with a transform rather than a ScrollView:
  // Android's own scroll-to-focus jumped instantly and then our animated scroll glided on top of it, which made
  // the screen jolt. With no native scrolling there is one smooth movement. (The browser keeps a normal ScrollView.)
  const nativePage = Platform.OS !== 'web';
  const vScroller = useRef<any>(null);
  const pageY = useRef(new Animated.Value(0)).current;
  const vY = useRef(0);
  const contentH = useRef(0);
  const scrollPage = (y: number) => {
    if (!nativePage) return; // the browser preview centres focus itself (webRemote)
    const max = Math.max(0, contentH.current - 720);
    const target = Math.min(max, Math.max(0, y));
    if (Math.abs(target - vY.current) < 1) return;
    vY.current = target;
    if (nativePage) Animated.timing(pageY, { toValue: -target, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    else vScroller.current?.scrollTo({ y: target, animated: true });
  };
  const revealRow = (y: number, h: number) => {
    const view = 720;
    if (y + h + 24 > vY.current + view) scrollPage(y + h + 24 - view);
    else if (y - 16 < vY.current) scrollPage(Math.max(0, y - 16));
  };

  // Coming soon: upcoming films (Radarr) and series (Sonarr, one tile per series), soonest first.
  const coming = useComingSoon();
  const soon = useMemo(() => [...coming.movies, ...groupBySeries(coming.episodes)].sort((a, b) => a.date - b.date).slice(0, 20), [coming.movies, coming.episodes]);
  // A series Jellyfin already has opens its own page (with the Coming soon tab); anything else opens the Coming soon page.
  const openSoon = async (c: ComingItem) => {
    if (jf && c.kind === 'series') {
      try {
        const hit = (await jf.search(c.title, 10)).find((i) => i.Type === 'Series' && sameSeries(c, i));
        if (hit) return onOpen(hit.Id);
      } catch { /* fall through to the Coming soon page */ }
    }
    onOpenSoon(c);
  };

  const randomHeroes = useRandomHeroes(jf);
  // Slides rotate every 10s: random Jellyfin titles and/or programmes on now, per Sources > Display > Home hero.
  const liveHeroes = useMemo(() => {
    const now = Date.now();
    const pool = channels.map((c) => ({ c, p: programmesFor(c).find((x) => x.start <= now && now < x.stop) })).filter((x): x is { c: LiveChannel; p: EpgProgramme } => !!x.p);
    for (let k = pool.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [pool[k], pool[r]] = [pool[r], pool[k]]; }
    return pool.slice(0, HERO_COUNT);
  }, [channels, programmesFor]);
  const fallback = home?.latestMovies[0] ?? home?.latestShows[0] ?? home?.resume[0];
  const jfSlides: HeroData[] = (randomHeroes?.length ? randomHeroes : fallback ? [fallback] : []).map((item) => ({ kind: 'jf', item }));
  const liveSlides: HeroData[] = liveHeroes.map((l) => ({ kind: 'live', ...l }));
  const mode = settings.heroSource;
  let slides: HeroData[] = [];
  if (mode === 'Jellyfin') slides = jfSlides;
  else if (mode === 'On Now') slides = liveSlides;
  else for (let k = 0; k < Math.max(jfSlides.length, liveSlides.length); k++) slides.push(...[jfSlides[k], liveSlides[k]].filter(Boolean) as HeroData[]);
  if (!slides.length) slides = jfSlides.length ? jfSlides : liveSlides;
  const loadingHero = !!jf && randomHeroes === undefined && !slides.length;
  const { requests, reload: reloadRequests } = useSeerrRequests();
  const [asking, setAsking] = useState<SeerrResult | null>(null);
  const seerrCfg = { url: settings.seerrUrl, key: settings.seerrKey };
  const nextUp = home ? nextUpRow(home.nextUp, home.resume) : [];
  const recent = home ? [...home.latestMovies, ...home.latestShows].slice(0, 14) : [];
  const nothing = !jf && channels.length === 0;

  const content = (
    <>
      {loadingHero ? <View style={{ width: 960, height: 350 }} /> : <HeroCarousel slides={slides} onOpen={onOpen} onPlayChannel={onPlayChannel} onFocused={() => scrollPage(0)} />}

      {nothing ? (
        <Empty style={{ position: 'relative', left: 36, top: 0, marginTop: 10 }} title="Nothing here yet" body="Connect your Jellyfin server and an IPTV playlist to fill this screen." action="Open Sources" onAction={onGoSources} />
      ) : (
        <>
          {(liveNow.length > 0 || (home && home.latestMovies.length > 0)) && (
            <Row onReveal={revealRow} title="Today's top picks">
              {liveNow.map(({ c, title }) => (
                <LiveTile key={c.id} c={c} width={282} height={158} title={title} subtitle={c.name} onPress={() => onPlayChannel(c)} />
              ))}
              {jf && [...home?.resume.filter((r) => r.Type === 'Episode').slice(0, 1) ?? [], ...(home?.latestMovies ?? [])].slice(0, 4).map((m) => (
                <Tile key={m.Id} width={282} height={158} title={m.Name} colors={gradFor(m.Name)} uri={jf.landscape(m)} badge={{ label: 'jellyfin', color: palette.jellyfin }} onPress={() => onOpen(m.Id)} />
              ))}
            </Row>
          )}

          {jf && home && home.resume.length > 0 && (
            <Row onReveal={revealRow} title="Continue watching">
              {home.resume.map((it) => {
                const pos = it.UserData?.PlaybackPositionTicks ?? 0;
                const total = it.RunTimeTicks ?? 0;
                return (
                  <Tile key={it.Id} width={282} height={158} title={it.SeriesName ?? it.Name} subtitle={it.Type === 'Episode' ? itemTitle(it) : `${Math.max(1, Math.round((total - pos) / TICKS / 60))} min left`} colors={gradFor(it.Name)} uri={jf.landscape(it)} progress={total ? pos / total : undefined} onPress={() => onOpen(it.Id)} />
                );
              })}
            </Row>
          )}

          {jf && nextUp.length > 0 && (
            <Row onReveal={revealRow} title="Next up">
              {nextUp.map((it) => (
                <Tile key={it.Id} width={282} height={158} title={it.SeriesName ?? it.Name} subtitle={itemTitle(it)} colors={gradFor(it.SeriesName ?? it.Name)} uri={jf.landscape(it)} onPress={() => onOpen(it.Id)} />
              ))}
            </Row>
          )}

          {soon.length > 0 && (
            <Row onReveal={revealRow} title="Coming soon">
              {soon.map((c) => (
                <Tile
                  key={c.id}
                  width={282}
                  height={158}
                  title={c.title}
                  subtitle={c.kind === 'movie' ? c.year?.toString() : `${episodeCode(c)}${c.season !== undefined && c.episode === 1 ? ' · new season' : ''}`}
                  colors={gradFor(c.title)}
                  uri={c.fanart ?? c.poster}
                  badge={{ label: releaseLabel(c.date), color: '#2b6fd9' }}
                  onPress={() => openSoon(c)}
                />
              ))}
            </Row>
          )}

          {requests.length > 0 && (
            <Row onReveal={revealRow} title="Your requests">
              {requests.map(({ item, label }) => (
                <Tile key={`${item.kind}${item.id}`} width={185} height={270} title={item.title} subtitle={label} colors={gradFor(item.title)} uri={item.poster} badge={{ label: item.kind === 'tv' ? 'series' : 'film', color: '#2b6fd9' }} onPress={() => setAsking(item)} />
              ))}
            </Row>
          )}

          {jf && recent.length > 0 && (
            <Row onReveal={revealRow} title="Recently added">
              {recent.map((it) => (
                <Tile key={it.Id} width={185} height={270} title={it.Name} colors={gradFor(it.Name)} uri={jf.poster(it)} onPress={() => onOpen(it.Id)} />
              ))}
            </Row>
          )}

          {jf && homeError && !home && (
            <T size={18} color="#ffd9d9" style={{ marginLeft: 36, marginTop: 12 }}>Jellyfin: {homeError}</T>
          )}
        </>
      )}
      <View style={{ height: 24 }} />
    </>
  );

  const dialog = asking ? <RequestDialog item={asking} cfg={seerrCfg} onClose={() => setAsking(null)} onRequested={reloadRequests} /> : null;

  if (nativePage) {
    return (
      <>
        <View style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720, overflow: 'hidden' }}>
          <Animated.View style={{ width: 960, transform: [{ translateY: pageY }] }} onLayout={(e) => { contentH.current = e.nativeEvent.layout.height; }}>
            {content}
          </Animated.View>
        </View>
        {dialog}
      </>
    );
  }
  return (
    <>
    <ScrollView
      ref={vScroller}
      scrollEventThrottle={16}
      onScroll={(e) => { vY.current = e.nativeEvent.contentOffset.y; }}
      style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }}
      showsVerticalScrollIndicator={false}
    >
      {content}
    </ScrollView>
    {dialog}
    </>
  );
}

/** A Home carousel: tiles centred as you move through them, and the page scrolled so the whole row stays on screen. */
function Row({ title, children, onReveal }: { title: string; children: React.ReactNode; onReveal?: (y: number, height: number) => void }) {
  const box = useRef<{ y: number; height: number } | null>(null);
  return (
    <View onLayout={(e) => { box.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }; }}>
      <T size={27} style={{ marginLeft: 36, marginTop: 4 }}>{title}</T>
      <FocusStrip style={{ marginTop: 8 }} onItemFocus={() => { if (box.current) onReveal?.(box.current.y, box.current.height); }}>
        {children}
      </FocusStrip>
    </View>
  );
}

type HeroData = { kind: 'jf'; item: JfItem } | { kind: 'live'; c: LiveChannel; p: EpgProgramme } | null;

/** Rotates through the hero slides every 10 seconds with a fade. Holds its own timer so only the hero re-renders. */
function HeroCarousel({ slides, onOpen, onPlayChannel, onFocused }: { slides: HeroData[]; onOpen: (id: string) => void; onPlayChannel: (c: LiveChannel) => void; onFocused?: () => void }) {
  const { jf } = useApp();
  const [idx, setIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const idxRef = useRef(0);
  idxRef.current = idx;
  const fade = useRef(new Animated.Value(1)).current;
  const n = slides.length || 1;
  const at = ((idx % n) + n) % n;
  const cur = slides[at];

  // Auto-advance every 10s (the timer restarts after each change, including manual ones).
  useEffect(() => {
    if (slides.length < 2) return;
    let alive = true;
    const id = setInterval(() => {
      // Load the next picture before switching so the fade never shows an empty hero.
      const next = slides[(idxRef.current + 1) % slides.length];
      const url = next?.kind === 'jf' && jf ? jf.backdrop(next.item, 1280) ?? jf.landscape(next.item, 1280) : undefined;
      const go = () => alive && setIdx((i) => i + 1);
      if (!url) return go();
      Promise.race([Image.prefetch(url).catch(() => false), new Promise((r) => setTimeout(r, 2500))]).then(go);
    }, 10000);
    return () => { alive = false; clearInterval(id); };
  }, [slides, jf, idx]);

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [idx, fade]);

  // Focused on the hero: Left/Right browse the slides, OK opens the one showing.
  useTVEventHandler((e) => {
    if (!focused || n < 2) return;
    if (e.eventType === 'right') setIdx((i) => i + 1);
    else if (e.eventType === 'left') setIdx((i) => i - 1);
  });
  const open = () => {
    if (cur?.kind === 'jf') onOpen(cur.item.Id);
    else if (cur?.kind === 'live') onPlayChannel(cur.c);
  };

  return (
    <Focusable noAutoFocus trap={['left', 'right']} onFocusChange={(f) => { setFocused(f); if (f) onFocused?.(); }} onPress={open} style={{ width: 960, height: 350, backgroundColor: '#061a6e' }}>
      <Animated.View style={{ flex: 1, opacity: fade }}>
        {cur?.kind === 'live' ? <Hero live={cur} /> : <Hero item={cur?.kind === 'jf' ? cur.item : undefined} />}
      </Animated.View>
      {n > 1 && (
        <View style={{ position: 'absolute', right: 120, bottom: 70, flexDirection: 'row', gap: 8 }}>
          {slides.map((_, k) => (
            <View key={k} style={{ width: k === at ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === at ? palette.white : 'rgba(255,255,255,0.45)' }} />
          ))}
        </View>
      )}
      {focused && <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 4, right: 4, bottom: 4, borderWidth: 3, borderColor: palette.white }} />}
    </Focusable>
  );
}

function Hero({ item, live }: { item?: JfItem; live?: { c: LiveChannel; p: EpgProgramme } }) {
  const { jf } = useApp();
  const art = item && jf ? jf.backdrop(item, 1280) ?? jf.landscape(item, 1280) : undefined;
  const text = useMemo(() => {
    const hashes = item?.ImageBlurHashes;
    const hash = hashes && (Object.values(hashes.Backdrop ?? {})[0] ?? Object.values(hashes.Thumb ?? {})[0] ?? Object.values(hashes.Primary ?? {})[0]);
    const px = hash ? decodeBlurhash(hash) : null;
    return px ? contrastingText(averageRegion(px, 16, 9, 0.08, 0.3, 0.8, 0.7)) : { color: palette.white, soft: '#e6eeff', shadow: palette.shade };
  }, [item]);
  const shadow = { textShadowColor: text.shadow, textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
  return (
    <View style={{ width: 960, height: 350, overflow: 'hidden' }}>
      {live ? (
        <LiveHeroArt c={live.c} p={live.p} />
      ) : art ? (
        <Art uri={art} colors={gradFor(item!.Name)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      ) : (
        <>
          <LinearGradient colors={['#10286a', '#040a1c', '#02050f']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
          <Disc left={690} top={20} size={300} color="rgba(180,104,47,0.22)" />
          <Disc left={725} top={55} size={230} color="rgba(196,120,56,0.4)" />
          <Disc left={765} top={95} size={150} color="rgba(222,160,88,0.7)" />
          <Disc left={795} top={125} size={90} color="rgba(245,197,122,0.95)" />
        </>
      )}
      {live && <LinearGradient colors={['rgba(2,10,50,0.8)', 'rgba(2,10,50,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />}
      <LinearGradient colors={['rgba(11,54,212,0)', palette.heroBlue]} locations={[0.45, 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', left: 90, right: 120, top: 118, gap: 10 }}>
        {live && <Eyebrow size={16} color={live.c ? palette.dangerBorder : palette.white}>ON NOW</Eyebrow>}
        {live ? (
          <>
            <T size={live.p.title.length > 18 ? 44 : 58} weight={600} color="#fff" style={{ letterSpacing: 1.2, textShadowColor: palette.shade, textShadowRadius: 6 }} numberOfLines={2}>{live.p.title.toUpperCase()}</T>
            <T size={20} color="#eaf1ff" style={{ textShadowColor: palette.shade, textShadowRadius: 6 }}>{`${live.c.num} ${live.c.name} · until ${fmtTime(live.p.stop)}`}</T>
          </>
        ) : (
          <>
            <T size={item && item.Name.length > 18 ? 44 : 58} weight={600} color={text.color} style={{ letterSpacing: 1.2, ...shadow }} numberOfLines={2}>{(item?.Name ?? 'ORBIT').toUpperCase()}</T>
            <T size={20} color={text.soft} style={shadow}>
              {item ? [KIND[item.Type] ?? item.Type, item.ProductionYear, runtimeLabel(item.RunTimeTicks)].filter(Boolean).join(' · ') : 'Jellyfin and live TV in one place'}
            </T>
          </>
        )}
      </View>
    </View>
  );
}

function LiveHeroArt({ c, p }: { c: LiveChannel; p: EpgProgramme }) {
  const art = useProgrammeArt(p, c);
  return <Art uri={art.uri} placeholder={art.placeholder} colors={gradFor(c.name)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />;
}

function Disc({ left, top, size, color }: { left: number; top: number; size: number; color: string }) {
  return <View style={{ position: 'absolute', left, top, width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}
