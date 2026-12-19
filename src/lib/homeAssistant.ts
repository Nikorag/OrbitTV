import { TICKS } from './jellyfin';

/**
 * Orbit as a Home Assistant device over MQTT.
 *
 * Home Assistant's MQTT integration cannot create a media_player from discovery, so Orbit is published as one device
 * made of what it can: a Playback sensor (idle / playing / paused / buffering), a Now playing sensor (title, with the
 * channel, kind and length as attributes) and Play, Pause and Stop buttons. Everything here is plain data in, plain
 * data out, so it is unit tested without a broker; useHomeAssistant wires it to the players.
 */

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'buffering';
export type NowPlaying = {
  state: PlaybackState;
  /** 'live' for a channel, 'video' for something from the library. */
  kind: 'live' | 'video' | null;
  title: string;
  /** The episode title, or the channel name under a programme. */
  subtitle: string;
  /** "5 BBC One" while watching live TV. */
  channel: string;
  /** Length in seconds (library video only; 0 otherwise). */
  duration: number;
};

export const IDLE: NowPlaying = { state: 'idle', kind: null, title: '', subtitle: '', channel: '', duration: 0 };

export type Command = 'play' | 'pause' | 'stop';
export const COMMANDS: Command[] = ['play', 'pause', 'stop'];

export type HaConfig = { enabled: boolean; host: string; port: number; user: string; pass: string; name: string };

/** The settings as stored (the port is text there) turned into what the connection needs; `null` while it is off or incomplete. */
export function haConfig(s: { mqttEnabled: string; mqttHost: string; mqttPort: string; mqttUser: string; mqttPass: string; mqttName: string }): HaConfig | null {
  const host = s.mqttHost.trim();
  if (s.mqttEnabled !== 'On' || !host) return null;
  const port = Number.parseInt(s.mqttPort, 10);
  return { enabled: true, host, port: port > 0 && port < 65536 ? port : 1883, user: s.mqttUser.trim(), pass: s.mqttPass, name: s.mqttName.trim() || 'Orbit' };
}

/** The topics for one TV. `deviceId` is the id Orbit generated on first run ("orbit-9f2c..."), so two TVs never collide. */
export function topics(deviceId: string) {
  const node = deviceId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const base = `orbit/${node.replace(/^orbit[-_]/, '')}`;
  return { node, base, availability: `${base}/status`, state: `${base}/state`, command: `${base}/command` };
}

const sensorTopic = (prefix: string, node: string, key: string) => `${prefix}/sensor/${node}_${key}/config`;
const buttonTopic = (prefix: string, node: string, key: string) => `${prefix}/button/${node}_${key}/config`;

/** The retained discovery messages that make the device appear in Home Assistant (default discovery prefix: homeassistant). */
export function discovery(deviceId: string, name: string, version: string, prefix = 'homeassistant'): { topic: string; payload: string }[] {
  const t = topics(deviceId);
  const device = { identifiers: [`orbit_${t.node}`], name, manufacturer: 'Orbit', model: 'Orbit TV', sw_version: version };
  const common = { device, availability_topic: t.availability, payload_available: 'online', payload_not_available: 'offline' };
  const out: { topic: string; payload: string }[] = [
    {
      topic: sensorTopic(prefix, t.node, 'state'),
      payload: JSON.stringify({
        ...common, name: 'Playback', unique_id: `${t.node}_state`, state_topic: t.state, value_template: '{{ value_json.state }}',
        device_class: 'enum', options: ['idle', 'playing', 'paused', 'buffering'], icon: 'mdi:television-play',
      }),
    },
    {
      topic: sensorTopic(prefix, t.node, 'title'),
      payload: JSON.stringify({
        ...common, name: 'Now playing', unique_id: `${t.node}_title`, state_topic: t.state, value_template: "{{ value_json.title or 'Nothing playing' }}",
        json_attributes_topic: t.state, json_attributes_template: '{{ {"kind": value_json.kind, "subtitle": value_json.subtitle, "channel": value_json.channel, "duration": value_json.duration} | tojson }}',
        icon: 'mdi:movie-open',
      }),
    },
  ];
  for (const c of COMMANDS) {
    out.push({
      topic: buttonTopic(prefix, t.node, c),
      payload: JSON.stringify({
        ...common, name: c[0].toUpperCase() + c.slice(1), unique_id: `${t.node}_${c}`, command_topic: t.command, payload_press: c,
        icon: c === 'play' ? 'mdi:play' : c === 'pause' ? 'mdi:pause' : 'mdi:stop',
      }),
    });
  }
  return out;
}

export const stateMessage = (np: NowPlaying): string => JSON.stringify(np);

/** A command from the command topic, or null for anything else (the topic is open to the whole broker, so be strict). */
export function parseCommand(topic: string, payload: string, deviceId: string): Command | null {
  if (topic !== topics(deviceId).command) return null;
  const p = payload.trim().toLowerCase();
  return (COMMANDS as string[]).includes(p) ? (p as Command) : null;
}

type ProgrammeLike = { title: string; start: number; stop: number };
type ChannelLike = { num: number | string; name: string };
type VideoLike = { Name: string; SeriesName?: string; RunTimeTicks?: number };

export type PlaybackInputs = {
  now: number;
  /** The channel the viewer tuned, and whether its stream is tuned right now, with how that stream is doing. */
  live: { channel: ChannelLike; programmes: ProgrammeLike[]; tuned: boolean; status: 'idle' | 'loading' | 'ready' | 'error' } | null;
  /** The library video on screen or parked, and whether it is meant to be playing. */
  video: { item: VideoLike; wantsPlay: boolean; loaded: boolean } | null;
};

/** What to tell Home Assistant is playing. A video that is on screen or parked wins over a channel left in the preview. */
export function describePlayback({ now, live, video }: PlaybackInputs): NowPlaying {
  if (video?.loaded) {
    const { item } = video;
    const secs = item.RunTimeTicks ? Math.round(item.RunTimeTicks / TICKS) : 0;
    return {
      state: video.wantsPlay ? 'playing' : 'paused', kind: 'video',
      title: item.SeriesName ?? item.Name, subtitle: item.SeriesName ? item.Name : '', channel: '', duration: secs,
    };
  }
  if (live?.tuned) {
    const { channel } = live;
    const label = `${channel.num} ${channel.name}`;
    const prog = live.programmes.find((p) => p.start <= now && now < p.stop);
    return {
      state: live.status === 'ready' ? 'playing' : live.status === 'loading' ? 'buffering' : 'idle', kind: 'live',
      title: prog?.title ?? channel.name, subtitle: prog ? channel.name : '', channel: label, duration: 0,
    };
  }
  return IDLE;
}
