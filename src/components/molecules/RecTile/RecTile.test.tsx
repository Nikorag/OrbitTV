import React from 'react';
import { render, screen } from '@testing-library/react';
import { RecTile } from './RecTile';
import { AppFake } from '../../../testing/fakeApp';

describe('RecTile', () => {
  it('shows the title and subtitle', () => {
    render(<AppFake><RecTile width={282} height={158} title="Taskmaster" subtitle="2 recordings" wide /></AppFake>);
    expect(screen.getByText('Taskmaster')).toBeInTheDocument();
    expect(screen.getByText('2 recordings')).toBeInTheDocument();
  });
  it('uses the Jellyfin image when it has one', () => {
    const { container } = render(<AppFake><RecTile width={282} height={158} title="Heat" jfUri="https://example.com/heat.jpg" wide /></AppFake>);
    expect(container.querySelector('img[src="https://example.com/heat.jpg"]')).not.toBeNull();
  });
});
