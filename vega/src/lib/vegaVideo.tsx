import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { VideoPlayer as W3CPlayer, KeplerVideoSurfaceView } from '@amazon-devices/react-native-w3cmedia';
import { HlsJsPlayer } from '../hlsjsplayer/HlsJsPlayer';
import DocumentPolyfill from '../hlsjsplayer/polyfills/DocumentPolyfill';
import ElementPolyfill from '../hlsjsplayer/polyfills/ElementPolyfill';
import TextDecoderPolyfill from '../hlsjsplayer/polyfills/TextDecoderPolyfill';
import W3CMediaPolyfill from '../hlsjsplayer/polyfills/W3CMediaPolyfill';
import MiscPolyfill from '../hlsjsplayer/polyfills/MiscPolyfill';

const log = (...a: any[]) => console.log('[vegaVideo]', ...a);
// Vega's clearTimeout/clearInterval throw on an unset or already-fired handle; browsers ignore it, and hls.js relies on that.
const safeClear = (orig: (h: any) => void) => (h?: any) => { if (h == null) return; try { orig(h); } catch {} };
const g: any = global;
g.clearTimeout = safeClear(g.clearTimeout.bind(g));
g.clearInterval = safeClear(g.clearInterval.bind(g));
if (g.self && g.self !== g) { g.self.clearTimeout = g.clearTimeout; g.self.clearInterval = g.clearInterval; }

let polyfilled = false;
const installPolyfills = () => {
  if (polyfilled) return;
  polyfilled = true;
  DocumentPolyfill.install();
  ElementPolyfill.install();
  TextDecoderPolyfill.install();
  W3CMediaPolyfill.install();
  MiscPolyfill.install();
};
const isHls = (u: string) => /\.m3u8(\?|$)/i.test(u) || /\/master\.m3u8|protocol=hls/i.test(u);

/**
 * A small expo-video-shaped wrapper over the Vega W3C media player, so the rest of the app keeps its
 * `player.replace / play / pause / currentTime / addListener('statusChange')` calls unchanged.
 *
 * Flat files play in URL mode; .m3u8 goes through Amazon's patched hls.js (MSE mode, src/hlsjsplayer).
 * TODO(dependency:expo-video): raw MPEG-TS (.ts) live streams still have no player (mpegts.js is not wired).
 */
type Status = 'idle' | 'loading' | 'readyToPlay' | 'error';
type Listener = (e: { status: Status; error?: { message: string } }) => void;
type Source = { uri: string; contentType?: string } | null;

export class VideoPlayer {
  private el: any = new W3CPlayer();
  private ready = false;
  private surface: string | null = null;
  private src: string | null = null;
  private hls: HlsJsPlayer | null = null;
  private listeners = new Set<Listener>();
  private wantPlay = false;
  loop = false;
  muted = false;
  playing = false;

