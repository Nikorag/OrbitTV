import { describePlayback, discovery, haConfig, IDLE, parseCommand, stateMessage, topics } from '../homeAssistant';

const settings = { mqttEnabled: 'On', mqttHost: ' 192.168.1.10 ', mqttPort: '1883', mqttUser: 'u', mqttPass: 'p', mqttName: '' };

describe('haConfig', () => {
  it('is off until it is switched on and has a broker address', () => {
    expect(haConfig({ ...settings, mqttEnabled: 'Off' })).toBeNull();
    expect(haConfig({ ...settings, mqttHost: '  ' })).toBeNull();
  });
  it('trims, defaults the name, and falls back to 1883 for a bad port', () => {
    expect(haConfig(settings)).toMatchObject({ host: '192.168.1.10', port: 1883, name: 'Orbit', user: 'u', pass: 'p' });
    expect(haConfig({ ...settings, mqttPort: 'abc' })?.port).toBe(1883);
    expect(haConfig({ ...settings, mqttPort: '99999' })?.port).toBe(1883);
    expect(haConfig({ ...settings, mqttPort: '1884' })?.port).toBe(1884);
  });
});

describe('topics', () => {
  it('is per TV and safe in a topic', () => {
    const t = topics('orbit-9f2c');
    expect(t.base).toBe('orbit/9f2c');
    expect(t.command).toBe('orbit/9f2c/command');
    expect(topics('weird id/#+').node).toBe('weird_id___');
  });
});

describe('discovery', () => {
  const msgs = discovery('orbit-9f2c', 'Living room', '1.4.0');
  const by = (suffix: string) => JSON.parse(msgs.find((m) => m.topic.endsWith(suffix))!.payload);

  it('describes one device: two sensors and three buttons, on the discovery prefix', () => {
    expect(msgs.map((m) => m.topic)).toEqual([
      'homeassistant/sensor/orbit-9f2c_state/config',
      'homeassistant/sensor/orbit-9f2c_title/config',
      'homeassistant/button/orbit-9f2c_play/config',
      'homeassistant/button/orbit-9f2c_pause/config',
      'homeassistant/button/orbit-9f2c_stop/config',
    ]);
    for (const m of msgs) {
      const p = JSON.parse(m.payload);
      expect(p.device).toEqual({ identifiers: ['orbit_orbit-9f2c'], name: 'Living room', manufacturer: 'Orbit', model: 'Orbit TV', sw_version: '1.4.0' });
      expect(p.availability_topic).toBe('orbit/9f2c/status');
      expect(p.unique_id).toMatch(/^orbit-9f2c_/);
    }
  });

  it('points the sensors at the state topic and the buttons at the command topic with their own payload', () => {
    expect(by('_state/config').state_topic).toBe('orbit/9f2c/state');
    expect(by('_state/config').options).toEqual(['idle', 'playing', 'paused', 'buffering']);
    expect(by('_title/config').json_attributes_topic).toBe('orbit/9f2c/state');
    expect(by('_pause/config')).toMatchObject({ command_topic: 'orbit/9f2c/command', payload_press: 'pause', name: 'Pause' });
  });

  it('honours a different discovery prefix', () => {
    expect(discovery('orbit-1', 'x', '1', 'ha')[0].topic.startsWith('ha/sensor/')).toBe(true);
  });
});

describe('parseCommand', () => {
  it('accepts the three commands on this TV’s topic only', () => {
    expect(parseCommand('orbit/9f2c/command', 'play', 'orbit-9f2c')).toBe('play');
    expect(parseCommand('orbit/9f2c/command', ' STOP \n', 'orbit-9f2c')).toBe('stop');
    expect(parseCommand('orbit/9f2c/command', 'reboot', 'orbit-9f2c')).toBeNull();
    expect(parseCommand('orbit/other/command', 'play', 'orbit-9f2c')).toBeNull();
    expect(parseCommand('orbit/9f2c/state', 'play', 'orbit-9f2c')).toBeNull();
  });
});

describe('describePlayback', () => {
  const now = 1_000_000;
  const channel = { num: 5, name: 'BBC One' };
  const programmes = [{ title: 'News', start: now - 10, stop: now + 10 }, { title: 'Later', start: now + 10, stop: now + 20 }];

  it('is idle with nothing tuned or loaded', () => {
    expect(describePlayback({ now, live: null, video: null })).toEqual(IDLE);
    expect(describePlayback({ now, live: { channel, programmes, tuned: false, status: 'idle' }, video: null })).toEqual(IDLE);
  });

  it('names the programme on now for a channel, and follows the stream status', () => {
    const live = (status: 'idle' | 'loading' | 'ready' | 'error') => describePlayback({ now, live: { channel, programmes, tuned: true, status }, video: null });
    expect(live('ready')).toEqual({ state: 'playing', kind: 'live', title: 'News', subtitle: 'BBC One', channel: '5 BBC One', duration: 0 });
    expect(live('loading').state).toBe('buffering');
    expect(live('error').state).toBe('idle');
  });

  it('falls back to the channel name without guide data', () => {
    expect(describePlayback({ now, live: { channel, programmes: [], tuned: true, status: 'ready' }, video: null })).toMatchObject({ title: 'BBC One', subtitle: '' });
  });

  it('describes a library video, paused or playing, with the episode under the series', () => {
    const item = { Name: 'Pilot', SeriesName: 'Show', RunTimeTicks: 36_000_000_000 };
    expect(describePlayback({ now, live: null, video: { item, wantsPlay: true, loaded: true } })).toEqual({ state: 'playing', kind: 'video', title: 'Show', subtitle: 'Pilot', channel: '', duration: 3600 });
    expect(describePlayback({ now, live: null, video: { item: { Name: 'Film' }, wantsPlay: false, loaded: true } })).toMatchObject({ state: 'paused', title: 'Film', subtitle: '', duration: 0 });
  });

  it('a video on screen or parked wins over a channel left in the preview, but not once it is gone', () => {
    const live = { channel, programmes, tuned: true, status: 'ready' as const };
    expect(describePlayback({ now, live, video: { item: { Name: 'Film' }, wantsPlay: true, loaded: true } }).kind).toBe('video');
    expect(describePlayback({ now, live, video: { item: { Name: 'Film' }, wantsPlay: false, loaded: false } }).kind).toBe('live');
  });

  it('serialises for the state topic', () => {
    expect(JSON.parse(stateMessage(IDLE))).toEqual(IDLE);
  });
});
