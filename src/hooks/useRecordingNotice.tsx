import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fmtTime } from '../data';
import { liveStream } from '../lib/liveStream';
import type { JfTimer } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { sameChannel, streamLimit } from '../lib/recordingGuard';
import { noticeLines, LEAD_MS, POLL_MS, upcomingThreat } from '../lib/recordingNotice';
import { ChoiceDialog } from '../components/organisms/ChoiceDialog/ChoiceDialog';
import { useApp } from '../state/AppState';

/**
 * While a live channel is playing (full screen or in the preview), watch for a recording on another channel
 * that is about to start and would need the stream we are using. Offers: switch to that channel, cancel
 * the recording, or stop watching. Back (or Keep watching) dismisses it for that recording.
 */
export function useRecordingNotice({ channel, onSwitch, onStop }: { channel?: LiveChannel; onSwitch: (c: LiveChannel) => void; onStop: () => void }) {
  const { jf, settings, channels } = useApp();
  const [threat, setThreat] = useState<JfTimer | null>(null);
  const dismissed = useRef(new Set<string>());
  const tuners = useRef<number | null>(null);
  const setting = settings.recordingGuard;
  const channelId = channel?.id;

  useEffect(() => {
    setThreat(null);
    if (!jf || !channel || setting === 'Off') return;
    let alive = true;
    const check = async () => {
      if (!liveStream.url) return;
      try {
        const timers = await jf.timers();
        if (setting === 'Auto' && tuners.current === null) tuners.current = await jf.tunerCount();
        const limit = streamLimit(setting, tuners.current ?? 0);
        const t = upcomingThreat(timers, channel, limit, Date.now(), LEAD_MS, dismissed.current);
        if (alive) setThreat((prev) => (t?.Id === prev?.Id ? prev : t));
      } catch { /* fail quiet: never get in the way of watching */ }
    };
    check();
    const id = setInterval(check, POLL_MS);
    return () => { alive = false; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jf, channelId, setting]);

  const dismiss = useCallback(() => {
    setThreat((t) => { if (t) dismissed.current.add(t.Id); return null; });
  }, []);

  if (!threat || !channel || !jf) return { dialog: null };
  const target = channels.find((c) => sameChannel(threat.ChannelName, c));
  const choices = [
    { label: 'Keep watching', run: dismiss },
    ...(target ? [{ label: `Switch to ${target.name}`, run: () => { dismiss(); onSwitch(target); } }] : []),
    { label: 'Cancel this recording', danger: true, run: async () => { await jf.cancelTimer(threat.Id); dismissed.current.add(threat.Id); setThreat(null); } },
    { label: 'Stop watching', run: () => { dismiss(); onStop(); } },
  ];
  return {
    dialog: (
      <ChoiceDialog
        eyebrow="RECORDING ABOUT TO START"
        title={threat.Name}
        lines={[...noticeLines(threat, channel, Date.now()), `Recording ${fmtTime(Date.parse(threat.StartDate))} to ${fmtTime(Date.parse(threat.EndDate))}`]}
        choices={choices}
        onBack={dismiss}
      />
    ),
  };
}
