import { File, Paths } from 'expo-file-system';

/** `orbit-live.json` is the original single-playlist cache; it is now the 'default' source's file (see sources.ts), so an upgrade re-downloads nothing. */
const cacheFile = (name: string) => new File(Paths.cache, name);

/** A cached playlist + guide as text, or null if there is none. */
export async function readLiveCacheText(name = 'orbit-live.json'): Promise<string | null> {
  const f = cacheFile(name);
  return f.exists ? await f.text() : null;
}

export async function writeLiveCacheText(text: string, name = 'orbit-live.json'): Promise<void> {
  const f = cacheFile(name);
  if (!f.exists) f.create();
  await f.write(text);
}

export async function deleteLiveCacheFile(name: string): Promise<void> {
  const f = cacheFile(name);
  if (f.exists) f.delete();
}
