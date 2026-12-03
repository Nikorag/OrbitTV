import React from 'react';
import { T } from '../T/T';
import { colors } from '../../../theme';

/** The small, letter-spaced label above a title ("RECORDING", "AUDIO", ...). */
export function Eyebrow({ children, size = 14, color = colors.accent }: { children: React.ReactNode; size?: number; color?: string }) {
  return <T size={size} weight={600} color={color} style={{ letterSpacing: 2 }}>{children}</T>;
}
