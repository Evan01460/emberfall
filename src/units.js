// Player & enemy stat derivation for real-time combat, plus loot rules.
import { CLASSES, ENEMIES, ITEMS, AFFIXES, TIERS, qualityStatMult, MAX_LEVEL, FIT_BONUS, fits, HP_SCALE } from './data.js';
import { clamp } from './rng.js';
import { modsOf, statusOf } from './loadout.js';
import { sumGearFx } from './custom.js';
import { flatScale } from './gearscale.js';
import { UX } from './uniques.js';
import { setBonuses } from './raidsets.js';
import { IMBUE_STATS } from './imbue.js';
import { upMult } from './upgrade.js';
import { SLOTS } from './gearsets.js';
import { GOLD_RATE } from './economy.js';
import { trainMods, trainUnlocked, DISCIPLINES, BST_TIERS, BST_DEALT, BST_TAKEN, GRIND_KILLS_PER_HOUR } from './growth.js';

export { MAX_LEVEL, HP_SCALE };
// Beyond level 30 each level takes progressively longer, so the road to 100 is a real journey.
export const xpForLevel = (lvl) => Math.round(40 * Math.pow(lvl, 1.55) * (lvl > 30 ? 1 + (lvl - 30) * 0.12 : 1));
// ── how fast levels come from fighting ────────────────────────────────────────────────────────────────────────────────────────────────────
// An old-MMO curve: kills per level grow almost exponentially. Kills of same-level monsters needed to REACH a level, in total: ~270 for level 30,
// ~900 for level 50, ~3,200 for level 75 and ~15,000 for level 100 (the last level alone is about 1,100 kills). KILL_XP is what one same-level monster
// pays on average (measured from the monster table); every combat reward is scaled by xpSlow(), which is "the XP that level needs" divided by
// "kills we want" x "what a kill pays".
const KILL_XP = [[1, 22], [5, 59], [9, 190], [16, 700], [25, 1985], [34, 3597], [40, 4604], [46, 6137], [55, 8439], [67, 11595], [75, 14722], [84, 18610], [92, 21705], [100, 25152]];
const KILLS_BASE = [[1, 5.5], [30, 25.8], [50, 69], [75, 222], [88, 608], [100, 1592]];
// The long road: kills per level are the old curve stretched by PACE - 1.8x at level 1 rising to ~9x around level 50 and easing back to 4x at 100. At a steady 300 kills an hour
// that is about 1,200 kills (4 h) to level 30, ~9,000 (30 h of pure grinding, "days" of real play) to level 50, and several hundred hours to 100. Fights are 7-10 s, so the first levels
// still come in minutes; the long middle is padded with things to do (activityXp: dungeons, raids, region goals, bounties and requests pay 1.5x what the same minutes of grinding would), and
// with growth that is not a level at all - Training, the Bestiary and Workshops (src/growth.js).
const PACE_T = [[1, 1.8], [10, 3.2], [30, 6.2], [50, 9.2], [75, 6.8], [100, 4.0]];
// the table segment a level falls in, and how far along it (shared by the linear PACE and the log-space tables)
const segment = (T, lvl) => { const L = clamp(lvl, 1, 100); let i = 1; while (i < T.length - 1 && T[i][0] < L) i++; const [l0, x0] = T[i - 1], [l1, x1] = T[i]; return [x0, x1, (L - l0) / (l1 - l0)]; };
export const PACE = (lvl) => { const [x0, x1, f] = segment(PACE_T, lvl); return x0 + (x1 - x0) * f; };
const KILLS = KILLS_BASE.map(([l, k]) => [l, k * PACE(l)]);
const lerpLog = (T, lvl) => { const [x0, x1, f] = segment(T, lvl); return Math.exp(Math.log(x0) + (Math.log(x1) - Math.log(x0)) * f); };
export const killXpAt = (lvl) => lerpLog(KILL_XP, lvl);
export const killsPerLevel = (lvl) => lerpLog(KILLS, lvl);
export const xpSlow = (lvl) => Math.min(3, xpForLevel(clamp(Math.round(lvl), 1, 100)) / (killsPerLevel(lvl) * killXpAt(lvl)));
// Activities (dungeons, raids, region goals, bounties, requests) pay "minutes of grinding x VARIETY": the XP a steady grinder earns per minute at that level, times 1.5.
// So a 12 minute dungeon is worth ~18 minutes of kills - variety is faster than the grind, but never by an order of magnitude, however long the road gets.
export { GRIND_KILLS_PER_HOUR };
export const VARIETY = 1.5;
export const grindXpPerMinute = (lvl) => xpForLevel(clamp(Math.round(lvl), 1, 100)) * (GRIND_KILLS_PER_HOUR / 60) / killsPerLevel(lvl);
export const activityXp = (lvl, minutes) => Math.max(1, Math.round(grindXpPerMinute(lvl) * minutes * VARIETY));

