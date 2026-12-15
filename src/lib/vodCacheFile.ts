import { deleteLiveCacheFile, readLiveCacheText, writeLiveCacheText } from './liveCacheFile';

/** Where a parsed VOD catalogue is kept between runs: a file in the app's cache folder (the browser build uses IndexedDB, see vodCacheFile.web.ts). */
export const readVodCache = (name: string) => readLiveCacheText(name);
export const writeVodCache = (name: string, text: string) => writeLiveCacheText(text, name);
export const deleteVodCache = (name: string) => deleteLiveCacheFile(name);
