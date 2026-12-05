import { Platform, useWindowDimensions } from 'react-native';

/** The phone layout is for the browser/PWA on a narrow screen. TVs and wide windows keep the 1280x720 stage. */
export const PHONE_MAX_WIDTH = 820;
/** A touch device whose short side is under this is a phone, whichever way up it is held. */
export const PHONE_MAX_SHORT_SIDE = 600;

/**
 * Narrow windows get the phone layout, and so does a phone turned on its side: most phones are wider than 820 in
 * landscape, and switching to the TV stage there threw away the player and everything open (rotating mid-film
 * stopped it). A TV browser or desktop window (fine pointer) is judged on width alone, as before.
 */
export const isPhoneLayout = (width: number, height: number, coarsePointer: boolean) =>
  width < PHONE_MAX_WIDTH || (coarsePointer && Math.min(width, height) < PHONE_MAX_SHORT_SIDE);

// A real touchscreen only: a TV browser can report a coarse pointer for its remote, and at 960x540 it would otherwise be taken for a phone.
const coarsePointer = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  && window.matchMedia('(hover: none)').matches && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;

export function useIsPhone(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' && isPhoneLayout(width, height, coarsePointer());
}
