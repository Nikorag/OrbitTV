import { useEffect, useState } from 'react';

/** `value`, but only after it has stopped changing for `ms`: for work too heavy to redo on every key press. */
export function useDebounced<T>(value: T, ms: number): T {
  const [slow, setSlow] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSlow(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return slow;
}
