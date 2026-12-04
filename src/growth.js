// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// GROWTH BEYOND LEVELS — three ways to get stronger (and to spend gold) that are not a level.
//
//   TRAINING   six disciplines, bought from Trainers with gold. A rank needs a level (5 x rank), so a low level cannot buy its way up; ranks are permanent.
//   BESTIARY   every monster family you hunt (hounds, golems, wyverns...) fills a page; each tier of a page means you hit that family harder and take less from it.
//   WORKSHOPS  Blacksmiths, Alchemists and Merchants can buy upgrades for their craft - a better anvil, a still, a bigger stall - that pay gold back in quality.
//
// None of it is free power: the balance model (units.js) assumes the EXPECTED player has done about half of it (expectedTrain / expectedBestiaryTier), so monsters are tuned
// for that player. Doing more is a bounded edge (about +15% of a stat on the best discipline), doing none is a bounded handicap. The numbers here are pure data + tiny functions: the
// server, the client window, the balance model and the tests all read the same table.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { ENEMIES, CLASSES } from './data.js';
import { clamp } from './rng.js';

const num = (v) => (Number.isFinite(+v) ? +v : 0);

// What a steady grinder earns: a straight line through the measured gold of the zone ladder (scripts/balance.mjs, 300 kills an hour). Prices of everything below are "hours of this".
export const GRIND_KILLS_PER_HOUR = 300;                              // a steady grinder: an ~8 s fight plus walking and finding the next monster (units.js and scripts/balance.mjs read this too)
const GOLD_LINE_KPH = 500;                                            // the zone ladder's gold was measured at 500 kills an hour (scripts/balance.mjs goldPerHour)
export const grindGoldPerHour = (lvl) => Math.round((GRIND_KILLS_PER_HOUR / GOLD_LINE_KPH) * (1700 + 1166 * (clamp(Math.round(lvl), 1, 100) - 1)));
export const grindGoldPerMinute = (lvl) => grindGoldPerHour(lvl) / 60;
const nice = (g) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, g))) - 1)); return Math.max(10, Math.round(g / m) * m); };   // two significant figures

