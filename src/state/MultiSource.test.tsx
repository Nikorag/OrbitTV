import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppProvider, AppValue, useApp } from './AppState';
import { DEFAULT_SETTINGS } from '../lib/storage';
import type { IptvSource } from '../lib/sources';
import { m3u, SOURCE_A, SOURCE_B } from '../testing/iptvFixtures';
import { streamsOf } from '../lib/mux';

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
const guideFor = (id: string, title: string) => `<tv><channel id="${id}"><display-name>x</display-name></channel><programme start="${stamp(Date.now() - 600_000)}" stop="${stamp(Date.now() + 600_000)}" channel="${id}"><title>${title}</title></programme></tv>`;
const body = (text: string) => ({ ok: true, status: 200, arrayBuffer: async () => { const b = Buffer.from(text, 'utf8'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
const fail = (status = 500) => ({ ok: false, status });

let app: AppValue;
function Probe() { app = useApp(); return null; }

type Route = () => unknown | Promise<unknown>;
/** Serves each address from `routes` and counts the requests to it. */
function serve(routes: Record<string, Route>) {
  const hits: Record<string, number> = {};
  globalThis.fetch = jest.fn(async (url: string) => {
    hits[url] = (hits[url] ?? 0) + 1;
    const r = routes[url];
    if (!r) throw new Error(`unexpected request ${url}`);
    return r();
  }) as unknown as typeof fetch;
  return hits;
}
const src = (id: string, o: Partial<IptvSource> = {}): IptvSource => ({ id, kind: 'm3u', name: id.toUpperCase(), enabled: true, m3uUrl: `http://${id}.invalid/list.m3u`, epgUrl: '', ...o });
const A = 'http://a.invalid/list.m3u', B = 'http://b.invalid/list.m3u', C = 'http://c.invalid/list.m3u';
const PLAY_A = m3u(SOURCE_A), PLAY_B = m3u(SOURCE_B);

async function boot(sources: IptvSource[], extra: Record<string, string> = {}) {
  await AsyncStorage.setItem('orbit.settings', JSON.stringify({ ...DEFAULT_SETTINGS, refresh: 'Manual' }));
  await AsyncStorage.setItem('orbit.sources', JSON.stringify({ v: 1, sources }));
  for (const [k, v] of Object.entries(extra)) await AsyncStorage.setItem(k, v);
  render(<AppProvider><Probe /></AppProvider>);
  await waitFor(() => expect(app.ready).toBe(true));
}
const names = () => app.store.all.map((c) => c.name);

const realFetch = globalThis.fetch;
beforeEach(async () => { await AsyncStorage.clear(); });
afterEach(() => { globalThis.fetch = realFetch; });

describe('several sources in one lineup', () => {
  it('muxes every enabled source into one catalogue and keeps both streams of a shared channel', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    expect(names()).toEqual(['BBC One', 'BBC Two', 'ITV1', 'BBC News', 'Channel 4']);
    expect(streamsOf(app.store.get('http://a.invalid/bbc1')!).map((s) => s.sourceId)).toEqual(['a', 'b']);
    expect(app.liveStatus).toEqual({ kind: 'ok', message: '5 channels from 2 sources' });
  });

  it('tracks each source on its own: counts, last refresh, and its own error', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => fail(503) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.sourceStatus.b?.kind).toBe('error'));
    expect(app.sourceStatus.a).toMatchObject({ kind: 'ok', channelCount: 3 });
    expect(app.sourceStatus.a.lastSuccessAt).toBeGreaterThan(0);
    expect(app.sourceStatus.b).toMatchObject({ kind: 'error', message: 'HTTP 503', lastError: 'HTTP 503' });
    expect(app.sourceStatus.b.lastSuccessAt).toBeUndefined();
  });

  it('a failed source does not take the catalogue down, and it recovers on the next refresh', async () => {
    let bUp = false;
    serve({ [A]: () => body(PLAY_A), [B]: () => (bUp ? body(PLAY_B) : fail(500)) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.sourceStatus.b?.kind).toBe('error'));
    expect(names()).toEqual(['BBC One', 'BBC Two', 'ITV1']); // A's channels are all there
    expect(app.liveStatus.kind).toBe('error');
    expect(app.liveStatus.message).toBe('3 channels from 2 sources; 1 had problems');
    bUp = true;
    await act(() => app.refreshSource('b'));
    expect(app.store.count).toBe(5);
    expect(app.sourceStatus.b).toMatchObject({ kind: 'ok', channelCount: 3 });
    expect(app.sourceStatus.b.lastError).toBeUndefined();
    expect(app.liveStatus.kind).toBe('ok');
  });

  it('keeps a source\'s channels when a later refresh of it fails', async () => {
    let up = true;
    serve({ [A]: () => body(PLAY_A), [B]: () => (up ? body(PLAY_B) : fail(500)) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    up = false;
    await act(() => app.refreshSource('b'));
    expect(app.store.count).toBe(5);
    expect(app.sourceStatus.b).toMatchObject({ kind: 'error', channelCount: 3 });
    expect(app.sourceStatus.b.lastSuccessAt).toBeGreaterThan(0); // the last good refresh is still known
  });

  it('refreshes one source without touching the others', async () => {
    const hits = serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    expect(hits).toEqual({ [A]: 1, [B]: 1 });
    await act(() => app.refreshSource('b'));
    expect(hits).toEqual({ [A]: 1, [B]: 2 });
    await act(() => app.refreshLive());
    expect(hits).toEqual({ [A]: 2, [B]: 3 });
  });

  it('switching a source off removes its channels (and nothing is downloaded); switching it on brings it back', async () => {
    const hits = serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    act(() => app.updateSource('b', { enabled: false }));
    expect(names()).toEqual(['BBC One', 'BBC Two', 'ITV1']);
    expect(streamsOf(app.store.get('http://a.invalid/bbc1')!)).toHaveLength(1);
    expect(app.sources.find((s) => s.id === 'b')).toMatchObject({ enabled: false, m3uUrl: B }); // configuration kept
    expect(hits).toEqual({ [A]: 1, [B]: 1 });
    act(() => app.updateSource('b', { enabled: true }));
    await waitFor(() => expect(app.store.count).toBe(5));
    expect(hits[A]).toBe(1); // A was never touched
  });

  it('a disabled source is not downloaded at startup', async () => {
    const hits = serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b', { enabled: false })]);
    await waitFor(() => expect(app.store.count).toBe(3));
    expect(hits[B]).toBeUndefined();
  });

  it('renames, reorders (priority) and removes sources, and persists the list', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    act(() => app.updateSource('a', { name: 'Home IPTV' }));
    act(() => app.moveSource('b', -1));
    expect(app.sources.map((s) => s.id)).toEqual(['b', 'a']);
    expect(app.store.get('http://b.invalid/bbc1')!.url).toBe('http://b.invalid/bbc1'); // B now leads for the shared channel
    act(() => app.removeSource('a'));
    expect(names()).toEqual(['BBC One HD', 'BBC News', 'Channel 4']);
    const saved = JSON.parse((await AsyncStorage.getItem('orbit.sources'))!);
    expect(saved.sources.map((s: IptvSource) => s.id)).toEqual(['b']);
    expect(app.sourceStatus.a).toBeUndefined();
  });

  it('adds a source at runtime and loads just that one', async () => {
    const hits = serve({ [A]: () => body(PLAY_A), [C]: () => body(m3u([{ name: 'Quest', url: 'http://c.invalid/q', tvg: 'Quest.uk' }])) });
    await boot([src('a')]);
    await waitFor(() => expect(app.store.count).toBe(3));
    let added!: IptvSource;
    act(() => { added = app.addSource({ kind: 'm3u', name: 'Extra', m3uUrl: C }); });
    await waitFor(() => expect(app.store.count).toBe(4));
    expect(app.sources.map((s) => s.name)).toEqual(['A', 'Extra']);
    expect(hits).toEqual({ [A]: 1, [C]: 1 });
    expect(app.sourceStatus[added.id].kind).toBe('ok');
  });
});

describe('favourites and preferences across sources', () => {
  it('keep working when another source is added, and when the source that supplied the id is removed', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a')], { 'orbit.favourites': JSON.stringify(['http://a.invalid/bbc1', 'http://a.invalid/itv1']) });
    await waitFor(() => expect(app.store.count).toBe(3));
    expect(app.favourites).toEqual(['http://a.invalid/bbc1', 'http://a.invalid/itv1']);
    act(() => { app.addSource({ kind: 'm3u', name: 'B', m3uUrl: B }); });
    await waitFor(() => expect(app.store.count).toBe(5));
    expect(app.favourites).toEqual(['http://a.invalid/bbc1', 'http://a.invalid/itv1']); // the merged BBC One is still a favourite
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem('orbit.favourites'))!)).toContain('http://b.invalid/bbc1')); // and now remembers its other id
    act(() => app.removeSource('a')); // BBC One now lives only on B
    expect(app.favourites).toEqual(['http://b.invalid/bbc1']); // still starred
  });

  it('starring a muxed channel stars it under all its ids, unstarring clears them all', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')]);
    await waitFor(() => expect(app.store.count).toBe(5));
    act(() => app.toggleFavourite('http://a.invalid/bbc1'));
    expect(app.favourites).toEqual(['http://a.invalid/bbc1']);
    expect(JSON.parse((await AsyncStorage.getItem('orbit.favourites'))!)).toEqual(['http://a.invalid/bbc1', 'http://b.invalid/bbc1']);
    act(() => app.toggleFavourite('http://b.invalid/bbc1')); // by any of its ids
    expect(app.favourites).toEqual([]);
    expect(JSON.parse((await AsyncStorage.getItem('orbit.favourites'))!)).toEqual([]);
  });

  it('a favourite of a channel on a disabled source is kept for when it comes back', async () => {
    serve({ [A]: () => body(PLAY_A), [B]: () => body(PLAY_B) });
    await boot([src('a'), src('b')], { 'orbit.favourites': JSON.stringify(['http://b.invalid/c4']) });
    await waitFor(() => expect(app.store.count).toBe(5));
    expect(app.favourites).toEqual(['http://b.invalid/c4']);
    act(() => app.updateSource('b', { enabled: false }));
    expect(app.favourites).toEqual([]);
    expect(JSON.parse((await AsyncStorage.getItem('orbit.favourites'))!)).toEqual(['http://b.invalid/c4']);
    act(() => app.updateSource('b', { enabled: true }));
    await waitFor(() => expect(app.favourites).toEqual(['http://b.invalid/c4']));
  });
});

