export const W = 1280;
export const H = 720;

export const colors = {
  bgA: '#0c3ad8',
  bgB: '#0a2bb8',
  sideA: '#2a63f5',
  sideB: '#1b4fe2',
  accent: '#8ad4ff',
  text: '#ffffff',
  textSoft: '#e3ecff',
  focusBg: '#0b2fb0',
  focusBorder: '#5b86ff',
  line: 'rgba(255,255,255,0.25)',
  disc: 'rgba(120,160,255,0.16)',
  disc2: 'rgba(120,160,255,0.14)',
  progFocus: '#4a86ff',
  jellyfin: '#7a4dff',
  live: '#e5322d',
  white: '#ffffff',
  /** The banner blue used by hero headers (a touch brighter than the page background). */
  heroBlue: '#0b36d4',
  /** Outline of unfocused buttons. */
  outline: 'rgba(255,255,255,0.6)',
  /** Dark blue wash behind modal dialogs. */
  scrim: 'rgba(3,12,60,0.94)',
  scrimSoft: 'rgba(3,12,60,0.92)',
  scrimDeep: 'rgba(3,12,60,0.95)',
  /** Darkening behind overlay text. */
  shade: 'rgba(0,0,0,0.55)',
  /** Focused destructive button. */
  dangerBg: '#a31d1d',
  errorText: '#ffb4b4',
  dangerBorder: '#ff8f8f',
  ok: '#9af0c0',
};

/** Spacing scale in px (the 1280x720 stage). Prefer these over new one-off numbers. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;

/** The design is square-cornered; kept as a token so a change is made in one place. */
export const radii = { none: 0 } as const;

export const fonts = {
  300: 'Figtree_300Light',
  400: 'Figtree_400Regular',
  500: 'Figtree_500Medium',
  600: 'Figtree_600SemiBold',
} as const;
