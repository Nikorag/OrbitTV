import React from 'react';
import { render, screen } from '@testing-library/react';
import { NextBanner } from './NextBanner';

const base = { title: 'Ep', code: 'S1:E4', overview: 'About.', secs: 8, running: true };

describe('NextBanner', () => {
  it('shows the episode and the countdown', () => {
    render(<NextBanner {...base} />);
    for (const t of ['Up next', 'Ep', 'S1:E4', 'About.', 'Playing in 8s', 'Play now', 'Cancel']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('says Paused when the countdown is not running', () => {
    render(<NextBanner {...base} running={false} />);
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });
  it('takes custom wording', () => {
    render(<NextBanner {...base} heading="From the start" status="In your library" okLabel="Watch from start" backLabel="Keep live" />);
    for (const t of ['From the start', 'In your library', 'Watch from start', 'Keep live']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('fills the progress bar as the countdown runs down', () => {
    const { container } = render(<NextBanner {...base} secs={5} total={10} />);
    expect(container.querySelector('[style*="width: 50%"]')).not.toBeNull();
  });
});
