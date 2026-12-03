import '@testing-library/jest-dom';
import { BackHandler } from 'react-native';

// react-native-web's BackHandler is a no-op that logs an error. Track handlers instead so tests can press Back.
const handlers: (() => boolean | null | undefined)[] = [];
(BackHandler as any).addEventListener = (_name: string, fn: () => boolean | null | undefined) => {
  handlers.push(fn);
  return { remove: () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); } };
};
/** Press the remote's Back button: the most recently added handler that handles it wins. */
(globalThis as any).pressBack = () => {
  for (let i = handlers.length - 1; i >= 0; i--) if (handlers[i]()) return true;
  return false;
};
afterEach(() => { handlers.length = 0; });
