import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { WatchMenu } from './WatchMenu';

describe('WatchMenu', () => {
  const setup = () => {
    const a = jest.fn(), b = jest.fn(), onClose = jest.fn();
    render(<WatchMenu title="Severance" subtitle="S1E3" actions={[{ label: 'Mark as watched', onPress: a }, { label: 'Clear progress', onPress: b }]} onClose={onClose} />);
    return { a, b, onClose };
  };
  it('shows the title, subtitle, actions and a Cancel', () => {
    setup();
    for (const t of ['Severance', 'S1E3', 'Mark as watched', 'Clear progress', 'Cancel']) expect(screen.getByText(t)).toBeInTheDocument();
  });
  it('runs an action then closes', () => {
    const { b, onClose } = setup();
    fireEvent.click(screen.getByText('Clear progress'));
    expect(b).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
  it('Cancel just closes', () => {
    const { a, onClose } = setup();
    fireEvent.click(screen.getByText('Cancel'));
    expect(a).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
