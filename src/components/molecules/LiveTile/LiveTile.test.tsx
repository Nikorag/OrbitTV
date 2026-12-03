import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { LiveTile } from './LiveTile';
import { AppFake, FIXTURE_CHANNELS } from '../../../testing/fakeApp';

const ch = FIXTURE_CHANNELS[4];

describe('LiveTile', () => {
  it('shows the programme on now, the channel and a live badge', () => {
    render(<AppFake value={{ programmesFor: () => [{ start: 0, stop: Date.now() + 1e6, title: 'Taskmaster' }] }}><LiveTile c={ch} width={282} height={158} onPress={() => {}} /></AppFake>);
    expect(screen.getByText('Taskmaster')).toBeInTheDocument();
    expect(screen.getByText('Dave')).toBeInTheDocument();
    expect(screen.getByText('live 5')).toBeInTheDocument();
  });
  it('falls back to the channel name when nothing is on', () => {
    render(<AppFake value={{ programmesFor: () => [] }}><LiveTile c={ch} width={282} height={158} onPress={() => {}} /></AppFake>);
    expect(screen.getByText('Dave')).toBeInTheDocument();
  });
  it('presses', () => {
    const onPress = jest.fn();
    render(<AppFake><LiveTile c={ch} width={282} height={158} onPress={onPress} /></AppFake>);
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalled();
  });
});
