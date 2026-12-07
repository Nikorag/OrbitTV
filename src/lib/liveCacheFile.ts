import { File, Paths } from 'expo-file-system';

const cacheFile = () => new File(Paths.cache, 'orbit-live.json');

/** The cached playlist + guide as text, or null if there is none. */
export async function readLiveCacheText(): Promise<string | null> {
  const f = cacheFile();
  return f.exists ? await f.text() : null;
}

export async function writeLiveCacheText(text: string): Promise<void> {
  const f = cacheFile();
  if (!f.exists) f.create();
  await f.write(text);
}