describe('the guide across sources', () => {
  it('merges guide data from each source onto the unified channel, and keeps working with one source', async () => {
    const playA = m3u([{ name: 'BBC One', url: 'http://a.invalid/bbc1', tvg: 'BBCOne.uk' }]);
    const playB = m3u([{ name: 'BBC One HD', url: 'http://b.invalid/bbc1', tvg: 'bbcone.uk@HD' }, { name: 'Quest', url: 'http://b.invalid/q', tvg: 'Quest.uk' }]);
    serve({ [A]: () => body(playA), [B]: () => body(playB), 'http://a.invalid/g.xml': () => body(guideFor('BBCOne.uk', 'From A')), 'http://b.invalid/g.xml': () => body(guideFor('Quest.uk', 'Quest show')) });
    await boot([src('a', { epgUrl: 'http://a.invalid/g.xml' }), src('b', { epgUrl: 'http://b.invalid/g.xml' })]);
    await waitFor(() => expect(app.store.count).toBe(2));
    await waitFor(() => expect(app.sourceStatus.b?.guideCount).toBe(1));
    expect(app.epg).not.toBeNull();
    expect(app.programmesFor(app.store.get('http://a.invalid/bbc1')!).map((p) => p.title)).toEqual(['From A']);
    expect(app.programmesFor(app.store.get('http://b.invalid/q')!).map((p) => p.title)).toEqual(['Quest show']);
  });

  it('does not fail for sources with no guide at all', async () => {
    serve({ [A]: () => body(PLAY_A) });
    await boot([src('a')]);
    await waitFor(() => expect(app.store.count).toBe(3));
    expect(app.epg).toBeNull();
    expect(app.programmesFor(app.store.at(0)!)).toEqual([]);
  });

  it('a guide-only refresh does not rebuild the catalogue', async () => {
    serve({ [A]: () => body(PLAY_A), 'http://a.invalid/g.xml': () => body(guideFor('BBCOne.uk', 'x')) });
    await boot([src('a', { epgUrl: 'http://a.invalid/g.xml' })]);
    await waitFor(() => expect(app.sourceStatus.a?.guideCount).toBe(1));
    const before = app.store;
    await act(() => app.refreshLive('guide'));
    expect(app.store).toBe(before);
  });
});

