import { allPlayed, countUnplayed, isResumable, patchItems, positionOf, withClearedProgress, withPlayed } from '../watchState';
import { JellyfinClient, JfItem, TICKS } from '../jellyfin';

const ep = (id: string, played = false, pos = 0): JfItem => ({ Id: id, Name: id, Type: 'Episode', UserData: { Played: played, PlaybackPositionTicks: pos } });

describe('watch state helpers', () => {
  it('marking watched or unwatched resets the position', () => {
    expect(withPlayed(ep('a', false, 500 * TICKS), true).UserData).toEqual({ Played: true, PlaybackPositionTicks: 0 });
    expect(withPlayed(ep('a', true, 0), false).UserData).toEqual({ Played: false, PlaybackPositionTicks: 0 });
  });
  it('clearing progress keeps the watched flag', () => {
    expect(withClearedProgress(ep('a', true, 900 * TICKS)).UserData).toEqual({ Played: true, PlaybackPositionTicks: 0 });
  });
  it('does not mutate the original', () => {
    const e = ep('a', false, 100 * TICKS);
    withPlayed(e, true);
    expect(e.UserData?.Played).toBe(false);
  });
  it('treats the first 30 seconds as not started', () => {
    expect(isResumable(ep('a', false, 20 * TICKS))).toBe(false);
    expect(isResumable(ep('a', false, 31 * TICKS))).toBe(true);
    expect(positionOf(undefined)).toBe(0);
  });
  it('patches only the chosen items', () => {
    const list = [ep('a'), ep('b'), ep('c')];
    const out = patchItems(list, new Set(['a', 'c']), (e) => withPlayed(e, true));
    expect(out.map((e) => e.UserData?.Played)).toEqual([true, false, true]);
    expect(out[1]).toBe(list[1]);
  });
  it('knows when a whole series is watched', () => {
    expect(allPlayed([ep('a', true), ep('b', true)])).toBe(true);
    expect(allPlayed([ep('a', true), ep('b', false)])).toBe(false);
    expect(allPlayed([])).toBe(false);
    expect(countUnplayed([ep('a', true), ep('b'), ep('c')])).toBe(2);
  });
});

describe('Jellyfin watched-state requests', () => {
  const session = { baseUrl: 'http://jf.local:8096', token: 't', userId: 'u1', userName: 'n', deviceId: 'd' };
  function mockFetch() {
    const calls: { url: string; method: string; body?: string }[] = [];
    (globalThis as any).fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body });
      return { ok: true, status: 200, text: async () => '' };
    });
    return calls;
  }
  it('marks watched with POST and unwatched with DELETE on PlayedItems', async () => {
    const calls = mockFetch();
    const jf = new JellyfinClient(session);
    await jf.setPlayed('i1', true);
    await jf.setPlayed('i1', false);
    expect(calls[0]).toMatchObject({ url: 'http://jf.local:8096/Users/u1/PlayedItems/i1', method: 'POST' });
    expect(calls[1]).toMatchObject({ url: 'http://jf.local:8096/Users/u1/PlayedItems/i1', method: 'DELETE' });
  });
  it('clears the resume position through the item UserData endpoint', async () => {
    const calls = mockFetch();
    await new JellyfinClient(session).clearProgress('i1');
    expect(calls[0]).toMatchObject({ url: 'http://jf.local:8096/Users/u1/Items/i1/UserData', method: 'POST' });
    expect(JSON.parse(calls[0].body!)).toEqual({ PlaybackPositionTicks: 0 });
  });
});
