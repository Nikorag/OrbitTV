import { exactByName, findEpisode, findLibraryItem, findRecording, MIN_ELAPSED_MS, worthOffering } from '../fromStart';
import { parseXmltv, parseEpisodeNum, EpgProgramme } from '../xmltv';
import type { JfItem } from '../jellyfin';
import type { LiveChannel } from '../m3u';

const ep = (id: string, name: string, s: number, n: number): JfItem => ({ Id: id, Name: name, Type: 'Episode', ParentIndexNumber: s, IndexNumber: n });
const prog = (o: Partial<EpgProgramme> = {}): EpgProgramme => ({ start: 0, stop: 30 * 60_000, title: 'Friends', ...o });

describe('episode numbers', () => {
  it('reads xmltv_ns (zero based) and onscreen forms', () => {
    expect(parseEpisodeNum('xmltv_ns', '3.14.0/1')).toEqual({ season: 4, episode: 15 });
    expect(parseEpisodeNum('xmltv_ns', '3.14.')).toEqual({ season: 4, episode: 15 });
    expect(parseEpisodeNum('onscreen', 'S04E15')).toEqual({ season: 4, episode: 15 });
    expect(parseEpisodeNum('onscreen', 'S4 E15')).toEqual({ season: 4, episode: 15 });
    expect(parseEpisodeNum('dd_progid', 'EP000123.0007')).toEqual({});
    expect(parseEpisodeNum('xmltv_ns', '..')).toEqual({ season: undefined, episode: undefined });
  });
  it('parses sub-title and episode-num from a guide', async () => {
    const now = Date.now();
    const f = (t: number) => new Date(t).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
    const xml = `<tv><channel id="c1"><display-name>Ch</display-name></channel>
      <programme start="${f(now - 600000)}" stop="${f(now + 600000)}" channel="c1"><title>Friends</title><sub-title>The One With the Embryos</sub-title><episode-num system="dd_progid">EP1.2</episode-num><episode-num system="xmltv_ns">3.14.0/1</episode-num></programme></tv>`;
    const r = await parseXmltv(xml, { from: now - 3600e3, until: now + 3600e3 });
    expect(r.byChannel.c1[0]).toMatchObject({ title: 'Friends', subTitle: 'The One With the Embryos', season: 4, episode: 15 });
  });
});

describe('matching', () => {
  const eps = [ep('a', 'The One With the Embryos', 4, 15), ep('b', 'The One With Ross\'s Wedding', 4, 23), ep('c', 'The One With the Embryos', 5, 1)];
  it('matches by season and episode', () => {
    expect(findEpisode(eps, prog({ season: 4, episode: 23 }))?.Id).toBe('b');
  });
  it('falls back to the episode title, but not when it is ambiguous', () => {
    expect(findEpisode(eps, prog({ subTitle: "The one with Ross's wedding" }))?.Id).toBe('b');
    expect(findEpisode(eps, prog({ subTitle: 'The One With the Embryos' }))).toBeUndefined();
  });
  it('never guesses without episode info', () => {
    expect(findEpisode(eps, prog())).toBeUndefined();
  });
  it('needs an exact, unique title for a series or film', () => {
    const items: JfItem[] = [{ Id: 's1', Name: 'Friends', Type: 'Series' }, { Id: 's2', Name: 'Friends from College', Type: 'Series' }, { Id: 'm1', Name: 'Friends with Benefits', Type: 'Movie' }];
    expect(exactByName(items, 'Series', 'Friends')?.Id).toBe('s1');
    expect(exactByName(items, 'Movie', 'Friends')).toBeUndefined();
    expect(exactByName([...items, { Id: 's3', Name: 'friends', Type: 'Series' }], 'Series', 'Friends')).toBeUndefined();
  });
  it('finds the library episode through Jellyfin', async () => {
    const jf: any = { search: async () => [{ Id: 's1', Name: 'Friends', Type: 'Series' }], episodes: async () => eps };
    expect((await findLibraryItem(jf, prog({ season: 4, episode: 15, title: 'Friends' })))?.Id).toBe('a');
    expect(await findLibraryItem(jf, prog({ title: 'Friends', season: 9, episode: 9, subTitle: 'x' }))).toBeNull();
  });
  it('returns null when Jellyfin fails', async () => {
    const jf: any = { search: async () => { throw new Error('down'); } };
    expect(await findLibraryItem(jf, prog({ title: 'Boom', season: 1, episode: 1 }))).toBeNull();
  });
});

describe('timing and recordings', () => {
  it('only offers once a couple of minutes in and not near the end', () => {
    const p = prog({ start: 0, stop: 60 * 60_000 });
    expect(worthOffering(p, MIN_ELAPSED_MS - 1)).toBe(false);
    expect(worthOffering(p, 10 * 60_000)).toBe(true);
    expect(worthOffering(p, 58 * 60_000)).toBe(false);
  });
  it('finds a recording of the same programme on the same channel', () => {
    const ch = { id: '1', name: 'Comedy HD', num: 1, url: 'u' } as unknown as LiveChannel;
    const start = Date.parse('2026-01-01T20:00:00Z');
    const recs: JfItem[] = [{ Id: 'r1', Name: 'Friends', Type: 'Recording', ChannelName: 'Comedy HD', StartDate: '2026-01-01T19:59:00Z' }, { Id: 'r2', Name: 'Friends', Type: 'Recording', ChannelName: 'Other', StartDate: '2026-01-01T20:00:00Z' }];
    expect(findRecording(recs, ch, prog({ start }))?.Id).toBe('r1');
    expect(findRecording(recs, ch, prog({ start: start + 3600_000 }))).toBeUndefined();
  });
});

describe('library lookups are remembered per server, and only when they succeed', () => {
  const eps = [ep('a', 'Pilot', 1, 1)];
  it('asks again after a failure instead of remembering "nothing"', async () => {
    let down = true;
    const jf: any = { search: jest.fn(async () => { if (down) throw new Error('down'); return [{ Id: 's1', Name: 'Lost', Type: 'Series' }]; }), episodes: async () => eps };
    const p = prog({ title: 'Lost', season: 1, episode: 1 });
    expect(await findLibraryItem(jf, p)).toBeNull();
    down = false;
    expect((await findLibraryItem(jf, p))?.Id).toBe('a');
    await findLibraryItem(jf, p);
    expect(jf.search).toHaveBeenCalledTimes(2); // the success is cached
  });
  it('never offers one server\'s item on another', async () => {
    const p = prog({ title: 'Heat' });
    const one: any = { search: async () => [{ Id: 'server-one-heat', Name: 'Heat', Type: 'Movie' }] };
    const two: any = { search: async () => [] };
    expect((await findLibraryItem(one, p))?.Id).toBe('server-one-heat');
    expect(await findLibraryItem(two, p)).toBeNull();
  });
});
