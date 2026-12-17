import { useSyncExternalStore } from 'react';
import { createVideoPlayer, VideoPlayer } from 'expo-video';
import { streamHealth } from './streamHealth';
import { playbackLifecycle } from './playbackLifecycle';

/**
 * One shared live-TV player for the whole app. The full-screen player and the sidebar preview
 * both display this same player, so going back to the menu never opens a second stream.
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

let player: VideoPlayer | null = null;
let current: string | null = null; // what is actually playing
/** What the viewer tuned (the first choice); `play(requested)` again is a no-op even while a fallback is playing. */
let requested: string | null = null;
let queue: string[] = []; // requested first, then the alternatives, in the order to try them
const pos = () => Math.max(0, queue.indexOf(current ?? ''));
/** Stream position, only for a channel that has alternatives (a lone stream's status is unchanged). */
const info = () => (queue.length > 1 ? { index: pos(), total: queue.length, url: current ?? undefined } : {});

/**
 * IPTV streams drop all the time (provider hiccups, Wi-Fi, a transcoder restarting). Before telling the viewer a
 * channel "could not be played", try it again a few times, a little further apart each time.
 */
export const RETRY_DELAYS_MS = [1000, 3000, 6000];
let attempts = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const cancelRetry = () => { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } };

/**
 * The app is not in front (see playbackLifecycle). While this is set nothing is loaded or played: what the viewer (or a
 * retry, or a fallback) asks for is still recorded in `current`, and resume() plays it when the app comes back.
 */
let suspended = false;

function load(url: string) {
  if (suspended) return;
  const p = getPlayer();
  p.replace({ uri: url, contentType: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'auto' });
  p.play();
}

function getPlayer(): VideoPlayer {
  if (!player) {
    player = createVideoPlayer(null);
    player.loop = false;
    player.muted = false;
    player.addListener('statusChange', ({ status: st, error }) => {
      if (!current || suspended) return; // a player we emptied on purpose still reports; that must not start a retry
      if (st === 'readyToPlay') { attempts = 0; streamHealth.ok(current); set({ state: 'ready', ...info() }); }
      else if (st === 'loading') set({ state: 'loading', ...info() });
      else if (st === 'error') {
        if (retryTimer) return; // already waiting to try again
        // With another stream to fall back on, one quick retry is enough before moving on; a lone stream gets the full back-off.
        const allowed = pos() < queue.length - 1 ? 1 : RETRY_DELAYS_MS.length;
        if (attempts >= allowed) {
          streamHealth.fail(current);
          if (pos() < queue.length - 1) { // try the next stream of this channel without the viewer doing anything
            attempts = 0;
            current = queue[pos() + 1];
            set({ state: 'loading', ...info() });
            try { load(current); } catch { set({ state: 'error', message: 'This stream could not be played.', ...info() }); }
            return;
          }
          set({ state: 'error', message: error?.message ?? 'This stream could not be played.', ...info() });
          return;
        }
        const url = current;
        set({ state: 'loading', ...info() });
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (current !== url) return; // the viewer moved on while we waited
          try { load(url); } catch { set({ state: 'error', message: 'This stream could not be played.' }); }
        }, RETRY_DELAYS_MS[attempts++]);
      }
    });
  }
  return player;
}

export const liveStream = {
  /** The stream the viewer tuned (null when nothing is). */
  get url() { return requested; },
  /** The stream actually playing: differs from `url` while a fallback is in use. */
  get activeUrl() { return current; },
  get player() { return getPlayer(); },
  get video(): any { return null; },
  /**
   * Start `url`, falling back to `alternates` in order if it keeps failing. Does nothing if `url` is already the
   * tuned stream (a repeat call may add alternatives, e.g. the full-screen player after the sidebar preview).
   */
  play(url: string, alternates: readonly string[] = []) {
    const plan = [url, ...alternates.filter((u, i) => u !== url && alternates.indexOf(u) === i)];
    if (requested === url && status.state !== 'error') {
      if (alternates.length) { queue = plan; if (current && !queue.includes(current)) queue.push(current); }
      return;
    }
    cancelRetry();
    attempts = 0;
    requested = url;
    queue = plan;
    current = url;
    set({ state: 'loading', ...info() });
    load(url);
  },
  /** Switch this channel to one of its other streams now (the viewer chose it); the rest stay as fallbacks. */
  switchTo(url: string) {
    if (!requested || !queue.includes(url) || current === url) return;
    cancelRetry();
    attempts = 0;
    queue = [url, ...queue.filter((u) => u !== url)];
    requested = url;
    current = url;
    set({ state: 'loading', ...info() });
    load(url);
  },
  /**
   * The app came back from the background. The player was paused and its buffer is old, so the picture would sit
   * frozen on the last frame; loading the stream again joins it at the live edge.
   */
  resume() {
    suspended = false;
    const url = current;
    if (!url) return;
    cancelRetry();
    attempts = 0;
    set({ state: 'loading', ...info() });
    try { load(url); } catch { set({ state: 'error', message: 'This stream could not be played.', ...info() }); }
  },
  /**
   * The app went to the background (or was closed): stop the picture and the sound and let go of the stream, but keep
   * the channel so resume() can rejoin it. Until resume(), nothing can start the player again: not a retry, not a
   * fallback, not play() for another channel (those only change what resume() will tune).
   */
  pause() {
    suspended = true;
    cancelRetry();
    // Emptied even when nothing is tuned: an idle player must not be left holding a stream either.
    try { player?.pause(); player?.replace(null); } catch {}
    if (current) set({ state: 'idle' });
  },
  stop() {
    cancelRetry();
    attempts = 0;
    if (!current) return;
    current = null;
    requested = null;
    queue = [];
    try { player?.pause(); player?.replace(null); } catch {}
    set({ state: 'idle' });
  },
  /** The screens are gone for good: stop, and release the player so it holds no decoder, connection or audio focus. A later play() makes a new one. */
  shutdown() {
    this.stop();
    const p = player;
    player = null;
    try { p?.pause(); p?.replace(null); } catch {}
    // Released a moment later: a video view that is still unmounting must not find its player gone underneath it.
    if (p) setTimeout(() => { try { p.release(); } catch {} }, 0);
  },
};

playbackLifecycle.register({ suspend: () => liveStream.pause(), resume: () => liveStream.resume(), shutdown: () => liveStream.shutdown() });

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => void listeners.delete(l); },
    () => status,
  );
}
