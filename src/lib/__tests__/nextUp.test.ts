import { nextUpRow } from '../nextUp';
import { JellyfinClient, JfItem } from '../jellyfin';

const ep = (id: string, series: string, type = 'Episode'): JfItem => ({ Id: id, Name: id, Type: type, SeriesId: series, SeriesName: series });

describe('nextUpRow', () => {
  it('drops episodes already in Continue watching', () => {
    const row = nextUpRow([ep('a', 's1'), ep('b', 's2')], [ep('a', 's1')]);
    expect(row.map((e) => e.Id)).toEqual(['b']);
  });
  it('keeps one episode per series and only episodes', () => {
    const row = nextUpRow([ep('a', 's1'), ep('b', 's1'), ep('m', 'x', 'Movie'), ep('c', 's2')], []);
    expect(row.map((e) => e.Id)).toEqual(['a', 'c']);
  });
  it('limits the row', () => {
    const many = Array.from({ length: 20 }, (_, i) => ep(`e${i}`, `s${i}`));
    expect(nextUpRow(many, [], 5)).toHaveLength(5);
  });
});

describe('nextUp request', () => {
  it('asks for resumable-excluded, no rewatching, for this user', async () => {
    let url = '';
    (globalThis as any).fetch = jest.fn(async (u: string) => { url = u; return { ok: true, status: 200, text: async () => JSON.stringify({ Items: [] }) }; });
    await new JellyfinClient({ baseUrl: 'http://jf', token: 't', userId: 'u1', userName: 'n', deviceId: 'd' }).nextUp(10);
    expect(url).toContain('/Shows/NextUp?UserId=u1&Limit=10');
    expect(url).toContain('EnableResumable=false');
    expect(url).toContain('EnableRewatching=false');
  });
});
