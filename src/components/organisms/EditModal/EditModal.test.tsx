import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { EditModal } from './EditModal';

const setup = (props = {}) => {
  const onSubmit = jest.fn(), onCancel = jest.fn();
  render(<EditModal title="Server" initial="abc" onSubmit={onSubmit} onCancel={onCancel} {...props} />);
  return { onSubmit, onCancel, input: document.querySelector('input') as HTMLInputElement };
};

describe('EditModal', () => {
  it('starts with the current value', () => {
    expect(setup().input.value).toBe('abc');
  });
  it('saves the edited, trimmed value', () => {
    const { input, onSubmit } = setup();
    fireEvent.change(input, { target: { value: '  new  ' } });
    fireEvent.click(screen.getByText('Save'));
    expect(onSubmit).toHaveBeenCalledWith('new');
  });
  it('Cancel and Back both cancel', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByText('Cancel'));
    pressBack();
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
  it('hides a secret', () => {
    const { input } = setup({ secret: true });
    expect(input.type).toBe('password');
  });
});
