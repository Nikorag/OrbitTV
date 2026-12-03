import React from 'react';
import { render, screen } from '@testing-library/react';
import { ChannelBanner } from './ChannelBanner';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_NOW, FIXTURE_PROGRAMMES } from '../../../testing/fakeApp';

const ch = FIXTURE_CHANNELS[4];
const show = (props: Partial<React.ComponentProps<typeof ChannelBanner>> = {}) =>
  render(<AppFake><ChannelBanner ch={ch} t={FIXTURE_NOW} now={FIXTURE_NOW} tuned prev={FIXTURE_CHANNELS[3]} next={FIXTURE_CHANNELS[5]} programmes={FIXTURE_PROGRAMMES} {...props} /></AppFake>);

describe('ChannelBanner', () => {
  it('shows the channel, what is on and its description', () => {
    show();
    expect(screen.getAllByText('Dave').length).toBeGreaterThan(0);
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Taskmaster')).toBeInTheDocument();
    expect(screen.getByText('Five comedians take on silly tasks.')).toBeInTheDocument();
  });
  it('lists what is on next', () => {
    show();
    expect(screen.getByText('The Chase')).toBeInTheDocument();
  });
  it('says so when there is no guide data', () => {
    show({ programmes: [] });
    expect(screen.getByText('No guide information')).toBeInTheDocument();
  });
  it('tags HD channels only', () => {
    const { unmount } = show();
    expect(screen.queryByText('HD')).toBeNull();
    unmount();
    show({ ch: { ...ch, name: 'Dave HD' } });
    expect(screen.getByText('HD')).toBeInTheDocument();
  });
});
