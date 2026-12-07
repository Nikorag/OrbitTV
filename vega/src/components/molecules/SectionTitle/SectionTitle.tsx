import React from 'react';
import { T } from '../../atoms/T/T';

/** Heading above a row or list of tiles on a page. */
export function SectionTitle({ children, weight = 600, top = 22 }: { children: React.ReactNode; weight?: 400 | 600; top?: number }) {
  return <T size={27} weight={weight} style={{ marginLeft: 36, marginTop: top }}>{children}</T>;
}
