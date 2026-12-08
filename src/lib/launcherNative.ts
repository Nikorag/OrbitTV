import { NativeModules, Platform } from 'react-native';
import type { InstalledApp } from './apps';

/** The Android module that lists, draws and starts the TV's installed apps (see LauncherModule.kt). Absent on the web and in tests. */
export type Native = {
  getApps(): Promise<InstalledApp[]>;
  getIcon(id: string): Promise<string | null>;
  launch(id: string): Promise<boolean>;
};
export const native: Native | undefined = Platform.OS === 'android' ? NativeModules.OrbitLauncher : undefined;
