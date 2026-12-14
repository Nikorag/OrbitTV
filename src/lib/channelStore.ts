import type { LiveChannel } from './m3u';

/**
 * The one copy of the playlist, plus the indexes every screen needs. Built once when a playlist loads (O(n)),
 * after which lookups are O(1) and nothing else keeps a second copy of the channels: screens hold *views*, which
 * are lists of positions into the store (a 60,000-channel view is a 240 KB Int32Array, not 60,000 objects).
 *
 * Built for playlists of up to ~60,000 channels. Nothing here touches React.
 */
export class ChannelStore {
  /** Channels in playlist order. Treat as read-only. */
  readonly all: readonly LiveChannel[];
  private readonly idIndex = new Map<string, number>();
  private groupList: string[] | null = null;
  private byGroup: Map<string, Int32Array> | null = null;
  private numOrder: Int32Array | null = null;
  private lower: string[] | null = null;
  private views = new Map<string, ChannelView>();

  constructor(channels: readonly LiveChannel[]) {
    this.all = channels;
    for (let i = 0; i < channels.length; i++) if (!this.idIndex.has(channels[i].id)) this.idIndex.set(channels[i].id, i);
    // A muxed channel is also found under the ids its member streams had (favourites saved before muxing). Own ids win.
    for (let i = 0; i < channels.length; i++) {
      const al = channels[i].aliases;
      if (al) for (const a of al) if (!this.idIndex.has(a)) this.idIndex.set(a, i);
    }
  }

  get count() { return this.all.length; }
  at(i: number): LiveChannel | undefined { return this.all[i]; }
  has(id: string) { return this.idIndex.has(id); }
  /** Position of a channel in playlist order, or -1. Also finds a muxed channel by any of its earlier ids. */
  indexOf(id: string): number { return this.idIndex.get(id) ?? -1; }
  get(id: string): LiveChannel | undefined { const i = this.idIndex.get(id); return i === undefined ? undefined : this.all[i]; }

  /** Distinct group titles in order of first appearance. */
  groups(): string[] {
    this.buildGroups();
    return this.groupList!;
  }

  private buildGroups() {
    if (this.byGroup) return;
    const counts = new Map<string, number>();
    for (const c of this.all) counts.set(c.group, (counts.get(c.group) ?? 0) + 1);
    this.groupList = [...counts.keys()];
    const fill = new Map<string, number>();
    const out = new Map<string, Int32Array>();
    for (const [g, n] of counts) { out.set(g, new Int32Array(n)); fill.set(g, 0); }
    for (let i = 0; i < this.all.length; i++) {
      const g = this.all[i].group;
      const k = fill.get(g)!;
      out.get(g)![k] = i;
      fill.set(g, k + 1);
    }
    this.byGroup = out;
  }

  /** Positions sorted by channel number (playlist order breaks ties). Computed once. */
  private byNumber(): Int32Array {
    if (!this.numOrder) {
      const idx = new Int32Array(this.all.length);
      for (let i = 0; i < idx.length; i++) idx[i] = i;
      const all = this.all;
      // typed-array sort is numeric and in place; the comparator keeps playlist order for equal numbers
      idx.sort((a, b) => all[a].num - all[b].num || a - b);
      this.numOrder = idx;
    }
    return this.numOrder;
  }

  /**
   * A filtered, ordered list of channels. Cached by its options, so the same screen asking again is free.
   * `ids` limits to those channel ids (favourites); `keep` is any extra per-channel test (e.g. has guide data).
   */
  view(opts: { group?: string; ids?: ReadonlySet<string>; sort?: 'playlist' | 'number'; keep?: (c: LiveChannel) => boolean; cacheKey?: string } = {}): ChannelView {
    const key = opts.cacheKey === undefined ? undefined : `${opts.group ?? ''}|${opts.sort ?? 'playlist'}|${opts.cacheKey}`;
    if (key !== undefined) {
      const hit = this.views.get(key);
      if (hit) return hit;
    }
    let base: Int32Array;
    if (opts.group && opts.group !== 'All') {
      this.buildGroups();
      base = this.byGroup!.get(opts.group) ?? new Int32Array(0);
    } else base = this.range();
    if (opts.sort === 'number') {
      if (base === this.range()) base = this.byNumber();
      else { const all = this.all; base = Int32Array.from(base).sort((a, b) => all[a].num - all[b].num || a - b); }
    }
    let out = base;
    if (opts.ids || opts.keep) {
      const keep: number[] = [];
      for (let k = 0; k < base.length; k++) {
        const c = this.all[base[k]];
        if (opts.ids && !opts.ids.has(c.id)) continue;
        if (opts.keep && !opts.keep(c)) continue;
        keep.push(base[k]);
      }
      out = Int32Array.from(keep);
    }
    const v = new ChannelView(this, out);
    if (key !== undefined) { if (this.views.size > 24) this.views.clear(); this.views.set(key, v); }
    return v;
  }

