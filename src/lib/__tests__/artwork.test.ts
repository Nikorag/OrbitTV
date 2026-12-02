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
