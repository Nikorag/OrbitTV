import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppProvider, AppValue, useApp } from './AppState';
import { DEFAULT_SETTINGS } from '../lib/storage';

const M3U = '#EXTM3U\n#EXTINF:-1 tvg-id="one",One\nhttp://tv.invalid/1\n#EXTINF:-1 tvg-id="two",Two\nhttp://tv.invalid/2\n';
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
const guideXml = () => `<tv><channel id="one"><display-name>One</display-name></channel><programme start="${stamp(Date.now() - 600_000)}" stop="${stamp(Date.now() + 600_000)}" channel="one"><title>News</title></programme></tv>`;
const body = (text: string) => ({ ok: true, status: 200, arrayBuffer: async () => { const b = Buffer.from(text, 'utf8'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });

let app: AppValue;
function Probe() { app = useApp(); return null; }

/** Serves the playlist and guide; `guide` can be swapped for a failure, and requests are counted per address. */
function serve(opts: { guide?: () => Promise<unknown>; playlist?: () => Promise<unknown> } = {}) {
  const hits = { playlist: 0, guide: 0 };
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.includes('list.m3u')) { hits.playlist++; return opts.playlist ? opts.playlist() : body(M3U); }
    if (url.includes('guide.xml')) { hits.guide++; return opts.guide ? opts.guide() : body(guideXml()); }
    throw new Error(`unexpected request ${url}`);
  }) as unknown as typeof fetch;
  return hits;
}

async function boot(extra: Partial<typeof DEFAULT_SETTINGS> = {}) {
  await AsyncStorage.setItem('orbit.settings', JSON.stringify({ ...DEFAULT_SETTINGS, ...extra, m3uUrl: 'http://tv.invalid/list.m3u', epgUrl: 'http://tv.invalid/guide.xml' }));
  render(<AppProvider><Probe /></AppProvider>);
  await waitFor(() => expect(app.ready).toBe(true));
  await waitFor(() => expect(app.liveStatus.kind).toBe('ok'));
}

const realFetch = globalThis.fetch;
beforeEach(async () => { await AsyncStorage.clear(); });
afterEach(() => { globalThis.fetch = realFetch; });

describe('AppProvider live refresh', () => {
  it('loads the playlist and guide on first launch', async () => {
    const hits = serve();
    await boot();
    expect(app.store.count).toBe(2);
    expect(app.programmesFor(app.store.at(0)!).map((p) => p.title)).toEqual(['News']);
    expect(hits).toEqual({ playlist: 1, guide: 1 });
    expect(app.liveStatus.message).toBe('2 channels, 1 with guide data');
  });

  it('keeps the guide it already has when a later guide download fails', async () => {
    serve();
    await boot();
    serve({ guide: async () => ({ ok: false, status: 502 }) });
    await act(() => app.refreshLive());
    expect(app.liveStatus).toEqual({ kind: 'error', message: '2 channels loaded. Guide failed: HTTP 502 (showing the previous guide)' });
    expect(app.programmesFor(app.store.at(0)!).map((p) => p.title)).toEqual(['News']);
  });

  it('keeps the channels it already has when the playlist download fails', async () => {
    serve();
    await boot();
    serve({ playlist: async () => ({ ok: false, status: 500 }) });
    await act(() => app.refreshLive());
    expect(app.liveStatus).toEqual({ kind: 'error', message: 'HTTP 500' });
    expect(app.store.count).toBe(2);
    expect(app.epg).not.toBeNull();
  });

  it('runs one refresh at a time: overlapping calls share the same download', async () => {
    serve();
    await boot();
    const hits = serve();
    await act(async () => {
      const a = app.refreshLive();
      const b = app.refreshLive();
      expect(b).toBe(a);
      await a;
    });
    expect(hits).toEqual({ playlist: 1, guide: 1 });
    await act(() => app.refreshLive()); // and the next one after it finished runs normally
    expect(hits).toEqual({ playlist: 2, guide: 2 });
  });

  it('"Refresh now" during a guide-only refresh still downloads the playlist, once the first has finished', async () => {
    serve();
    await boot();
    const hits = serve();
    await act(async () => {
      const guideOnly = app.refreshLive('guide');
      const everything = app.refreshLive();
      expect(everything).not.toBe(guideOnly);
      await everything;
    });
    expect(hits).toEqual({ playlist: 1, guide: 2 });
  });

  describe('coming back to the foreground', () => {
    const foreground = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 20)); });
    afterEach(() => jest.restoreAllMocks());

    it('renews a guide that has gone a day old, and only the guide, when the playlist is refreshed weekly', async () => {
      serve();
      await boot({ refresh: 'Weekly' });
      const hits = serve();
      await foreground();
      expect(hits).toEqual({ playlist: 0, guide: 0 }); // still fresh
      const later = Date.now() + 25 * 3600 * 1000;
      jest.spyOn(Date, 'now').mockReturnValue(later);
      await foreground();
      await waitFor(() => expect(hits).toEqual({ playlist: 0, guide: 1 }));
    });

    it('does not download a failing playlist again each time', async () => {
      const hits = serve({ playlist: async () => ({ ok: false, status: 500 }) });
      await AsyncStorage.setItem('orbit.settings', JSON.stringify({ ...DEFAULT_SETTINGS, m3uUrl: 'http://tv.invalid/list.m3u', epgUrl: 'http://tv.invalid/guide.xml' }));
      render(<AppProvider><Probe /></AppProvider>);
      await waitFor(() => expect(app.liveStatus.kind).toBe('error'));
      expect(hits.playlist).toBe(1);
      await foreground();
      await foreground();
      expect(hits.playlist).toBe(1);
      const start = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(start + 61 * 60 * 1000); // an hour on, it tries again
      await foreground();
      await waitFor(() => expect(hits.playlist).toBe(2));
    });
  });

  it("renews only the guide when asked for 'guide'", async () => {
    serve();
    await boot();
    const hits = serve();
    await act(() => app.refreshLive('guide'));
    expect(hits).toEqual({ playlist: 0, guide: 1 });
    expect(app.store.count).toBe(2);
    expect(app.liveStatus.kind).toBe('ok');
  });

  it('still becomes ready, with defaults, when stored settings are unreadable', async () => {
    serve();
    await AsyncStorage.setItem('orbit.settings', '{not json');
    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(app.ready).toBe(true));
    expect(app.settings).toEqual(DEFAULT_SETTINGS);
  });
});
