import { KeplerFileSystem as FileSystem } from '@amazon-devices/kepler-file-system';

const CACHE_PATH = '/data/orbit-live.json'; // Vega sandbox: /data is writable and persistent

/** The cached playlist + guide as text, or null if there is none (the read throws when the file is missing). */
export async function readLiveCacheText(): Promise<string | null> {
  try {
    return await FileSystem.readFileAsString(CACHE_PATH, 'UTF-8');
  } catch {
    return null;
  }
}

export async function writeLiveCacheText(text: string): Promise<void> {
  await FileSystem.writeStringToFile(CACHE_PATH, text, 'UTF-8');
}
