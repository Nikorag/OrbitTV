import React from 'react';
import { render, screen } from '@testing-library/react';
import { Badge } from './Badge';

describe('Badge', () => {
  it('shows its text at 13px by default', () => {
    render(<Badge>HD</Badge>);
    expect(screen.getByText('HD')).toHaveStyle({ fontSize: '13px' });
  });
  it('can be smaller', () => {
    render(<Badge size={12}>HD</Badge>);
    expect(screen.getByText('HD')).toHaveStyle({ fontSize: '12px' });
  });
  it('has a fixed height only when asked', () => {
    const { container, rerender } = render(<Badge>HD</Badge>);
    expect((container.firstChild as HTMLElement).style.height).toBe('');
    rerender(<Badge height={20}>HD</Badge>);
    expect((container.firstChild as HTMLElement).style.height).toBe('20px');
  });
});
