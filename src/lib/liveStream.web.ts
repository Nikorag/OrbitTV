import { useSyncExternalStore } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';

/**
 * One shared <video> element for live TV. The full-screen player and the sidebar preview both
 * adopt this same element (see LiveVideoSlot), so going back to the menu never opens a second stream.
 */
export type LiveStatus = { state: 'idle' | 'loading' | 'ready' | 'error'; message?: string };

let status: LiveStatus = { state: 'idle' };
const listeners = new Set<() => void>();
const set = (s: LiveStatus) => {
  status = s;
  listeners.forEach((l) => l());
};

let video: HTMLVideoElement | null = null;
let holder: HTMLDivElement | null = null;
let current: string | null = null;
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
    video.addEventListener('playing', () => set({ state: 'ready' }));
    video.addEventListener('waiting', () => current && set({ state: 'loading' }));
    video.addEventListener('error', () => current && set({ state: 'error', message: video?.error?.message || 'This stream could not be played in the browser.' }));
    getHolder().appendChild(video);
  }
  return video;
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
  /** Start `url`; does nothing if it is already the active stream. */
  play(url: string) {
    if (current === url && status.state !== 'error') return;
    destroy();
    destroy = () => {};
    current = url;
    wantPlay = true;
    set({ state: 'loading' });
    const v = getVideo();
    v.muted = false; // a muted autoplay fallback on an earlier channel must not silence this one too
    const start = () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    const isHls = /\.m3u8(\?|$)/i.test(url);
    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ lowLatencyMode: true });
      hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) set({ state: 'error', message: `Stream error: ${d.details}` }); });
      hls.loadSource(url);
      hls.attachMedia(v);
      destroy = () => hls.destroy();
    } else if (isHls) {
      v.src = url; // Safari plays HLS natively
      destroy = () => { v.removeAttribute('src'); v.load(); };
    } else if (mpegts.getFeatureList().mseLivePlayback) {
      const p = mpegts.createPlayer({ type: 'mpegts', isLive: true, url }, { enableWorker: true, liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 5, liveBufferLatencyMinRemain: 1 });
      p.on(mpegts.Events.ERROR, (_t: string, detail: string, info: any) => set({ state: 'error', message: `Stream error: ${detail}${info?.msg ? ` (${info.msg})` : ''}` }));
      p.attachMediaElement(v);
      p.load();
      destroy = () => { try { p.pause(); p.unload(); p.detachMediaElement(); p.destroy(); } catch {} };
    } else {
      set({ state: 'error', message: "This browser can't play live streams." });
      return;
    }
    start();
  },
  /** The tab or app came back after being hidden: its buffer is old, so start the stream again at the live edge. */
  resume() {
    const url = current;
    if (!url) return;
    current = null; // so play() does not treat it as already running
    this.play(url);
  },
  /** Nothing to do on the web: the browser pauses a hidden tab's video itself, and resume() restarts it. */
  pause() {},
  stop() {
    if (!current) return;
    destroy();
    destroy = () => {};
    current = null;
    wantPlay = false;
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    set({ state: 'idle' });
  },
};

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => void listeners.delete(l); },
    () => status,
  );
}