// ── TRAINING ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const TRAIN_MAX = 20;
export const trainReqLevel = (rank) => 5 * rank;
// per: size of one rank. w: price weight (what the discipline is worth).
export const DISCIPLINES = [
  { id: 'might', name: 'Might', stat: 'atk', per: 0.008, w: 1.25, fmt: '+0.8% attack', blurb: 'Drill with the weights and the practice dummy: every blow lands a little heavier.' },
  { id: 'vigor', name: 'Vigor', stat: 'hp', per: 0.010, w: 1.1, fmt: '+1% max health', blurb: 'Long marches, cold baths and a hard bed. You simply take more to bring down.' },
  { id: 'guard', name: 'Guard', stat: 'def', per: 0.008, w: 1.1, fmt: '+0.8% defence', blurb: 'Parry drills and shield work against an instructor who does not hold back.' },
  { id: 'focus', name: 'Focus', stat: 'mp', per: 0.015, w: 0.55, fmt: '+1.5% max mana', blurb: 'Breathing, meditation and counting stars until the mind goes quiet.' },
  { id: 'precision', name: 'Precision', stat: 'crit', per: 0.0025, w: 0.9, fmt: '+0.25% critical chance', blurb: 'Finding the gap in the armour, again and again, until it is a habit.' },
  { id: 'swift', name: 'Swiftness', stat: 'move', per: 0.0035, w: 0.7, fmt: '+0.35% movement speed', blurb: 'Hill sprints with a sack of gravel on your back.' },
];
export const DISC = Object.fromEntries(DISCIPLINES.map((d) => [d.id, d]));
export const trainCost = (id, rank) => { const d = DISC[id]; if (!d || !(rank >= 1 && rank <= TRAIN_MAX)) return Infinity; return nice(grindGoldPerHour(trainReqLevel(rank)) * (0.16 + 0.032 * rank) * d.w); };
export const trainRank = (P, id) => clamp(Math.floor(num(P.train?.[id])), 0, TRAIN_MAX);
// The multipliers rtStats applies. Fractional ranks are fine (the balance model uses half-ranks for its expected player).
export function trainMods(P) {
  const t = P?.train, m = { atk: 1, def: 1, hp: 1, mp: 1, move: 1, crit: 0 };
  if (!t) return m;
  for (const d of DISCIPLINES) { const r = clamp(num(t[d.id]), 0, TRAIN_MAX); if (!r) continue; if (d.stat === 'crit') m.crit += d.per * r; else m[d.stat] += d.per * r; }
  return m;
}
// Buying a rank is the same transaction for Training and Workshops: the next rank needs the level, the gold, and a rank left to buy. `kind` says where the ranks live and what they cost.
const KINDS = {
  train: { store: 'train', max: () => TRAIN_MAX, req: (r) => trainReqLevel(r), cost: (id, r) => trainCost(id, r), rank: (P, id) => trainRank(P, id), def: (P, id) => DISC[id], none: 'There is no such discipline.', done: (d) => `${d.name} is already mastered.`, stat: ['trained', 'trainSpent'], text: (d, r) => `${d.name} rank ${r}: ${d.fmt} per rank.`, cant: (d, r, c) => `Rank ${r} of ${d.name} costs ${c}g.` },
  shop: { store: 'shop', max: () => WORKSHOP_MAX, req: (r) => workshopReqLevel(r), cost: (id, r) => workshopCost(id, r), rank: (P, id) => workshopRank(P, id), def: (P, id) => (WS[id]?.family === workshopFamily(P) ? WS[id] : null), none: 'That is not part of your trade.', done: (d) => `${d.name} is fully built.`, stat: ['built', 'buildSpent'], text: (d, r) => `${d.name} rank ${r}: ${d.fmt}.`, cant: (d, r, c) => `${d.name} rank ${r} costs ${c}g.` },
};
function check(kind, P, id) {
  const k = KINDS[kind], d = k.def(P, id); if (!d) return { ok: false, msg: k.none };
  const rank = k.rank(P, id); if (rank >= k.max()) return { ok: false, msg: k.done(d) };
  const need = k.req(rank + 1); if (P.level < need) return { ok: false, msg: `${d.name} rank ${rank + 1} needs level ${need}.` };
  const cost = k.cost(id, rank + 1); if (P.gilt < cost) return { ok: false, msg: k.cant(d, rank + 1, cost.toLocaleString('en-US')), cost };
  return { ok: true, cost, rank: rank + 1 };
}
function buy(kind, P, id) {
  const c = check(kind, P, id); if (!c.ok) return c;
  const k = KINDS[kind], d = k.def(P, id); P.gilt -= c.cost; (P[k.store] ??= {})[id] = c.rank;
  if (P.stats) { P.stats[k.stat[0]] = (P.stats[k.stat[0]] ?? 0) + 1; P.stats[k.stat[1]] = (P.stats[k.stat[1]] ?? 0) + c.cost; }
  return { ...c, msg: k.text(d, c.rank) };
}
// Can this player buy the next rank right now? (Where they stand is the server's business.)
export const trainCheck = (P, id) => check('train', P, id), trainBuy = (P, id) => buy('train', P, id);
// the ranks a level has unlocked (all the player is allowed to own so far) and the gold to buy them all, for the window's footer and for the tests
export const trainUnlocked = (lvl) => clamp(Math.floor(lvl / trainReqLevel(1)), 0, TRAIN_MAX);
export const trainTotalCost = (id, upTo = TRAIN_MAX) => { let s = 0; for (let r = 1; r <= upTo; r++) s += trainCost(id, r); return s; };

