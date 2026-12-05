jest.mock('../../state/AppState', () => ({ useApp: () => ({ settings: {} }) }));
import { categoryFor, categoryOfText, normaliseTitle } from '../artwork';
import type { LiveChannel } from '../m3u';

const ch = (name: string, group = 'Other'): LiveChannel => ({ id: name, name, num: 1, group, url: 'u' });

describe('categoryOfText', () => {
  it.each([
    ['Premier League Football', 'sport'],
    ['BBC News at Ten', 'news'],
    ['CBeebies Bedtime Hour', 'kids'],
    ['The Great British Bake Off', 'entertainment'],
  ])('%s -> %s', (text, cat) => expect(categoryOfText(text)).toBe(cat));

  it('checks texts in order, so the guide category beats the channel name', () => {
    expect(categoryOfText('Sport', 'Some Show', 'Kids Channel')).toBe('sport');
  });
  it('defaults to entertainment', () => expect(categoryOfText(undefined, '')).toBe('entertainment'));
});

describe('categoryFor', () => {
  it('uses the programme category, then title, then the channel', () => {
    expect(categoryFor({ start: 0, stop: 1, title: 'x', category: 'Sports' }, ch('Any'))).toBe('sport');
    expect(categoryFor({ start: 0, stop: 1, title: 'Weather' }, ch('Any'))).toBe('news');
    expect(categoryFor(undefined, ch('Disney Channel'))).toBe('kids');
  });
});

describe('normaliseTitle', () => {
  it('strips decorations so the same show matches across listings', () => {
    expect(normaliseTitle('New: The Simpsons (S12 E4) [HD]')).toBe('the simpsons');
    expect(normaliseTitle('Friends - Series 3')).toBe('friends');
    expect(normaliseTitle('  LIVE: Snooker  ')).toBe('snooker');
  });
});

describe('findArtwork', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; jest.useRealTimers(); });
  const { findArtwork, LOOKUP_TIMEOUT_MS } = require('../artwork') as typeof import('../artwork');
  const tvmaze = (name: string, image: string) => ({ ok: true, status: 200, json: async () => ({ name, image: { medium: image } }) });

  it('a lookup that never answers is abandoned, so the ones queued behind it still run', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn((url: string, init?: RequestInit) => {
      if (url.includes('hung')) return new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))));
      return Promise.resolve(tvmaze('Second Show', 'http://img.invalid/second.jpg'));
    }) as unknown as typeof fetch;
    const first = findArtwork('Hung Show');
    const second = findArtwork('Second Show');
    await jest.advanceTimersByTimeAsync(LOOKUP_TIMEOUT_MS + 2000);
    await expect(first).resolves.toBeNull();
    await expect(second).resolves.toBe('http://img.invalid/second.jpg');
  });

  it('a lookup whose answer stalls half way is abandoned too', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn((url: string, init?: RequestInit) => {
      if (url.includes('stalled')) return Promise.resolve({ ok: true, status: 200, json: () => new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted')))) });
      return Promise.resolve(tvmaze('Third Show', 'http://img.invalid/third.jpg'));
    }) as unknown as typeof fetch;
    const first = findArtwork('Stalled Show');
    const second = findArtwork('Third Show');
    await jest.advanceTimersByTimeAsync(LOOKUP_TIMEOUT_MS + 2000);
    await expect(first).resolves.toBeNull();
    await expect(second).resolves.toBe('http://img.invalid/third.jpg');
  });

  it('answers a title it already knows without the network or the queue delay', async () => {
    jest.useFakeTimers();
    const fetchMock = jest.fn(async () => tvmaze('Cached Show', 'http://img.invalid/cached.jpg'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const p = findArtwork('Cached Show');
    await jest.advanceTimersByTimeAsync(3000);
    await expect(p).resolves.toBe('http://img.invalid/cached.jpg');
    // a slow lookup is now in the queue...
    globalThis.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    void findArtwork('Slow Show');
    await jest.advanceTimersByTimeAsync(10);
    // ...and the known title is still answered at once, without a request
    let done: string | null | undefined;
    void findArtwork('Cached Show').then((u) => { done = u; });
    await jest.advanceTimersByTimeAsync(10);
    expect(done).toBe('http://img.invalid/cached.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
