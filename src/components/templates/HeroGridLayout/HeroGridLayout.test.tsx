import React from 'react';
import { render, screen } from '@testing-library/react';
import { GRID_H, GRID_W, HeroGridLayout } from './HeroGridLayout';
import { HERO_H } from '../../organisms/HeroBanner/HeroBanner';

describe('HeroGridLayout', () => {
  it('renders the hero, the header and the grid', () => {
    render(<HeroGridLayout hero={<div>hero</div>} header={<div>header</div>}><div>grid</div></HeroGridLayout>);
    for (const t of ['hero', 'header', 'grid']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('puts the grid below the fixed-height hero', () => {
    render(<HeroGridLayout hero={<div>hero</div>}><div>grid</div></HeroGridLayout>);
    const body = screen.getByText('grid').parentElement as HTMLElement;
    expect(body).toHaveStyle({ top: `${HERO_H}px`, width: `${GRID_W}px`, height: `${GRID_H}px` });
    expect(GRID_H).toBe(720 - HERO_H);
  });
});
