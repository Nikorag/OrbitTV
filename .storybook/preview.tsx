import React from 'react';
import { View } from 'react-native';
import type { Preview } from '@storybook/react-native-web-vite';
import f300 from '@expo-google-fonts/figtree/300Light/Figtree_300Light.ttf';
import f400 from '@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf';
import f500 from '@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf';
import f600 from '@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf';
import { colors } from '../src/theme';

// The app loads Figtree with expo-font; here the same files are registered with plain @font-face under the same names.
const css = '*:focus{outline:none !important}' + [['Figtree_300Light', f300], ['Figtree_400Regular', f400], ['Figtree_500Medium', f500], ['Figtree_600SemiBold', f600]]
  .map(([name, url]) => `@font-face{font-family:'${name}';src:url(${url}) format('truetype');font-display:block}`)
  .join('');
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

// Stories must not depend on the network: artwork lookups (TVMaze/TMDB) fail fast, so placeholders show.
if (typeof window !== 'undefined') {
  const real = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return url.startsWith('http') && !url.startsWith(window.location.origin) ? Promise.reject(new Error('offline in Storybook')) : real(input, init);
  };
}

/** Components render on the app's blue background with the app's font, as they do on the TV. */
const preview: Preview = {
  decorators: [
    (Story) => (
      <View style={{ backgroundColor: colors.bgA, padding: 24, minHeight: 120 }}>
        <Story />
      </View>
    ),
  ],
  parameters: { layout: 'fullscreen', controls: { expanded: true } },
};
export default preview;
