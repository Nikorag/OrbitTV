import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, Platform, View } from 'react-native';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { ProgrammeActions } from '../components/organisms/ProgrammeActions/ProgrammeActions';
import { Glass } from '../components/atoms/Glass/Glass';
import { LiveVideoSlot } from '../components/organisms/LiveVideoSlot/LiveVideoSlot';
import { liveStream, useLiveStatus } from '../lib/liveStream';
import { WebVodVideo } from '../components/organisms/WebVodVideo/WebVodVideo';
import { useTVEventHandler } from '../lib/tv';
import { VideoView } from 'expo-video';
import { vodSession } from '../lib/vodSession';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { useRecordingGuard } from '../hooks/useRecordingGuard';
import { findFromStart, markOffered, OFFER_SECONDS, wasOffered, worthOffering } from '../lib/fromStart';
import { TrackMenu } from '../components/molecules/TrackMenu/TrackMenu';
import { choiceFromPref, hasTrackChoices, isDefaultChoice, JfStream, prefFromChoice, TrackChoice, TrackPref } from '../lib/tracks';
import { loadTrackPrefs, saveTrackPref } from '../lib/storage';
import { fmtTime } from '../data';
import { useProgrammeArt } from '../lib/artwork';
import { itemTitle, JfItem, TICKS } from '../lib/jellyfin';
import { hasEnded, inNextWindow, NEXT_COUNTDOWN_S, nextEpisode } from '../lib/nextEpisode';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { colors } from '../theme';
import { Eyebrow } from '../components/atoms/Eyebrow/Eyebrow';

export type PlaySource = { kind: 'live'; channel: LiveChannel } | { kind: 'vod'; item: JfItem; resumeTicks: number };

const BITRATE = { Auto: 40_000_000, '1080p': 8_000_000, '720p': 4_000_000 } as const;

