/** Browser storage for a parsed VOD catalogue. localStorage is far too small for tens of thousands of titles, so this uses IndexedDB. */
const DB = 'orbit-vod';
const STORE = 'cache';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function readVodCache(name: string): Promise<string | null> {
  return ((await run('readonly', (s) => s.get(name))) as string | undefined) ?? null;
}
export async function writeVodCache(name: string, text: string): Promise<void> {
  await run('readwrite', (s) => s.put(text, name));
}
export async function deleteVodCache(name: string): Promise<void> {
  await run('readwrite', (s) => s.delete(name));
}
