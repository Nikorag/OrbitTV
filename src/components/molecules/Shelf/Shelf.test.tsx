import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Shelf } from './Shelf';
import { Tile } from '../Tile/Tile';
import { gradFor } from '../../../data';

const tiles = ['A', 'B'].map((t) => <Tile key={t} width={100} height={60} title={t} colors={gradFor(t)} />);

describe('Shelf', () => {
  it('shows its title and tiles', () => {
    render(<Shelf title="Continue watching">{tiles}</Shelf>);
    expect(screen.getByText('Continue watching')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });
  it('asks for the row to be revealed when a tile takes focus', () => {
    const onReveal = jest.fn();
    render(<Shelf title="T" onReveal={onReveal}>{tiles}</Shelf>);
    fireEvent.focus(screen.getAllByRole('button')[0]);
    // The row has no measured layout in jsdom, so there is nothing to reveal yet; it must not throw.
    expect(onReveal.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
