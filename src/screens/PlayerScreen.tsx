import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState, Platform, View } from 'react-native';
import { BACK, useBack } from '../lib/back';
import { playbackLifecycle } from '../lib/playbackLifecycle';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { ProgrammeActions } from '../components/organisms/ProgrammeActions/ProgrammeActions';
import { LiveVideoSlot } from '../components/organisms/LiveVideoSlot/LiveVideoSlot';
import { liveStream, useLiveStatus } from '../lib/liveStream';
import { playPlan, streamPrefs } from '../lib/streamChoice';
import { streamsOf } from '../lib/mux';
import { ChoiceDialog } from '../components/organisms/ChoiceDialog/ChoiceDialog';
import { WebVodVideo } from '../components/organisms/WebVodVideo/WebVodVideo';
import { useTVEventHandler } from '../lib/tv';
import { VideoView } from 'expo-video';
import { vodSession } from '../lib/vodSession';
import { playbackPosition } from '../lib/playback';
import { backgroundResume } from '../lib/backgroundResume';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { useRecordingGuard } from '../hooks/useRecordingGuard';
import { findFromStart, markOffered, OFFER_SECONDS, wasOffered, worthOffering } from '../lib/fromStart';
import { TrackMenu } from '../components/molecules/TrackMenu/TrackMenu';
import { choiceFromPref, hasTrackChoices, isDefaultChoice, isTextSubtitle, JfStream, prefFromChoice, TrackChoice, TrackPref } from '../lib/tracks';
import { loadTrackPrefs, saveTrackPref } from '../lib/storage';
import { itemTitle, JfItem, TICKS } from '../lib/jellyfin';
import { hasEnded, inNextWindow, nextEpisode, nextSecsLeft, playerNeedsClock } from '../lib/nextEpisode';
import type { LiveChannel } from '../lib/m3u';
import type { EpgProgramme } from '../lib/xmltv';
import { NextBanner } from '../components/organisms/NextBanner/NextBanner';
import { ChannelBanner } from '../components/organisms/ChannelBanner/ChannelBanner';
import { VodControls } from '../components/organisms/VodControls/VodControls';

export type PlaySource = { kind: 'live'; channel: LiveChannel } | { kind: 'vod'; item: JfItem; resumeTicks: number };

const BITRATE = { Auto: 40_000_000, '1080p': 8_000_000, '720p': 4_000_000 } as const;

