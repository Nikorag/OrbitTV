import React from 'react';
import { render, screen } from '@testing-library/react';
import { HeroBanner } from './HeroBanner';
import { AppFake } from '../../../testing/fakeApp';

const show = (info: React.ComponentProps<typeof HeroBanner>['info']) => render(<AppFake><HeroBanner info={info} /></AppFake>);

describe('HeroBanner', () => {
  it('shows label, title, sub, meta and overview', () => {
    show({ label: 'FILM', title: 'Heat', sub: 'Film4', meta: '1995', overview: 'Robbers.', jfUri: 'https://example.com/a.jpg' });
    for (const t of ['FILM', 'Heat', 'Film4', '1995', 'Robbers.']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('flags a recording in progress', () => {
    show({ label: 'RECORDED', title: 'X', recording: true, jfUri: 'https://example.com/a.jpg' });
    expect(screen.getByText('RECORDING NOW')).toBeInTheDocument();
  });
  it('lists extra lines', () => {
    show({ label: 'SCHEDULED', title: 'Upcoming', lines: ['one', 'two'] });
    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.getByText('two')).toBeInTheDocument();
  });
  it('draws a progress bar as a percentage', () => {
    const { container } = show({ label: 'L', title: 'T', progress: 0.4, jfUri: 'https://example.com/a.jpg' });
    expect(container.querySelector('[style*="width: 40%"]')).not.toBeNull();
  });
  it('renders just the frame with no info', () => {
    const { container } = show(null);
    expect(container.textContent).toBe('');
  });
});
