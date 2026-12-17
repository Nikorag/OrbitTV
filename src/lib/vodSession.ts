import { createVideoPlayer, VideoPlayer } from 'expo-video';
import { TICKS } from './jellyfin';
import type { MediaClient } from './jellyfin';
import type { TrackChoice } from './tracks';
import { playbackLifecycle } from './playbackLifecycle';

/**
 * One shared player for Jellyfin video. Pressing Back while watching "parks" it: the player is paused
 * where it was (its last frame stays in the sidebar preview) instead of being torn down, so Back again
 * from the menu can bring it straight back full screen with no reload.
 *
 * Ownership: the player screen owns the video while it is mounted, and when it goes it must either park() the video
 * or stop() it. Nothing else may leave it loaded. Playing goes through play() and pause() here, not the player's own,
 * so "should this be playing?" is known even while it is still loading, and so nothing plays while the app is in the
 * background (see playbackLifecycle).
 */
export type ParkedVod = { id: string; sessionId: string; mode: 'direct' | 'hls'; tracks?: TrackChoice };

let player: VideoPlayer | null = null;
let parked: ParkedVod | null = null;
/** The viewer wants it playing (true from play() until pause(), park() or stop()), whether or not it has loaded yet. */
let wantPlay = false;
/** The app is not in front: the player stays paused, and play() only records the wish. */
let suspended = false;

export const vodSession = {
  get player(): VideoPlayer {
    if (!player) {
      player = createVideoPlayer(null);
      player.loop = false;
    }
    return player;
  },
  get parked(): ParkedVod | null { return parked; },
  /** Whether the video is meant to be playing (it may still be loading, or held while the app is in the background). */
  get wantsPlay() { return wantPlay; },
  /** Start or carry on. While the app is in the background this is only remembered and happens on resume(). */
  play() {
    wantPlay = true;
    if (suspended) return;
    try { this.player.play(); } catch {}
  },
  pause() {
    wantPlay = false;
    try { player?.pause(); } catch {}
  },
  /** Keep the current video paused in place. */
  park(info: ParkedVod) {
    parked = info;
    wantPlay = false;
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
    wantPlay = false;
    try { player?.pause(); player?.replace(null); } catch {}
  },
  /** Drop whatever is parked (telling Jellyfin it stopped) and empty the player. */
  release(jf?: MediaClient | null) {
    if (parked && jf) {
      try { jf.reportStopped(parked.id, parked.sessionId, Math.floor((player?.currentTime ?? 0) * TICKS)); } catch {}
    }
    const had = !!parked;
    parked = null;
    if (had) { wantPlay = false; try { player?.pause(); player?.replace(null); } catch {} }
  },
  /**
   * The app went to the background. Paused whatever state it is in: a video that is still loading has not started
   * "playing" yet, so nothing else would stop it, and it would start with sound once it had buffered.
   */
  suspend() {
    suspended = true;
    try { player?.pause(); } catch {}
  },
  /**
   * The app is back in front. The video surface was thrown away while it was gone, so the picture would sit frozen:
   * seeking to where it already is makes the player draw again. It plays on only if it was meant to be playing.
   */
  resume() {
    if (!suspended) return;
    suspended = false;
    if (!player) return;
    try { player.currentTime = player.currentTime; } catch {}
    if (wantPlay) { try { player.play(); } catch {} }
  },
  /** The screens are gone for good: stop, and release the player so it holds no decoder, connection or audio focus. */
  shutdown(jf?: MediaClient | null) {
    this.release(jf);
    this.stop();
    const p = player;
    player = null;
    // Released a moment later: a video view that is still unmounting must not find its player gone underneath it.
    if (p) setTimeout(() => { try { p.release(); } catch {} }, 0);
  },
};

playbackLifecycle.register({ suspend: () => vodSession.suspend(), resume: () => vodSession.resume(), shutdown: () => vodSession.shutdown() });