describe('migrating a single-source install', () => {
  const OLD = { ...DEFAULT_SETTINGS, m3uUrl: A, epgUrl: 'http://a.invalid/g.xml', refresh: 'Manual', hideEmpty: 'Off', resumeLast: 'On' };

  it('turns the old playlist and guide settings into the first source, without asking for anything', async () => {
    serve({ [A]: () => body(PLAY_A), 'http://a.invalid/g.xml': () => body(guideFor('BBCOne.uk', 'Old guide')) });
    await AsyncStorage.setItem('orbit.settings', JSON.stringify(OLD));
    await AsyncStorage.setItem('orbit.favourites', JSON.stringify(['http://a.invalid/bbc2']));
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(app.ready).toBe(true));
    await waitFor(() => expect(app.store.count).toBe(3));
    expect(app.sources).toHaveLength(1);
    expect(app.sources[0]).toMatchObject({ id: 'default', kind: 'm3u', enabled: true, m3uUrl: A, epgUrl: 'http://a.invalid/g.xml' });
    expect(JSON.parse((await AsyncStorage.getItem('orbit.sources'))!).sources[0].id).toBe('default'); // saved, so it happens once
    expect(app.favourites).toEqual(['http://a.invalid/bbc2']);
    expect(app.settings).toMatchObject({ hideEmpty: 'Off', resumeLast: 'On', m3uUrl: A, epgUrl: 'http://a.invalid/g.xml' }); // the other settings, and the old fields, are untouched
    await waitFor(() => expect(app.programmesFor(app.store.get('http://a.invalid/bbc1')!).map((p) => p.title)).toEqual(['Old guide']));
    expect(app.liveStatus.message).toBe('3 channels, 1 with guide data'); // exactly what a one-source user saw before
    // channels are the playlist's own, in its own numbering
    expect(app.store.all.map((c) => c.num)).toEqual([1, 2, 3]);
  });

  it('migrates an Xtream login', async () => {
    const url = 'http://p.invalid:8080/get.php?username=bob&password=pw&type=m3u_plus&output=m3u8';
    serve({ [url]: () => body(PLAY_A), 'http://p.invalid:8080/xmltv.php?username=bob&password=pw': () => fail(404) });
    await AsyncStorage.setItem('orbit.settings', JSON.stringify({ ...DEFAULT_SETTINGS, iptvSource: 'Xtream', xtreamUrl: 'p.invalid:8080', xtreamUser: 'bob', xtreamPass: 'pw', refresh: 'Manual' }));
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(app.store.count).toBe(3));
    expect(app.sources[0]).toMatchObject({ kind: 'xtream', xtreamUser: 'bob', xtreamPass: 'pw' });
  });

  it('starts empty, with no sources, for someone who never set up a playlist', async () => {
    serve({});
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(app.ready).toBe(true));
    expect(app.sources).toEqual([]);
    expect(app.store.count).toBe(0);
    expect(app.liveStatus.kind).toBe('idle');
  });

  it('does not migrate again once sources are saved (removing the last one stays removed)', async () => {
    serve({ [A]: () => body(PLAY_A) });
    await AsyncStorage.setItem('orbit.settings', JSON.stringify(OLD));
    await AsyncStorage.setItem('orbit.sources', JSON.stringify({ v: 1, sources: [] }));
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(app.ready).toBe(true));
    expect(app.sources).toEqual([]);
  });
});
