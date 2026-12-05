import { addApp, defaultApps, InstalledApp, NO_CHOICE, removeApp, visibleApps } from '../apps';

const app = (id: string, label: string): InstalledApp => ({ id, label });
const INSTALLED = [
  app('com.android.settings', 'Settings'),
  app('com.netflix.ninja', 'Netflix'),
  app('com.plexapp.android', 'Plex'),
  app('some.iplayer.build', 'BBC iPlayer'),
  app('com.example.game', 'Some Game'),
];

describe('defaultApps', () => {
  it('finds the known services that are installed, in carousel order', () => {
    expect(defaultApps(INSTALLED).map((a) => a.label)).toEqual(['BBC iPlayer', 'Netflix', 'Plex']);
  });
  it('matches by package name even when the label differs', () => {
    expect(defaultApps([app('com.disney.disneyplus', 'Disney Plus!')]).map((a) => a.id)).toEqual(['com.disney.disneyplus']);
  });
  it('matches ITVX, Channel 4/5, NOW and Jellyfin by label', () => {
    const labels = ['ITVX', 'Channel 4', 'My5', 'NOW', 'Jellyfin', 'Amazon Prime Video', 'Disney+'];
    const got = defaultApps(labels.map((l, i) => app(`x.${i}`, l))).map((a) => a.label);
    expect(got).toEqual(['Disney+', 'Amazon Prime Video', 'ITVX', 'Channel 4', 'My5', 'NOW', 'Jellyfin']);
  });
  it('does not pick up look-alikes', () => {
    expect(defaultApps([app('a.b', 'Netflix Games'), app('c.d', 'NOW Settings'), app('e.f', 'Plex Dash')])).toEqual([]);
  });
  it('prefers a TV build over a phone build of the same service', () => {
    const got = defaultApps([app('com.netflix.mediaclient', 'Netflix'), app('com.netflix.ninja', 'Netflix')]);
    expect(got.map((a) => a.id)).toEqual(['com.netflix.ninja']);
  });
});

describe('visibleApps', () => {
  it('shows the defaults with nothing chosen', () => {
    expect(visibleApps(INSTALLED, NO_CHOICE).map((a) => a.label)).toEqual(['BBC iPlayer', 'Netflix', 'Plex']);
  });
  it('adds apps picked from All Apps after the defaults', () => {
    const c = addApp(NO_CHOICE, 'com.example.game');
    expect(visibleApps(INSTALLED, c).map((a) => a.label)).toEqual(['BBC iPlayer', 'Netflix', 'Plex', 'Some Game']);
  });
  it('removing a default hides it, and it stays hidden', () => {
    const c = removeApp(NO_CHOICE, 'com.netflix.ninja');
    expect(visibleApps(INSTALLED, c).map((a) => a.label)).toEqual(['BBC iPlayer', 'Plex']);
    expect(visibleApps(INSTALLED, addApp(c, 'com.netflix.ninja')).map((a) => a.label)).toContain('Netflix');
  });
  it('removing an added app takes it off again', () => {
    const c = removeApp(addApp(NO_CHOICE, 'com.example.game'), 'com.example.game');
    expect(visibleApps(INSTALLED, c).map((a) => a.id)).not.toContain('com.example.game');
  });
  it('ignores chosen apps that have been uninstalled', () => {
    expect(visibleApps(INSTALLED, addApp(NO_CHOICE, 'gone.app')).map((a) => a.id)).not.toContain('gone.app');
  });
});