// ── BESTIARY ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// One page per creature family (the silhouette: hound, golem, wyvern...). A kill is worth 1 point, an elite 3, a boss 10.
export const BST_TIERS = [40, 160, 600, 2000, 6000];
export const BST_DEALT = 0.025, BST_TAKEN = 0.02;                 // per tier: damage dealt to the family, damage taken from it
export const BST_NAMES = ['Sighted', 'Studied', 'Known', 'Mastered', 'Lorekeeper'];
export const familyOf = (key) => ENEMIES[key]?.shape ?? null;
export const FAMILIES = [...new Set(Object.values(ENEMIES).map((e) => e.shape).filter(Boolean))].sort();
const FAMILY_SET = new Set(FAMILIES);
export const familyName = (f) => (f ? f[0].toUpperCase() + f.slice(1) : '?');
export const killPoints = (mob) => (mob?.boss ? 10 : mob?.elite ? 3 : 1);
export const bstTier = (pts) => { let t = 0; for (const n of BST_TIERS) if (pts >= n) t++; return t; };
export const bstPoints = (P, fam) => Math.max(0, Math.floor(num(P.bst?.[fam])));
export const bstTierOf = (P, key) => bstTier(bstPoints(P, familyOf(key)));
export const bstDealt = (P, key) => 1 + BST_DEALT * bstTierOf(P, key);
export const bstTaken = (P, key) => 1 - BST_TAKEN * bstTierOf(P, key);
// record one kill; returns {fam, tier, up} where `up` is set when it just reached a new tier
export function bstAdd(P, mob) {
  const fam = familyOf(mob.key); if (!fam) return null;
  const b = (P.bst ??= {}), before = bstTier(bstPoints(P, fam)); b[fam] = Math.min(1e9, bstPoints(P, fam) + killPoints(mob));
  const after = bstTier(b[fam]); return { fam, tier: after, up: after > before, pts: b[fam] };
}
export const bstSummary = (P) => { let seen = 0, tiers = 0, maxed = 0; for (const f of FAMILIES) { const t = bstTier(bstPoints(P, f)); if (bstPoints(P, f) > 0) seen++; tiers += t; if (t >= BST_TIERS.length) maxed++; } return { seen, total: FAMILIES.length, tiers, maxTiers: FAMILIES.length * BST_TIERS.length, maxed }; };