export function gearBonuses(gearList, classId = null) {
  const b = { atk: 0, def: 0, hp: 0, mp: 0, spd: 0, dmg: 0, power: 0, wtype: null, crit: 0, ls: 0, thorns: 0, regen: 0, mpOnHit: 0, slowOnHit: 0, stun: 0 };
  for (const g of gearList) {
    if (!g) continue;
    const it = ITEMS[g.id], m = qualityStatMult(g.q);
    const f = classId && fits(g.id, classId) ? 1 + FIT_BONUS : 1;                // gear made for your class is 10% stronger
    const um = upMult(g.up);                                                      // an upgraded piece (+0..+99) is stronger in attack, defence and health
    b.atk += (it.atk ?? 0) * m * f * um; b.def += (it.def ?? 0) * m * f * um; b.hp += (it.hp ?? 0) * m * f * um; b.crit += it.crit ?? 0;
    b.mp += (it.mp ?? 0) * m * f; b.spd += Math.floor((it.spd ?? 0) * m);
    if (it.wtype) b.wtype = it.wtype;
    const fk = flatScale(g.id); sumGearFx(g.fx, b, fk); sumGearFx(g.ench, b, fk);
    if (g.imb) for (const x of g.imb) { const d = IMBUE_STATS[x.s]; if (d) b[x.s] = (b[x.s] ?? 0) + x.v * (d.flat ? fk : 1); }   // a Blacksmith's imbues
    if (it.ux) for (const x of it.ux) { const d = UX[x]; if (d) for (const [k, v] of Object.entries(d.mods)) b[k] = (b[k] ?? 0) + v * (k === 'atk' || k === 'def' || k === 'hp' || k === 'mp' ? fk : 1); }   // a unique's built-in effects
    const af = g.affix && AFFIXES.find((a) => a.id === g.affix);
    if (af) { b.dmg += af.dmg ?? 0; b.mp += (af.mp ?? 0) * fk; b.power += af.power ?? 0; b.def += (af.def ?? 0) * fk; b.hp += (af.hp ?? 0) * fk; }
  }
  for (const mods of setBonuses(gearList, ITEMS)) for (const [k, v] of Object.entries(mods)) b[k] = (b[k] ?? 0) + v;   // wearing 2 / 4 pieces of one raid set
  return b;
}
export const equippedGear = (P) => SLOTS.map((s) => P.gear.find((g) => g.uid === P.equip[s]) ?? null);

// Everything the real-time simulation needs to know about a player's combat strength.
export function rtStats(P) {
  const cls = CLASSES[P.classId], b = gearBonuses(equippedGear(P), P.classId), L = P.level, m = modsOf(P), st = statusOf(P), par = 1 + (P.para ?? 0) * 0.01, tm = trainMods(P);   // Paragon levels (rules.js): +1% HP and damage each, with no ceiling (each one costs more than the last)
  return {
    maxHp: Math.round((cls.hp + (L - 1) * cls.hpPer + b.hp) * m.hp * HP_SCALE * par * tm.hp),
    maxMp: Math.round((60 + 6 * (L - 1) + b.mp) * m.mp * tm.mp),
    atk: (cls.atk + 2 * (L - 1) + b.atk) * m.atk * tm.atk,
    def: (cls.def + 1.5 * (L - 1) + b.def) * m.def * tm.def,
    dmgMult: (1 + b.dmg + b.power * 0.08) * m.dmg * (1 + Math.max(0, L - 30) * 0.03) * par,   // past level 30 you hit harder with every level, keeping fights a sensible length against the tougher monsters
    wtype: b.wtype, move: ((cls.move ?? 1) + b.spd * 0.04) * m.move * tm.move,
    mpRegen: (cls.mpRegen ?? 1.2) * m.mpRegen, taintImmune: !!cls.taintImmune,
    passives: cls.passives ?? [], status: st, lifesteal: b.ls, crit: b.crit + tm.crit, thorns: b.thorns, regen: b.regen, mpOnHit: b.mpOnHit, slowOnHit: Math.round(b.slowOnHit), stunChance: b.stun,
  };
}

