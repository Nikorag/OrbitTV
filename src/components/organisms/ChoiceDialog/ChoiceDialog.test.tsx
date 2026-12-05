import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ChoiceDialog } from './ChoiceDialog';

const setup = () => {
  const runs = [jest.fn(), jest.fn(), jest.fn()];
  const onBack = jest.fn();
  render(<ChoiceDialog eyebrow="E" title="T" lines={['x']} onBack={onBack} choices={[{ label: 'One', run: runs[0] }, { label: 'Two', run: runs[1] }, { label: 'Three', danger: true, run: runs[2] }]} />);
  return { runs, onBack };
};

describe('ChoiceDialog', () => {
  it('shows a button per choice and focuses the first', () => {
    setup();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['One', 'Two', 'Three']);
    expect(screen.getByText('One').closest('[role="button"]')).toHaveFocus();
  });
  it('runs the chosen action only', async () => {
    const { runs } = setup();
    await act(async () => { fireEvent.click(screen.getByText('Two')); });
    expect(runs[1]).toHaveBeenCalledTimes(1);
    expect(runs[0]).not.toHaveBeenCalled();
  });
  it('Back dismisses', () => {
    const { onBack } = setup();
    pressBack();
    expect(onBack).toHaveBeenCalled();
  });
  it('says so when the chosen action fails, and can be tried again', async () => {
    const run = jest.fn().mockRejectedValueOnce(new Error('Server returned 500')).mockResolvedValueOnce(undefined);
    render(<ChoiceDialog eyebrow="E" title="T" lines={['x']} onBack={() => {}} choices={[{ label: 'Cancel recording', run }]} />);
    await act(async () => { fireEvent.click(screen.getByText('Cancel recording')); });
    expect(screen.getByText('Failed: Server returned 500')).toBeInTheDocument();
    expect(screen.getByText('Cancel recording')).toBeInTheDocument(); // no longer "Working…"
    await act(async () => { fireEvent.click(screen.getByText('Cancel recording')); });
    expect(run).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Failed/)).not.toBeInTheDocument();
  });
});
