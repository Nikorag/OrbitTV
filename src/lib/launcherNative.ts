import { NativeModules, Platform } from 'react-native';
import type { InstalledApp } from './apps';

/** The Android module that lists, draws and starts the TV's installed apps (see LauncherModule.kt). Absent on the web and in tests. */
export type Native = {
  getApps(): Promise<InstalledApp[]>;
  getIcon(id: string): Promise<string | null>;
  launch(id: string): Promise<boolean>;
  /** Starts the phone-setup web server (see SetupServer.kt); resolves with the address to show as a QR code. */
  startSetupServer(page: string): Promise<string>;
  stopSetupServer(): void;
  /** One outgoing TCP connection for the Home Assistant MQTT link (see TcpLink.kt). Events OrbitTcpData / OrbitTcpClosed carry the id. */
  tcpOpen(id: string, host: string, port: number): Promise<void>;
  tcpWrite(id: string, base64: string): Promise<void>;
  tcpClose(id: string): void;
};
export const native: Native | undefined = Platform.OS === 'android' ? NativeModules.OrbitLauncher : undefined;
