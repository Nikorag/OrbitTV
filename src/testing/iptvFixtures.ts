import { LiveChannel, parseM3U, tagSource } from '../lib/m3u';
import type { MuxInput } from '../lib/mux';

type Entry = { name: string; url: string; tvg?: string; group?: string; logo?: string; country?: string; lang?: string; chno?: number };

/** An extended M3U playlist from a list of entries. */
export function m3u(entries: Entry[], header = '#EXTM3U'): string {
  const lines = [header];
  for (const e of entries) {
    const attrs = [
      e.tvg !== undefined ? `tvg-id="${e.tvg}"` : '', e.chno ? `tvg-chno="${e.chno}"` : '', e.logo ? `tvg-logo="${e.logo}"` : '',
      e.country ? `tvg-country="${e.country}"` : '', e.lang ? `tvg-language="${e.lang}"` : '', `group-title="${e.group ?? 'General'}"`,
    ].filter(Boolean).join(' ');
    lines.push(`#EXTINF:-1 ${attrs},${e.name}`, e.url);
  }
  return lines.join('\n') + '\n';
}

/** A parsed source as the app holds it: channels stamped with the source id. */
export const source = (id: string, entries: Entry[]): MuxInput => ({ id, channels: tagSource(parseM3U(m3u(entries)), id) });

/** The scenario from the feature description. */
export const SOURCE_A: Entry[] = [
  { name: 'BBC One', url: 'http://a.invalid/bbc1', tvg: 'BBCOne.uk', group: 'UK' },
  { name: 'BBC Two', url: 'http://a.invalid/bbc2', tvg: 'BBCTwo.uk', group: 'UK' },
  { name: 'ITV1', url: 'http://a.invalid/itv1', tvg: 'ITV1.uk', group: 'UK' },
];
export const SOURCE_B: Entry[] = [
  { name: 'BBC One HD', url: 'http://b.invalid/bbc1', tvg: 'BBCOne.uk@HD', group: 'uk' },
  { name: 'BBC News', url: 'http://b.invalid/bbcnews', tvg: 'BBCNews.uk', group: 'News' },
  { name: 'Channel 4', url: 'http://b.invalid/c4', tvg: 'Channel4.uk', group: 'UK' },
];

export const names = (cs: readonly LiveChannel[]) => cs.map((c) => c.name);
