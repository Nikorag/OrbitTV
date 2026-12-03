import React from 'react';
import { render, screen } from '@testing-library/react';
import { T } from './T';

describe('T', () => {
  it('renders its text', () => {
    render(<T>Hello</T>);
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });
  it('applies size, weight and colour', () => {
    render(<T size={36} weight={600} color="#8ad4ff">Big</T>);
    const el = screen.getByText('Big');
    expect(el).toHaveStyle({ fontSize: '36px', fontFamily: 'Figtree_600SemiBold', color: 'rgb(138, 212, 255)' });
  });
  it('defaults to 18px regular white', () => {
    render(<T>Plain</T>);
    expect(screen.getByText('Plain')).toHaveStyle({ fontSize: '18px', fontFamily: 'Figtree_400Regular', color: 'rgb(255, 255, 255)' });
  });
  it('lets the caller override style', () => {
    render(<T style={{ width: 120 }}>Narrow</T>);
    expect(screen.getByText('Narrow')).toHaveStyle({ width: '120px' });
  });
});
