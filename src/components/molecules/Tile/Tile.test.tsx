import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Tile } from './Tile';
import { gradFor } from '../../../data';

const base = { width: 282, height: 158, title: 'Severance', colors: gradFor('Severance') };

describe('Tile', () => {
  it('shows the title and optional subtitle', () => {
    render(<Tile {...base} subtitle="2022" />);
    expect(screen.getByText('Severance')).toBeInTheDocument();
    expect(screen.getByText('2022')).toBeInTheDocument();
  });
  it('omits the subtitle and badge when not given', () => {
    render(<Tile {...base} />);
    expect(screen.queryByText('recording')).toBeNull();
  });
  it('shows a badge', () => {
    render(<Tile {...base} badge={{ label: 'recording', color: '#e5322d' }} />);
    expect(screen.getByText('recording')).toBeInTheDocument();
  });
  it('uses a smaller title on narrow (poster) tiles', () => {
    const { rerender } = render(<Tile {...base} />);
    expect(screen.getByText('Severance')).toHaveStyle({ fontSize: '22px' });
    rerender(<Tile {...base} width={160} height={240} />);
    expect(screen.getByText('Severance')).toHaveStyle({ fontSize: '16px' });
  });
  it('dims when unavailable', () => {
    const { container } = render(<Tile {...base} dim />);
    expect((container.firstChild as HTMLElement).style.opacity).toBe('0.6');
  });
  it('reports focus and presses', () => {
    const onPress = jest.fn();
    const onFocusChange = jest.fn();
    render(<Tile {...base} onPress={onPress} onFocusChange={onFocusChange} />);
    const tile = screen.getByRole('button');
    fireEvent.focus(tile);
    expect(onFocusChange).toHaveBeenCalledWith(true);
    fireEvent.click(tile);
    expect(onPress).toHaveBeenCalled();
  });
  it('rounds the progress bar to a whole percentage', () => {
    const { container } = render(<Tile {...base} progress={0.456} />);
    expect(container.querySelector('[style*="width: 46%"]')).not.toBeNull();
  });
});
