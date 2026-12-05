jest.mock('../../state/AppState', () => ({ useApp: () => ({ settings: {} }) }));
import { pickLive } from '../picks';
import type { LiveChannel } from '../m3u';
import type { EpgProgramme } from '../xmltv';

const MIN = 60000;
const NOW = Date.UTC(2026, 10, 30, 14, 0); // 14:00 UTC; tests run in whatever TZ, so don't depend on the hour for news/kids
const chan = (id: string, name: string, num: number, group = 'Entertainment'): LiveChannel => ({ id, name, num, group, url: id });
const prog = (title: string, startMin: number, endMin: number, extra: Partial<EpgProgramme> = {}): EpgProgramme => ({
  title, start: NOW + startMin * MIN, stop: NOW + endMin * MIN, ...extra,
});

function run(entries: [LiveChannel, EpgProgramme[]][], extra: Partial<Parameters<typeof pickLive>[0]> = {}) {
  const map = new Map(entries.map(([c, p]) => [c.id, p]));
  return pickLive({ channels: entries.map(([c]) => c), programmesFor: (c) => map.get(c.id) ?? [], favourites: [], now: NOW, ...extra });
}

describe('pickLive', () => {
  const a = chan('a', 'Alpha', 1), b = chan('b', 'Beta', 2), c = chan('c', 'Gamma', 3);

  it('only considers programmes airing now and skips placeholders', () => {
    const picks = run([
      [a, [prog('Later', 30, 60)]],
      [b, [prog('No Data', -10, 30)]],
      [c, [prog('Now Showing', -10, 40)]],
    ]);
    expect(picks.map((p) => p.p.title)).toEqual(['Now Showing']);
  });

  it('ranks favourite channels first', () => {
    const picks = run([[a, [prog('One', -10, 40)]], [b, [prog('Two', -10, 40)]]], { favourites: ['b'] });
    expect(picks[0].c.id).toBe('b');
  });

  it('prefers shows that have just started over ones about to end', () => {
    const picks = run([[a, [prog('Ending', -50, 4)]], [b, [prog('Starting', -3, 57)]]]);
    expect(picks.map((p) => p.p.title)).toEqual(['Starting', 'Ending']);
  });

  it('lifts long programmes and ones with a description', () => {
    const picks = run([
      [a, [prog('Short', -20, 20)]],
      [b, [prog('Film', -20, 110, { desc: 'A film.' })]],
    ]);
    expect(picks[0].p.title).toBe('Film');
  });

  it('collapses repeats of the same title and respects the limit', () => {
    const picks = run([[a, [prog('Friends', -10, 40)]], [b, [prog('FRIENDS!', -10, 40)]], [c, [prog('Other', -10, 40)]]], { limit: 5 });
    expect(picks).toHaveLength(2);
    const many = run(Array.from({ length: 10 }, (_, i) => [chan(`n${i}`, `N${i}`, i), [prog(`Show ${i}`, -10, 40)]] as [LiveChannel, EpgProgramme[]]), { limit: 4 });
    expect(many).toHaveLength(4);
  });

  it('breaks ties by channel number', () => {
    const picks = run([[c, [prog('C', -10, 40)]], [a, [prog('A', -10, 40)]], [b, [prog('B', -10, 40)]]]);
    expect(picks.map((p) => p.c.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('titles in other scripts', () => {
  it('keeps different non-Latin titles as separate picks', () => {
    const picks = run([
      [chan('r', 'Россия 1', 1), [prog('Вести', -5, 40)]],
      [chan('j', 'NHK', 2), [prog('ニュース', -5, 40)]],
      [chan('a', 'Al Jazeera', 3), [prog('الأخبار', -5, 40)]],
      [chan('r2', 'Россия 24', 4), [prog('Вести', -5, 40)]], // the same title still collapses to one
    ]);
    expect(picks.map((p) => p.p.title).sort()).toEqual(['Вести', 'ニュース', 'الأخبار'].sort());
  });
  it('still shows programmes whose title has no letters or digits', () => {
    const picks = run([[chan('x', 'X', 1), [prog('!!!', -5, 40)]], [chan('y', 'Y', 2), [prog('???', -5, 40)]]]);
    expect(picks).toHaveLength(2);
  });
});