export function PlayerScreen({ source, onExit, onChannelChange, onPlayNext, onWatchFromStart }: { source: PlaySource; onExit: () => void; onChannelChange: (c: LiveChannel) => void; onPlayNext?: (item: JfItem) => void; onWatchFromStart?: (item: JfItem) => void }) {
  const { jf, store, programmesFor, settings, favourites, toggleFavourite, sources } = useApp();
  const [streamMenu, setStreamMenu] = useState(false); // pick one of a channel's other streams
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
  // On the TV, play and pause go through vodSession (not the player directly): it knows whether the video is meant to be
  // playing even before it has loaded, and holds it while the app is in the background.
  const nativeCtl = useMemo(() => ({
    get playing() { return player.playing; },
    get currentTime() { return player.currentTime; },
    set currentTime(x: number) { player.currentTime = x; },
    get duration() { return player.duration; },
    play() { vodSession.play(); },
    pause() { vodSession.pause(); },
    seekBy(n: number) { player.seekBy(n); },
  }), [player]);
  const ctl = webVod ? webCtl : nativeCtl;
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
  const streamsRef = useRef<JfStream[]>([]);
  /** true: the stream carries the chosen text subtitles as a separate track that the player has to switch on; false: none (hide any); undefined: a parked video, leave its track alone. */
  const textSubs = useRef<boolean | undefined>(undefined);
  const [menu, setMenu] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const prefs = useRef<Record<string, TrackPref>>({});

  /** Live TV: the channel/time being browsed in the banner (not yet tuned). */
  const [browse, setBrowse] = useState<{ id: string; t: number } | null>(null);
  const [seekDir, setSeekDir] = useState<'back' | 'fwd' | null>(null);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sourceName = (id: string) => sources.find((x) => x.id === id)?.name ?? 'Source';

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
      const subtitleText = isTextSubtitle(streamsRef.current, choiceRef.current.subtitle);
      textSubs.current = m === 'hls' && subtitleText && Platform.OS !== 'web';
      const uri = m === 'direct' ? jf.directUrl(id) : jf.hlsUrl(id, sessionId.current, BITRATE[settings.maxQuality], Platform.OS === 'web', { ...choiceRef.current, subtitleText: subtitleText && Platform.OS !== 'web' });
      if (Platform.OS === 'web') {
        setVodSrc({ url: uri, hls: m === 'hls' });
        return;
      }
      player.replace({ uri, contentType: m === 'hls' ? 'hls' : 'auto' });
      vodSession.play();
    },
    [source, jf, player, settings.maxQuality],
  );

  useEffect(() => {
    setError(null);
    setBuffering(true);
    resumed.current = false;
    if (source.kind === 'live') {
      const ch = channel ?? source.channel;
      const plan = playPlan(ch); // first choice + fallbacks if it fails
      liveStream.play(plan.url, plan.alternates); // shared with the sidebar preview: no-op if it is already playing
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
        vodSession.play();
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
  /** Show the text subtitle track that came with the stream (or hide any), since the player does not pick one on its own. */
  const syncSubtitleTrack = useCallback(() => {
    try {
      if (textSubs.current === undefined) return;
      if (!textSubs.current) { if (player.subtitleTrack) player.subtitleTrack = null; return; }
      const t = player.availableSubtitleTracks[0];
      if (t && player.subtitleTrack?.id !== t.id) player.subtitleTrack = t;
    } catch { /* the track list is not ready yet; the next event tries again */ }
  }, [player]);

  const onVodReady = useCallback(() => {
    syncSubtitleTrack();
    setBuffering(false);
    setError(null);
    if (source.kind === 'vod' && !resumed.current) {
      resumed.current = true;
      const t = pendingSeek.current ?? source.resumeTicks / TICKS; // after switching tracks, carry on from where we were
      pendingSeek.current = null;
      if (t > 0) ctl.currentTime = t;
    }
  }, [source, ctl, syncSubtitleTrack]);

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
    const tracks = player.addListener('availableSubtitleTracksChange', syncSubtitleTrack);
    return () => { sub.remove(); tracks.remove(); };
  }, [player, source.kind, onVodReady, onMediaError, syncSubtitleTrack]);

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
      streamsRef.current = s;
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
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const offerRef = useRef(false);

  // ---- clock + Jellyfin progress -------------------------------------------
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      // Redraw only while something time-dependent is showing (see playerNeedsClock): not once a second for hours of viewing.
      if (playerNeedsClock({ overlay: overlayRef.current, offer: offerRef.current, vod: source.kind === 'vod', cur: ctl.currentTime, dur: ctl.duration })) setTick((t) => t + 1);
      if (source.kind === 'vod' && hasEnded(ctl.currentTime, ctl.duration)) endRef.current();
      if (source.kind === 'vod' && jf && ++n % 15 === 0 && resumed.current) {
        try {
          jf.reportProgress(source.item.Id, sessionId.current, Math.floor(ctl.currentTime * TICKS), !ctl.playing);
        } catch {}
      }
    }, 1000);
    return () => clearInterval(id);
  }, [ctl, jf, source]);

  // Home pressed and back again. On the TV the shared player is held and brought back by playbackLifecycle (it has to
  // work with no player screen mounted too); here we only save where the viewer got to while that can still be read.
  // In the browser this screen owns the <video>, so it pauses and restores it itself (see backgroundResume).
  useEffect(() => {
    if (source.kind !== 'vod') return;
    if (!webVod) {
      return playbackLifecycle.onBackground(() => {
        if (!resumed.current) return; // not started: its resume point is still the one the server has
        try { jf?.reportProgress(source.item.Id, sessionId.current, Math.floor(ctl.currentTime * TICKS), true); } catch {}
      });
    }
    const bg = backgroundResume(ctl, {
      started: () => resumed.current,
      onLeave: (at, playing) => { try { jf?.reportProgress(source.item.Id, sessionId.current, Math.floor(at * TICKS), !playing); } catch {} },
    });
    const sub = RNAppState.addEventListener('change', (next) => {
      if (next === 'background') bg.leave();
      else if (next === 'active') bg.back();
    });
    return () => sub.remove();
  }, [ctl, jf, source, webVod]);

  /** Where the video is, or where it is about to resume from if it hasn't started yet (see playbackPosition). */
  const position = useCallback(
    () => playbackPosition({ started: resumed.current, current: ctl.currentTime, pendingSeek: pendingSeek.current, resumeSecs: source.kind === 'vod' ? source.resumeTicks / TICKS : 0 }),
    [ctl, source],
  );

  const stopped = useRef(false);
  const exit = useCallback(() => {
    if (!stopped.current) {
      stopped.current = true;
      try {
        ctl.pause();
      } catch {}
      if (source.kind === 'vod' && jf) {
        const ticks = Math.floor(position() * TICKS);
        // Only a video that has actually started is parked; one still loading is stopped, keeping its resume point.
        if (Platform.OS !== 'web' && !error && resumed.current) {
          // Park it: paused here, last frame kept in the preview; Back again from the menu resumes it full screen.
          jf.reportProgress(source.item.Id, sessionId.current, ticks, true);
          vodSession.park({ id: source.item.Id, sessionId: sessionId.current, mode: mode.current, tracks: choiceRef.current });
        } else {
          jf.reportStopped(source.item.Id, sessionId.current, ticks);
          if (Platform.OS !== 'web') vodSession.stop();
        }
      }
    }
    onExit();
  }, [source, jf, ctl, onExit, error, position]);

  // ---- watch from start (live programme that is also in the library) --------
  const [offer, setOffer] = useState<{ item: JfItem; at: number } | null>(null);
  offerRef.current = !!offer;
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
    jf?.reportStopped(source.item.Id, sessionId.current, Math.floor(position() * TICKS));
    if (toNext && nextEp && onPlayNext) onPlayNext(nextEp); // the next episode's screen loads over this one
    else {
      if (Platform.OS !== 'web') vodSession.stop(); // finished: nothing to park, so don't leave it loaded
      onExit();
    }
  }, [source, jf, ctl, nextEp, onPlayNext, onExit]);

  const autoNext = settings.autoplayNext === 'On' && !!nextEp && !!onPlayNext;
  const curT = ctl.currentTime;
  const durT = ctl.duration;
  const cardOn = source.kind === 'vod' && autoNext && !dismissed && !left.current && inNextWindow(curT, durT);
  const cardRun = cardOn && ctl.playing; // a paused episode never skips itself
  // No timer of its own: the card counts down the time left in the episode, and the next one starts when it ends.
  endRef.current = () => finish(autoNext && !dismissed); // played to the end: next episode, or Home
  const secsLeft = nextSecsLeft(curT, durT);

  // Back belongs to the player while it is on screen: the app shell never sees it (see lib/back), so the only way out
  // is exit(), which parks or stops the video.
  useBack(BACK.player, () => {
    if (offer) setOffer(null); // dismiss the Watch from start card; live TV carries on
    else if (cardOn) setDismissed(true); // cancel the Up next card; the episode carries on
    else if (source.kind === 'live' && overlay && !error) { setOverlay(false); setBrowse(null); }
    else exit();
  });

  // The video belongs to this screen while it is mounted. If the screen is taken away without going through exit() or
  // finish() (the route was replaced or cleared, or the whole app is unmounting), the video must not be left loaded
  // and playing with nothing showing it: stop it and tell the server where it got to.
  const abandon = useRef(() => {});
  abandon.current = () => {
    if (source.kind !== 'vod' || stopped.current) return;
    stopped.current = true;
    try { jf?.reportStopped(source.item.Id, sessionId.current, Math.floor(position() * TICKS)); } catch {}
    if (Platform.OS !== 'web') vodSession.stop();
  };
  useEffect(() => () => abandon.current(), []);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (seekTimer.current) clearTimeout(seekTimer.current);
  }, []);

  // ---- remote -------------------------------------------------------------
  const live = source.kind === 'live';
  const now = Date.now();

  const browseCh = (browse && store.get(browse.id)) || channel;
  const browseT = browse?.t ?? now;
  const browseIdx = browseCh ? store.indexOf(browseCh.id) : -1;
  const chAt = (i: number) => store.at(((i % store.count) + store.count) % store.count) as LiveChannel;

  const seek = (secs: number) => {
    try { ctl.seekBy(secs); } catch {}
    setSeekDir(secs < 0 ? 'back' : 'fwd');
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => setSeekDir(null), 900);
  };

  useTVEventHandler((e) => {
    if (actions || menu || streamMenu) return; // a dialog or menu has focus
    if (live) {
      if (offer) {
        if (e.eventType === 'select') { const it = offer.item; setOffer(null); onWatchFromStart?.(it); return; } // accept
        if (e.eventType === 'left') { setOffer(null); return; } // dismiss
        setOffer(null); // anything else (channel up/down...) dismisses it and carries on
      }
      if (!channel || !store.count || !browseCh) return;
      if (e.eventType === 'longSelect') { // hold OK: choose between this channel's streams
        if (streamsOf(channel).length > 1) { setStreamMenu(true); if (hideTimer.current) clearTimeout(hideTimer.current); }
        return;
      }
      // The screen isn't redrawn while the overlay is hidden, so read the clock here rather than use the last draw's.
      const now = Date.now();
      const browseT = browse?.t ?? now;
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
      {!actions && !menu && !streamMenu && <Focusable hasTVPreferredFocus trap={['left', 'right', 'up', 'down']} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720 }} />}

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

      {live && channel && !streamMenu && (() => {
        const all = streamsOf(channel);
        if (all.length < 2) return null;
        const at = liveStatus.url ? all.findIndex((x) => x.url === liveStatus.url) : 0;
        const fellBack = (liveStatus.index ?? 0) > 0 && at >= 0;
        return (
          <View style={{ position: 'absolute', right: 40, top: 28, alignItems: 'flex-end', gap: 6 }}>
            {fellBack && <T size={18} color="#ffe9a8" style={{ backgroundColor: 'rgba(0,0,12,0.7)', paddingHorizontal: 12, paddingVertical: 6 }}>{`Switched to ${sourceName(all[at].sourceId)} (stream ${at + 1} of ${all.length})`}</T>}
            {overlay && <T size={16} color="#cfd8ff" style={{ backgroundColor: 'rgba(0,0,12,0.6)', paddingHorizontal: 12, paddingVertical: 4 }}>{`Hold OK for other streams (${all.length})`}</T>}
          </View>
        );
      })()}

      {streamMenu && channel && (() => {
        const all = streamsOf(channel);
        const active = liveStatus.url ?? all[0].url;
        const pinned = streamPrefs.get(channel);
        const close = () => { setStreamMenu(false); showOverlay(); };
        return (
          <ChoiceDialog
            eyebrow="Streams"
            title={channel.name}
            lines={['Choose which source to watch this channel from. If it stops working, the others are tried automatically.']}
            onBack={close}
            choices={[
              ...all.map((x, i) => ({
                label: `${i + 1}. ${sourceName(x.sourceId)}${x.name !== channel.name ? ` · ${x.name}` : ''}${x.url === active ? ' (playing)' : ''}${pinned === x.id ? ' (your choice)' : ''}`,
                run: () => { streamPrefs.set(channel, x.id); liveStream.switchTo(x.url); close(); },
              })),
              ...(pinned ? [{ label: 'Choose automatically', run: () => { streamPrefs.set(channel, null); close(); } }] : []),
            ]}
          />
        );
      })()}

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
