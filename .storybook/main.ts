import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
import type { StorybookConfig } from '@storybook/react-native-web-vite';

const config: StorybookConfig = {
  framework: { name: '@storybook/react-native-web-vite', options: {} },
  stories: ['../src/components/**/*.stories.@(ts|tsx)', '../src/screens/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  // react-native-svg asks for React Native's asset registry; react-native-web ships an equivalent.
  viteFinal: async (cfg) => {
    cfg.resolve = cfg.resolve ?? {};
    const alias = cfg.resolve.alias;
    const stub = path.resolve(here, 'stubs/expo.ts');
    const extra: Record<string, string> = { 'expo-file-system': stub, 'expo-video': stub, '@react-native/assets-registry/registry': path.resolve(here, '../node_modules/react-native-web/dist/modules/AssetRegistry/index.js') };
    // react-native-svg's entry pulls in native TurboModules, which the dev server's optimiser can't bundle.
    const svgWeb = { find: /^react-native-svg$/, replacement: path.resolve(here, 'stubs/svg.tsx') };
    cfg.resolve.alias = Array.isArray(alias) ? [...alias, ...Object.entries(extra).map(([find, replacement]) => ({ find, replacement })), svgWeb] : [...Object.entries({ ...(alias ?? {}), ...extra }).map(([find, replacement]) => ({ find, replacement })), svgWeb];
    return cfg;
  },
  core: { disableTelemetry: true },
};
export default config;
