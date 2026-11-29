// ─────────────────────────────────────────────────────────────────────────────
// IMBUING — a Blacksmith adds extra stats to a piece they are tempering: one slot opens for every five levels of tempering (+5, +10 ... +25, so up to five;
// a unique or legendary piece has one more). What the smith can do depends on their level:
//   under 20   the metal decides: one stat, at random
//   20 - 49    the smith picks one of three stats the piece offers for that slot
//   50 and up  the smith picks ANY stat that suits the piece - and the work is finer (stronger stats)
// Each imbue costs ingots of the piece's own metal and a little coal; the strength depends on the smith's level. A stat can only be imbued once per piece.
// The numbers are kept below the effects an Alchemist's essence gives, so a piece with five imbues is strong but not a replacement for a good base.
// Pure data + helpers, shared by server and client. Stored on a piece as `imb: [{ s: stat, v: base value }]`; flat stats scale with the metal like every flat bonus.
// ─────────────────────────────────────────────────────────────────────────────
export const MAX_IMBUES = 5;
// stat -> [base value at full strength, label, slots it can go on]
export const IMBUE_STATS = {
  atk:     { v: 4.5,   name: 'Attack',       slots: ['weapon', 'ring'],                      flat: true },
  def:     { v: 3.5,   name: 'Defence',      slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring'], flat: true },
  hp:      { v: 22,    name: 'Max HP',       slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring', 'weapon'], flat: true },
  mp:      { v: 18,    name: 'Max mana',     slots: ['weapon', 'head', 'chest', 'charm', 'ring'], flat: true },
  crit:    { v: 0.035, name: 'Crit chance',  slots: ['weapon', 'ring', 'charm'], pct: true },
  dmg:     { v: 0.045, name: 'Damage',       slots: ['weapon', 'ring', 'charm'], pct: true },
  power:   { v: 0.05,  name: 'Skill power',  slots: ['weapon', 'head', 'ring', 'charm'], pct: true },
  ls:      { v: 0.02,  name: 'Lifesteal',    slots: ['weapon'], pct: true },
  stun:    { v: 0.03,  name: 'Stun chance',  slots: ['weapon'], pct: true },
  thorns:  { v: 0.05,  name: 'Reflect',      slots: ['head', 'chest', 'legs', 'feet'], pct: true },
  regen:   { v: 0.004, name: 'HP per second', slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring'], pct: true, dp: 1 },
  mpOnHit: { v: 1,     name: 'Mana per hit', slots: ['weapon', 'ring', 'charm'], int: true },
  spd:     { v: 1,     name: 'Speed',        slots: ['feet', 'legs', 'charm', 'ring'], int: true },
};
const fitsSlot = (stat, slot) => IMBUE_STATS[stat]?.slots.includes(slot);
export const statsFor = (slot) => Object.keys(IMBUE_STATS).filter((s) => fitsSlot(s, slot));
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const imbueSlots = (g, unique = false, up = g?.up ?? 0) => Math.min(MAX_IMBUES, Math.floor((up ?? 0) / 5) + (unique ? 1 : 0));
export const imbueMode = (smithLevel) => (smithLevel >= 50 ? 'any' : smithLevel >= 20 ? 'pick3' : 'random');
// strength of the work: 0.75 at smith level 1 up to 1.15 at level 100
export const imbueStrength = (smithLevel) => 0.75 + 0.4 * Math.min(1, Math.max(0, smithLevel) / 100);
// the stats offered for slot number `idx` of this piece (the same every time you look, so you cannot re-roll by reopening the window)
export function imbueOptions(g, slot, idx, smithLevel) {
  const have = new Set((g.imb ?? []).map((b) => b.s)), pool = statsFor(slot).filter((s) => !have.has(s)); if (!pool.length) return [];
  const mode = imbueMode(smithLevel); if (mode === 'any') return pool;
  const seed = hash(`${g.uid ?? g.id}/${g.id}/${idx}`), order = pool.map((s, i) => [s, hash(`${seed}/${s}`) + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return mode === 'random' ? order.slice(0, 1) : order.slice(0, 3);
}
// the cost of imbuing slot `idx`: ingots of the piece's metal, and coal
export const imbueCost = (ing, idx) => ({ [ing]: 2 + idx * 2, coal: 3 + idx });
export const imbueFee = (idx) => 150 * (idx + 1) * (idx + 1);
export const imbueValue = (stat, smithLevel) => { const d = IMBUE_STATS[stat]; const v = d.v * imbueStrength(smithLevel); return d.int ? Math.max(1, Math.round(v)) : +v.toFixed(4); };
export function imbueText(b, k = 1) {
  const d = IMBUE_STATS[b.s]; if (!d) return '';
  if (d.flat) return `+${Math.round(b.v * k)} ${d.name.toLowerCase()}`; if (d.int) return `+${b.v} ${d.name.toLowerCase()}`;
  return `+${(b.v * 100).toFixed(d.dp ?? 0)}% ${d.name.toLowerCase()}`;
}
