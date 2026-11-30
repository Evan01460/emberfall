// Builds maps in the background before they are needed: the hubs of the early game while the title screen is up, and the regions next to wherever you are.
import { getMap, hasMap, injectMap } from '../world.js';
/* global __MAP_WORKER__ */
const SRC = typeof __MAP_WORKER__ !== 'undefined' ? __MAP_WORKER__ : '';
let worker = null, dead = false; const asked = new Set();
function start() {
  if (worker || dead || !SRC || typeof Worker === 'undefined') return worker;
  try { worker = new Worker(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))); worker.onmessage = (e) => { const { id, m } = e.data; if (m) injectMap(id, m); }; worker.onerror = () => { dead = true; worker = null; }; }
  catch { dead = true; worker = null; }
  return worker;
}
export const START_MAPS = ['town', 'quarry', 'greenmeadow', 'gloomwood', 'ironhold', 'mistfen', 'saltmere', 'archive', 'sunscorch', 'frostpeak'];
export function prefetch(ids) {
  const want = ids.filter((id) => id && !hasMap(id) && !asked.has(id)); if (!want.length) return;
  const w = start(); if (!w) return; for (const id of want) asked.add(id); w.postMessage({ ids: want });
}
export const neighboursOf = (id) => { try { return getMap(id).portals.map((p) => p.to.map); } catch { return []; } };
