// TODO(dependency:expo-video): parking relies on the vegaVideo wrapper; verify pause/resume on device. See NextSteps.md.
import { createVideoPlayer, VideoPlayer } from './vegaVideo';
import { TICKS } from './jellyfin';
import type { MediaClient } from './jellyfin';
import type { TrackChoice } from './tracks';

/**
 * One shared player for Jellyfin video. Pressing Back while watching "parks" it: the player is paused
 * where it was (its last frame stays in the sidebar preview) instead of being torn down, so Back again
 * from the menu can bring it straight back full screen with no reload.
 */
export type ParkedVod = { id: string; sessionId: string; mode: 'direct' | 'hls'; tracks?: TrackChoice };

let player: VideoPlayer | null = null;
let parked: ParkedVod | null = null;

export const vodSession = {
  get player(): VideoPlayer {
    if (!player) {
      player = createVideoPlayer(null);
      player.loop = false;
    }
    return player;
  },
  get parked(): ParkedVod | null { return parked; },
  /** Keep the current video paused in place. */
  park(info: ParkedVod) {
    parked = info;
    try { player?.pause(); } catch {}
  },
  /** The app came back from the background: nudge a parked video to its own position so its frame is drawn again. */
  refresh() {
    if (!parked || !player) return;
    try { player.currentTime = player.currentTime; } catch {}
  },
  /** Claim the parked video if it is `id`; returns it (and clears the parked state) so it can resume. */
  take(id: string): ParkedVod | null {
    if (parked && parked.id === id) {
      const p = parked;
      parked = null;
      return p;
    }
    return null;
  },
  /** Empty the player whether or not anything is parked (leaving a video that never started, or that failed). */
  stop() {
    parked = null;
    try { player?.pause(); player?.replace(null); } catch {}
  },
  /** Drop whatever is parked (telling Jellyfin it stopped) and empty the player. */
  release(jf?: MediaClient | null) {
    if (parked && jf) {
      try { jf.reportStopped(parked.id, parked.sessionId, Math.floor((player?.currentTime ?? 0) * TICKS)); } catch {}
    }
    const had = !!parked;
    parked = null;
    if (had) { try { player?.pause(); player?.replace(null); } catch {} }
  },
};
