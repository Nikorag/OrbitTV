import type { JellyfinClient, JfTimer } from './jellyfin';
import { norm } from './recording';
import { GuardSetting, streamLimit } from './recordingGuard';

/** Spotting recordings that can't all be recorded because they overlap and there aren't enough streams. */

export type Conflict = {
  /** The other recordings it overlaps (on different channels). */
  clashesWith: JfTimer[];
  /** Jellyfin itself says this one won't be recorded. */
  serverSaysNo: boolean;
};

const IGNORED = new Set(['Cancelled', 'Completed', 'Error']);
const channelKey = (t: JfTimer) => t.ChannelId ?? norm(t.ChannelName ?? t.Id);

/** Start and end including the padding Jellyfin records before and after. */
export function windowOf(t: JfTimer): [number, number] {
  return [Date.parse(t.StartDate) - (t.PrePaddingSeconds ?? 0) * 1000, Date.parse(t.EndDate) + (t.PostPaddingSeconds ?? 0) * 1000];
}

const overlaps = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

/**
 * Which timers can't be satisfied with `limit` simultaneous streams. Recordings on the same channel share
 * a stream. A timer is in conflict when, at some moment during it, more channels are being recorded than
 * there are streams, or when Jellyfin has flagged it ConflictedNotOk.
 */
export function findConflicts(timers: JfTimer[], limit: number): Map<string, Conflict> {
  const live = timers.filter((t) => !IGNORED.has(t.Status ?? '') && Number.isFinite(Date.parse(t.StartDate)));
  const out = new Map<string, Conflict>();
  for (const t of live) {
    const w = windowOf(t);
    const others = live.filter((o) => o.Id !== t.Id && overlaps(w, windowOf(o)));
    // Busiest moment within t: check each start point inside t's window.
    const points = [w[0], ...others.map((o) => windowOf(o)[0]).filter((s) => s > w[0] && s < w[1])];
    let worst = 0;
    for (const p of points) {
      const active = new Set([channelKey(t)]);
      for (const o of others) { const ow = windowOf(o); if (ow[0] <= p && p < ow[1]) active.add(channelKey(o)); }
      worst = Math.max(worst, active.size);
    }
    const over = limit > 0 && worst > limit;
    const serverSaysNo = t.Status === 'ConflictedNotOk';
    if (over || serverSaysNo) {
      out.set(t.Id, { clashesWith: others.filter((o) => channelKey(o) !== channelKey(t)), serverSaysNo });
    }
  }
  return out;
}

/** The streams available for recording: the setting's limit, or Jellyfin's tuner count even when the guard is Off. */
export async function conflictLimit(jf: JellyfinClient, setting: GuardSetting): Promise<number> {
  const s: GuardSetting = setting === 'Off' ? 'Auto' : setting;
  return streamLimit(s, s === 'Auto' ? await jf.tunerCount() : 0);
}

/** Short form for a list row: "Clashes with Taskmaster (Dave)". */
export function conflictShort(c: Conflict): string {
  if (!c.clashesWith.length) return 'May not record (Jellyfin reports a conflict)';
  const o = c.clashesWith[0];
  return `Clashes with ${o.Name}${o.ChannelName ? ` (${o.ChannelName})` : ''}${c.clashesWith.length > 1 ? ` +${c.clashesWith.length - 1}` : ''}`;
}

/** One line for the user, e.g. "Overlaps Taskmaster on Dave (20:00-21:00). Only 1 stream can record at once." */
export function conflictText(c: Conflict, limit: number, fmt: (ms: number) => string): string {
  const names = c.clashesWith.slice(0, 2).map((o) => `${o.Name}${o.ChannelName ? ` on ${o.ChannelName}` : ''} (${fmt(Date.parse(o.StartDate))}-${fmt(Date.parse(o.EndDate))})`);
  const more = c.clashesWith.length > 2 ? ` and ${c.clashesWith.length - 2} more` : '';
  if (!names.length) return 'Jellyfin says this recording may not be recorded.';
  return `Overlaps ${names.join(' and ')}${more}. ${limit > 0 ? `Only ${limit} stream${limit === 1 ? '' : 's'} can record at once, so ` : ''}one of them may not be recorded.`;
}
