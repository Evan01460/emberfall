// Player & enemy stat derivation for real-time combat, plus loot rules.
import { CLASSES, ENEMIES, ITEMS, AFFIXES, qualityStatMult, MAX_LEVEL, FIT_BONUS, fits, HP_SCALE } from './data.js';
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

export { MAX_LEVEL, HP_SCALE };
// Beyond level 30 each level takes progressively longer, so the road to 100 is a real journey.
export const xpForLevel = (lvl) => Math.round(40 * Math.pow(lvl, 1.55) * (lvl > 30 ? 1 + (lvl - 30) * 0.12 : 1));
// ── how fast levels come from fighting ────────────────────────────────────────────────────────────────────────────────────────────────────
// An old-MMO curve: kills per level grow almost exponentially. Kills of same-level monsters needed to REACH a level, in total: ~270 for level 30,
// ~900 for level 50, ~3,200 for level 75 and ~15,000 for level 100 (the last level alone is about 1,100 kills). KILL_XP is what one same-level monster
// pays on average (measured from the monster table); every combat reward is scaled by xpSlow(), which is "the XP that level needs" divided by
// "kills we want" x "what a kill pays".
const KILL_XP = [[1, 22], [5, 59], [9, 190], [16, 700], [25, 1985], [34, 3597], [40, 4604], [46, 6137], [55, 8439], [67, 11595], [75, 14722], [84, 18610], [92, 21705], [100, 25152]];
const KILLS = [[1, 5.5], [30, 25.8], [50, 69], [75, 222], [88, 608], [100, 1592]].map(([l, k]) => [l, k]);   // 1.4x the first curve: ~380 kills to 30, ~1,250 to 50, ~4,400 to 75, ~21,000 to 100
const lerpLog = (T, lvl) => { const L = Math.max(1, Math.min(100, lvl)); let i = 1; while (i < T.length - 1 && T[i][0] < L) i++; const [l0, x0] = T[i - 1], [l1, x1] = T[i]; return Math.exp(Math.log(x0) + (Math.log(x1) - Math.log(x0)) * (L - l0) / (l1 - l0)); };
export const killXpAt = (lvl) => lerpLog(KILL_XP, lvl);
export const killsPerLevel = (lvl) => lerpLog(KILLS, lvl);
export const xpSlow = (lvl) => Math.min(3, xpForLevel(Math.max(1, Math.min(100, Math.round(lvl)))) / (killsPerLevel(lvl) * killXpAt(lvl)));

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
  const cls = CLASSES[P.classId], b = gearBonuses(equippedGear(P), P.classId), L = P.level, m = modsOf(P), st = statusOf(P), par = 1 + Math.min(100, P.para ?? 0) * 0.01;   // Paragon levels (rules.js): +1% HP and damage each
  return {
    maxHp: Math.round((cls.hp + (L - 1) * cls.hpPer + b.hp) * m.hp * HP_SCALE * par),
    maxMp: Math.round((60 + 6 * (L - 1) + b.mp) * m.mp),
    atk: (cls.atk + 2 * (L - 1) + b.atk) * m.atk,
    def: (cls.def + 1.5 * (L - 1) + b.def) * m.def,
    dmgMult: (1 + b.dmg + b.power * 0.08) * m.dmg * (1 + Math.max(0, L - 30) * 0.03) * par,   // past level 30 you hit harder with every level, keeping fights a sensible length against the tougher monsters
    wtype: b.wtype, move: ((cls.move ?? 1) + b.spd * 0.04) * m.move,
    mpRegen: (cls.mpRegen ?? 1.2) * m.mpRegen, taintImmune: !!cls.taintImmune,
    passives: cls.passives ?? [], status: st, lifesteal: b.ls, crit: b.crit, thorns: b.thorns, regen: b.regen, mpOnHit: b.mpOnHit, slowOnHit: Math.round(b.slowOnHit), stunChance: b.stun,
  };
}

export function calcDamage(power, atk, def, res = 1, mult = 1) {
  return Math.max(1, Math.round(power * clamp(1 + (atk - def) * 0.03, 0.4, 2.2) * res * mult));
}

// What a monster's hit does to a player. Identical to calcDamage up to attack 70 (everything in the original continent); above that
// the effect of each point of (attack - defence) shrinks in proportion, because stats are three times bigger at level 100 than at 30. Without
// this every armoured player sits on the damage floor from level 35 on and defence is wasted, while a robe-wearer's defence is worth far less.
export const MOB_ATK_REF = 70;
export function mobHit(power, atk, def) {
  const slope = 0.03 * Math.min(1, MOB_ATK_REF / Math.max(1, atk)), floor = 0.4 + 0.15 * clamp((atk - MOB_ATK_REF) / MOB_ATK_REF, 0, 1);   // the best armour still stops 60% at first, 45% against late-game monsters
  return Math.max(1, Math.round(power * clamp(1 + (atk - def) * slope, floor, 2.2)));
}

// Stats for an enemy of a given level. Shades (mirror enemies) copy the target player's class strength.
export function enemyStats(key, level) {
  const d = ENEMIES[key];
  const s = (2.1 + 0.3 * (Math.min(level, 33) - 1) + 0.08 * Math.max(0, level - 33)) * (d.tough ?? 1), t = d.tough ? 4 : 0;   // health grows more slowly past level 33
  return { maxHp: Math.round(d.hp * s), atk: d.atk + level + t, def: d.def + 0.7 * (level - 1) + t, speed: d.speed };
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
    // farm a lair boss for levels (an elite is worth ~2 kills, a boss ~4; they respawn in minutes)
    if (e.boss || e.elite) x = Math.min(x, killXpAt(e.level) * xpSlow(e.level) * (e.boss ? 4 : 2));
    xp += Math.round(x);
    gold += Math.max(1, Math.round((rng.int(d.gold[0], d.gold[1]) + e.level * 2) * GOLD_RATE));
    for (const [id, p, a, b] of d.drops) if (rng.chance(p)) drops[id] = (drops[id] ?? 0) + rng.int(a, b);
    if (d.torn && rng.chance(d.torn)) { drops.torn_page = (drops.torn_page ?? 0) + 1; pages++; }
    if (d.ichor && rng.chance(d.ichor)) { drops.hollow_ichor = (drops.hollow_ichor ?? 0) + 1; ichor++; }
    if (d.mirror) shades++;
  }
  return { xp, gold, drops, pages, ichor, reflections: shades };
}
