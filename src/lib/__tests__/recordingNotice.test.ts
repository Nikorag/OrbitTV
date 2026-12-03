import { noticeLines, upcomingThreat } from '../recordingNotice';
import type { JfTimer } from '../jellyfin';
import type { LiveChannel } from '../m3u';

const ch = (name: string) => ({ id: name, name, num: 1, url: 'u' } as unknown as LiveChannel);
const NOW = Date.parse('2026-01-01T19:58:00Z');
const t = (id: string, channel: string, start: string, status = 'New', pre = 0): JfTimer => ({ Id: id, Name: id, ChannelName: channel, StartDate: start, EndDate: '2026-01-01T21:00:00Z', Status: status, PrePaddingSeconds: pre });
const none = new Set<string>();
const LEAD = 120000;

describe('upcomingThreat', () => {
  it('warns when a recording on another channel is about to start and uses the only stream', () => {
    expect(upcomingThreat([t('A', 'Dave', '2026-01-01T20:00:00Z')], ch('BBC One'), 1, NOW, LEAD, none)?.Id).toBe('A');
  });
  it('waits until inside the lead time, counting padding', () => {
    const timer = t('A', 'Dave', '2026-01-01T20:05:00Z');
    expect(upcomingThreat([timer], ch('BBC One'), 1, NOW, LEAD, none)).toBeNull();
    expect(upcomingThreat([{ ...timer, PrePaddingSeconds: 300 }], ch('BBC One'), 1, NOW, LEAD, none)).not.toBeNull();
  });
  it('is quiet when watching the channel being recorded (HD suffix ignored)', () => {
    expect(upcomingThreat([t('A', 'BBC One HD', '2026-01-01T20:00:00Z')], ch('BBC One'), 1, NOW, LEAD, none)).toBeNull();
  });
  it('is quiet when there is a spare stream', () => {
    expect(upcomingThreat([t('A', 'Dave', '2026-01-01T20:00:00Z')], ch('BBC One'), 2, NOW, LEAD, none)).toBeNull();
  });
  it('counts recordings already running', () => {
    const timers = [t('Run', 'ITV', '2026-01-01T19:00:00Z', 'InProgress'), t('A', 'Dave', '2026-01-01T20:00:00Z')];
    expect(upcomingThreat(timers, ch('BBC One'), 2, NOW, LEAD, none)?.Id).toBe('A'); // ITV + Dave + what we watch = 3
    expect(upcomingThreat(timers, ch('BBC One'), 3, NOW, LEAD, none)).toBeNull();
    expect(upcomingThreat([timers[0]], ch('BBC One'), 1, NOW, LEAD, none)?.Id).toBe('Run'); // already started
  });
  it('is off when the guard is off, and ignores dismissed, cancelled and finished timers', () => {
    const a = t('A', 'Dave', '2026-01-01T20:00:00Z');
    expect(upcomingThreat([a], ch('BBC One'), 0, NOW, LEAD, none)).toBeNull();
    expect(upcomingThreat([a], ch('BBC One'), 1, NOW, LEAD, new Set(['A']))).toBeNull();
    expect(upcomingThreat([{ ...a, Status: 'Cancelled' }], ch('BBC One'), 1, NOW, LEAD, none)).toBeNull();
  });
  it('two recordings on one channel share a stream', () => {
    const timers = [t('A', 'Dave', '2026-01-01T20:00:00Z'), t('B', 'Dave', '2026-01-01T19:30:00Z', 'InProgress')];
    expect(upcomingThreat(timers, ch('BBC One'), 2, NOW, LEAD, none)).toBeNull();
  });
});

describe('noticeLines', () => {
  it('says when it starts, or that it already has', () => {
    expect(noticeLines(t('Taskmaster', 'Dave', '2026-01-01T20:00:00Z'), ch('BBC One'), NOW)[0]).toBe('Taskmaster starts recording on Dave in 2 minutes.');
    expect(noticeLines(t('Taskmaster', 'Dave', '2026-01-01T19:00:00Z', 'InProgress'), ch('BBC One'), NOW)[0]).toBe('Taskmaster is recording on Dave.');
  });
});
