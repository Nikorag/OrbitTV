import React from 'react';
import { render, screen } from '@testing-library/react';
import { Eyebrow } from './Eyebrow';

describe('Eyebrow', () => {
  it('is a small letter-spaced label in the accent colour', () => {
    render(<Eyebrow>AUDIO</Eyebrow>);
    const el = screen.getByText('AUDIO');
    expect(el).toHaveStyle({ fontSize: '14px', letterSpacing: '2px', fontFamily: 'Figtree_600SemiBold' });
    expect(el.style.color.replace(/\s/g, '')).toContain('138,212,255');
  });
  it('takes a size and colour', () => {
    render(<Eyebrow size={13} color="#ffb86b">CLASH</Eyebrow>);
    expect(screen.getByText('CLASH')).toHaveStyle({ fontSize: '13px' });
  });
});
