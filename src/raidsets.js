// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// RAID SPOILS — what the raid bosses leave behind, and the armoury you can forge from it.
//
//   core       one per boss (the final boss leaves two) — rare, named, needed once for each piece you forge from that boss
//   shard      a handful per boss kill — the bulk material of the set
//   essence    every wing of a raid leaves some of the raid's own essence
//   set pieces  every raid has a full set (every class, every slot: weapons, helm, chest, legs, boots, ring, charm) that a Blacksmith forges from the
//              raid's metal plus these spoils. Each piece carries the raid's two signature effects, and wearing 2 / 4 pieces of one set adds a
//              set bonus. They are a little stronger than the best CRAFTED pieces of the same metal (like a legendary drop, only chosen and made),
//              but they need the bosses' own drops, so you have to clear the raid, wing by wing, to forge the whole set.
// Pure data + generation. Called from data.js once the rest of the item tables exist; units.js reads RAID_SETS for the set bonus.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { UX, statBlock } from './uniques.js';

export const RAID_SETS = {};      // raid id -> { name, raid, color, items: [ids], two: mods, four: mods }
export const RAID_LOOT = {};      // boss key -> { core, shard, raid, wing, final }; raid id -> { essence }
export const SET_ITEMS = [];      // every set piece id
const CASTERS = ['mage', 'alchemist', 'archivist', 'transmuter', 'philosopher'];
const ARMOUR = ['head', 'chest', 'legs', 'feet'];

// the two older raids get their spoils and sets here (the regional raids define theirs in raids_regional.js)
const OLD = {
  void_citadel: { name: 'Voidforged', def: ['voidward', 'Voidward', { def: 5, thorns: 0.08 }], off: ['voidtouch', 'Voidtouch', { dmg: 0.06, power: 0.06 }], two: { dmg: 0.035, power: 0.03 }, four: { dmg: 0.06, power: 0.06, ls: 0.03 }, essence: 'Void Essence' },
  wyrmcrown: { name: 'Wyrmscale', def: ['wyrmhide', 'Wyrmhide', { def: 6, hp: 45 }], off: ['wyrmfire', 'Wyrmfire', { dmg: 0.07, crit: 0.05 }], two: { dmg: 0.04, crit: 0.02 }, four: { dmg: 0.07, crit: 0.04, ls: 0.03 }, essence: 'Wyrm-Gold' },
};
const short = (n) => n.replace(/,.*$/, '').trim();

