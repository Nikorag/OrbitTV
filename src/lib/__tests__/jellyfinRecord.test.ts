import { JellyfinClient } from '../jellyfin';

const session = { baseUrl: 'http://jf.local:8096', token: 't', userId: 'u', userName: 'n', deviceId: 'd' };

function mockFetch() {
  const calls: { url: string; method: string }[] = [];
  (globalThis as any).fetch = jest.fn(async (url: string, init?: { method?: string }) => {
    calls.push({ url, method: init?.method ?? 'GET' });
    const body = url.includes('/Defaults') ? JSON.stringify({ RecordAnyChannel: false }) : '';
    return { ok: true, status: 200, text: async () => body };
  });
  return calls;
}

describe('recording requests', () => {
  it('records a series using the Timers/Defaults template, then POSTs a series timer', async () => {
    const calls = mockFetch();
    await new JellyfinClient(session).recordSeries('prog1');
    expect(calls[0]).toEqual({ url: 'http://jf.local:8096/LiveTv/Timers/Defaults?programId=prog1', method: 'GET' });
    expect(calls[1]).toEqual({ url: 'http://jf.local:8096/LiveTv/SeriesTimers', method: 'POST' });
    expect(calls.some((c) => c.url.includes('/SeriesTimers/Defaults'))).toBe(false); // 404s on a real server
  });

  it('records a single programme with a timer', async () => {
    const calls = mockFetch();
    await new JellyfinClient(session).recordProgram('prog1');
    expect(calls[0].url).toBe('http://jf.local:8096/LiveTv/Timers/Defaults?programId=prog1');
    expect(calls[1]).toEqual({ url: 'http://jf.local:8096/LiveTv/Timers', method: 'POST' });
  });

  it('deletes a recording', async () => {
    const calls = mockFetch();
    await new JellyfinClient(session).deleteRecording('rec1');
    expect(calls[0]).toEqual({ url: 'http://jf.local:8096/LiveTv/Recordings/rec1', method: 'DELETE' });
  });
});
