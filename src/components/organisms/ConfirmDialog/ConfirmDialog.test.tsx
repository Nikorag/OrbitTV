import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

const setup = (onConfirm: () => Promise<void> = async () => {}) => {
  const onKeep = jest.fn();
  const confirm = jest.fn(onConfirm);
  render(<ConfirmDialog eyebrow="E" title="Heat" lines={['a', 'b']} confirmLabel="Delete" onConfirm={confirm} onKeep={onKeep} />);
  return { onKeep, confirm };
};

describe('ConfirmDialog', () => {
  it('shows the question and both buttons', () => {
    setup();
    for (const t of ['Heat', 'a', 'b', 'Keep it', 'Delete']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('focuses the safe button first', () => {
    setup();
    expect(screen.getByText('Keep it').closest('[role="button"]')).toHaveFocus();
  });
  it('confirms', () => {
    const { confirm } = setup();
    fireEvent.click(screen.getByText('Delete'));
    expect(confirm).toHaveBeenCalled();
  });
  it('keeps on Keep it and on Back', () => {
    const { onKeep } = setup();
    fireEvent.click(screen.getByText('Keep it'));
    pressBack();
    expect(onKeep).toHaveBeenCalledTimes(2);
  });
  it('shows an error and re-enables the button when confirming fails', async () => {
    setup(async () => { throw new Error('server said no'); });
    fireEvent.click(screen.getByText('Delete'));
    expect(await screen.findByText('Failed: server said no')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });
});
