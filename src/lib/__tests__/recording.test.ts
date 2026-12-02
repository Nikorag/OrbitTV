import { recordingState } from '../recording';
import type { JfTimer } from '../jellyfin';
import type { LiveChannel } from '../m3u';

const ch: LiveChannel = { id: 'x', name: 'BBC ONE HD', num: 101, group: 'g', url: 'u' };
const at = (h: number) => Date.UTC(2026, 10, 30, h);
const prog = { start: at(20), stop: at(21), title: 'Eastenders' };
const timer = (over: Partial<JfTimer>): JfTimer => ({
  Id: 't', Name: 'EastEnders', ChannelName: 'BBC One', StartDate: new Date(at(20)).toISOString(), EndDate: new Date(at(21)).toISOString(), ...over,
} as JfTimer);

describe('recordingState', () => {
  it('is 0 with no timers', () => expect(recordingState([], ch, prog)).toBe(0));
  it('is 1 for a single scheduled recording, matching on name ignoring HD/case/punctuation', () => {
    expect(recordingState([timer({})], ch, prog)).toBe(1);
  });
  it('is 2 when the timer belongs to a series', () => {
    expect(recordingState([timer({ SeriesTimerId: 's1' })], ch, prog)).toBe(2);
  });
  it('ignores other channels, other titles and non-overlapping times', () => {
    expect(recordingState([timer({ ChannelName: 'ITV' })], ch, prog)).toBe(0);
    expect(recordingState([timer({ Name: 'Something else' })], ch, prog)).toBe(0);
    expect(recordingState([timer({ StartDate: new Date(at(22)).toISOString(), EndDate: new Date(at(23)).toISOString() })], ch, prog)).toBe(0);
  });
  it('prefers the series answer when both exist', () => {
    expect(recordingState([timer({}), timer({ SeriesTimerId: 's1' })], ch, prog)).toBe(2);
  });
});