// Your hit on a target, and a monster's hit on you, share one formula with NO ceiling and no floor. Up to stat 70 it is the original (+3% per point of
// attack over defence). Above 70 the stats are compared by their ratio instead of their difference (a point is worth less when the numbers are bigger):
// each doubling of attack over defence adds about the same, forever, so more attack is always more damage and more defence always takes more off.
// Beating the target's defence multiplies (1 + x); being below it divides (1 / (1 - x)), so a weak hit never reaches zero and nothing is clipped.
const statLog = (v) => (v <= 70 ? v : 70 + 70 * Math.log(v / 70));
export const dmgFactor = (atk, def) => { const x = 0.03 * (statLog(Math.max(0, atk)) - statLog(Math.max(0, def))); return x >= 0 ? 1 + x : 1 / (1 - x); };
export function calcDamage(power, atk, def, res = 1, mult = 1) { return Math.max(1, Math.round(power * dmgFactor(atk, def) * res * mult)); }

// What a monster's hit does to a player, when the attacker is only known by its numbers (shades, tests). Monsters themselves use mobHitFor() below.
export function mobHit(power, atk, def) { return Math.max(1, Math.round(power * dmgFactor(atk, def))); }

// ═══ Gear-aware enemy balance ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
// Enemies are built for the player who is EXPECTED to meet them: someone of the monster's level wearing the best tier they could have made by then
// (a little behind the level, mid-range upgrades). Early on that expected player is a bare one (the first zones must be playable without gear, gear
// only makes them easier); from about level 50 on it is the fully geared one, so a late-game monster is balanced for gear and a player without it is
// in real trouble. In between the two blend. A monster's role (ordinary / elite / boss) sets how many of its hits that expected player can take.
const REF_CLASSES = ['warrior', 'mage', 'archer'], GEAR_SLOTS = ['weapon', 'head', 'chest', 'legs', 'feet', 'ring', 'charm'];
const bestPiece = new Map();
function pieceFor(tier, slot, cls) {
  const k = `${tier}|${slot}|${cls}`; if (bestPiece.has(k)) return bestPiece.get(k);
  let best = null, bs = -1; for (const [id, it] of Object.entries(ITEMS)) { if (!id.startsWith(`${tier}_`) || it.slot !== slot || !fits(id, cls)) continue; const sc = (it.atk ?? 0) * 3 + (it.def ?? 0) * 2 + (it.hp ?? 0) / 5; if (sc > bs) { bs = sc; best = id; } }
  bestPiece.set(k, best); return best;
}
export const expectedTier = (L) => [...TIERS].filter((t) => t.lvl <= L - 3).pop()?.id ?? null;     // what a player of level L has had time to make
export const expectedUp = (L) => Math.floor(L / 4);                     // (the forge itself stops at +99)
export const expectedParagon = (L) => Math.max(0, Math.round((L - 100) * 1.5));   // past level 100 the expected player has been earning Paragon levels
// Growth that is not a level (growth.js). The expected player has bought about half of the Training their level allows, and has hunted the creatures of the road long enough to know them.
export const expectedTrainShare = 0.5;
export const expectedTrain = (L) => { const r = trainUnlocked(L) * expectedTrainShare, o = {}; for (const d of DISCIPLINES) o[d.id] = r; return o; };
let cumKills = null;
const cumulativeKills = (L) => { if (!cumKills) { cumKills = [0, 0]; for (let l = 1; l <= 100; l++) cumKills[l + 1] = cumKills[l] + killsPerLevel(l); } return cumKills[clamp(Math.round(L), 1, 100)]; };
export const ACTIVE_FAMILIES = 12;                                    // about this many creature families make up the road so far
export const expectedBestiaryTier = (L) => { const pts = cumulativeKills(L) / ACTIVE_FAMILIES; let t = 0; for (let i = 0; i < BST_TIERS.length; i++) { const lo = i ? BST_TIERS[i - 1] : 0; if (pts >= BST_TIERS[i]) t = i + 1; else { t += clamp((pts - lo) / (BST_TIERS[i] - lo), 0, 1); break; } } return t; };
export const expectedTaken = (L) => 1 - BST_TAKEN * expectedBestiaryTier(L);
export const expectedDealt = (L) => 1 + BST_DEALT * expectedBestiaryTier(L);
const refSide = new Map();
function refStatsAt(L, geared) {
  const tier = geared ? expectedTier(L) : null, k = `${L}|${tier}`; if (refSide.has(k)) return refSide.get(k);
  let hp = 0, atk = 0, def = 0, dm = 0;
  for (const cls of REF_CLASSES) {
    const P = { classId: cls, level: Math.min(L, MAX_LEVEL), para: geared ? expectedParagon(L) : 0, train: expectedTrain(L), gear: [], equip: {} };
    if (tier) GEAR_SLOTS.forEach((sl, i) => { const id = pieceFor(tier, sl, cls); if (id) { P.gear.push({ uid: i + 1, id, q: 0.85, up: expectedUp(L), affix: null }); P.equip[sl] = i + 1; } });
    const r = rtStats(P); hp += r.maxHp; atk += r.atk; def += r.def; dm += r.dmgMult;
  }
  const o = { hp: hp / 3, atk: atk / 3, def: def / 3, dmgMult: dm / 3 }; refSide.set(k, o); return o;
}
// how much of the gear the expected player of this level wears: nothing up to level 6, all of it from level 50
export const gearReliance = (L) => { const t = clamp((L - 6) / 44, 0, 1); return t * t * (3 - 2 * t); };
const refCache = new Map();
export function refPlayer(L) {
  L = Math.max(1, Math.round(L)); if (refCache.has(L)) return refCache.get(L);
  const n = refStatsAt(L, false), g = refStatsAt(L, true), r = gearReliance(L), mix = (a, b) => a + (b - a) * r;
  const o = { hp: mix(n.hp, g.hp), atk: mix(n.atk, g.atk), def: mix(n.def, g.def), dmgMult: mix(n.dmgMult, g.dmgMult), r, naked: n, geared: g }; refCache.set(L, o); return o;
}
export const ROLES = { mob: { hits: 1, hp: 1, def: 1 }, elite: { hits: 0.8, hp: 1, def: 1.04 }, boss: { hits: 0.7, hp: 1, def: 1.08 } };
export const roleOf = (d, role) => role ?? (d?.tough >= 2.45 ? 'boss' : d?.tough ? 'elite' : 'mob');
// How many of its ordinary hits the expected player takes before falling: 12 in the first zones, 26 from level 60 on (fewer for elites and bosses, whose hits are bigger anyway).
export const hitsToKill = (role, L) => (12 + 14 * clamp((L - 1) / 59, 0, 1)) * ROLES[role].hits;
// a typical move's power at a level, so a boss's bigger moves hit proportionally harder than an ordinary monster's
export const typicalPower = (L) => 9 + 0.21 * L;
// boss hazards were authored with powers around 24-33 at every level; scaled so that they hit about like a boss's own big move at that level
export const hazardScale = (L) => Math.max(0.4, typicalPower(L ?? 60) / 30) * 1.4;
// an enemy's defence: never below its old value, and from the mid-game it is a wall that only the attack of real gear gets through
const defShare = (L) => 0.3 + 0.3 * clamp((L - 15) / 65, 0, 1);
// Measured fight length (scripts/fightsim.mjs: the median base-class variant in the gear the model expects, on a monster of its own level) set against what a fight should take:
// about 7-10 s for an ordinary monster, half a minute to a minute for an elite, two to three minutes for a boss. Each entry is the factor that brings the measured fights there.
// Only the standing world (zone spawns, dungeon floors) uses it; raid bosses, summons and help-request fights keep their own, group-sized numbers.
export const CAL_LEVELS = [1, 5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100];
export const HP_CAL = {
  mob: [0.85, 0.95, 2.123, 1.162, 1.081, 0.35, 0.324, 0.233, 0.426, 0.411, 0.574, 0.679, 0.582, 0.66],
  elite: [0.375, 0.09, 0.43, 0.251, 0.21, 0.08, 0.089, 0.064, 0.103, 0.121, 0.147, 0.167, 0.173, 0.163],
  boss: [1.0, 1.0, 1.656, 1.042, 1.0, 0.367, 0.342, 0.26, 0.422, 0.488, 0.595, 0.674, 0.714, 0.65],
};
export function calFor(role, L) {
  const t = HP_CAL[role] ?? HP_CAL.mob; L = clamp(L, 1, 100); let i = 0; while (i < CAL_LEVELS.length - 2 && L > CAL_LEVELS[i + 1]) i++;
  const a = CAL_LEVELS[i], b = CAL_LEVELS[i + 1], f = clamp((L - a) / (b - a), 0, 1); return t[i] + (t[i + 1] - t[i]) * f;
}
export function enemyStats(key, level, role) {
  const d = ENEMIES[key], rl = roleOf(d, role), ref = refPlayer(level);
  const s = (2.1 + 0.3 * (Math.min(level, 33) - 1) + 0.08 * Math.max(0, level - 33)) * (d.tough ?? 1), t = d.tough ? 4 : 0;   // health grows more slowly past level 33
  const defOld = d.def + 0.7 * (level - 1) + t, def = Math.max(defOld, defShare(level) * ref.atk * ROLES[rl].def);
  // the expected player must need about as long to kill it as before, whatever its new defence does to his damage
  const adj = dmgFactor(ref.atk, def) / Math.min(2.2, Math.max(0.4, 1 + (ref.atk - defOld) * 0.03));   // (the old, clipped formula is only the yardstick: how long the fight used to take)
  return { maxHp: Math.round(d.hp * s * Math.max(0.2, adj)), atk: d.atk + level + t, def, speed: d.speed, role: rl };
}
// A monster's hit on a player, in the old attacker-side units (callers multiply by MOB_DMG, hurtPlayer by HP_SCALE). The size of the hit is a share of the expected player's health;
// the player's real defence moves it up or down around that, so gear matters: the same hit is ~5x more dangerous for a bare late-game player.
export const MOB_DMG_NOMINAL = 1.3;
export function mobHitFor(mob, power, rt) {
  const L = mob?.level; if (!L || mob.shadeOf) return mobHit(power, mob?.atk ?? 10, rt.def);
  const ref = refPlayer(L), rl = mob.role ?? (mob.boss ? 'boss' : mob.elite ? 'elite' : 'mob');
  const mit = (x) => 1 / (1 + Math.max(0, x) / (ref.def + 1)), ratio = mit(rt.def) / mit(ref.def);
  const up = mob.atk0 ? Math.max(0.1, mob.atk / mob.atk0) : 1;                                // enrage, heroic and raid tuning move the atk of a live monster
  const pool = Math.sqrt(ref.hp * Math.max(1, rt.maxHp));                                      // half of it follows your own health, so robes and plate are not worlds apart
  const hpDmg = (pool / hitsToKill(rl, L)) * (power / typicalPower(L)) * ratio * up;
  return Math.max(1, hpDmg / (HP_SCALE * MOB_DMG_NOMINAL * expectedTaken(L)));   // (a hit is sized for the player who has met this family before; a stranger to it takes a little more)
}
export function shadeStats(P, level) {
  const st = rtStats(P), cls = CLASSES[P.classId];
  return { maxHp: Math.round((st.maxHp / HP_SCALE + 20) * 1.35), atk: st.atk + 6, def: st.def + 4, speed: 2.6 + (cls.move ?? 1) * 0.5 };
}