  private rangeIdx: Int32Array | null = null;
  private range(): Int32Array {
    if (!this.rangeIdx) { this.rangeIdx = new Int32Array(this.all.length); for (let i = 0; i < this.rangeIdx.length; i++) this.rangeIdx[i] = i; }
    return this.rangeIdx;
  }

  /** Channels whose name contains `q` (case-insensitive), in playlist order, stopping after `limit`. Scans the whole playlist. */
  search(q: string, limit = 50): LiveChannel[] {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    if (!this.lower) this.lower = this.all.map((c) => c.name.toLowerCase());
    const out: LiveChannel[] = [];
    for (let i = 0; i < this.lower.length && out.length < limit; i++) if (this.lower[i].includes(needle)) out.push(this.all[i]);
    return out;
  }
}

/** A list of positions into a ChannelStore. Channels are only looked up when asked for. */
export class ChannelView {
  constructor(private readonly store: ChannelStore, readonly positions: Int32Array) {}
  get length() { return this.positions.length; }
  at(i: number): LiveChannel | undefined { const p = this.positions[i]; return p === undefined ? undefined : this.store.all[p]; }
  /** Position of a channel in this view, or -1. O(1) when the view is the whole playlist, otherwise a scan. */
  indexOf(id: string): number {
    const p = this.store.indexOf(id);
    if (p < 0) return -1;
    if (this.positions.length === this.store.count && this.positions[p] === p) return p; // unsorted whole playlist
    return this.positions.indexOf(p);
  }
  /** A page of channels: how a long list is read a screenful at a time. */
  slice(start: number, end: number): LiveChannel[] {
    const out: LiveChannel[] = [];
    for (let i = Math.max(0, start); i < Math.min(end, this.positions.length); i++) out.push(this.store.all[this.positions[i]]);
    return out;
  }
  /** Wrap-around neighbour (channel zapping). */
  wrap(i: number): LiveChannel | undefined { const n = this.positions.length; return n ? this.at(((i % n) + n) % n) : undefined; }
}

// ---- compact cache format ------------------------------------------------------------------------------------------
// A 60,000-channel playlist as a JSON array of objects is ~10 MB of repeated keys, group names and url==id pairs.
// Columns keep it about a third of that and parse faster.

type Packed = { v: 2 | 3; groups: string[]; name: string[]; url: string[]; group: number[]; num: number[]; id: (string | 0)[]; tvg: (string | 0)[]; logo: (string | 0)[]; country?: (string | 0)[]; lang?: (string | 0)[] };

/** Only one source's own entries are ever packed (muxed channels are rebuilt from them), so streams/aliases are not stored. */
export function packChannels(channels: readonly LiveChannel[]): Packed {
  const groupIdx = new Map<string, number>();
  const p: Packed = { v: 3, groups: [], name: [], url: [], group: [], num: [], id: [], tvg: [], logo: [], country: [], lang: [] };
  for (const c of channels) {
    let g = groupIdx.get(c.group);
    if (g === undefined) { g = p.groups.length; groupIdx.set(c.group, g); p.groups.push(c.group); }
    p.name.push(c.name); p.url.push(c.url); p.group.push(g); p.num.push(c.num);
    p.id.push(c.id === c.url ? 0 : c.id); // the id is the stream url unless the playlist says otherwise
    p.tvg.push(c.tvgId ?? 0); p.logo.push(c.logo ?? 0);
    p.country!.push(c.country ?? 0); p.lang!.push(c.lang ?? 0);
  }
  return p;
}

export function unpackChannels(data: unknown): LiveChannel[] {
  if (Array.isArray(data)) return data as LiveChannel[]; // the original cache format
  const p = data as Packed;
  if (!p || (p.v !== 2 && p.v !== 3)) return [];
  const out: LiveChannel[] = new Array(p.name.length);
  for (let i = 0; i < out.length; i++) {
    const c: LiveChannel = { id: p.id[i] || p.url[i], tvgId: p.tvg[i] || undefined, name: p.name[i], num: p.num[i], group: p.groups[p.group[i]], logo: p.logo[i] || undefined, url: p.url[i] };
    const co = p.country?.[i], la = p.lang?.[i];
    if (co) c.country = co;
    if (la) c.lang = la;
    out[i] = c;
  }
  return out;
}
