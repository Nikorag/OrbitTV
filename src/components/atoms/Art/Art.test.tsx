import React from 'react';
import { render } from '@testing-library/react';
import { Art } from './Art';
import { gradFor } from '../../../data';

describe('Art', () => {
  it('renders children over the gradient', () => {
    const { getByText } = render(<Art colors={gradFor('x')}><span>over</span></Art>);
    expect(getByText('over')).toBeInTheDocument();
  });
  it('shows no image until given a uri or placeholder', () => {
    const { container, rerender } = render(<Art colors={gradFor('x')} />);
    expect(container.querySelector('img')).toBeNull();
    rerender(<Art colors={gradFor('x')} uri="https://example.com/a.jpg" />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
