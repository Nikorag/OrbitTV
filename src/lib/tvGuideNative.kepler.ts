import type { GuideFeedChannel } from './tvGuide';

// Vega has its own integration; don't touch NativeModules here (reading it at load time crashes the Vega runtime).
export const syncSystemGuide = (_feed: GuideFeedChannel[]): Promise<number> => Promise.resolve(0);
