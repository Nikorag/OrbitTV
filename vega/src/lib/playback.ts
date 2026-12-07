/**
 * The position to report to the media server, in seconds. Until the player has loaded and jumped to the resume
 * point, its own clock reads 0: reporting that (on Back, on an error, or from the 15-second progress report during a
 * slow start) told the server the viewer was at the beginning and wiped the resume point. Before playback has
 * started, the position is where it is about to start from.
 */
export const playbackPosition = (s: { started: boolean; current: number; pendingSeek: number | null; resumeSecs: number }): number =>
  s.started ? s.current : s.pendingSeek ?? s.resumeSecs;
