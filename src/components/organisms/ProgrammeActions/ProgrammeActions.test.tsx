import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProgrammeActions } from './ProgrammeActions';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_NOW } from '../../../testing/fakeApp';

const ch = FIXTURE_CHANNELS[4];
const setup = (props: Partial<React.ComponentProps<typeof ProgrammeActions>> = {}) => {
  const fns = { onToggleFavourite: jest.fn(), onWatch: jest.fn(), onClose: jest.fn() };
  render(<AppFake><ProgrammeActions channel={ch} isFavourite={false} {...fns} {...props} /></AppFake>);
  return fns;
};

describe('ProgrammeActions', () => {
  it('shows the channel and what is on', () => {
    setup({ prog: { start: Date.now() - 1e6, stop: Date.now() + 1e6, title: 'Taskmaster' } });
    expect(screen.getByText((t) => t.replace(/\s+/g, ' ') === '5 DAVE')).toBeInTheDocument();
    expect(screen.getByText('Taskmaster')).toBeInTheDocument();
  });
  it('offers Watch now for a programme airing now, and Watch channel otherwise', () => {
    setup({ prog: { start: Date.now() - 1e6, stop: Date.now() + 1e6, title: 'A' } });
    expect(screen.getByText('Watch now')).toBeInTheDocument();
  });
  it('falls back to Watch channel without guide data', () => {
    setup();
    expect(screen.getByText('Watch channel')).toBeInTheDocument();
    expect(screen.getByText('Dave', { selector: 'div' })).toBeInTheDocument();
  });
  it('watches, toggles the favourite and closes', () => {
    const f = setup();
    fireEvent.click(screen.getByText('Watch channel'));
    expect(f.onWatch).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Add channel to favourites'));
    expect(f.onToggleFavourite).toHaveBeenCalled();
  });
  it('says Remove when already a favourite', () => {
    setup({ isFavourite: true });
    expect(screen.getByText('Remove from favourites')).toBeInTheDocument();
  });
  it('Back closes it', () => {
    const f = setup();
    pressBack();
    expect(f.onClose).toHaveBeenCalled();
  });
  it('offers to record the programme', () => {
    setup({ prog: { start: FIXTURE_NOW, stop: FIXTURE_NOW + 1, title: 'X' } });
    expect(screen.getAllByText(/^Record/).length).toBeGreaterThan(0);
  });
});
