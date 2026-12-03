import React from 'react';
import { render, screen } from '@testing-library/react';
import { clockStr, VodControls } from './VodControls';

describe('clockStr', () => {
  it('formats minutes and seconds', () => expect(clockStr(65)).toBe('1:05'));
  it('adds hours when needed', () => expect(clockStr(3725)).toBe('1:02:05'));
  it('treats bad values as zero', () => {
    expect(clockStr(NaN)).toBe('0:00');
    expect(clockStr(-5)).toBe('0:00');
    expect(clockStr(Infinity)).toBe('0:00');
  });
});

describe('VodControls', () => {
  const props = { title: 'Heat', cur: 600, dur: 3600, playing: true, seekDir: null, now: Date.UTC(2030, 0, 1, 20) } as const;
  it('shows title, elapsed and total time', () => {
    render(<VodControls {...props} />);
    expect(screen.getByText('Heat')).toBeInTheDocument();
    expect(screen.getByText('10:00')).toBeInTheDocument();
    expect(screen.getByText('1:00:00')).toBeInTheDocument();
  });
  it('shows the right glyph for each state', () => {
    const { rerender } = render(<VodControls {...props} playing={false} />);
    expect(screen.getByText('▶')).toBeInTheDocument();
    rerender(<VodControls {...props} seekDir="back" />);
    expect(screen.getByText('◀◀')).toBeInTheDocument();
    rerender(<VodControls {...props} seekDir="fwd" />);
    expect(screen.getByText('▶▶')).toBeInTheDocument();
  });
  it('shows a hint when given one', () => {
    render(<VodControls {...props} hint="Up: audio" />);
    expect(screen.getByText('Up: audio')).toBeInTheDocument();
  });
});