export const enemyLevel = (zone, playerLevel) => Math.max(zone.lvl, Math.min(playerLevel, zone.lvl + 3));

// Rewards for one player for killing one enemy ({key, level}).
export function computeRewards(enemies, playerLevel, rng) {
  let xp = 0, gold = 0; const drops = {}; let pages = 0, ichor = 0, shades = 0;
  for (const e of enemies) {
    const d = ENEMIES[e.key], over = playerLevel - e.level;
    let x = d.xp * (1 + 0.12 * (e.level - 1)) * Math.max(0.25, 1 - 0.12 * Math.max(0, over)) * xpSlow(e.level);
    // elites and bosses pay a LITTLE more than an ordinary monster of their level - never the 10-20x their stat block used to give, which let people
    // farm a lair boss for levels (an elite is worth ~4 kills, a boss ~12 - about what the longer fights cost - and they respawn in minutes)
    if (e.boss || e.elite) x = Math.min(x, killXpAt(e.level) * xpSlow(e.level) * (e.boss ? 12 : 4));
    xp += Math.round(x);
    gold += Math.max(1, Math.round((rng.int(d.gold[0], d.gold[1]) + e.level * 2) * GOLD_RATE));
    for (const [id, p, a, b] of d.drops) if (rng.chance(p)) drops[id] = (drops[id] ?? 0) + rng.int(a, b);
    if (d.torn && rng.chance(d.torn)) { drops.torn_page = (drops.torn_page ?? 0) + 1; pages++; }
    if (d.ichor && rng.chance(d.ichor)) { drops.hollow_ichor = (drops.hollow_ichor ?? 0) + 1; ichor++; }
    if (d.mirror) shades++;
  }
  return { xp, gold, drops, pages, ichor, reflections: shades };
}
