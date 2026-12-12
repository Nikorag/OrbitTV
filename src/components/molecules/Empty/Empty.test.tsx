import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Empty } from './Empty';

describe('Empty', () => {
  it('shows title and body without an action by default', () => {
    render(<Empty title="Recordings" body="Nothing yet." />);
    expect(screen.getByText('Recordings')).toBeInTheDocument();
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('shows an action that calls back', () => {
    const onAction = jest.fn();
    render(<Empty title="t" body="b" action="Open Settings" onAction={onAction} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
