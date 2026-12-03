import React from 'react';
import { render } from '@testing-library/react';
import { Disc } from './Disc';

test('is a circle of the given size at the given place', () => {
  const { container } = render(<Disc left={10} top={20} size={100} color="red" />);
  const el = container.firstChild as HTMLElement;
  expect(el).toHaveStyle({ left: '10px', top: '20px', width: '100px', height: '100px' });
  expect(el).toHaveStyle({ borderTopLeftRadius: '50px', borderBottomRightRadius: '50px' });
});