  private emit(status: Status, message?: string) {
    this.listeners.forEach((l) => l({ status, error: message ? { message } : undefined }));
  }
  private async init() {
    if (this.ready) return;
    await this.el.initialize();
    this.ready = true;
    const on = (n: string, f: (e?: any) => void) => this.el.addEventListener(n, f);
    on('loadedmetadata', () => this.emit('readyToPlay'));
    on('canplay', () => this.emit('readyToPlay'));
    on('waiting', () => this.emit('loading'));
    on('playing', () => { this.playing = true; });
    on('pause', () => { this.playing = false; });
    on('ended', () => { this.playing = false; });
    on('error', (e: any) => { log('element error', JSON.stringify(e?.error ?? e?.message ?? null)); this.emit('error', 'This stream could not be played.'); });
    on('loadedmetadata', () => log('loadedmetadata'));
    on('playing', () => log('playing'));
  }
  private async teardownHls() {
    const h = this.hls;
    this.hls = null;
    if (h) { try { await h.destroy(); } catch {} (global as any).gmedia = null; }
  }
  private seq = 0;
  private startedSrc: string | null = null;
  private async startSource() {
    const my = ++this.seq; // a newer start supersedes this one (stops the stream being opened twice)
    log('startSource', this.src, 'wantPlay', this.wantPlay);
    await this.teardownHls();
    if (my !== this.seq) return;
    this.startedSrc = this.src;
    if (!this.src) { try { this.el.src = ''; } catch {} return; }
    this.emit('loading');
    const uri = this.src;
    if (isHls(uri)) {
      installPolyfills();
      (global as any).gmedia = this.el;
      this.el.autoplay = false;
      this.hls = new HlsJsPlayer(this.el);
      const mine = this.hls;
      await mine.load({ uri, secure: 'false', drm_scheme: '', drm_license_uri: '' }, this.wantPlay);
      if (my !== this.seq) { if (this.hls === mine) this.hls = null; try { await (mine as any).destroy(); } catch {} return; }
      const hp: any = (this.hls as any).player;
      for (const ev of ['hlsManifestLoading', 'hlsManifestLoaded', 'hlsManifestParsed', 'hlsMediaAttached', 'hlsLevelLoaded', 'hlsFragLoading', 'hlsFragLoaded', 'hlsBufferCreated', 'hlsBufferAppended']) {
        hp?.on(ev, (_e: any, d: any) => log('hls', ev, d?.url ?? d?.frag?.sn ?? ''));
      }
      hp?.on('hlsError', (_e: any, d: any) => log('hls ERROR', d?.type, d?.details, 'fatal', d?.fatal, 'http', d?.response?.code, d?.reason ?? d?.error?.message ?? ''));
    } else {
      this.el.src = uri;
    }
    if (this.wantPlay) this.el.play();
  }
  private async apply() {
    if (!this.surface) return;
    log('apply: init');
    await this.init();
    log('apply: initialized, setSurfaceHandle', this.surface);
    this.el.setSurfaceHandle(this.surface);
    this.el.loop = this.loop;
    this.el.muted = this.muted;
    // Moving to a new surface doesn't need the stream reopened if it is already running.
    if (this.src && !(this.startedSrc === this.src && (this.hls || !isHls(this.src)))) await this.startSource();
  }

  /** Called by <VideoView> when the surface exists / is destroyed. */
  attach(handle: string) { if (this.surface === handle) return; log('attach surface', handle); this.surface = handle; this.apply().catch((e) => { log('apply failed', String(e?.message ?? e)); this.emit('error', 'Video surface failed.'); }); }
  detach(handle: string) {
    try { this.el.clearSurfaceHandle(handle); } catch {}
    this.surface = null;
  }

  addListener(_: 'statusChange', l: Listener) {
    this.listeners.add(l);
    return { remove: () => void this.listeners.delete(l) };
  }
  replace(s: Source) {
    log('replace', s?.uri?.replace(/api_key=[^&]*/, 'api_key=…'));
    this.src = s ? s.uri : null;
    this.playing = false;
    if (this.ready && this.surface) this.startSource().catch((e) => { log('startSource failed', String(e?.message ?? e)); this.emit('error', 'This stream could not be played.'); });
  }
  play() { this.wantPlay = true; try { this.el.play(); } catch {} }
  pause() { this.wantPlay = false; try { this.el.pause(); } catch {} }
  get currentTime(): number { return this.ready ? this.el.currentTime || 0 : 0; }
  set currentTime(t: number) { if (this.ready) this.el.currentTime = t; }
  get duration(): number { return this.ready ? this.el.duration || 0 : 0; }
  seekBy(s: number) { this.currentTime = Math.max(0, this.currentTime + s); }
}

export function createVideoPlayer(source: Source): VideoPlayer {
  const p = new VideoPlayer();
  if (source) p.replace(source);
  return p;
}

type ViewProps = { player: VideoPlayer; style?: StyleProp<ViewStyle>; pointerEvents?: 'none' | 'auto'; [k: string]: any };
export function VideoView({ player, style }: ViewProps) {
  const handle = useRef<string | null>(null);
  useEffect(() => () => { if (handle.current) player.detach(handle.current); }, [player]);
  return (
    <KeplerVideoSurfaceView
      style={style as any}
      onSurfaceViewCreated={(h: string) => { handle.current = h; player.attach(h); }}
      onSurfaceViewDestroyed={(h: string) => { player.detach(h); handle.current = null; }}
    />
  );
}
