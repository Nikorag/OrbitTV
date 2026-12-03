import type { LiveChannel } from '../lib/m3u';
import type { EpgData } from '../lib/xmltv';

export const BIG = 60_000;

/** An extended M3U of `n` channels across `groups` groups, with deterministic names, numbers and ids. */
export function bigM3U(n = BIG, groups = 120): string {
  const parts = ['#EXTM3U'];
  for (let i = 1; i <= n; i++) {
    // channel numbers run backwards in blocks, so playlist order and number order differ
    const chno = n - ((i - 1) % 1000) - Math.floor((i - 1) / 1000) * 1000 + 0;
    parts.push(`#EXTINF:-1 tvg-id="ch.${i}" tvg-chno="${chno}" tvg-logo="http://logos.invalid/${i}.png" group-title="Group ${i % groups}",Channel ${i}${i % 1000 === 0 ? ' HD' : ''}`);
    parts.push(`http://stream.invalid/live/${i}.m3u8`);
  }
  return parts.join('\n');
}

export function bigChannels(n = BIG, groups = 120): LiveChannel[] {
  return Array.from({ length: n }, (_, k) => {
    const i = k + 1;
    return { id: `http://stream.invalid/live/${i}.m3u8`, tvgId: `ch.${i}`, name: `Channel ${i}`, num: i, group: `Group ${i % groups}`, url: `http://stream.invalid/live/${i}.m3u8` };
  });
}

/** Guide data for every `step`th channel: each has a "Now on <n>" programme covering `now`. */
export function bigEpg(n: number, now: number, step = 1): EpgData {
  const byChannel: EpgData['byChannel'] = {};
  for (let i = 1; i <= n; i += step) byChannel[`ch.${i}`] = [{ start: now - 1800_000, stop: now + 1800_000, title: `Now on ${i}` }];
  return { fetchedAt: now, byChannel, names: {} };
}
