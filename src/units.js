// Player & enemy stat derivation for real-time combat, plus loot rules.
import { CLASSES, ENEMIES, ITEMS, AFFIXES, qualityStatMult, MAX_LEVEL, FIT_BONUS, fits, HP_SCALE } from './data.js';
import { clamp } from './rng.js';
import { modsOf, statusOf } from './loadout.js';
import { sumGearFx } from './custom.js';
import { flatScale } from './gearscale.js';
import { upMult } from './upgrade.js';
import { SLOTS } from './gearsets.js';

export { MAX_LEVEL, HP_SCALE };
// Beyond level 30 each level takes progressively longer, so the road to 100 is a real journey.
export const xpForLevel = (lvl) => Math.round(40 * Math.pow(lvl, 1.55) * (lvl > 30 ? 1 + (lvl - 30) * 0.12 : 1));
// ── how fast levels come from fighting ────────────────────────────────────────────────────────────────────────────────────────────────────
// A monster of your own level used to give so much that a level took 4-9 kills at the start and only 12-19 at the end of the game, because the XP per
// kill grew about as fast as the XP needed. The aim now is an old-MMO curve: kills per level grow almost exponentially, from 10 at level 1 to ~15 at
// level 10, ~33 at 30, ~76 at 50, ~175 at 75 and ~600 at 100 (about 14,000 same-level kills for the whole climb). KILL_XP is what one same-level monster pays on average (measured from the monster table); every combat reward
// is scaled by xpSlow(), which is just "the XP that level needs" divided by "kills we want" × "what a kill pays".
const KILL_XP = [[1, 22], [6, 89], [17, 821], [38, 4331], [55, 8755], [79, 16244], [100, 24916]];
export const killXpAt = (lvl) => { const L = Math.max(1, Math.min(100, lvl)); let i = 1; while (i < KILL_XP.length - 1 && KILL_XP[i][0] < L) i++; const [l0, x0] = KILL_XP[i - 1], [l1, x1] = KILL_XP[i]; return Math.exp(Math.log(x0) + (Math.log(x1) - Math.log(x0)) * (L - l0) / (l1 - l0)); };
export const killsPerLevel = (lvl) => 10 * Math.exp(0.0414 * (Math.max(1, Math.min(100, lvl)) - 1));   // x60 from level 1 to 100: almost exponential, like an old MMO
export const xpSlow = (lvl) => Math.min(1, xpForLevel(Math.max(1, Math.min(100, Math.round(lvl)))) / (killsPerLevel(lvl) * killXpAt(lvl)));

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
    const af = g.affix && AFFIXES.find((a) => a.id === g.affix);
    if (af) { b.dmg += af.dmg ?? 0; b.mp += (af.mp ?? 0) * fk; b.power += af.power ?? 0; b.def += (af.def ?? 0) * fk; b.hp += (af.hp ?? 0) * fk; }
  }
  return b;
}
export const equippedGear = (P) => SLOTS.map((s) => P.gear.find((g) => g.uid === P.equip[s]) ?? null);

// Everything the real-time simulation needs to know about a player's combat strength.
export function rtStats(P) {
  const cls = CLASSES[P.classId], b = gearBonuses(equippedGear(P), P.classId), L = P.level, m = modsOf(P), st = statusOf(P);
  return {
    maxHp: Math.round((cls.hp + (L - 1) * cls.hpPer + b.hp) * m.hp * HP_SCALE),
    maxMp: Math.round((60 + 6 * (L - 1) + b.mp) * m.mp),
    atk: (cls.atk + 2 * (L - 1) + b.atk) * m.atk,
    def: (cls.def + 1.5 * (L - 1) + b.def) * m.def,
    dmgMult: (1 + b.dmg + b.power * 0.08) * m.dmg * (1 + Math.max(0, L - 30) * 0.03),   // past level 30 you hit harder with every level, keeping fights a sensible length against the tougher monsters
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
    xp += Math.round(d.xp * (1 + 0.12 * (e.level - 1)) * Math.max(0.25, 1 - 0.12 * Math.max(0, over)) * xpSlow(e.level));
    gold += rng.int(d.gold[0], d.gold[1]) + e.level * 2;
    for (const [id, p, a, b] of d.drops) if (rng.chance(p)) drops[id] = (drops[id] ?? 0) + rng.int(a, b);
    if (d.torn && rng.chance(d.torn)) { drops.torn_page = (drops.torn_page ?? 0) + 1; pages++; }
    if (d.ichor && rng.chance(d.ichor)) { drops.hollow_ichor = (drops.hollow_ichor ?? 0) + 1; ichor++; }
    if (d.mirror) shades++;
  }
  return { xp, gold, drops, pages, ichor, reflections: shades };
}
