import React, { useCallback, useRef, useState } from 'react';
import { fmtTime } from '../data';
import { checkRecordingGuard, guardLines, GuardResult } from '../lib/recordingGuard';
import type { LiveChannel } from '../lib/m3u';
import { ConfirmDialog } from '../components/organisms/ConfirmDialog/ConfirmDialog';
import { useApp } from '../state/AppState';

/**
 * Guard for starting a live channel while something is recording. `ask(channel, go)` calls `go` straight
 * away when it is safe; otherwise it shows `dialog` and calls `go` only if the user chooses Watch anyway.
 */
export function useRecordingGuard() {
  const { jf, settings } = useApp();
  const [pending, setPending] = useState<{ channel: LiveChannel; result: Extract<GuardResult, { block: true }>; go: () => void } | null>(null);

  // Only the latest request counts: pressing OK twice, or choosing another channel while the server is still being
  // asked, must not tune twice or land on the channel that happened to answer last.
  const latest = useRef(0);
  const ask = useCallback(async (channel: LiveChannel, go: () => void) => {
    const mine = ++latest.current;
    const result = await checkRecordingGuard(jf, settings.recordingGuard, channel);
    if (mine !== latest.current) return;
    if (result.block) setPending({ channel, result, go });
    else go();
  }, [jf, settings.recordingGuard]);

  const dialog = pending ? (
    <ConfirmDialog
      eyebrow="RECORDING IN PROGRESS"
      title="This could interrupt a recording"
      lines={guardLines(pending.channel, pending.result.recordings, fmtTime)}
      keepLabel="Cancel"
      confirmLabel="Watch anyway"
      onKeep={() => setPending(null)}
      onConfirm={async () => { const go = pending.go; setPending(null); go(); }}
    />
  ) : null;

  return { ask, dialog };
}
