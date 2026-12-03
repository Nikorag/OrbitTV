// Native-only Expo modules that stories never exercise (no file system, no video decoding in the component library).
export class File { exists = false; }
export const Paths = { cache: '' };
export const createVideoPlayer = () => ({ play() {}, pause() {}, replace() {}, addListener: () => ({ remove() {} }) });
export const VideoView = () => null;
