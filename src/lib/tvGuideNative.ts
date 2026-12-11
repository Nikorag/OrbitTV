import { NativeModules, Platform } from 'react-native';
import type { GuideFeedChannel } from './tvGuide';

/** Publishes the feed to the Fire TV system guide (see LiveGuideSync.kt). Absent on the web, in tests and on Vega. */
export type GuideNative = { syncLiveGuide(feedJson: string): Promise<number> };
export const guideNative: GuideNative | undefined = Platform.OS === 'android' ? NativeModules.OrbitLauncher : undefined;

export const syncSystemGuide = (feed: GuideFeedChannel[]): Promise<number> =>
  guideNative?.syncLiveGuide ? guideNative.syncLiveGuide(JSON.stringify(feed)).catch(() => 0) : Promise.resolve(0);
