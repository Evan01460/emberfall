// BALANCE REPORT — prints how fast the game hands out ore, gold and gear, so the numbers can be judged (and a test can keep them honest).
//   node scripts/balance.mjs [--json]
import { ITEMS, RECIPES, NODE_TYPES, ENEMIES, ZONES, TIERS, ARCH, MAX_LEVEL } from '../src/data.js';
import { WARES } from '../src/wares.js';
import { GOLD_RATE, WARE_MARKUP } from '../src/economy.js';
import { killsPerLevel, xpForLevel } from '../src/units.js';
import { paraNeed } from '../src/rules.js';
import { getMap } from '../src/world.js';
import * as RU from '../src/rules.js';
import { rtStats, enemyStats, calFor, mobHitFor, calcDamage, expectedTier, expectedUp, typicalPower, HP_SCALE } from '../src/units.js';
import { fits } from '../src/data.js';
import * as GR from '../src/growth.js';
import { GRIND_KILLS_PER_HOUR } from '../src/growth.js';
import { expectedBestiaryTier, activityXp } from '../src/units.js';

// assumptions for an efficient player (per hour of play)
const REAL_KILLS_PER_HOUR = GRIND_KILLS_PER_HOUR, KILLS_PER_HOUR = 500, WALK_S_PER_NODE = 14, GATHER_HOURS_SHARE = 1;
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
// Gear vs enemies: how many hits a bare and a geared warrior survive, and how hard each hits back, per level and enemy role (the model is in src/units.js).
export function fightRows(levels = [3, 8, 14, 20, 28, 36, 44, 52, 60, 72, 84, 100]) {
  const SL = ['weapon', 'head', 'chest', 'legs', 'feet', 'ring', 'charm'];
  const mkP = (L, geared) => { const P = RU.newPlayer({ id: 'x', name: 'x', classId: 'warrior' }); P.level = L; const t = geared ? expectedTier(L) : null;
    if (t) for (const sl of SL) { let best = null, bs = -1; for (const [id, it] of Object.entries(ITEMS)) { if (!id.startsWith(`${t}_`) || it.slot !== sl || !fits(id, 'warrior')) continue; const sc = (it.atk ?? 0) * 3 + (it.def ?? 0) * 2 + (it.hp ?? 0) / 5; if (sc > bs) { bs = sc; best = id; } } if (best) RU.equip(P, RU.addGear(P, { id: best, q: 0.85, up: expectedUp(L) }).uid); }
    return rtStats(P); };
  const rows = [];
  for (const L of levels) {
    const z = Object.values(ZONES).find((q) => q.lvl >= L - 1 && q.enemies?.length && !q.dungeon && !q.raid && !q.spire); if (!z) continue;
    for (const role of ['mob', 'elite', 'boss']) {
      const key = role === 'mob' ? z.enemies[0] : role === 'elite' ? (z.elite ?? z.enemies[0]) : (z.boss ?? z.enemies[0]), lv = L + (role === 'mob' ? 0 : 2), st = enemyStats(key, lv, role), mob = { level: lv, role, atk: st.atk, atk0: st.atk, boss: role === 'boss', elite: role === 'elite' };
      const pw = typicalPower(lv) * (role === 'boss' ? 1.5 : role === 'elite' ? 1.3 : 1), one = (g) => { const p = mkP(L, g); return { hits: +(p.maxHp / (mobHitFor(mob, pw, p) * 1.3 * HP_SCALE)).toFixed(1), dealt: +calcDamage(100, p.atk, st.def, 1, 1).toFixed(0) / 100 }; };
      rows.push({ level: L, role, enemyHp: Math.round(st.maxHp * calFor(role, lv) * (role === 'elite' ? 1.8 : 1)), enemyDef: Math.round(st.def), bare: one(false), geared: one(true) });
    }
  }
  return rows;
}
if (process.argv[1] && process.argv[1].endsWith('balance.mjs')) {
  const json = process.argv.includes('--json');
  const ore = oreRows(), shop = shopRows(), gold = [5, 15, 30, 50, 70, 90].map((l) => ({ level: l, goldPerHour: goldPerHour(l), killsToNext: Math.round(killsPerLevel(l)) }));
  if (json) console.log(JSON.stringify({ ore, shop: shop.slice(0, 20), gold })); else {
    console.log('ORE (ideal gathering, per hour):'); for (const r of ore) console.log(`  ${r.tier.padEnd(11)} lvl ${String(r.lvl).padStart(2)}  qty ${r.avgQty}  gather ${r.gatherSec.toFixed(1)}s  respawn ${r.respawnSec}s  ~${r.orePerHourIdeal}/h  one piece (${r.oreForOnePiece} ore) = ${r.minutesPerPiece} min`);
    console.log('ORE a region can give ONE player per hour (all its veins, respawn-limited):'); for (const [k, v] of Object.entries(regionOreCap())) console.log(`  ${k.padEnd(11)} ${String(v.nodes).padStart(5)} nodes/region  ->  ${v.orePerHour} ore/h  (= ${(v.orePerHour / 16).toFixed(1)} gear pieces' ore per hour)`);
    console.log('FIGHTS (warrior): hits survived / damage factor dealt, bare vs geared (best tier makeable at that level, +expected upgrades)'); for (const r of fightRows()) console.log(`  lvl ${String(r.level).padStart(3)} ${r.role.padEnd(5)} hp ${String(r.enemyHp).padStart(6)} def ${String(r.enemyDef).padStart(3)}   bare ${String(r.bare.hits).padStart(5)} hits, hits for ${r.bare.dealt.toFixed(2)}x   geared ${String(r.geared.hits).padStart(5)} hits, hits for ${r.geared.dealt.toFixed(2)}x`);
    { let cum = 0; const rows = []; for (let l = 1; l < 100; l++) { const k = killsPerLevel(l); cum += k / REAL_KILLS_PER_HOUR; if (l % 10 === 0 || l === 1 || l === 5) rows.push(`  level ${String(l).padStart(3)} -> ${String(l + 1).padStart(3)}: ${String(Math.round(k)).padStart(4)} kills (${(k / REAL_KILLS_PER_HOUR * 60).toFixed(0)} min)   total so far ${cum.toFixed(1)} h`); }
      console.log(`PACING (about ${REAL_KILLS_PER_HOUR} kills an hour: an ~8 s fight plus walking and finding the next monster; no quests, no group play):`); for (const r of rows) console.log(r); }
    console.log('GOLD per hour of killing:'); for (const g of gold) console.log(`  level ${String(g.level).padStart(3)}  ${g.goldPerHour} g/h   (${g.killsToNext} kills to next level)`);
    const kx = xpForLevel(100) / killsPerLevel(100);   /* what one same-level kill is worth once xpSlow has done its work */ console.log('PARAGON (after level 100): same-level kills needed for a Paragon level'); for (const n of [0, 24, 49, 99]) console.log(`  Paragon ${String(n + 1).padStart(3)}  ${Math.round(paraNeed({ para: n }) / kx)} kills  (~${(paraNeed({ para: n }) / kx / (KILLS_PER_HOUR)).toFixed(1)} h of killing)`); console.log('  no last level: each costs ~8,000 more XP than the one before (+1% HP and damage each)');
    console.log('GROWTH beyond levels (src/growth.js): what a rank costs in hours of a grinder\'s gold, and what the model expects of the hero at each level');
    for (const L of [10, 30, 50, 75, 100]) { const r = Math.min(GR.TRAIN_MAX, Math.max(1, GR.trainUnlocked(L))), gph = GR.grindGoldPerHour(L); console.log(`  level ${String(L).padStart(3)}  ${GR.trainUnlocked(L)} ranks unlocked (model: ${(GR.trainUnlocked(L) / 2).toFixed(1)} each)  rank ${r} Might ${GR.trainCost('might', r).toLocaleString('en-US')}g = ${(GR.trainCost('might', r) / gph).toFixed(2)} h  ·  bestiary tier expected ${expectedBestiaryTier(L).toFixed(1)}  ·  Anvil rank ${Math.max(1, Math.floor(L / 10))} ${GR.workshopCost('anvil', Math.max(1, Math.floor(L / 10))).toLocaleString('en-US')}g  ·  a 14 min dungeon pays ${activityXp(L, 14)} XP`); }
    console.log(`  the whole Training tree costs ${GR.DISCIPLINES.reduce((a, d) => a + GR.trainTotalCost(d.id), 0).toLocaleString('en-US')}g`);
    const byLvl = {}; for (const r of shop) (byLvl[Math.min(100, Math.round(r.level / 10) * 10)] ??= []).push(r); console.log('SHOP gear (cheapest piece per town band): hours of gold at that level');
    for (const [l, rs] of Object.entries(byLvl).sort((a, b) => a[0] - b[0])) { const r = rs.filter((x) => x.hoursOfGold != null).sort((a, b) => a.hoursOfGold - b.hoursOfGold)[0]; if (r) console.log(`  ~lvl ${l}: ${r.item} ${r.price}g = ${r.hoursOfGold} h of gold, power ${Math.round(r.power)}`); }
  }
}
void RECIPES; void ARCH; void MAX_LEVEL;
