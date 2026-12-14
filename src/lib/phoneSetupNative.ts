import { NativeEventEmitter, NativeModules } from 'react-native';
import { native } from './launcherNative';

/** Can this device host the phone-setup page? Only the Android build can (see SetupServer.kt). */
export const phoneSetupAvailable = !!native?.startSetupServer;

/**
 * Start the phone-setup web server and call `onSaved` with the JSON each time the phone saves the form.
 * Resolves with the address to show as a QR code and a function that stops the server.
 */
export async function startPhoneSetup(page: string, onSaved: (json: string) => void): Promise<{ url: string; stop: () => void }> {
  if (!native?.startSetupServer) throw new Error('Phone setup is not available on this device');
  const sub = new NativeEventEmitter(NativeModules.OrbitLauncher).addListener('OrbitSetupSaved', (json: unknown) => onSaved(String(json)));
  try {
    const url = await native.startSetupServer(page);
    return { url, stop: () => { sub.remove(); native?.stopSetupServer(); } };
  } catch (e) {
    sub.remove();
    throw e;
  }
}
