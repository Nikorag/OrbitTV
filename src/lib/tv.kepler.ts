import { useTVEventHandler as useKeplerTVEventHandler } from '@amazon-devices/react-native-kepler';

type TVEvent = { eventType: string; eventKeyAction?: number; [k: string]: unknown };

// Vega sends a key-down (eventKeyAction 0) and a key-up (1) for every press, and names the media keys differently from
// Android TV. Present it the way the rest of the app expects: one event per press, with the Android names.
const NAMES: Record<string, string> = { play: 'playPause', pause: 'playPause', skip_forward: 'fastForward', skip_backward: 'rewind' };

export function useTVEventHandler(handler: (e: any) => void) {
  useKeplerTVEventHandler((raw: TVEvent) => {
    if (raw.eventKeyAction === 1) return;
    handler({ ...raw, eventType: NAMES[raw.eventType] ?? raw.eventType });
  });
}