function clockStr(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${h ? h + ':' : ''}${h ? String(m).padStart(2, '0') : m}:${String(s).padStart(2, '0')}`;
}

export function PlayerScreen({ source, onExit, onChannelChange, onPlayNext, onWatchFromStart }: { source: PlaySource; onExit: () => void; onChannelChange: (c: LiveChannel) => void; onPlayNext?: (item: JfItem) => void; onWatchFromStart?: (item: JfItem) => void }) {
  const { jf, channels, programmesFor, settings, favourites, toggleFavourite } = useApp();
  const guard = useRecordingGuard();
  const [actions, setActions] = useState<{ c: LiveChannel; p: EpgProgramme } | null>(null); // recording options for a programme that isn't on now
  const player = vodSession.player; // shared, so Back can park it paused instead of tearing it down
  // In the browser Jellyfin video plays in a plain <video> (hls.js for transcodes); `ctl` gives both the same API.
  const vodEl = useRef<HTMLVideoElement | null>(null);
  const [vodSrc, setVodSrc] = useState<{ url: string; hls: boolean } | null>(null);
  const webCtl = useMemo(() => ({
    get playing() { const v = vodEl.current; return !!v && !v.paused; },
    get currentTime() { return vodEl.current?.currentTime ?? 0; },
    set currentTime(x: number) { if (vodEl.current) vodEl.current.currentTime = x; },
    get duration() { const d = vodEl.current?.duration ?? 0; return Number.isFinite(d) ? d : 0; },
    play() { vodEl.current?.play().catch(() => {}); },
    pause() { vodEl.current?.pause(); },
    seekBy(n: number) { const v = vodEl.current; if (v) v.currentTime = Math.max(0, v.currentTime + n); },
  }), []);
  const webVod = Platform.OS === 'web' && source.kind === 'vod';
  const ctl = (webVod ? webCtl : player) as typeof player;
  const [channel, setChannel] = useState<LiveChannel | null>(source.kind === 'live' ? source.channel : null);
  const [overlay, setOverlay] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(true);
  const [, setTick] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mode = useRef<'direct' | 'hls'>('direct');
  const sessionId = useRef(`orbit-${Date.now().toString(36)}`);
  const resumed = useRef(false);
  // Audio / subtitle choice (Jellyfin video). A non-default choice needs a server stream, so it forces HLS.
  const [streams, setStreams] = useState<JfStream[]>([]);
  const [choice, setChoice] = useState<TrackChoice>({});
  const choiceRef = useRef<TrackChoice>({});
  const [menu, setMenu] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const prefs = useRef<Record<string, TrackPref>>({});

  /** Live TV: the channel/time being browsed in the banner (not yet tuned). */
  const [browse, setBrowse] = useState<{ id: string; t: number } | null>(null);
  const [seekDir, setSeekDir] = useState<'back' | 'fwd' | null>(null);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showOverlay = useCallback(() => {
    setOverlay(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      // a paused film keeps its controls on screen
      if (source.kind === 'vod' && !ctl.playing) return;
      setOverlay(false);
      setBrowse(null);
    }, 6000);
  }, [source.kind, ctl]);

  // ---- load media -------------------------------------------------------
  const loadVod = useCallback(
    (m: 'direct' | 'hls') => {
      if (source.kind !== 'vod' || !jf) return;
      mode.current = m;
      const id = source.item.Id;
      const uri = m === 'direct' ? jf.directUrl(id) : jf.hlsUrl(id, sessionId.current, BITRATE[settings.maxQuality], Platform.OS === 'web', choiceRef.current);
      if (Platform.OS === 'web') {
        setVodSrc({ url: uri, hls: m === 'hls' });
        return;
      }
      player.replace({ uri, contentType: m === 'hls' ? 'hls' : 'auto' });
      player.play();
    },
    [source, jf, player, settings.maxQuality],
  );

  useEffect(() => {
    setError(null);
    setBuffering(true);
    resumed.current = false;
    if (source.kind === 'live') {
      const ch = channel ?? source.channel;
      liveStream.play(ch.url); // shared with the sidebar preview: no-op if it is already playing
    } else {
      liveStream.stop();
      const parked = Platform.OS !== 'web' ? vodSession.take(source.item.Id) : null;
      if (parked) {
        // Coming back from the menu: it is still loaded and paused where it was.
        mode.current = parked.mode;
        sessionId.current = parked.sessionId;
        choiceRef.current = parked.tracks ?? {};
        setChoice(choiceRef.current);
        resumed.current = true;
        setBuffering(false);
        player.play();
      } else {
        vodSession.release(jf); // a different video may have been parked
        loadVod(settings.directPlay === 'On' ? 'direct' : 'hls');
        jf?.reportStart(source.item.Id, sessionId.current, source.resumeTicks);
      }
    }
    showOverlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, source]);

  // Live status comes from the shared live player.
  const liveStatus = useLiveStatus();
  useEffect(() => {
    if (source.kind !== 'live') return;
    if (liveStatus.state === 'ready') { setBuffering(false); setError(null); }
    else if (liveStatus.state === 'loading') setBuffering(true);
    else if (liveStatus.state === 'error') { setBuffering(false); setError(liveStatus.message ?? 'This stream could not be played.'); }
  }, [liveStatus, source.kind]);

  // ---- status, resume, fallback ------------------------------------------
  const onVodReady = useCallback(() => {
    setBuffering(false);
    setError(null);
    if (source.kind === 'vod' && !resumed.current) {
      resumed.current = true;
      const t = pendingSeek.current ?? source.resumeTicks / TICKS; // after switching tracks, carry on from where we were
      pendingSeek.current = null;
      if (t > 0) ctl.currentTime = t;
    }
  }, [source, ctl]);

  const onMediaError = useCallback(
    (msg?: string) => {
      if (source.kind === 'vod' && mode.current === 'direct') {
        loadVod('hls'); // codec/container not playable directly: let the server transcode
      } else {
        setBuffering(false);
        setError(msg ?? 'This stream could not be played.');
      }
    },
    [source, loadVod],
  );

  useEffect(() => {
    if (source.kind !== 'vod') return;
    const sub = player.addListener('statusChange', ({ status, error: err }) => {
      if (status === 'readyToPlay') onVodReady();
      else if (status === 'loading') setBuffering(true);
      else if (status === 'error') onMediaError(err?.message);
    });
    return () => sub.remove();
  }, [player, source.kind, onVodReady, onMediaError]);

  // ---- audio / subtitle tracks ---------------------------------------------
  /** Restart the stream with these tracks, from the current position. */
  const applyChoice = useCallback((c: TrackChoice, all: JfStream[] = streams) => {
    if (source.kind !== 'vod' || !jf) return;
    const pos = ctl.currentTime || source.resumeTicks / TICKS;
    const old = sessionId.current;
    jf.reportStopped(source.item.Id, old, Math.floor(pos * TICKS));
    sessionId.current = `orbit-${Date.now().toString(36)}`; // a new transcode job for the new tracks
    jf.reportStart(source.item.Id, sessionId.current, Math.floor(pos * TICKS));
    choiceRef.current = c;
    setChoice(c);
    pendingSeek.current = pos;
    resumed.current = false;
    setBuffering(true);
    loadVod(isDefaultChoice(all, c) && settings.directPlay === 'On' ? 'direct' : 'hls');
  }, [source, jf, ctl, streams, loadVod, settings.directPlay]);

  useEffect(() => {
    if (source.kind !== 'vod' || !jf) return;
    let alive = true;
    Promise.all([jf.mediaStreams(source.item.Id), loadTrackPrefs()]).then(([s, p]) => {
      if (!alive) return;
      prefs.current = p;
      setStreams(s);
      // Carry the series' remembered languages over, unless we've resumed a parked video that already has its own.
      const fromPref = choiceFromPref(s, source.item.SeriesId ? p[source.item.SeriesId] : undefined);
      if (!isDefaultChoice(s, fromPref) && !Object.keys(choiceRef.current).length) applyChoice(fromPref, s);
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jf, source]);

  const chooseTracks = useCallback((part: TrackChoice) => {
    const next = { ...choiceRef.current, ...part };
    applyChoice(next);
    const sid = source.kind === 'vod' ? source.item.SeriesId : undefined;
    if (sid) {
      const pref = prefFromChoice(streams, part, prefs.current[sid]);
      prefs.current = { ...prefs.current, [sid]: pref };
      saveTrackPref(sid, pref);
    }
  }, [applyChoice, source, streams]);
  const canPickTracks = source.kind === 'vod' && hasTrackChoices(streams);

  const endRef = useRef<() => void>(() => {});

  // ---- clock + Jellyfin progress -------------------------------------------
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      setTick((t) => t + 1);
      if (source.kind === 'vod' && hasEnded(ctl.currentTime, ctl.duration)) endRef.current();
      if (source.kind === 'vod' && jf && ++n % 15 === 0) {
        try {
          jf.reportProgress(source.item.Id, sessionId.current, Math.floor(ctl.currentTime * TICKS), !ctl.playing);
        } catch {}
      }
    }, 1000);
    return () => clearInterval(id);
  }, [ctl, jf, source]);

  const stopped = useRef(false);
  const exit = useCallback(() => {
    if (!stopped.current) {
      stopped.current = true;
      try {
        ctl.pause();
      } catch {}
      if (source.kind === 'vod' && jf) {
        const ticks = Math.floor(ctl.currentTime * TICKS);
        if (Platform.OS !== 'web' && !error) {
          // Park it: paused here, last frame kept in the preview; Back again from the menu resumes it full screen.
          jf.reportProgress(source.item.Id, sessionId.current, ticks, true);
          vodSession.park({ id: source.item.Id, sessionId: sessionId.current, mode: mode.current, tracks: choiceRef.current });
        } else {
          jf.reportStopped(source.item.Id, sessionId.current, ticks);
          if (Platform.OS !== 'web') vodSession.release();
        }
      }
    }
    onExit();
  }, [source, jf, ctl, onExit, error]);

  // ---- watch from start (live programme that is also in the library) --------
  const [offer, setOffer] = useState<{ item: JfItem; at: number } | null>(null);
  const tunedId = source.kind === 'live' ? channel?.id : undefined;
  useEffect(() => {
    setOffer(null);
    if (source.kind !== 'live' || !jf || !channel || settings.offerFromStart !== 'On' || !onWatchFromStart) return;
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

  // ---- up next (series episodes) ------------------------------------------
  const [nextEp, setNextEp] = useState<JfItem | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const left = useRef(false);
  useEffect(() => {
    if (source.kind !== 'vod' || !jf || source.item.Type !== 'Episode' || !source.item.SeriesId) return;
    let alive = true;
    jf.episodes(source.item.SeriesId).then((eps) => { if (alive) setNextEp(nextEpisode(eps, source.item.Id)); }).catch(() => {});
    return () => { alive = false; };
  }, [jf, source]);

  /** Finish the video for good (watched), then play the next episode or return Home. Never parks it. */
  const finish = useCallback((toNext: boolean) => {
    if (left.current || source.kind !== 'vod') return;
    left.current = true;
    stopped.current = true;
    try { ctl.pause(); } catch {}
    jf?.reportStopped(source.item.Id, sessionId.current, Math.floor(ctl.currentTime * TICKS));
    if (toNext && nextEp && onPlayNext) onPlayNext(nextEp);
    else onExit();
  }, [source, jf, ctl, nextEp, onPlayNext, onExit]);

  const autoNext = settings.autoplayNext === 'On' && !!nextEp && !!onPlayNext;
  const curT = ctl.currentTime;
  const durT = ctl.duration;
  const cardOn = source.kind === 'vod' && autoNext && !dismissed && !left.current && inNextWindow(curT, durT);
  const cardRun = cardOn && ctl.playing; // a paused episode never skips itself
  const cardSince = useRef<number | null>(null);
  useEffect(() => {
    if (!cardRun) { cardSince.current = null; return; }
    cardSince.current = Date.now();
    const t = setTimeout(() => finish(true), NEXT_COUNTDOWN_S * 1000);
    return () => clearTimeout(t);
  }, [cardRun, finish]);
  endRef.current = () => finish(autoNext && !dismissed); // played to the end: next episode, or Home
  const secsLeft = cardSince.current ? Math.max(0, Math.ceil(NEXT_COUNTDOWN_S - (Date.now() - cardSince.current) / 1000)) : NEXT_COUNTDOWN_S;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (offer) { // dismiss the Watch from start card; live TV carries on
        setOffer(null);
        return true;
      }
      if (cardOn) { // cancel the Up next card; the episode carries on
        setDismissed(true);
        return true;
      }
      if (source.kind === 'live' && overlay && !error) {
        setOverlay(false);
        setBrowse(null);
        return true;
      }
      exit();
      return true;
    });
    return () => sub.remove();
  }, [exit, source.kind, overlay, error, cardOn, offer]);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  // ---- remote -------------------------------------------------------------
  const live = source.kind === 'live';
  const now = Date.now();

  const browseCh = (browse && channels.find((c) => c.id === browse.id)) || channel;
  const browseT = browse?.t ?? now;
  const browseIdx = browseCh ? channels.findIndex((c) => c.id === browseCh.id) : -1;
  const chAt = (i: number) => channels[(i + channels.length) % channels.length];

  const seek = (secs: number) => {
    try { ctl.seekBy(secs); } catch {}
    setSeekDir(secs < 0 ? 'back' : 'fwd');
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => setSeekDir(null), 900);
  };

  useTVEventHandler((e) => {
    if (actions || menu) return; // a dialog or menu has focus
    if (live) {
      if (offer) {
        if (e.eventType === 'select') { const it = offer.item; setOffer(null); onWatchFromStart?.(it); return; } // accept
        if (e.eventType === 'left') { setOffer(null); return; } // dismiss
        setOffer(null); // anything else (channel up/down...) dismisses it and carries on
      }
      if (!channel || !channels.length || !browseCh) return;
      const k = e.eventType;
      if (k === 'up' || k === 'down') {
        const next = chAt(browseIdx + (k === 'down' ? 1 : -1)); // up: next number, matching the guide order
        setBrowse({ id: next.id, t: Date.now() });
        showOverlay();
      } else if (k === 'left' || k === 'right') {
        const progs = programmesFor(browseCh);
        const cur = progs.find((p) => p.start <= browseT && browseT < p.stop);
        let nt = browseT;
        if (k === 'right') nt = cur ? cur.stop : (progs.find((p) => p.start > browseT)?.start ?? browseT);
        else nt = cur ? cur.start - 1 : (progs.filter((p) => p.stop <= browseT).pop()?.stop ?? browseT + 1) - 1;
        setBrowse({ id: browseCh.id, t: nt });
        showOverlay();
      } else if (k === 'select' || k === 'playPause') {
        const later = programmesFor(browseCh).find((p) => p.start <= browseT && browseT < p.stop);
        if (overlay && later && later.start > now) {
          // A future programme: offer to record it rather than tuning.
          if (hideTimer.current) clearTimeout(hideTimer.current);
          setActions({ c: browseCh, p: later });
        } else if (!overlay) { setBrowse(null); showOverlay(); }
        else if (browseCh.id !== channel.id) {
          guard.ask(browseCh, () => {
            setChannel(browseCh);
            onChannelChange(browseCh);
            setBrowse(null);
            showOverlay();
          });
        } else {
          setOverlay(false);
          setBrowse(null);
        }
      }
      return;
    }
    if (cardOn && e.eventType === 'select') { finish(true); return; } // accept: play the next episode now
    switch (e.eventType) {
      case 'select':
      case 'playPause':
        ctl.playing ? ctl.pause() : ctl.play();
        showOverlay();
        break;
      case 'left':
        seek(-10);
        showOverlay();
        break;
      case 'rewind':
        seek(-30);
        showOverlay();
        break;
      case 'right':
        seek(10);
        showOverlay();
        break;
      case 'fastForward':
        seek(30);
        showOverlay();
        break;
      case 'up':
        if (canPickTracks) { setMenu(true); break; }
        showOverlay();
        break;
      case 'down':
        showOverlay();
        break;
    }
  });

  // ---- render -------------------------------------------------------------
  const dur = ctl.duration;
  const cur = ctl.currentTime;

  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: '#000' }}>
      {live && <LiveVideoSlot fit="contain" />}
      {webVod && vodSrc && (
        <WebVodVideo
          key={vodSrc.url}
          url={vodSrc.url}
          hls={vodSrc.hls}
          onElement={(el) => { vodEl.current = el; }}
          onReady={onVodReady}
          onLoading={() => setBuffering(true)}
          onError={onMediaError}
        />
      )}
      {!live && Platform.OS !== 'web' && <VideoView player={player} nativeControls={false} contentFit="contain" surfaceType="textureView" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />}

      {/* Invisible focus target: without a focused view Android never delivers remote keys to the app. */}
      {!actions && !menu && <Focusable hasTVPreferredFocus trap={['left', 'right', 'up', 'down']} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720 }} />}

      {(buffering || error) && !overlay && (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 330, alignItems: 'center' }}>
          <T size={22}>{error ?? 'Loading…'}</T>
        </View>
      )}

      {overlay && live && browseCh && !offer && <ChannelBanner ch={browseCh} t={browseT} now={now} tuned={browseCh.id === channel?.id} prev={chAt(browseIdx - 1)} next={chAt(browseIdx + 1)} programmes={programmesFor(browseCh)} />}

      {overlay && source.kind === 'vod' && !cardOn && (
        <VodControls
          title={source.item.SeriesName ? `${source.item.SeriesName}: ${itemTitle(source.item)}` : source.item.Name}
          cur={cur}
          dur={dur}
          playing={ctl.playing}
          seekDir={seekDir}
          now={now}
          hint={canPickTracks ? 'Press UP for audio and subtitles' : undefined}
        />
      )}

      {offer && live && jf && (
        <NextBanner
          heading="Watch from start"
          status={`Dismisses in ${Math.max(0, Math.ceil(OFFER_SECONDS - (now - offer.at) / 1000))}s`}
          okLabel="Watch now"
          backLabel="Dismiss"
          imageUri={jf.landscape(offer.item, 460)}
          title={offer.item.SeriesName ?? offer.item.Name}
          code={offer.item.Type === 'Episode' ? `S${offer.item.ParentIndexNumber ?? 0}:E${offer.item.IndexNumber ?? '?'}` : offer.item.ProductionYear ? String(offer.item.ProductionYear) : 'Recording'}
          overview={offer.item.Type === 'Episode' ? `${offer.item.Name}. ${offer.item.Overview ?? ''}` : offer.item.Overview}
          secs={Math.max(0, Math.ceil(OFFER_SECONDS - (now - offer.at) / 1000))}
          total={OFFER_SECONDS}
          running
        />
      )}

      {cardOn && nextEp && jf && <NextBanner imageUri={jf.landscape(nextEp, 460)} title={itemTitle(nextEp)} code={`S${nextEp.ParentIndexNumber ?? 0}:E${nextEp.IndexNumber ?? '?'}`} overview={nextEp.Overview} secs={secsLeft} running={cardRun} />}

      {error && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 60, backgroundColor: 'rgba(0,0,12,0.8)' }}>
          <T size={20} color="#ffd9d9">{error}</T>
        </View>
      )}

      {guard.dialog}

      {menu && <TrackMenu streams={streams} choice={choice} onChoose={chooseTracks} onClose={() => { setMenu(false); showOverlay(); }} />}

      {actions && (
        <ProgrammeActions
          channel={actions.c}
          prog={actions.p}
          isFavourite={favourites.includes(actions.c.id)}
          onToggleFavourite={() => toggleFavourite(actions.c.id)}
          onWatch={() => {
            const c = actions.c;
            setActions(null);
            guard.ask(c, () => {
              setChannel(c);
              onChannelChange(c);
              setBrowse(null);
              showOverlay();
            });
          }}
          onClose={() => { setActions(null); showOverlay(); }}
        />
      )}
    </View>
  );
}

// ---- Up next banner (same glass look as the live TV channel overlay) --------------
function NextBanner({ imageUri, title, code, overview, secs, running, heading = 'Up next', status, okLabel = 'Play now', backLabel = 'Cancel', total = NEXT_COUNTDOWN_S }: { imageUri?: string; title: string; code: string; overview?: string; secs: number; running: boolean; heading?: string; status?: string; okLabel?: string; backLabel?: string; total?: number }) {
  const pct = running ? Math.min(1, Math.max(0, 1 - secs / total)) : 0;
  const action = (key: string, label: string, top: number, primary?: boolean) => (
    <View style={{ position: 'absolute', left: 1040, top, width: 200, height: 70, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: primary ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: primary ? colors.white : 'rgba(255,255,255,0.35)' }}>
      <Eyebrow size={13} color="#8ad4ff">{key}</Eyebrow>
      <T size={21} weight={600}>{label}</T>
    </View>
  );
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 24, height: 236 }}>
      {/* left: what this is, and the countdown */}
      <View style={{ position: 'absolute', left: 50, width: 270, top: 84, alignItems: 'flex-end', gap: 6 }}>
        <T size={26} weight={600}>{heading}</T>
        <T size={19} weight={300} color="#e0e0e0">{status ?? (running ? `Playing in ${secs}s` : 'Paused')}</T>
      </View>

      {/* the next episode */}
      <View style={{ position: 'absolute', left: 350, top: 16, width: 650, height: 204, flexDirection: 'row', padding: 12, gap: 20, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: 230 }}>
          <View style={{ width: 230, height: 129, overflow: 'hidden', backgroundColor: '#111' }}>
            {imageUri ? <Image source={{ uri: imageUri }} style={{ width: 230, height: 129 }} resizeMode="cover" /> : null}
          </View>
          <View style={{ height: 3, backgroundColor: colors.line }}>
            <View style={{ height: 3, width: `${pct * 100}%`, backgroundColor: '#5fc3e8' }} />
          </View>
          <T size={21} weight={600} style={{ marginTop: 12 }}>{code}</T>
        </View>
        <View style={{ flex: 1, gap: 10, paddingTop: 2 }}>
          <T size={24} weight={600} numberOfLines={1}>{title}</T>
          <T size={19} weight={400} color="#f2f2f2" numberOfLines={4} style={{ lineHeight: 28 }}>{overview ?? ''}</T>
        </View>
      </View>

      {/* actions */}
      {action('OK', okLabel, 30, true)}
      {action('BACK', backLabel, 116)}
    </Glass>
  );
}

// ---- Sky-style live TV banner ------------------------------------------------
function Thumb({ ch, prog, w, h }: { ch: LiveChannel; prog?: EpgProgramme; w: number; h: number }) {
  const art = useProgrammeArt(prog, ch);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#111' }}>
      <Image source={art.placeholder} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} resizeMode="cover" />
      {art.uri ? <Image source={{ uri: art.uri }} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} resizeMode="cover" /> : null}
    </View>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.white, paddingHorizontal: 4, height: 20, justifyContent: 'center' }}>
      <T size={13} weight={600}>{children}</T>
    </View>
  );
}

function ChannelBanner({ ch, t, now, programmes }: { ch: LiveChannel; t: number; now: number; tuned: boolean; prev: LiveChannel; next: LiveChannel; programmes: EpgProgramme[] }) {
  const prog = programmes.find((p) => p.start <= t && t < p.stop);
  const idx = prog ? programmes.indexOf(prog) : -1;
  const following = (idx >= 0 ? programmes.slice(idx + 1) : programmes.filter((p) => p.start > t)).slice(0, 2);
  const isNow = !!prog && prog.start <= now && now < prog.stop;
  const pct = prog && isNow ? Math.min(1, (now - prog.start) / (prog.stop - prog.start)) : 0;
  const day = new Date(now).toLocaleDateString(undefined, { weekday: 'long' });
  const hd = /\bHD\b/i.test(ch.name);
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 24, height: 236 }}>
      {/* left: channel selector */}
      <T size={24} color="#f0f0f0" style={{ position: 'absolute', left: 262, top: 70, width: 40, textAlign: 'center' }}>⌃</T>
      <View style={{ position: 'absolute', left: 50, width: 270, top: 104, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 }}>
        <T size={23} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>{ch.name}</T>
        <T size={26} weight={400}>{String(ch.num)}</T>
      </View>
      <T size={24} color="#f0f0f0" style={{ position: 'absolute', left: 262, top: 142, width: 40, textAlign: 'center' }}>⌄</T>
      <T size={19} weight={300} color="#e0e0e0" style={{ position: 'absolute', left: 60, top: 188 }}>{day}, {fmtTime(now)}</T>

      {/* selected programme */}
      <View style={{ position: 'absolute', left: 350, top: 16, width: 650, height: 204, flexDirection: 'row', padding: 12, gap: 20, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: 230 }}>
          <Thumb ch={ch} prog={prog} w={230} h={129} />
          <View style={{ height: 3, backgroundColor: colors.line }}>
            <View style={{ height: 3, width: `${pct * 100}%`, backgroundColor: '#5fc3e8' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <T size={21} weight={600}>{prog ? fmtTime(prog.start) : ''}</T>
            {hd && <Badge>HD</Badge>}
          </View>
        </View>
        <View style={{ flex: 1, gap: 10, paddingTop: 2 }}>
          <T size={24} weight={600} numberOfLines={1}>{prog?.title ?? ch.name}</T>
          <T size={19} weight={400} color="#f2f2f2" numberOfLines={4} style={{ lineHeight: 28 }}>{prog?.desc ?? (prog ? `${fmtTime(prog.start)} – ${fmtTime(prog.stop)}` : 'No guide information')}</T>
        </View>
      </View>

      {/* up next */}
      {following.map((p, i) => (
        <View key={p.start} style={{ position: 'absolute', left: 1040 + i * 230, top: 18, width: 200 }}>
          <T size={18} weight={400} numberOfLines={1} color="#ececec">{p.title}</T>
          <View style={{ marginTop: 10 }}><Thumb ch={ch} prog={p} w={200} h={112} /></View>
          <T size={20} weight={600} style={{ marginTop: 12 }}>{fmtTime(p.start)}</T>
        </View>
      ))}
    </Glass>
  );
}

// ---- Sky-style play / pause / seek controls (Jellyfin) -------------------------
const BAR_L = 190;
const BAR_W = 900;

function PlayGlyph({ playing, seekDir }: { playing: boolean; seekDir: 'back' | 'fwd' | null }) {
  if (seekDir) return <T size={15} weight={600} color="#fff">{seekDir === 'back' ? '◀◀' : '▶▶'}</T>;
  if (!playing) return <T size={17} weight={600} color="#fff" style={{ marginLeft: 3 }}>▶</T>;
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <View style={{ width: 5, height: 16, backgroundColor: colors.white }} />
      <View style={{ width: 5, height: 16, backgroundColor: colors.white }} />
    </View>
  );
}

function VodControls({ title, cur, dur, playing, seekDir, now, hint }: { title: string; cur: number; dur: number; playing: boolean; seekDir: 'back' | 'fwd' | null; now: number; hint?: string }) {
  const pct = dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;
  const x = BAR_L + pct * BAR_W;
  const day = new Date(now).toLocaleDateString(undefined, { weekday: 'long' });
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 270 }}>
      <T size={28} weight={500} numberOfLines={1} style={{ position: 'absolute', left: BAR_L, width: BAR_W, top: 50, textAlign: 'center' }}>{title}</T>
      <T size={22} weight={500} style={{ position: 'absolute', left: 60, top: 130, width: 120 }}>{clockStr(0)}</T>
      <View style={{ position: 'absolute', left: BAR_L, top: 142, width: BAR_W, height: 4, backgroundColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: pct * BAR_W, height: 4, backgroundColor: 'rgba(255,255,255,0.9)' }} />
      </View>
      <T size={22} weight={500} style={{ position: 'absolute', left: BAR_L + BAR_W + 24, top: 130 }}>{clockStr(dur)}</T>
      <View style={{ position: 'absolute', left: x - 24, top: 120, width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: '#2b86d9', backgroundColor: '#17508f', alignItems: 'center', justifyContent: 'center' }}>
        <PlayGlyph playing={playing} seekDir={seekDir} />
      </View>
      <T size={21} weight={500} color="#8ad4ff" style={{ position: 'absolute', left: x - 50, width: 100, textAlign: 'center', top: 180 }}>{clockStr(cur)}</T>
      <T size={21} weight={300} color="#e3ecff" style={{ position: 'absolute', left: 60, top: 210 }}>{day}, {fmtTime(now)}</T>
      {hint ? <T size={19} weight={300} color="#8ad4ff" style={{ position: 'absolute', right: 60, top: 212 }}>{hint}</T> : null}
    </Glass>
  );
}
