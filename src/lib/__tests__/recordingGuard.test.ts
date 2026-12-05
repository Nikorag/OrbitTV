import { activeRecordings, checkRecordingGuard, guardCheck, streamLimit } from '../recordingGuard';
import type { JfTimer } from '../jellyfin';
import type { LiveChannel } from '../m3u';

const ch = (name: string) => ({ id: name, name, num: 1, url: 'u' } as unknown as LiveChannel);
const timer = (name: string, channel: string, status = 'InProgress'): JfTimer => ({ Id: name, Name: name, ChannelName: channel, StartDate: '2026-01-01T20:00:00Z', EndDate: '2026-01-01T21:00:00Z', Status: status });

describe('streamLimit', () => {
  it('maps the setting to a limit', () => {
    expect(streamLimit('Off', 4)).toBe(0);
    expect(streamLimit('3', 1)).toBe(3);
    expect(streamLimit('Auto', 2)).toBe(2);
    expect(streamLimit('Auto', 0)).toBe(1); // Jellyfin could not say
  });
});

describe('guardCheck', () => {
  it('only counts recordings in progress', () => {
    expect(activeRecordings([timer('A', 'BBC One'), timer('B', 'ITV', 'New'), timer('C', 'ITV', 'Cancelled')])).toHaveLength(1);
  });
  it('allows anything when nothing is recording', () => {
    expect(guardCheck([timer('A', 'BBC One', 'New')], ch('ITV'), 1)).toEqual({ block: false });
  });
  it('blocks a different channel once every stream is recording', () => {
    const r = guardCheck([timer('A', 'BBC One')], ch('ITV'), 1);
    expect(r).toMatchObject({ block: true, limit: 1 });
  });
  it('lets you watch the channel that is being recorded (shared stream), ignoring HD suffixes', () => {
    expect(guardCheck([timer('A', 'BBC One HD')], ch('BBC One'), 1)).toEqual({ block: false });
  });
  it('allows a spare stream', () => {
    expect(guardCheck([timer('A', 'BBC One')], ch('ITV'), 2)).toEqual({ block: false });
    expect(guardCheck([timer('A', 'BBC One'), timer('B', 'ITV')], ch('Channel 4'), 2)).toMatchObject({ block: true });
  });
  it('is off when the limit is 0', () => {
    expect(guardCheck([timer('A', 'BBC One')], ch('ITV'), 0)).toEqual({ block: false });
  });
});

describe('checkRecordingGuard', () => {
  const jf = (timers: JfTimer[], tuners = 0, fail = false) => ({
    timers: async () => { if (fail) throw new Error('down'); return timers; },
    tunerCount: jest.fn(async () => tuners),
  }) as any;

  it('skips the server entirely when off', async () => {
    const c = jf([timer('A', 'BBC One')]);
    expect(await checkRecordingGuard(c, 'Off', ch('ITV'))).toEqual({ block: false });
  });
  it('uses the tuner count for Auto', async () => {
    expect(await checkRecordingGuard(jf([timer('A', 'BBC One')], 2), 'Auto', ch('ITV'))).toEqual({ block: false });
    expect(await checkRecordingGuard(jf([timer('A', 'BBC One')], 0), 'Auto', ch('ITV'))).toMatchObject({ block: true });
  });
  it('fails open when Jellyfin is unreachable', async () => {
    expect(await checkRecordingGuard(jf([], 0, true), 'Auto', ch('ITV'))).toEqual({ block: false });
  });
});

describe('guard regressions', () => {
  it('counts channels, not programmes: two recordings on one channel use one stream', () => {
    const both = [timer('A', 'BBC One'), timer('B', 'BBC One')];
    expect(guardCheck(both, ch('ITV'), 2)).toEqual({ block: false });
    expect(guardCheck(both, ch('ITV'), 1)).toMatchObject({ block: true });
    expect(guardCheck([timer('A', 'BBC One'), timer('B', 'Dave')], ch('ITV'), 2)).toMatchObject({ block: true });
  });
  it('does not confuse a +1 channel with its parent', () => {
    expect(guardCheck([timer('A', 'ITV +1')], ch('ITV1'), 1)).toMatchObject({ block: true });
    expect(guardCheck([timer('A', 'ITV +1')], ch('ITV+1'), 1)).toEqual({ block: false });
  });
  it('lets the channel change go ahead when the server has not answered in time', async () => {
    jest.useFakeTimers();
    try {
      const slow: any = { timers: () => new Promise(() => {}), tunerCount: async () => 1 };
      const r = checkRecordingGuard(slow, 'Auto', ch('ITV'), 2000);
      await jest.advanceTimersByTimeAsync(2001);
      await expect(r).resolves.toEqual({ block: false });
    } finally {
      jest.useRealTimers();
    }
  });
});
