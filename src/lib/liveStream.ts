import { useSyncExternalStore } from 'react';
import { createVideoPlayer, VideoPlayer } from 'expo-video';

/**
 * One shared live-TV player for the whole app. The full-screen player and the sidebar preview
 * both display this same player, so going back to the menu never opens a second stream.
 */
export type LiveStatus = { state: 'idle' | 'loading' | 'ready' | 'error'; message?: string };

let status: LiveStatus = { state: 'idle' };
const listeners = new Set<() => void>();
const set = (s: LiveStatus) => {
  status = s;
  listeners.forEach((l) => l());
};

let player: VideoPlayer | null = null;
let current: string | null = null;

/**
 * IPTV streams drop all the time (provider hiccups, Wi-Fi, a transcoder restarting). Before telling the viewer a
 * channel "could not be played", try it again a few times, a little further apart each time.
 */
export const RETRY_DELAYS_MS = [1000, 3000, 6000];
let attempts = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const cancelRetry = () => { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } };

function load(url: string) {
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
      if (!current) return;
      if (st === 'readyToPlay') { attempts = 0; set({ state: 'ready' }); }
      else if (st === 'loading') set({ state: 'loading' });
      else if (st === 'error') {
        if (retryTimer) return; // already waiting to try again
        if (attempts >= RETRY_DELAYS_MS.length) { set({ state: 'error', message: error?.message ?? 'This stream could not be played.' }); return; }
        const url = current;
        set({ state: 'loading' });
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
  get url() { return current; },
  get player() { return getPlayer(); },
  get video(): any { return null; },
  /** Start `url`; does nothing if it is already the active stream. */
  play(url: string) {
    if (current === url && status.state !== 'error') return;
    cancelRetry();
    attempts = 0;
    current = url;
    set({ state: 'loading' });
    load(url);
  },
  /**
   * The app came back from the background. The player was paused and its buffer is old, so the picture would sit
   * frozen on the last frame; loading the stream again joins it at the live edge.
   */
  resume() {
    const url = current;
    if (!url) return;
    cancelRetry();
    attempts = 0;
    set({ state: 'loading' });
    try { load(url); } catch { set({ state: 'error', message: 'This stream could not be played.' }); }
  },
  /**
   * The app went to the background (or was closed): stop the picture and the sound and let go of the stream, but keep
   * the channel so resume() can rejoin it. Without this the audio carried on after leaving the app.
   */
  pause() {
    cancelRetry();
    if (!current) return;
    try { player?.pause(); player?.replace(null); } catch {}
    set({ state: 'idle' });
  },
  stop() {
    cancelRetry();
    attempts = 0;
    if (!current) return;
    current = null;
    try { player?.pause(); player?.replace(null); } catch {}
    set({ state: 'idle' });
  },
};

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => void listeners.delete(l); },
    () => status,
  );
}
