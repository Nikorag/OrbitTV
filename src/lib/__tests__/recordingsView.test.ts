import { dayLabel, lengthLabel } from '../recordingsView';

const now = new Date(2026, 11, 2, 15, 0); // 2 Dec 2026, 15:00 local

describe('dayLabel', () => {
  it('names today and tomorrow', () => {
    expect(dayLabel(new Date(2026, 11, 2, 20, 0).toISOString(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 3, 9, 0).toISOString(), now)).toBe('Tomorrow');
  });
  it('falls back to a dated label further out', () => {
    const label = dayLabel(new Date(2026, 11, 9, 9, 0).toISOString(), now);
    expect(label).not.toBe('Today');
    expect(label).not.toBe('Tomorrow');
    expect(label).toMatch(/9/);
  });
  it('treats just after midnight as the next day', () => {
    expect(dayLabel(new Date(2026, 11, 3, 0, 5).toISOString(), now)).toBe('Tomorrow');
  });
});

describe('lengthLabel', () => {
  const t = (h: number, m: number) => new Date(2026, 11, 2, h, m).toISOString();
  it('formats hours and minutes', () => {
    expect(lengthLabel(t(20, 0), t(21, 30))).toBe('1h 30m');
    expect(lengthLabel(t(20, 0), t(21, 0))).toBe('1h');
    expect(lengthLabel(t(20, 0), t(20, 25))).toBe('25m');
  });
  it('is empty without usable times', () => {
    expect(lengthLabel(undefined, t(21, 0))).toBe('');
    expect(lengthLabel(t(21, 0), t(20, 0))).toBe('');
  });
});

describe('groupRecordings', () => {
  const { groupRecordings } = require('../recordingsView');
  it('groups episodes by show and keeps each film on its own, sorted by title', () => {
    const items = [
      { Id: '1', Name: 'Taskmaster', SeriesName: 'Taskmaster', IsSeries: true },
      { Id: '2', Name: 'Taskmaster', SeriesName: 'Taskmaster', IsSeries: true },
      { Id: '3', Name: 'Heat', IsMovie: true },
    ];
    const groups = groupRecordings(items, []);
    expect(groups.map((g: { title: string }) => g.title)).toEqual(['Heat', 'Taskmaster']);
    expect(groups[1].items).toHaveLength(2);
    expect(groups[1].series).toBe(true);
    expect(groups[0].series).toBe(false);
  });
});
