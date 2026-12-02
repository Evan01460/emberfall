// BALANCE REPORT — prints how fast the game hands out ore, gold and gear, so the numbers can be judged (and a test can keep them honest).
//   node scripts/balance.mjs [--json]
import { ITEMS, RECIPES, NODE_TYPES, ENEMIES, ZONES, TIERS, ARCH, MAX_LEVEL } from '../src/data.js';
import { WARES } from '../src/wares.js';
import { GOLD_RATE, WARE_MARKUP } from '../src/economy.js';
import { killsPerLevel, xpForLevel } from '../src/units.js';
import { paraNeed, PARAGON_MAX } from '../src/rules.js';
import { getMap } from '../src/world.js';

// assumptions for an efficient player (per hour of play)
const KILLS_PER_HOUR = 500, WALK_S_PER_NODE = 14, GATHER_HOURS_SHARE = 1;
export function oreRows() {
  const rows = [];
  for (const T of TIERS) { if (!T.ore) continue; const key = Object.keys(NODE_TYPES).find((k) => NODE_TYPES[k].item === T.ore); const nt = NODE_TYPES[key]; if (!nt) continue;
    const q = (nt.qty[0] + nt.qty[1]) / 2, secPerNode = nt.ms / 1000 + WALK_S_PER_NODE, orePerHour = (3600 / secPerNode) * q;   // limited by how many nodes there are (see nodesPerMap)
    const ingotsPerPiece = 4 * 2, oreForPiece = ingotsPerPiece * 2;
    rows.push({ tier: T.id, lvl: T.lvl, node: key, avgQty: q, gatherSec: nt.ms / 1000, respawnSec: nt.respawn, orePerHourIdeal: Math.round(orePerHour), oreForOnePiece: oreForPiece, minutesPerPiece: +((oreForPiece / orePerHour) * 60).toFixed(1) }); }
  return rows;
}
// ore per hour one player can really get from ONE region: the nodes there come back only every `respawn` seconds
export function regionOreCap() {
  const maps = Object.values(ZONES).filter((z) => !z.dungeon && !z.raid && !z.spire).map((z) => z.id), tot = {}, cnt = {};
  for (const id of maps) { try { const c = nodesPerMap(id); for (const [k, n] of Object.entries(c)) { tot[k] = (tot[k] ?? 0) + n; cnt[k] = (cnt[k] ?? 0) + 1; } } catch { /* a map that cannot be built here */ } }
  const out = {}; for (const [k, t] of Object.entries(tot)) { const nt = NODE_TYPES[k]; if (!nt || !/(_ore|^coal)$/.test(nt.item)) continue; const avgN = t / cnt[k], q = (nt.qty[0] + nt.qty[1]) / 2; out[k] = { nodes: +avgN.toFixed(1), orePerHour: Math.round((avgN * q * 3600) / nt.respawn) }; }
  return out;
}
export function nodesPerMap(mapId) { const m = getMap(mapId); const c = {}; for (const p of m.points) if (p.kind === 'node') c[p.node] = (c[p.node] ?? 0) + 1; return c; }
export function goldPerHour(level) {
  const zs = Object.values(ZONES).filter((z) => z.enemies?.length && Math.abs(z.lvl - level) <= 2); if (!zs.length) return 0; let g = 0, n = 0;
  for (const z of zs) for (const k of z.enemies) { const e = ENEMIES[k]; if (!e?.gold) continue; g += ((e.gold[0] + e.gold[1]) / 2) * GOLD_RATE; n++; }
  return Math.round((g / Math.max(1, n)) * KILLS_PER_HOUR);
}
export function shopRows() {
  const rows = []; for (const [key, w] of Object.entries(WARES)) for (const id of w.gear) { const it = ITEMS[id]; const gph = goldPerHour(w.level); rows.push({ key, town: w.town, level: w.level, item: it.n, slot: it.slot, price: it.v * WARE_MARKUP, hoursOfGold: gph ? +((it.v * WARE_MARKUP) / gph).toFixed(2) : null, power: (it.atk ?? 0) + (it.def ?? 0) * 2 + (it.hp ?? 0) / 4 }); }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('balance.mjs')) {
  const json = process.argv.includes('--json');
  const ore = oreRows(), shop = shopRows(), gold = [5, 15, 30, 50, 70, 90].map((l) => ({ level: l, goldPerHour: goldPerHour(l), killsToNext: Math.round(killsPerLevel(l)) }));
  if (json) console.log(JSON.stringify({ ore, shop: shop.slice(0, 20), gold })); else {
    console.log('ORE (ideal gathering, per hour):'); for (const r of ore) console.log(`  ${r.tier.padEnd(11)} lvl ${String(r.lvl).padStart(2)}  qty ${r.avgQty}  gather ${r.gatherSec.toFixed(1)}s  respawn ${r.respawnSec}s  ~${r.orePerHourIdeal}/h  one piece (${r.oreForOnePiece} ore) = ${r.minutesPerPiece} min`);
    console.log('ORE a region can give ONE player per hour (all its veins, respawn-limited):'); for (const [k, v] of Object.entries(regionOreCap())) console.log(`  ${k.padEnd(11)} ${String(v.nodes).padStart(5)} nodes/region  ->  ${v.orePerHour} ore/h  (= ${(v.orePerHour / 16).toFixed(1)} gear pieces' ore per hour)`);
    console.log('GOLD per hour of killing:'); for (const g of gold) console.log(`  level ${String(g.level).padStart(3)}  ${g.goldPerHour} g/h   (${g.killsToNext} kills to next level)`);
    const kx = xpForLevel(100) / killsPerLevel(100);   /* what one same-level kill is worth once xpSlow has done its work */ console.log('PARAGON (after level 100): same-level kills needed for a Paragon level'); for (const n of [0, 24, 49, 99]) console.log(`  Paragon ${String(n + 1).padStart(3)}  ${Math.round(paraNeed({ para: n }) / kx)} kills  (~${(paraNeed({ para: n }) / kx / (KILLS_PER_HOUR)).toFixed(1)} h of killing)`); console.log(`  all ${PARAGON_MAX} levels: +${PARAGON_MAX}% HP and damage`);
    const byLvl = {}; for (const r of shop) (byLvl[Math.min(100, Math.round(r.level / 10) * 10)] ??= []).push(r); console.log('SHOP gear (cheapest piece per town band): hours of gold at that level');
    for (const [l, rs] of Object.entries(byLvl).sort((a, b) => a[0] - b[0])) { const r = rs.filter((x) => x.hoursOfGold != null).sort((a, b) => a.hoursOfGold - b.hoursOfGold)[0]; if (r) console.log(`  ~lvl ${l}: ${r.item} ${r.price}g = ${r.hoursOfGold} h of gold, power ${Math.round(r.power)}`); }
  }
}
void RECIPES; void ARCH; void MAX_LEVEL;
