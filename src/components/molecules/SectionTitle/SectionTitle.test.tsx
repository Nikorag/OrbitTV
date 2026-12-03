import React from 'react';
import { render, screen } from '@testing-library/react';
import { SectionTitle } from './SectionTitle';

describe('SectionTitle', () => {
  it('is a 27px semibold heading indented 36px', () => {
    render(<SectionTitle>Recordings</SectionTitle>);
    expect(screen.getByText('Recordings')).toHaveStyle({ fontSize: '27px', fontFamily: 'Figtree_600SemiBold', marginLeft: '36px', marginTop: '22px' });
  });
  it('can be a lighter row title with less space above', () => {
    render(<SectionTitle weight={400} top={4}>Row</SectionTitle>);
    expect(screen.getByText('Row')).toHaveStyle({ fontFamily: 'Figtree_400Regular', marginTop: '4px' });
  });
});
