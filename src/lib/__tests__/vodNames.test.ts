import { cleanTitle, idFrom, isJunkCategory, isJunkTitle, titleKey, yearFrom } from '../vodNames';

describe('isJunkTitle', () => {
  it.each([
    '###### 24/7 MOVIES ######', '##### MOVIES FHD ######', '===== NEW =====', '----------', '*** UK ***', '', '   ', '24/7 Friends', 'Seinfeld 24/7',
  ])('drops %p', (n) => expect(isJunkTitle(n)).toBe(true));
  it.each(['Heat', 'Heat (1995)', '24', '2012', 'Se7en', 'Spider-Man: No Way Home', 'Mission: Impossible - Fallout', '1917', 'Blade Runner 2049', 'UK: Heat', 'Tron: Legacy 24 Hours'])('keeps %p', (n) => expect(isJunkTitle(n)).toBe(false));
  it('treats a divider category the same way', () => {
    expect(isJunkCategory('##### MOVIES HD #####')).toBe(true);
    expect(isJunkCategory('Action')).toBe(false);
  });
});

describe('cleanTitle', () => {
  it.each([
    ['Heat (1995)', 'Heat', 1995], ['UK: Heat (1995) [4K]', 'Heat', 1995], ['|UK| Heat', 'Heat', undefined], ['[EN] Heat - 1995', 'Heat', 1995],
    ['Dune 2021', 'Dune', 2021], ['1917', '1917', undefined], ['2012 (2009)', '2012', 2009], ['Alien [HD]', 'Alien', undefined], ['EN - Heat (HEVC)', 'Heat', undefined],
  ])('%p', (raw, title, year) => expect(cleanTitle(raw)).toEqual({ title, year }));
});

describe('ids and years', () => {
  it('reads years from the fields providers use', () => {
    expect(yearFrom('', '2011-09-19')).toBe(2011);
    expect(yearFrom(undefined, 'n/a')).toBeUndefined();
    expect(yearFrom(1999)).toBe(1999);
  });
  it('treats blank and zero ids as none', () => {
    expect([idFrom(''), idFrom(0), idFrom('0'), idFrom(null), idFrom(603), idFrom(' tt0133093 ')]).toEqual([undefined, undefined, undefined, undefined, '603', 'tt0133093']);
  });
  it('compares titles loosely', () => expect(titleKey('The Lord of the Rings: Part 1')).toBe(titleKey('Lord Of The Rings - Part 1')));
});
