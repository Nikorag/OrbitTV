import type { JellyfinClient, JfTimer } from './jellyfin';
import type { LiveChannel } from './m3u';
import { norm, normNoHd } from './recording';

/** The "Recording guard" setting: Auto uses Jellyfin's tuner count, a number sets the limit, Off disables it. */
export type GuardSetting = 'Auto' | '1' | '2' | '3' | '4' | 'Off';

export type GuardResult =
  | { block: false }
  | { block: true; recordings: JfTimer[]; limit: number };

/** Recordings that are running right now. */
export function activeRecordings(timers: JfTimer[]): JfTimer[] {
  return timers.filter((t) => t.Status === 'InProgress');
}

/** How many simultaneous streams are allowed. 0 = guard off. Auto falls back to 1 when Jellyfin can't say. */
export function streamLimit(setting: GuardSetting, tuners: number): number {
  if (setting === 'Off') return 0;
  if (setting === 'Auto') return tuners > 0 ? tuners : 1;
  return Number(setting);
}

export const sameChannel = (name: string | undefined, ch: LiveChannel) =>
  !!name && (norm(name) === norm(ch.name) || normNoHd(name) === normNoHd(ch.name));

/**
 * Would tuning `ch` take a stream away from a recording? Watching the channel that is being recorded
 * is always fine (it shares the stream); otherwise it is blocked once the recordings already use every
 * allowed stream.
 */
export function guardCheck(timers: JfTimer[], ch: LiveChannel, limit: number): GuardResult {
  if (limit <= 0) return { block: false };
  const active = activeRecordings(timers);
  if (!active.length) return { block: false };
  if (active.some((t) => sameChannel(t.ChannelName, ch))) return { block: false };
  if (active.length < limit) return { block: false };
  return { block: true, recordings: active, limit };
}

/** Ask Jellyfin what is recording and check `ch`. Fails open: if the server can't be reached, don't get in the way. */
export async function checkRecordingGuard(jf: JellyfinClient | null | undefined, setting: GuardSetting, ch: LiveChannel): Promise<GuardResult> {
  if (!jf || setting === 'Off') return { block: false };
  try {
    const timers = await jf.timers();
    if (!activeRecordings(timers).length) return { block: false };
    const limit = streamLimit(setting, setting === 'Auto' ? await jf.tunerCount() : 0);
    return guardCheck(timers, ch, limit);
  } catch {
    return { block: false };
  }
}

/** Lines for the confirmation dialog. */
export function guardLines(ch: LiveChannel, recordings: JfTimer[], fmt: (ms: number) => string): string[] {
  const names = recordings.map((t) => `${t.Name}${t.ChannelName ? ` on ${t.ChannelName}` : ''} (until ${fmt(Date.parse(t.EndDate))})`);
  return [
    `Watching ${ch.name} would use a stream that is being used to record ${names.join(' and ')}.`,
    'The recording may be cut short or fail.',
  ];
}
