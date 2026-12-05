import { GUIDE_MAX_AGE, GUIDE_RETRY_AFTER, liveStaleness, LiveMeta } from '../liveRefresh';
import { fetchText } from '../xmltv';

const HOUR = 3600 * 1000;
const NOW = Date.UTC(2026, 11, 5, 12);
const urls = { m3uUrl: 'http://tv/list.m3u', epgUrl: 'http://tv/guide.xml' };
const meta = (over: Partial<LiveMeta> = {}): LiveMeta => ({ ...urls, fetchedAt: NOW - HOUR, guideAt: NOW - HOUR, ...over });

describe('liveStaleness', () => {
  it('does nothing without a playlist', () => {
    expect(liveStaleness(null, { m3uUrl: '', epgUrl: '' }, 'Daily', NOW)).toBe('none');
  });
  it('downloads everything when nothing is cached or the playlist address changed', () => {
    expect(liveStaleness(null, urls, 'Manual', NOW)).toBe('all');
    expect(liveStaleness(meta({ m3uUrl: 'http://old/list.m3u' }), urls, 'Manual', NOW)).toBe('all');
  });
  it('leaves a fresh playlist and guide alone', () => {
    expect(liveStaleness(meta(), urls, 'Daily', NOW)).toBe('none');
  });
  it('follows the refresh setting for the playlist', () => {
    expect(liveStaleness(meta({ fetchedAt: NOW - 25 * HOUR }), urls, 'Daily', NOW)).toBe('all');
    expect(liveStaleness(meta({ fetchedAt: NOW - 25 * HOUR }), urls, 'Weekly', NOW)).toBe('none');
    expect(liveStaleness(meta({ fetchedAt: NOW - 8 * 24 * HOUR }), urls, 'Weekly', NOW)).toBe('all');
    expect(liveStaleness(meta({ fetchedAt: NOW - 30 * 24 * HOUR, guideAt: NOW - 30 * 24 * HOUR }), urls, 'Manual', NOW)).toBe('none');
  });
  it('renews only the guide once it is a day old, even on Weekly (the guide holds ~36 hours)', () => {
    const m = meta({ fetchedAt: NOW - 2 * 24 * HOUR, guideAt: NOW - GUIDE_MAX_AGE - 1 });
    expect(liveStaleness(m, urls, 'Weekly', NOW)).toBe('guide');
  });
  it('fetches a guide whose address changed, even on Manual', () => {
    expect(liveStaleness(meta({ epgUrl: 'http://old/guide.xml' }), urls, 'Manual', NOW)).toBe('guide');
  });
  it('retries a missing guide, but not more than once an hour', () => {
    expect(liveStaleness(meta({ guideAt: undefined }), urls, 'Daily', NOW)).toBe('guide');
    expect(liveStaleness(meta({ guideAt: undefined, guideTriedAt: NOW - 60_000 }), urls, 'Daily', NOW)).toBe('none');
    expect(liveStaleness(meta({ guideAt: undefined, guideTriedAt: NOW - GUIDE_RETRY_AFTER - 1 }), urls, 'Daily', NOW)).toBe('guide');
    expect(liveStaleness(meta({ guideAt: NOW - 2 * GUIDE_MAX_AGE, guideTriedAt: NOW - 60_000 }), urls, 'Daily', NOW)).toBe('none');
  });
  it('never asks for a guide when none is configured', () => {
    expect(liveStaleness(meta({ epgUrl: '', guideAt: undefined }), { ...urls, epgUrl: '' }, 'Daily', NOW)).toBe('none');
  });
});

describe('fetchText', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; jest.useRealTimers(); });

  it('gives up on a server that never answers instead of waiting for ever', async () => {
    jest.useFakeTimers();
    globalThis.fetch = ((_url: string, init?: RequestInit) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
    })) as typeof fetch;
    const p = fetchText('http://dead.invalid/guide.xml', 5000);
    const failed = expect(p).rejects.toThrow('The server took too long to respond');
    await jest.advanceTimersByTimeAsync(5001);
    await failed;
  });
  it('reports HTTP errors and returns the text otherwise', async () => {
    globalThis.fetch = (async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;
    await expect(fetchText('http://x/')).rejects.toThrow('HTTP 503');
    globalThis.fetch = (async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('#EXTM3U').buffer })) as unknown as typeof fetch;
    await expect(fetchText('http://x/')).resolves.toBe('#EXTM3U');
  });
});
