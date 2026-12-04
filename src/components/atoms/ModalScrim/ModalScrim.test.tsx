import React from 'react';
import { render, screen } from '@testing-library/react';
import { ModalScrim } from './ModalScrim';

describe('ModalScrim', () => {
  it('hosts its children and is marked modal for the browser remote shim', () => {
    const { container } = render(<ModalScrim><span>hello</span></ModalScrim>);
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(container.querySelector('[data-modal]')).not.toBeNull();
  });
  it('fills whatever it is placed in (the TV stage or the phone screen)', () => {
    const { container } = render(<ModalScrim />);
    expect(container.querySelector('[data-modal]')).toHaveStyle({ position: 'absolute', left: '0px', top: '0px', right: '0px', bottom: '0px' });
  });
});