// ── WORKSHOPS ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const WORKSHOP_MAX = 10;
export const workshopReqLevel = (rank) => 10 * rank;
export const workshopUnlocked = (lvl) => clamp(Math.floor(lvl / workshopReqLevel(1)), 0, WORKSHOP_MAX);
export const WORKSHOPS = [
  { id: 'anvil', family: 'blacksmith', name: 'Master Anvil', w: 1.0, fmt: '+0.6% quality on everything you forge, and better odds on upgrades', perk: { weaponQ: 0.006, armorQ: 0.006, charmQ: 0.006 }, blurb: 'A heavier face, a truer horn: the metal sits still and takes the blow.' },
  { id: 'bellows', family: 'blacksmith', name: 'Great Bellows', w: 0.8, fmt: 'a wider sweet spot in the forge', perk: { sweet: 0.004 }, blurb: 'Even heat, held a heartbeat longer - the forge forgives more.' },
  { id: 'bath', family: 'blacksmith', name: 'Tempering Bath', w: 0.9, fmt: '+1.6% chance of an affix on forged gear', perk: { affix: 0.016 }, blurb: 'Oils, brines and a recipe your master never wrote down.' },
  { id: 'still', family: 'alchemist', name: 'Copper Still', w: 1.0, fmt: '+2.5% chance of an extra bottle', perk: { bottle: 0.025 }, blurb: 'Nothing is wasted: the second run gives one more vial.' },
  { id: 'alembic', family: 'alchemist', name: 'Glass Alembic', w: 0.8, fmt: 'brews are 0.6% less likely to burst', perk: { risk: 0.006 }, blurb: 'Clean glass, slow heat, and a lot fewer burnt eyebrows.' },
  { id: 'cauldron', family: 'alchemist', name: 'Runed Cauldron', w: 0.9, fmt: '+1.2% potency on every potion and flask', perk: { potion: 0.012 }, blurb: 'The runes hold the brew together long past the point it ought to fail.' },
  { id: 'stall', family: 'merchant', name: 'Larger Stall', w: 0.8, fmt: '+2 market listings', perk: { slots: 2 }, blurb: 'More shelf, more signboard, more chances.' },
  { id: 'ledger', family: 'merchant', name: 'Counting House', w: 1.0, fmt: '-0.25% market listing fee', perk: { fee: 0.0025 }, blurb: 'Clerks, abacus and a seat on the Exchange council.' },
  { id: 'parlour', family: 'merchant', name: 'Silver Parlour', w: 0.9, fmt: '+1 haggling bonus every 2 ranks', perk: { haggle: 0.5 }, blurb: 'Soft chairs and warm wine. Customers argue less when they are comfortable.' },
  { id: 'sign', family: 'merchant', name: 'Gilded Signboard', w: 1.0, fmt: '+1.5% from walk-in customers', perk: { customer: 0.015 }, blurb: 'Everyone in town knows whose shop it is.' },
];
export const WS = Object.fromEntries(WORKSHOPS.map((w) => [w.id, w]));
export const FAMILY_LABEL = { blacksmith: 'Smithy', alchemist: 'Laboratory', merchant: 'Trading House' };
export const workshopFamily = (P) => ({ blacksmith: 'blacksmith', soulsmith: 'blacksmith', alchemist: 'alchemist', transmuter: 'alchemist', merchant: 'merchant', broker: 'merchant', gilded: 'merchant' }[P?.classId] ?? CLASSES[P?.classId]?.craftFamily ?? null);
export const workshopRank = (P, id) => clamp(Math.floor(num(P.shop?.[id])), 0, WORKSHOP_MAX);
export const workshopsFor = (P) => { const f = workshopFamily(P); return f ? WORKSHOPS.filter((w) => w.family === f) : []; };
export const workshopCost = (id, rank) => { const w = WS[id]; if (!w || !(rank >= 1 && rank <= WORKSHOP_MAX)) return Infinity; return nice(grindGoldPerHour(workshopReqLevel(rank)) * (0.5 + 0.28 * rank) * w.w); };
// the perk keys loadout.perkOf() adds to a player's path perks
export function workshopPerks(P) {
  const out = {}; if (!P?.shop || !Object.keys(P.shop).length) return out;
  const f = workshopFamily(P); if (!f) return out;
  for (const w of WORKSHOPS) { if (w.family !== f) continue; const r = workshopRank(P, w.id); if (!r) continue; for (const [k, v] of Object.entries(w.perk)) out[k] = (out[k] ?? 0) + v * r; }
  return out;
}
export const workshopCheck = (P, id) => check('shop', P, id), workshopBuy = (P, id) => buy('shop', P, id);

// ── persistence ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Saved characters (and restored ones) go through this: unknown keys vanish, ranks are whole numbers inside their range.
export function ensureGrowth(P) {
  const train = {}; for (const d of DISCIPLINES) { const r = clamp(Math.floor(num(P.train?.[d.id])), 0, TRAIN_MAX); if (r) train[d.id] = r; }
  const bst = {}; if (P.bst && typeof P.bst === 'object') for (const [f, v] of Object.entries(P.bst)) if (FAMILY_SET.has(f)) { const n = clamp(Math.floor(num(v)), 0, 1e9); if (n) bst[f] = n; }
  const shop = {}; if (P.shop && typeof P.shop === 'object') for (const w of WORKSHOPS) { const r = clamp(Math.floor(num(P.shop[w.id])), 0, WORKSHOP_MAX); if (r) shop[w.id] = r; }
  P.train = train; P.bst = bst; P.shop = shop; return P;
}
// A restored character may not own more than its level has unlocked (the one place a record comes from outside the game's own rules).
export function capGrowth(P) {
  const capAt = (o, n) => { for (const k of Object.keys(o)) { o[k] = Math.min(o[k], n); if (!o[k]) delete o[k]; } };
  capAt(P.train, trainUnlocked(P.level)); capAt(P.shop, workshopUnlocked(P.level));
  return P;
}
