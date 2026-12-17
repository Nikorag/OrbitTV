import { useSyncExternalStore } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { streamHealth } from './streamHealth';
import { playbackLifecycle } from './playbackLifecycle';

/**
 * One shared <video> element for live TV. The full-screen player and the sidebar preview both
 * adopt this same element (see LiveVideoSlot), so going back to the menu never opens a second stream.
 */
export type LiveStatus = {
  state: 'idle' | 'loading' | 'ready' | 'error'; message?: string;
  /** Which of a channel's streams is playing (0 = the first choice) and how many there are; `index > 0` means a fallback is in use. */
  index?: number; total?: number; url?: string;
};

let status: LiveStatus = { state: 'idle' };
const listeners = new Set<() => void>();
const set = (s: LiveStatus) => {
  status = s;
  listeners.forEach((l) => l());
};

let video: HTMLVideoElement | null = null;
let holder: HTMLDivElement | null = null;
let current: string | null = null; // what is actually playing
let requested: string | null = null; // what the viewer tuned
let queue: string[] = []; // requested first, then the alternatives
const pos = () => Math.max(0, queue.indexOf(current ?? ''));
/** Stream position, only for a channel that has alternatives (a lone stream's status is unchanged). */
const info = () => (queue.length > 1 ? { index: pos(), total: queue.length, url: current ?? undefined } : {});
/** A stream failed: move to the next one of the channel if there is one, otherwise show the error. */
function failed(message: string) {
  if (!current) return;
  streamHealth.fail(current);
  if (pos() < queue.length - 1) { start(queue[pos() + 1]); return; }
  set({ state: 'error', message, ...info() });
}
let wantPlay = false;
let destroy = () => {};

/** Off-screen parent used while no slot is showing the video (it stays in the document, so it keeps playing). */
function getHolder() {
  if (!holder) {
    holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    document.body.appendChild(holder);
  }
  return holder;
}

function getVideo(): HTMLVideoElement {
  if (!video) {
    video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#000';
    video.addEventListener('playing', () => { if (current) streamHealth.ok(current); set({ state: 'ready', ...info() }); });
    video.addEventListener('waiting', () => current && set({ state: 'loading', ...info() }));
    video.addEventListener('error', () => failed(video?.error?.message || 'This stream could not be played in the browser.'));
    getHolder().appendChild(video);
  }
  return video;
}

function start(url: string) {
  destroy();
  destroy = () => {};
  current = url;
  wantPlay = true;
  set({ state: 'loading', ...info() });
  const v = getVideo();
  v.muted = false; // a muted autoplay fallback on an earlier channel must not silence this one too
  const begin = () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  const isHls = /\.m3u8(\?|$)/i.test(url);
  if (isHls && Hls.isSupported()) {
    const hls = new Hls({ lowLatencyMode: true });
    hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal && current === url) failed(`Stream error: ${d.details}`); });
    hls.loadSource(url);
    hls.attachMedia(v);
    destroy = () => hls.destroy();
  } else if (isHls) {
    v.src = url; // Safari plays HLS natively
    destroy = () => { v.removeAttribute('src'); v.load(); };
  } else if (mpegts.getFeatureList().mseLivePlayback) {
    const p = mpegts.createPlayer({ type: 'mpegts', isLive: true, url }, { enableWorker: true, liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 5, liveBufferLatencyMinRemain: 1 });
    p.on(mpegts.Events.ERROR, (_t: string, detail: string, info: any) => { if (current === url) failed(`Stream error: ${detail}${info?.msg ? ` (${info.msg})` : ''}`); });
    p.attachMediaElement(v);
    p.load();
    destroy = () => { try { p.pause(); p.unload(); p.detachMediaElement(); p.destroy(); } catch {} };
  } else {
    set({ state: 'error', message: "This browser can't play live streams.", ...info() });
    return;
  }
  begin();
}

export const liveStream = {
  get url() { return current; },
  get player(): any { return null; },
  get video(): HTMLVideoElement { return getVideo(); },
  attach(parent: HTMLElement, fit: 'contain' | 'cover') {
    const v = getVideo();
    v.style.objectFit = fit;
    parent.appendChild(v);
    if (wantPlay && v.paused) v.play().catch(() => {});
  },
  detach() {
    if (video) getHolder().appendChild(video);
  },
  get activeUrl() { return current; },
  /**
   * Start `url`, falling back to `alternates` in order if it fails. Does nothing if `url` is already the tuned stream
   * (a repeat call may add alternatives, e.g. the full-screen player after the sidebar preview).
   */
  play(url: string, alternates: readonly string[] = []) {
    const plan = [url, ...alternates.filter((u, i) => u !== url && alternates.indexOf(u) === i)];
    if (requested === url && status.state !== 'error') {
      if (alternates.length) { queue = plan; if (current && !queue.includes(current)) queue.push(current); }
      return;
    }
    requested = url;
    queue = plan;
    start(url);
  },
  /** Switch this channel to one of its other streams now (the viewer chose it); the rest stay as fallbacks. */
  switchTo(url: string) {
    if (!requested || !queue.includes(url) || current === url) return;
    queue = [url, ...queue.filter((u) => u !== url)];
    requested = url;
    start(url);
  },
  /** The tab or app came back after being hidden: its buffer is old, so start the stream again at the live edge. */
  resume() {
    const url = current;
    if (!url) return;
    start(url); // rejoin the same stream at the live edge
  },
  /** Nothing to do on the web: the browser pauses a hidden tab's video itself, and resume() restarts it. */
  pause() {},
  stop() {
    if (!current) return;
    destroy();
    destroy = () => {};
    current = null;
    requested = null;
    queue = [];
    wantPlay = false;
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    set({ state: 'idle' });
  },
  /** The page's screens are gone: stop the stream. */
  shutdown() { this.stop(); },
};

playbackLifecycle.register({ suspend: () => liveStream.pause(), resume: () => liveStream.resume(), shutdown: () => liveStream.shutdown() });

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => void listeners.delete(l); },
    () => status,
  );
}
