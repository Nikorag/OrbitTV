// Native-only Expo modules that component tests never exercise.
exports.File = class File { constructor() { this.exists = false; } };
exports.Paths = { cache: '' };
exports.createVideoPlayer = () => ({ play() {}, pause() {}, replace() {}, addListener() { return { remove() {} }; } });
