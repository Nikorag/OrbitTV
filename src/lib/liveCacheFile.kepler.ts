import { KeplerFileSystem as FileSystem } from '@amazon-devices/kepler-file-system';

const path = (name: string) => `/data/${name}`; // Vega sandbox: /data is writable and persistent

/** A cached playlist + guide as text, or null if there is none (the read throws when the file is missing). */
export async function readLiveCacheText(name = 'orbit-live.json'): Promise<string | null> {
  try {
    return await FileSystem.readFileAsString(path(name), 'UTF-8');
  } catch {
    return null;
  }
}

export async function writeLiveCacheText(text: string, name = 'orbit-live.json'): Promise<void> {
  await FileSystem.writeStringToFile(path(name), text, 'UTF-8');
}

/** No delete call here: an empty file reads back as "no cache". */
export async function deleteLiveCacheFile(name: string): Promise<void> {
  try { await FileSystem.writeStringToFile(path(name), '', 'UTF-8'); } catch {}
}
