import { Platform, useWindowDimensions } from 'react-native';

/** The phone layout is for the browser/PWA on a narrow screen. TVs and wide windows keep the 1280x720 stage. */
export const PHONE_MAX_WIDTH = 820;
export function useIsPhone(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width < PHONE_MAX_WIDTH;
}