export function buildRaidSets({ ITEMS, RECIPES, TIERS, ARCH, RAIDS, ENEMIES, registerGear }) {
  const tierFor = (L) => { let t = TIERS[0]; for (const x of TIERS) if (x.lvl <= L + 2) t = x; return t; };
  for (const R of Object.values(RAIDS)) {
    const S = R.set ?? OLD[R.id]; if (!S) continue;
    const T = tierFor(R.lootLevel), ti = TIERS.indexOf(T), bosses = R.wings.flatMap((w, wi) => w.bosses.map((b) => ({ key: b.key, wing: wi, final: wi === R.wings.length - 1 })));
    const essId = `re_${R.id}`, essName = R.essence ?? S.essence ?? `${R.short} Essence`;
    ITEMS[essId] = { n: essName, k: 'mat', v: Math.round(R.lootLevel * 14), raid: R.id, rk: 'essence', desc: `Distilled from the heart of ${R.name}. Every piece of the ${S.name} armoury needs it.` };
    RAID_LOOT[R.id] = { essence: essId };
    // the set's two signature effects (UX entries read by units.js and shown on the item)
    UX[S.def[0]] = { name: S.def[1], mods: S.def[2], slots: ARMOUR }; UX[S.off[0]] = { name: S.off[1], mods: S.off[2], slots: ['weapon', 'ring', 'charm'] };
    for (const bs of bosses) {
      const e = ENEMIES[bs.key], nm = short(e.name), cd = R.cores?.[bs.key], sh = R.shards?.[bs.key], coreId = `rc_${bs.key}`, shId = `rs_${bs.key}`;
      ITEMS[coreId] = { n: cd?.[0] ?? `Heart of ${nm}`, k: 'mat', v: Math.round(R.lootLevel * 70), raid: R.id, rk: 'core', from: e.name, desc: `${cd?.[1] ?? `Taken from ${e.name}.`} (Dropped by ${e.name} in ${R.name}.)` };
      ITEMS[shId] = { n: sh ?? `Shard of ${nm}`, k: 'mat', v: Math.round(R.lootLevel * 12), raid: R.id, rk: 'shard', from: e.name, desc: `Left by ${e.name} in ${R.name}. The bulk of the ${S.name} armoury is forged from these.` };
      RAID_LOOT[bs.key] = { core: coreId, shard: shId, raid: R.id, wing: bs.wing, final: bs.final };
    }
    // set pieces
    const slotBoss = (slot) => { const n = bosses.length; return bosses[({ weapon: n - 1, chest: Math.max(0, n - 2), head: 0, legs: Math.min(1, n - 1), feet: Math.floor(n / 2), ring: 2 % n, charm: 3 % n })[slot] ?? 0].key; };
    const items = [], boost = 1.3;
    for (const [ak, A] of Object.entries(ARCH)) {
      const id = `rf_${R.id}_${ak}`, off = A.slot === 'weapon' || A.slot === 'ring' || A.slot === 'charm', caster = A.fits.some((c) => CASTERS.includes(c)) && !A.fits.includes('warrior');
      const ux = [off ? S.off[0] : S.def[0], A.slot === 'weapon' ? (caster ? 'hexbound' : 'fangbite') : A.slot === 'ring' || A.slot === 'charm' ? (caster ? 'spellweave' : 'stormcall') : (caster ? 'spellweave' : 'ironhide')];
      const boss = slotBoss(A.slot), w = A.slot === 'weapon';
      ITEMS[id] = { n: `${S.name} ${A.name}`, k: 'gear', slot: A.slot, icon: '', fits: A.fits, ux, set: R.id, ...statBlock(T, A, boost, ti), q0: 0.9,
        v: Math.round(((T.atk + T.def * 2 + T.hp / 4) * boost * 28) / 10) * 10, desc: `Forged from the spoils of ${R.name} (${S.name} set). ${UX[ux[0]].name} and ${UX[ux[1]].name}. Needs ${ITEMS[`rc_${boss}`].n} and ${ITEMS[`rs_${boss}`].n}.` };
      registerGear(id, T.id, ak); items.push(id); SET_ITEMS.push(id);
      const rec = {}; for (const [m, n] of Object.entries(A.rec)) rec[m === 'ing' ? T.ing : m] = n * (m === 'ing' ? 2 : 1);
      rec[essId] = w ? 4 : 3; rec[`rs_${boss}`] = w ? 6 : 4; rec[`rc_${boss}`] = 1;
      RECIPES.push({ id, craft: 'blacksmith', lvl: T.lvl + A.off + 2, in: rec, out: id, qty: 1, diff: +(0.46 + ti * 0.03 + A.off * 0.02).toFixed(2), raid: R.id });
    }
    RAID_SETS[R.id] = { name: S.name, raid: R.id, color: R.color, items, two: S.two, four: S.four };
  }
}

// the set bonus a wearer gets from the pieces in `gearList` (mods use the same keys as gear effects; all non-flat so no scaling is needed)
export function setBonuses(gearList, ITEMS) {
  const n = {}; for (const g of gearList) { const s = g && ITEMS[g.id]?.set; if (s) n[s] = (n[s] ?? 0) + 1; }
  const out = []; for (const [s, c] of Object.entries(n)) { const d = RAID_SETS[s]; if (!d) continue; if (c >= 2) out.push(d.two); if (c >= 4) out.push(d.four); }
  return out;
}
export const setCount = (gearList, ITEMS, raid) => gearList.filter((g) => g && ITEMS[g.id]?.set === raid).length;

const MOD_NAMES = { crit: 'crit', dmg: 'damage', ls: 'lifesteal', thorns: 'reflect', regen: 'HP/s', power: 'skill power', stun: 'stun', mpOnHit: 'mana/hit', spd: 'speed' };
export const modsText = (mods) => Object.entries(mods).map(([k, v]) => (k === 'slowOnHit' ? 'hits slow' : k === 'spd' || k === 'mpOnHit' ? `+${v} ${MOD_NAMES[k]}` : `+${(v * 100).toFixed(k === 'regen' ? 1 : 0).replace(/\.0$/, '')}% ${MOD_NAMES[k] ?? k}`)).join(', ');
