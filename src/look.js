// WHAT A PLAYER LOOKS LIKE. Helmet, chestplate, leggings, boots and the weapon in hand are drawn on the character, and ring and charm give it their glow: the id
// of each equipped piece is sent along with the player as a short string (an index into the list of all gear), and the client draws that very piece from its own
// design (src/client/geardesign.js). Pure, shared by server and client.
import { ITEMS, ARCH, archOf, tierOf } from './data.js';

export const LOOK_SLOTS = ['head', 'chest', 'legs', 'feet', 'weapon', 'ring', 'charm'];
let IDS = null, INDEX = null;
const ids = () => { if (!IDS) { IDS = Object.keys(ITEMS).filter((k) => ITEMS[k].k === 'gear'); INDEX = new Map(IDS.map((k, i) => [k, i])); } return IDS; };
export const gearStyle = (id) => { const A = ARCH[archOf(id)]; return A?.style ?? (['robe', 'coat', 'mail', 'plate'].includes(archOf(id)) ? archOf(id) : /robe/.test(id) ? 'robe' : /plate|aegis/.test(id) ? 'plate' : /mail/.test(id) ? 'mail' : 'coat'); };
// "a3|1f|||k2|9z|": base-36 index of the item worn in each slot (empty = nothing)
export function lookOf(P) {
  ids();
  return LOOK_SLOTS.map((slot) => { const g = P.gear?.find((x) => x.uid === P.equip?.[slot]); if (!g || !INDEX.has(g.id)) return ''; return INDEX.get(g.id).toString(36); }).join('|');
}
export function parseLook(str) {
  const out = {}; if (!str) return out; const all = ids();
  str.split('|').forEach((part, i) => { if (!part) return; const id = all[parseInt(part, 36)]; if (!id) return; out[LOOK_SLOTS[i]] = { id, s: gearStyle(id), t: tierOf(id) ?? 'iron' }; });
  return out;
}
