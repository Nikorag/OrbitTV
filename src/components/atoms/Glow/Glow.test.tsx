import React from 'react';
import { render } from '@testing-library/react';
import { Glow } from './Glow';

test('draws a highlight line above and below', () => {
  const { container } = render(<Glow />);
  expect((container.firstChild as HTMLElement).children).toHaveLength(2);
});
