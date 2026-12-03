import React from 'react';
import { render, screen } from '@testing-library/react';
import { ModalScrim } from './ModalScrim';

describe('ModalScrim', () => {
  it('hosts its children and is marked modal for the browser remote shim', () => {
    const { container } = render(<ModalScrim><span>hello</span></ModalScrim>);
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(container.querySelector('[data-modal]')).not.toBeNull();
  });
  it('covers the 1280x720 stage', () => {
    const { container } = render(<ModalScrim />);
    expect(container.querySelector('[data-modal]')).toHaveStyle({ width: '1280px', height: '720px' });
  });
});
