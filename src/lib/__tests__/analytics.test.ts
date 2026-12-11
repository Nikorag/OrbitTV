const fetchMock = jest.fn(() => Promise.resolve({ ok: true }));

function load(id: string, secret: string) {
  jest.resetModules();
  jest.doMock('../analyticsConfig', () => ({ GA_MEASUREMENT_ID: id, GA_API_SECRET: secret }));
  return require('../analytics') as typeof import('../analytics');
}

beforeEach(() => { fetchMock.mockClear(); (globalThis as any).fetch = fetchMock; });

describe('trackEvent', () => {
  it('sends nothing while no measurement id is configured', async () => {
    await load('', '').trackEvent('app_open', true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('sends nothing when the user has turned it off', async () => {
    await load('G-TEST', 'secret').trackEvent('app_open', false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('posts an anonymous app_open when configured and enabled', async () => {
    await load('G-TEST', 'secret').trackEvent('app_open', true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toContain('measurement_id=G-TEST');
    const body = JSON.parse(init.body);
    expect(body.events[0].name).toBe('app_open');
    expect(body.client_id).toMatch(/^orbit-/);
    expect(Object.keys(body.events[0].params).sort()).toEqual(['app_version', 'engagement_time_msec', 'platform']);
  });
  it('swallows network errors', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    await expect(load('G-TEST', 'secret').trackEvent('app_open', true)).resolves.toBeUndefined();
  });
});
