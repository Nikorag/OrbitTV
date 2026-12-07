import type { Native } from './launcherNative';

// Vega has no API to list or launch installed apps, so the Apps screen stays empty. Don't touch NativeModules here:
// reading it at load time crashes the Vega runtime.
export const native: Native | undefined = undefined as Native | undefined;
