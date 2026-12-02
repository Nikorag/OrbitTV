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

function getPlayer(): VideoPlayer {
  if (!player) {
    player = createVideoPlayer(null);
    player.loop = false;
    player.muted = false;
    player.addListener('statusChange', ({ status: st, error }) => {
      if (!current) return;
      if (st === 'readyToPlay') set({ state: 'ready' });
      else if (st === 'loading') set({ state: 'loading' });
      else if (st === 'error') set({ state: 'error', message: error?.message ?? 'This stream could not be played.' });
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
    current = url;
    set({ state: 'loading' });
    const p = getPlayer();
    p.replace({ uri: url, contentType: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'auto' });
    p.play();
  },
  stop() {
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
