import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { WebVodVideo } from '../components/organisms/WebVodVideo/WebVodVideo';
import { LiveVideoSlot } from '../components/organisms/LiveVideoSlot/LiveVideoSlot';
import { playbackPosition } from '../lib/playback';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import { liveStream, useLiveStatus } from '../lib/liveStream';
import { itemTitle, TICKS } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { playPlan } from '../lib/streamChoice';
import { audioStreams, choiceFromPref, hasTrackChoices, isDefaultChoice, JfStream, prefFromChoice, resolveChoice, streamLabel, subtitleStreams, TrackChoice, TrackPref } from '../lib/tracks';
import { loadTrackPrefs, saveTrackPref } from '../lib/storage';
import { hasEnded, inNextWindow, NEXT_WINDOW_S, nextEpisode, nextSecsLeft } from '../lib/nextEpisode';
import { findFromStart, markOffered, OFFER_SECONDS, wasOffered, worthOffering } from '../lib/fromStart';
import { useRecordingNotice } from '../hooks/useRecordingNotice';
import { colors } from '../theme';
import { Back, PAD, safeBottom, safeTop, Sheet, SheetRow } from './ui';

export type PhoneSource = { kind: 'vod'; item: JfItem; resumeTicks: number } | { kind: 'live'; channel: LiveChannel };

const BITRATE = { Auto: 8_000_000, '1080p': 8_000_000, '720p': 4_000_000 } as const;

/** An unguessable id for this playback (it is sent to the server inside the stream URL). */
function newSessionId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const code = (it: JfItem) => (it.Type === 'Episode' ? `S${it.ParentIndexNumber ?? 0}:E${it.IndexNumber ?? '?'}` : it.ProductionYear ? String(it.ProductionYear) : 'Recording');

