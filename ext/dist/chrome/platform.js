// Browser API shim shared by both builds: Firefox exposes `browser`, Chromium exposes `chrome`.
// Both return promises for the extension APIs used here (Chrome MV3 + Firefox 112+).
export const api = globalThis.browser ?? globalThis.chrome;
export const isFirefox = typeof globalThis.browser !== 'undefined';
