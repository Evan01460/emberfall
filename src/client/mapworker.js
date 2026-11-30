// Runs in a Web Worker: builds maps on a background thread and posts them back, so walking into a new region never freezes the game for a fifth of a second.
// It is the same world code as the main thread, so the result is identical (the world fingerprint in src/version.js is tested against it).
import { getMap } from '../world.js';
self.onmessage = (e) => {
  for (const id of e.data.ids) { try { postMessage({ id, m: getMap(id) }); } catch (err) { postMessage({ id, err: String(err) }); } }
};
