import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { FocusStrip } from './FocusStrip';
import { Tile } from '../Tile/Tile';
import { gradFor } from '../../../data';

const tile = (t: string) => <Tile key={t} width={100} height={60} title={t} colors={gradFor(t)} />;

describe('FocusStrip', () => {
  it('renders every child', () => {
    render(<FocusStrip>{['A', 'B', 'C'].map(tile)}</FocusStrip>);
    for (const t of ['A', 'B', 'C']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('tells the parent which child took focus', () => {
    const onItemFocus = jest.fn();
    render(<FocusStrip onItemFocus={onItemFocus}>{['A', 'B', 'C'].map(tile)}</FocusStrip>);
    fireEvent.focus(screen.getAllByRole('button')[1]);
    expect(onItemFocus).toHaveBeenCalledWith(1);
  });
  it('keeps a child\'s own focus handler', () => {
    const own = jest.fn();
    render(<FocusStrip><Tile width={100} height={60} title="A" colors={gradFor('A')} onFocusChange={own} /></FocusStrip>);
    fireEvent.focus(screen.getByRole('button'));
    expect(own).toHaveBeenCalledWith(true);
  });
});