function Card({ image, heading, status, title, sub, pct, actions }: { image?: string; heading: string; status: string; title: string; sub?: string; pct?: number; actions: { label: string; primary?: boolean; onPress: () => void }[] }) {
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, padding: 12, gap: 10, backgroundColor: 'rgba(8,24,110,0.92)', borderWidth: 1, borderColor: colors.line, zIndex: 5, marginBottom: safeBottom }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 120, aspectRatio: 16 / 9, backgroundColor: '#111' }}>{image ? <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}</View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={12} weight={500} color={colors.accent}>{heading.toUpperCase()}</T>
          <T size={16} weight={600} numberOfLines={2}>{title}</T>
          {sub ? <T size={13} weight={300} color={colors.textSoft} numberOfLines={2}>{sub}</T> : null}
          <T size={12} weight={300} color={colors.textSoft}>{status}</T>
        </View>
      </View>
      {pct !== undefined && <View style={{ height: 3, backgroundColor: colors.line }}><View style={{ height: 3, width: `${pct * 100}%`, backgroundColor: '#5fc3e8' }} /></View>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {actions.map((a) => (
          <Pressable key={a.label} onPress={a.onPress} style={{ flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: a.primary ? colors.white : 'transparent', borderWidth: a.primary ? 0 : 1, borderColor: colors.outline }}>
            <T size={15} weight={600} color={a.primary ? colors.bgB : colors.white}>{a.label}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * Full-screen video. Films play as HLS (so a phone never gets a file it can't decode) with the browser's own controls;
 * live TV shares the app's live player. The rest matches the TV player: audio and subtitle choice (remembered per series),
 * Up next, Watch from start, channel zapping and the recording-about-to-start notice.
 */
export function PhonePlayer({ source, onExit, onPlayNext, onWatchFromStart, onSwitchChannel }: { source: PhoneSource; onExit: () => void; onPlayNext?: (item: JfItem) => void; onWatchFromStart?: (item: JfItem) => void; onSwitchChannel?: (c: LiveChannel) => void }) {
  const { jf, settings, store, programmesFor } = useApp();
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const el = useRef<HTMLVideoElement | null>(null);
  const session = useRef(newSessionId());
  const vod = source.kind === 'vod' ? source : null;
  const live = source.kind === 'live' ? source : null;
  const vodId = vod?.item.Id ?? null;
  const [, tick] = useState(0);

  // ---- film: tracks -------------------------------------------------------------
  const [streams, setStreams] = useState<JfStream[]>([]);
  const [choice, setChoice] = useState<TrackChoice>({});
  const choiceRef = useRef<TrackChoice>({});
  const prefs = useRef<Record<string, TrackPref>>({});
  const pendingSeek = useRef<number | null>(vod && vod.resumeTicks > 0 ? vod.resumeTicks / TICKS : null);
  const [url, setUrl] = useState<string | null>(() => (vod && jf ? jf.hlsUrl(vod.item.Id, session.current, BITRATE[settings.maxQuality], true) : null));
  const [menu, setMenu] = useState(false);

  /** Restart the stream with these tracks, from the current position (subtitles are burned in by the server). */
  const applyChoice = useCallback((c: TrackChoice) => {
    if (!vod || !jf) return;
    const pos = el.current?.currentTime || vod.resumeTicks / TICKS;
    jf.reportStopped(vod.item.Id, session.current, Math.floor(pos * TICKS));
    session.current = newSessionId(); // a new transcode job for the new tracks
    jf.reportStart(vod.item.Id, session.current, Math.floor(pos * TICKS));
    choiceRef.current = c;
    setChoice(c);
    pendingSeek.current = pos;
    setBuffering(true);
    setUrl(jf.hlsUrl(vod.item.Id, session.current, BITRATE[settings.maxQuality], true, c));
  }, [vod, jf, settings.maxQuality]);

  useEffect(() => {
    if (!vod || !jf) return;
    let alive = true;
    Promise.all([jf.mediaStreams(vod.item.Id), loadTrackPrefs()]).then(([s, p]) => {
      if (!alive) return;
      prefs.current = p;
      setStreams(s);
      const fromPref = choiceFromPref(s, vod.item.SeriesId ? p[vod.item.SeriesId] : undefined);
      if (!isDefaultChoice(s, fromPref) && !Object.keys(choiceRef.current).length) applyChoice(fromPref);
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vodId]);

  const chooseTracks = (part: TrackChoice) => {
    applyChoice({ ...choiceRef.current, ...part });
    const sid = vod?.item.SeriesId;
    if (sid) {
      const pref = prefFromChoice(streams, part, prefs.current[sid]);
      prefs.current = { ...prefs.current, [sid]: pref };
      saveTrackPref(sid, pref);
    }
  };

  // ---- film: progress, end, up next --------------------------------------------
  /** Where the film is, or where it is about to resume from if it hasn't started yet (see playbackPosition). */
  const position = () => playbackPosition({ started: pendingSeek.current === null, current: el.current?.currentTime ?? 0, pendingSeek: pendingSeek.current, resumeSecs: 0 });
  const stopped = useRef(false);
  useEffect(() => {
    if (!vod || !jf) return;
    const id = vod.item.Id;
    jf.reportStart(id, session.current, vod.resumeTicks);
    let n = 0;
    const t = setInterval(() => {
      tick((x) => x + 1);
      const v = el.current;
      if (v && hasEnded(v.currentTime, v.duration)) endRef.current();
      // not until the resume seek has happened: a slow start must not report "at 0:00" and wipe the resume point
      if (v && ++n % 15 === 0 && pendingSeek.current === null) jf.reportProgress(id, session.current, Math.floor(v.currentTime * TICKS), v.paused);
    }, 1000);
    return () => {
      clearInterval(t);
      if (!stopped.current) { stopped.current = true; jf.reportStopped(id, session.current, Math.floor(position() * TICKS)); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vodId]);

  const [nextEp, setNextEp] = useState<JfItem | null>(null);
  const [dismissedNext, setDismissedNext] = useState(false);
  const left = useRef(false);
  const endRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!vod || !jf || vod.item.Type !== 'Episode' || !vod.item.SeriesId) return;
    let alive = true;
    jf.episodes(vod.item.SeriesId).then((eps) => { if (alive) setNextEp(nextEpisode(eps, vod.item.Id)); }).catch(() => {});
    return () => { alive = false; };
  }, [jf, vodId]);

  /** Finish the film for good (watched), then play the next episode or leave. */
  const finish = useCallback((toNext: boolean) => {
    if (left.current || !vod) return;
    left.current = true;
    stopped.current = true;
    el.current?.pause();
    jf?.reportStopped(vod.item.Id, session.current, Math.floor(position() * TICKS));
    if (toNext && nextEp && onPlayNext) onPlayNext(nextEp); else onExit();
  }, [vod, jf, nextEp, onPlayNext, onExit]);

  const autoNext = settings.autoplayNext === 'On' && !!nextEp && !!onPlayNext;
  const cur = el.current?.currentTime ?? 0;
  const dur = el.current?.duration ?? 0;
  const cardOn = !!vod && autoNext && !dismissedNext && !left.current && inNextWindow(cur, Number.isFinite(dur) ? dur : 0);
  const secsLeft = nextSecsLeft(cur, dur);
  endRef.current = () => finish(autoNext && !dismissedNext);
  // the countdown card plays the next episode when it runs out
  useEffect(() => {
    if (cardOn && secsLeft <= 0) finish(true);
  }, [cardOn, secsLeft, finish]);

  // ---- live ---------------------------------------------------------------------
  const channel = live?.channel;
  useEffect(() => {
    if (!live) return;
    { const plan = playPlan(live.channel); liveStream.play(plan.url, plan.alternates); }
    return () => liveStream.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.channel.id]);
  const liveStatus = useLiveStatus();
  useEffect(() => {
    if (!live) return;
    if (liveStatus.state === 'ready') { setBuffering(false); setError(null); } else if (liveStatus.state === 'loading') setBuffering(true); else if (liveStatus.state === 'error') { setBuffering(false); setError(liveStatus.message ?? 'This stream could not be played.'); }
  }, [liveStatus, live]);

  // channel zapping: the previous / next channel in number order
  const order = useMemo(() => store.view({ sort: 'number', cacheKey: 'zap' }), [store]);
  const zap = (d: number) => {
    if (!channel) return;
    const i = order.indexOf(channel.id);
    const next = order.wrap((i < 0 ? 0 : i) + d);
    if (next && onSwitchChannel) onSwitchChannel(next);
  };
  const now = Date.now();
  const prog = channel ? programmesFor(channel).find((p) => p.start <= now && now < p.stop) : undefined;
  const upNext = channel && prog ? programmesFor(channel).find((p) => p.start >= prog.stop) : undefined;

  // watch from start: this programme is also in the library (or being recorded)
  const [offer, setOffer] = useState<{ item: JfItem; at: number } | null>(null);
  const tunedId = channel?.id;
  useEffect(() => {
    setOffer(null);
    if (!live || !jf || !channel || settings.offerFromStart !== 'On' || !onWatchFromStart) return;
    const t = Date.now();
    const p = programmesFor(channel).find((x) => x.start <= t && t < x.stop);
    if (!p || !worthOffering(p, t) || wasOffered(channel, p)) return; // once per programme per session
    markOffered(channel, p);
    let alive = true;
    findFromStart(jf, channel, p).then((item) => { if (alive && item) setOffer({ item, at: Date.now() }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tunedId]);
  useEffect(() => {
    if (!offer) return;
    const t = setTimeout(() => setOffer(null), OFFER_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [offer]);

  // a recording on another channel is about to start and would need this stream
  const notice = useRecordingNotice({ channel, onSwitch: (c) => onSwitchChannel?.(c), onStop: onExit });

  const onElement = useCallback((v: HTMLVideoElement | null) => { el.current = v; if (v) v.controls = true; }, []);
  const onReady = useCallback(() => {
    setBuffering(false);
    if (pendingSeek.current !== null && el.current) { el.current.currentTime = pendingSeek.current; pendingSeek.current = null; }
  }, []);

  const title = vod ? itemTitle(vod.item) : `${channel!.num}  ${channel!.name}`;
  const canPickTracks = !!vod && hasTrackChoices(streams);
  const cs = resolveChoice(streams, choice);
  const topBar = (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: safeTop, flexDirection: 'row', alignItems: 'center', paddingRight: 12, backgroundColor: 'rgba(0,0,0,0.35)', zIndex: 4 }}>
      <Back onPress={() => (vod ? finish(false) : onExit())} />
      <T size={16} weight={500} numberOfLines={1} style={{ flex: 1 }}>{title}</T>
      {canPickTracks && <Pressable onPress={() => setMenu(true)} style={{ height: 34, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.outline, justifyContent: 'center' }}><T size={13} weight={600}>Audio and subtitles</T></Pressable>}
    </View>
  );

  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#000', zIndex: 40 }}>
      {vod && url ? <WebVodVideo url={url} hls onElement={onElement} onReady={onReady} onLoading={() => setBuffering(true)} onError={(m) => { setBuffering(false); setError(m); }} /> : null}
      {live ? <LiveVideoSlot fit="contain" /> : null}
      {topBar}
      {buffering && !error ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.white} size="large" /></View> : null}

      {live && channel && !offer && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: safeBottom, backgroundColor: 'rgba(0,10,60,0.75)', zIndex: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: PAD, gap: 12 }}>
            <Pressable accessibilityLabel="Previous channel" onPress={() => zap(-1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.outline }}><T size={18} weight={600}>‹</T></Pressable>
            <View style={{ flex: 1 }}>
              <T size={16} weight={600} numberOfLines={1}>{prog?.title ?? channel.name}</T>
              <T size={13} weight={300} color={colors.textSoft} numberOfLines={1}>{prog ? `${fmtTime(prog.start)} – ${fmtTime(prog.stop)}${upNext ? ` · Next: ${upNext.title}` : ''}` : channel.name}</T>
            </View>
            <Pressable accessibilityLabel="Next channel" onPress={() => zap(1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.outline }}><T size={18} weight={600}>›</T></Pressable>
          </View>
        </View>
      )}

      {offer && live && jf && (
        <Card heading="Watch from start" status={`Dismisses in ${Math.max(0, Math.ceil(OFFER_SECONDS - (Date.now() - offer.at) / 1000))}s`} image={jf.landscape(offer.item, 360)} title={offer.item.SeriesName ?? offer.item.Name} sub={offer.item.Type === 'Episode' ? `${code(offer.item)} · ${offer.item.Name}` : code(offer.item)}
          actions={[{ label: 'Watch from start', primary: true, onPress: () => { const it = offer.item; setOffer(null); onWatchFromStart?.(it); } }, { label: 'Keep watching', onPress: () => setOffer(null) }]} />
      )}
      {cardOn && nextEp && jf && (
        <Card heading="Up next" status={`Playing in ${secsLeft}s`} image={jf.landscape(nextEp, 360)} title={itemTitle(nextEp)} sub={nextEp.Overview} pct={Math.min(1, Math.max(0, 1 - secsLeft / NEXT_WINDOW_S))}
          actions={[{ label: 'Play now', primary: true, onPress: () => finish(true) }, { label: 'Cancel', onPress: () => setDismissedNext(true) }]} />
      )}

      {error ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, zIndex: 6 }}>
          <T size={17} weight={400} style={{ textAlign: 'center' }}>{error}</T>
          <Pressable onPress={onExit} style={{ paddingHorizontal: 24, height: 44, borderWidth: 1, borderColor: colors.outline, justifyContent: 'center' }}><T size={16} weight={500}>Close</T></Pressable>
        </View>
      ) : null}

      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          <ScrollView style={{ maxHeight: 460 }}>
            <T size={12} weight={500} color={colors.accent} style={{ padding: PAD, paddingBottom: 6 }}>AUDIO</T>
            {audioStreams(streams).map((s) => <SheetRow key={s.Index} label={`${cs.audio === s.Index ? '✓  ' : ''}${streamLabel(s)}`} onPress={() => { setMenu(false); chooseTracks({ audio: s.Index }); }} />)}
            <T size={12} weight={500} color={colors.accent} style={{ padding: PAD, paddingBottom: 6 }}>SUBTITLES</T>
            <SheetRow label={`${cs.subtitle === null ? '✓  ' : ''}Off`} onPress={() => { setMenu(false); chooseTracks({ subtitle: null }); }} />
            {subtitleStreams(streams).map((s) => <SheetRow key={s.Index} label={`${cs.subtitle === s.Index ? '✓  ' : ''}${streamLabel(s)}`} onPress={() => { setMenu(false); chooseTracks({ subtitle: s.Index }); }} />)}
            <T size={12} weight={300} color={colors.textSoft} style={{ padding: PAD }}>Subtitles are added to the picture by the server, so Orbit streams from it while they are on.</T>
          </ScrollView>
        </Sheet>
      )}
      {notice.dialog}
    </View>
  );
}
