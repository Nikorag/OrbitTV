import { conflictLimit, conflictShort, conflictText, findConflicts } from '../recordingConflicts';
import type { JfTimer } from '../jellyfin';

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 0, 1, h, m)).toISOString();
const t = (id: string, ch: string, s: [number, number?], e: [number, number?], o: Partial<JfTimer> = {}): JfTimer => ({ Id: id, Name: id, ChannelName: ch, StartDate: at(...s), EndDate: at(...e), Status: 'New', ...o });

describe('findConflicts', () => {
  it('flags two overlapping recordings on different channels with one stream', () => {
    const c = findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20, 30], [21, 30])], 1);
    expect([...c.keys()].sort()).toEqual(['A', 'B']);
    expect(c.get('A')!.clashesWith.map((x) => x.Id)).toEqual(['B']);
  });
  it('is fine with two streams', () => {
    expect(findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20, 30], [21, 30])], 2).size).toBe(0);
  });
  it('lets same-channel recordings share a stream', () => {
    expect(findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'BBC One', [20, 30], [21, 30])], 1).size).toBe(0);
  });
  it('does not flag back-to-back recordings, but does once padding makes them overlap', () => {
    expect(findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [21], [22])], 1).size).toBe(0);
    const padded = findConflicts([t('A', 'BBC One', [20], [21], { PostPaddingSeconds: 300 }), t('B', 'ITV', [21], [22], { PrePaddingSeconds: 300 })], 1);
    expect(padded.size).toBe(2);
  });
  it('only flags what is over the limit at some moment (three timers, two streams)', () => {
    const c = findConflicts([t('A', 'BBC One', [20], [22]), t('B', 'ITV', [20], [22]), t('C', 'Dave', [21], [22])], 2);
    expect(c.size).toBe(3); // at 21:00 three channels are recording
    const d = findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20], [21]), t('C', 'Dave', [21], [22])], 2);
    expect(d.size).toBe(0);
  });
  it('ignores cancelled, completed and failed timers', () => {
    expect(findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20], [21], { Status: 'Cancelled' }), t('C', 'Dave', [20], [21], { Status: 'Completed' })], 1).size).toBe(0);
  });
  it('trusts Jellyfin when it says a timer will not record', () => {
    const c = findConflicts([t('A', 'BBC One', [20], [21], { Status: 'ConflictedNotOk' })], 4);
    expect(c.get('A')).toEqual({ clashesWith: [], serverSaysNo: true });
    expect(findConflicts([t('A', 'BBC One', [20], [21], { Status: 'ConflictedOk' })], 4).size).toBe(0);
  });
  it('does nothing when the limit is unknown (0)', () => {
    expect(findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20], [21])], 0).size).toBe(0);
  });
});

describe('text and limit', () => {
  it('describes the clash', () => {
    const c = findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20, 30], [21, 30])], 1).get('A')!;
    const s = conflictText(c, 1, (ms) => new Date(ms).toISOString().slice(11, 16));
    expect(s).toContain('Overlaps B on ITV (20:30-21:30)');
    expect(s).toContain('Only 1 stream can record at once');
  });
  it('has a short form for list rows', () => {
    const c = findConflicts([t('A', 'BBC One', [20], [21]), t('B', 'ITV', [20, 30], [21, 30])], 1).get('A')!;
    expect(conflictShort(c)).toBe('Clashes with B (ITV)');
    expect(conflictShort({ clashesWith: [], serverSaysNo: true })).toContain('Jellyfin reports');
  });
  it('uses the tuner count even when the guard is off', async () => {
    const jf: any = { tunerCount: async () => 3 };
    expect(await conflictLimit(jf, 'Off')).toBe(3);
    expect(await conflictLimit(jf, '2')).toBe(2);
    expect(await conflictLimit({ tunerCount: async () => 0 } as any, 'Auto')).toBe(1);
  });
});
