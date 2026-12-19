import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../state/AppState';
import { deviceId } from '../lib/storage';
import { APP_VERSION } from '../lib/version';
import { liveStream, useLiveStatus } from '../lib/liveStream';
import { vodSession } from '../lib/vodSession';
import { MqttClient } from '../lib/mqtt/client';
import { mqttAvailable, tcpTransport } from '../lib/mqtt/tcpTransport';
import { Command, describePlayback, discovery, haConfig, parseCommand, stateMessage, topics } from '../lib/homeAssistant';
import { haStatus } from '../lib/haStatus';
import type { Preview } from '../data';

/** How often the playing state is re-read. The players have no change events for "paused" or "the programme changed", and a poll that publishes only on change costs nothing. */
const POLL_MS = 2000;

/**
 * Publishes what Orbit is playing to an MQTT broker as a Home Assistant device and carries out the Play, Pause and Stop
 * buttons. Does nothing unless Settings > Home Assistant is on and filled in (and the device can open the socket).
 */
export function useHomeAssistant({ lastPlayed, videoOnScreen, onCommand }: { lastPlayed: Preview | null; /** The full-screen player is showing a library video. */ videoOnScreen: boolean; onCommand: (c: Command) => void }) {
  const { settings, programmesFor } = useApp();
  const live = useLiveStatus();
  const cfg = useMemo(() => haConfig(settings), [settings.mqttEnabled, settings.mqttHost, settings.mqttPort, settings.mqttUser, settings.mqttPass, settings.mqttName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Everything the connection reads goes through refs: it lives as long as the settings do, not as long as a render.
  const latest = useRef({ lastPlayed, videoOnScreen, onCommand, programmesFor, liveState: live.state });
  latest.current = { lastPlayed, videoOnScreen, onCommand, programmesFor, liveState: live.state };
  const link = useRef<{ client: MqttClient; stateTopic: string; sent: string } | null>(null);

  const publishState = () => {
    const l = link.current;
    if (!l?.client.isConnected) return;
    const { lastPlayed: lp, videoOnScreen: onScreen, programmesFor: guide, liveState } = latest.current;
    const video = lp?.vodItem && (onScreen || vodSession.parked?.id === lp.vodItem.Id) ? { item: lp.vodItem, wantsPlay: vodSession.wantsPlay, loaded: true } : null;
    const liveNow = lp?.channel ? { channel: lp.channel, programmes: guide(lp.channel), tuned: !!liveStream.url, status: liveState } : null;
    const msg = stateMessage(describePlayback({ now: Date.now(), live: liveNow, video }));
    if (msg === l.sent) return;
    l.sent = msg;
    l.client.publish(l.stateTopic, msg, true);
  };
  const publishRef = useRef(publishState);
  publishRef.current = publishState;

  useEffect(() => {
    if (!cfg || !mqttAvailable) { haStatus.set({ state: 'off' }); return; }
    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let availability = '';
    deviceId().then((id) => {
      if (cancelled) return;
      const t = topics(id);
      availability = t.availability;
      const client = new MqttClient({
        host: cfg.host, port: cfg.port, username: cfg.user, password: cfg.pass,
        clientId: `orbit_${t.node}`,
        will: { topic: t.availability, payload: 'offline', retain: true },
        transport: tcpTransport,
        onStatus: (s) => { if (!cancelled) haStatus.set(s); },
        onMessage: (topic, payload) => { const c = parseCommand(topic, payload, id); if (c) latest.current.onCommand(c); },
        onConnect: () => {
          for (const d of discovery(id, cfg.name, APP_VERSION)) client.publish(d.topic, d.payload, true);
          client.publish(t.availability, 'online', true);
          if (link.current) link.current.sent = ''; // the broker may have lost it: say it again
          publishRef.current();
        },
      });
      client.subscribe(t.command);
      link.current = { client, stateTopic: t.state, sent: '' };
      client.start();
      poll = setInterval(() => publishRef.current(), POLL_MS);
    });
    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
      const l = link.current;
      link.current = null;
      if (l) { l.client.publish(availability, 'offline', true); l.client.stop(); }
      haStatus.set({ state: 'off' });
    };
  }, [cfg]);

  // A change in what is playing is sent at once, not at the next poll.
  useEffect(() => { publishRef.current(); }, [lastPlayed, videoOnScreen, live.state]);
}
