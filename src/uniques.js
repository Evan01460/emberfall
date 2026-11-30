// ─────────────────────────────────────────────────────────────────────────────
// UNIQUE GEAR — pieces that only certain monsters drop, never crafted, each with its own name, lore and built-in effects.
//
//   rare    a signature monster of a region drops a weapon of its own (about 1 in 170 kills)
//   elite   an elite drops a piece of armour, a ring or a charm (about 1 in 33)
//   legend  a lair or dungeon boss drops a legendary weapon, or its chestplate (about 1 in 50 / 1 in 65) - and a raid boss always drops one
//
// How they compare with CRAFTED gear of the same metal (a flawless crafted piece is worth 1.5x the metal's base stats, plus up to three added effects):
//   rare   1.10 x base at quality .75  -> about a Masterwork crafted piece, with one effect it could not be given
//   elite  1.18 x base at quality .85  -> a little above a Flawless piece, with up to two effects
//   legend 1.38 x base at quality .95  -> about a third above the best crafted piece, with three effects
// Crafting stays worth it: it makes ANY slot and class on demand, takes custom effects, and a Blacksmith can upgrade and imbue every piece the same way.
// Pure data + generation; units.js adds the built-in effects (UX) to a wearer's stats, rules.js rolls the drops.
// ─────────────────────────────────────────────────────────────────────────────
// built-in effects: [name, mods, flavour]. mods use the same keys as GEAR_FX (atk def hp mp are scaled with the metal like every flat bonus).
export const UX = {
  fangbite:   { name: 'Fangbite',   mods: { crit: 0.04, dmg: 0.04 }, slots: ['weapon', 'ring', 'charm'] },
  bloodsong:  { name: 'Bloodsong',  mods: { ls: 0.035 }, slots: ['weapon'] },
  frostbrand: { name: 'Frostbrand', mods: { slowOnHit: 1400, dmg: 0.04 }, slots: ['weapon'] },
  stormcall:  { name: 'Stormcall',  mods: { crit: 0.05, spd: 1 }, slots: ['weapon', 'ring', 'charm'] },
  emberheart: { name: 'Emberheart', role: 'physical', mods: { atk: 3, dmg: 0.06 }, slots: ['weapon', 'ring'] },
  manawell:   { name: 'Manawell', role: 'caster',   mods: { mp: 22, mpOnHit: 1 }, slots: ['weapon', 'ring', 'charm', 'head'] },
  stunfist:   { name: 'Stunfist', role: 'physical',   mods: { stun: 0.05, dmg: 0.03 }, slots: ['weapon'] },
  hexbound:   { name: 'Hexbound', role: 'caster',   mods: { power: 0.08 }, slots: ['weapon', 'ring', 'charm', 'head'] },
  warbound:   { name: 'Warbound', role: 'physical',   mods: { atk: 4, crit: 0.02 }, slots: ['weapon', 'ring'] },
  deadeye:    { name: 'Deadeye', role: 'physical',    mods: { crit: 0.08 }, slots: ['weapon', 'ring'] },
  thornmail:  { name: 'Thornmail', role: 'physical',  mods: { thorns: 0.08, def: 2 }, slots: ['head', 'chest', 'legs', 'feet'] },
  ironhide:   { name: 'Ironhide',   mods: { def: 5 }, slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring'] },
  lifebloom:  { name: 'Lifebloom',  mods: { regen: 0.006, hp: 18 }, slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring'] },
  stoneward:  { name: 'Stoneward', role: 'physical',  mods: { def: 3, hp: 26 }, slots: ['head', 'chest', 'legs', 'feet'] },
  fleetfoot:  { name: 'Fleetfoot',  mods: { spd: 1 }, slots: ['feet', 'legs', 'charm', 'ring'] },
  spellweave: { name: 'Spellweave', role: 'caster', mods: { mp: 26, power: 0.05 }, slots: ['head', 'chest', 'legs', 'feet', 'charm', 'ring'] },
  oathward:   { name: 'Oathward', role: 'physical',   mods: { thorns: 0.1, ls: 0.03 }, slots: ['chest', 'head', 'ring'] },
  gravewalk:  { name: 'Gravewalk',  mods: { regen: 0.008, def: 3 }, slots: ['chest', 'legs', 'feet', 'head'] },
  titanblood: { name: 'Titanblood', role: 'physical', mods: { hp: 40, atk: 3 }, slots: ['chest', 'weapon', 'head'] },
};
const FX_BY_SLOT = {}; for (const [id, f] of Object.entries(UX)) for (const s of f.slots) for (const r of f.role ? [f.role] : ['caster', 'physical']) ((FX_BY_SLOT[`${s}/${r}`]) ??= []).push(id);
const CASTERS = ['mage', 'alchemist', 'archivist', 'transmuter', 'philosopher'];
const NAMES = { crit: 'crit', dmg: 'damage', ls: 'lifesteal', thorns: 'reflect', regen: 'HP/s', power: 'skill power', stun: 'stun', mpOnHit: 'mana/hit', spd: 'speed' };
export const uxText = (id, scale = 1) => {
  const f = UX[id]; if (!f) return '';
  return Object.entries(f.mods).map(([k, v]) => {
    if (k === 'slowOnHit') return 'hits slow'; if (k === 'atk' || k === 'def' || k === 'hp' || k === 'mp') return `+${Math.round(v * scale)} ${k === 'hp' ? 'HP' : k.toUpperCase()}`;
    if (k === 'spd' || k === 'mpOnHit') return `+${v} ${NAMES[k]}`; return `+${(v * 100).toFixed(k === 'regen' ? 1 : 0).replace(/\.0$/, '')}% ${NAMES[k] ?? k}`;
  }).join(', ');
};

// the stats of a piece of `A` in metal `T`, `boost` times the crafted base (shared with the town wares in wares.js)
export function statBlock(T, A, boost, ti) {
  const it = {}; if (A.wtype) it.wtype = A.wtype;
  if (A.atk) it.atk = Math.max(1, Math.round(T.atk * A.atk * boost)); if (A.def) it.def = Math.max(1, Math.round(T.def * A.def * boost)); if (A.hp) it.hp = Math.round(T.hp * A.hp * boost); if (A.mp) it.mp = Math.round(T.mp * A.mp * boost);
  if (A.spd) it.spd = A.spdFlat ? A.spd : Math.min(3, A.spd + Math.floor(ti / 3)); if (A.crit) it.crit = +(A.crit + ti * (A.critStep ?? 0.012)).toFixed(3); if (T.id === 'hollow') it.tier = 'hollow';
  return it;
}
export const UNIQUE_DROPS = {};      // enemy key -> [{ id, chance, rarity }]
export const UNIQUE_IDS = [];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); };
const pickH = (arr, seed, k = 0) => arr[(Math.floor(seed / (k + 1)) + k * 7) % arr.length];
// what each creature shape leaves behind: [archetype, noun]
const SHAPE_GEAR = {
  hound: [['sword', 'Fang'], ['rapier', 'Claw']], wolf: [['sword', 'Fang']], boar: [['mace', 'Tusk Maul'], ['sword', 'Tusk Blade']], stag: [['bow', 'Antler Bow'], ['spear', 'Horn Lance']],
  brute: [['mace', 'Maul'], ['hammer', 'Breaker']], imp: [['wand', 'Cinder Wand'], ['rapier', 'Barb']], wisp: [['staff', 'Lantern Staff'], ['wand', 'Spark']], witch: [['staff', 'Hexstaff'], ['wand', 'Brewing Rod']],
  golem: [['hammer', 'Fist'], ['mace', 'Heart-Maul']], skeleton: [['sword', 'Rusted Blade'], ['spear', 'Grave Lance']], husk: [['mace', 'Cudgel'], ['sword', 'Hollow Edge']], wraith: [['staff', 'Shroud Staff'], ['rapier', 'Whisper']],
  worm: [['spear', 'Fang-Lance'], ['pistol', 'Spitter']], spider: [['rapier', 'Stinger'], ['bow', 'Silkbow']], scorpion: [['spear', 'Stinger'], ['bow', 'Tail-Bow']], bandit: [['pistol', 'Revolver'], ['sword', 'Cutlass']],
  warden: [['hammer', 'Warhammer'], ['spear', 'Halberd']], crab: [['hammer', 'Claw-Hammer']], jelly: [['wand', 'Gel Wand']], serpent: [['spear', 'Fang'], ['rapier', 'Coil Blade']], tortoise: [['hammer', 'Shell-Hammer']],
  harpy: [['bow', 'Talon Bow']], kraken: [['staff', 'Tide Staff']], bat: [['rapier', 'Wing-Blade']], automaton: [['hammer', 'Piston Hammer'], ['pistol', 'Rivet Gun']], lantern: [['staff', 'Lamp Staff']], beetle: [['mace', 'Carapace Maul']],
  titan: [['hammer', 'Colossus Hammer']], mantis: [['sword', 'Scythe-Blade'], ['rapier', 'Mantis Blade']], toad: [['wand', 'Croak Wand']], mushroom: [['staff', 'Spore Staff']], moth: [['wand', 'Dust Wand']], myconid: [['staff', 'Cap Staff']],
  minotaur: [['mace', 'Horn Maul'], ['hammer', 'Labrys']], wyvern: [['spear', 'Wyvern Lance'], ['bow', 'Wyvern Bow']], phoenix: [['staff', 'Ember Staff'], ['wand', 'Plume Wand']], salamander: [['sword', 'Flame Blade']],
  wyrmlord: [['sword', 'Wyrmblade'], ['spear', 'Wyrm Lance']], shardling: [['wand', 'Shard Wand']], stormcloud: [['staff', 'Storm Staff']], owl: [['bow', 'Owl Bow']], comet: [['wand', 'Comet Wand']], seraph: [['staff', 'Seraph Staff'], ['sword', 'Seraph Blade']],
  mirror: [['rapier', 'Glass Blade']], unwritten: [['staff', 'Blank Staff']],
};
const LEGENDS = {   // hand-named boss weapons
  boar_king: ['mace', "Tusk of the Boar King"], foreman_gor: ['hammer', "Gor's Deepforged Hammer"], tide_hag: ['staff', "The Hag's Tidestaff"], hag_queen: ['wand', "Hag Queen's Hexwand"], lectern_warden: ['staff', 'Lectern of Whispers'],
  goblin_king: ['sword', "Goblin King's Cleaver"], crypt_lord: ['sword', 'Crypt Lord Edge'], sandworm: ['spear', 'Sandworm Stinger'], frost_giant: ['hammer', "Giantsbane"], lich_king: ['staff', 'Lich Crown Staff'],
  magma_lord: ['mace', 'Magma Lord Maul'], prism_wyrm: ['rapier', 'Prismfang'], infernal_warden: ['spear', 'Warden Pike'], citadel_lord: ['sword', 'Citadel Oathblade'],
};
const SLOT_ROLL = ['head', 'legs', 'feet', 'ring', 'charm'];

// ITEMS, TIERS, ARCH, ZONES, ENEMIES are passed in (this file imports nothing, so data.js can call it without a cycle).
export function buildUniques({ ITEMS, ZONES, ENEMIES, TIERS, ARCH, registerGear, RAIDS = {} }) {
  const tierFor = (L) => { let t = TIERS[0]; for (const x of TIERS) if (x.lvl <= L + 2) t = x; return t; };
  const archList = (slot) => Object.entries(ARCH).filter(([, a]) => a.slot === slot).map(([k]) => k);
  const make = (key, rarity, zone, e, arch, noun, label, sfx) => {
    const T = tierFor(zone.lvl), A = ARCH[arch], seed = hash(`${key}/${rarity}/${arch}`), boost = rarity === 'rare' ? 1.1 : rarity === 'elite' ? 1.18 : rarity === 'raid' ? 1.55 : 1.38, q = rarity === 'rare' ? 0.75 : rarity === 'elite' ? 0.85 : rarity === 'raid' ? 0.97 : 0.95;
    const id = `u_${key}_${sfx ?? (rarity === 'legend' || rarity === 'raid' ? (A.slot === 'weapon' ? 'w' : 'c') : rarity[0])}`; if (ITEMS[id]) return null;
    const it = { n: label ?? `${e.name.replace(/,.*$/, '')}'s ${noun}`, k: 'gear', slot: A.slot, icon: '', unique: rarity, from: e.name, fits: A.fits, ...statBlock(T, A, boost, TIERS.indexOf(T)) };
    const pool = FX_BY_SLOT[`${A.slot}/${A.fits.some((c) => CASTERS.includes(c)) && !A.fits.includes('warrior') ? 'caster' : 'physical'}`] ?? [], n = rarity === 'rare' ? 1 : rarity === 'elite' ? 2 : rarity === 'raid' ? 4 : 3; it.ux = []; for (let i = 0; it.ux.length < n && i < 24; i++) { const f = pickH(pool, seed, i + it.ux.length); if (!it.ux.includes(f)) it.ux.push(f); }
    it.v = Math.round((T.atk + T.def * 2 + T.hp / 4) * boost * (rarity === 'legend' ? 40 : rarity === 'raid' ? 60 : rarity === 'elite' ? 18 : 12) / 10) * 10;
    it.q0 = q; it.desc = `${rarity === 'raid' ? 'A raid-forged' : rarity === 'legend' ? 'A legendary' : rarity === 'elite' ? 'A rare' : 'A unique'} ${A.slot === 'weapon' ? A.name.toLowerCase() : `piece (${A.name.toLowerCase()})`} taken from ${e.name} in ${zone.name.split(' — ')[0]}. ${it.ux.map((f) => `${UX[f].name}: ${uxText(f)}`).join(' · ')}`;
    ITEMS[id] = it; registerGear(id, T.id, arch); UNIQUE_IDS.push(id); (UNIQUE_DROPS[key] ??= []).push({ id, chance: rarity === 'rare' ? 0.006 : rarity === 'elite' ? 0.03 : rarity === 'raid' ? 0.3 : A.slot === 'weapon' ? 0.02 : 0.015, rarity });
    return id;
  };
  const done = new Set();
  for (const zone of Object.values(ZONES).sort((a, b) => a.lvl - b.lvl)) {
    if (zone.raid || zone.spire || !zone.lvl) continue;
    const roll = (list, rarity) => { for (const key of list) { if (!key || done.has(`${key}/${rarity}`) || !ENEMIES[key]) continue; done.add(`${key}/${rarity}`); yield1(key, rarity); } };
    const yield1 = (key, rarity) => {
      const e = ENEMIES[key], seed = hash(key);
      if (rarity === 'rare') { const g = SHAPE_GEAR[e.shape] ?? [['sword', 'Edge']]; const [arch, noun] = pickH(g, seed); make(key, 'rare', zone, e, arch, noun); }
      else if (rarity === 'elite') { const slot = SLOT_ROLL[seed % SLOT_ROLL.length], arch = pickH(archList(slot), seed >>> 3); const A = ARCH[arch]; make(key, 'elite', zone, e, arch, A.name, `${e.name}'s ${A.name}`); }
      else { const hand = LEGENDS[key]; if (hand) make(key, 'legend', zone, e, hand[0], '', hand[1]); else { const g = SHAPE_GEAR[e.shape] ?? [['sword', 'Edge']]; const [arch, noun] = pickH(g, seed >>> 2); make(key, 'legend', zone, e, arch, noun); }
        const chest = pickH(archList('chest'), seed >>> 5); make(key, 'legend', zone, e, chest, ARCH[chest].name, `${e.name}'s ${ARCH[chest].name}`); }
    };
    // one signature monster per region (not the commonest: the second of its list), the elite, and the boss
    const common = zone.enemies?.length ? [zone.enemies[Math.min(1, zone.enemies.length - 1)]] : [];
    roll(common, 'rare'); roll([zone.elite], 'elite'); roll([zone.boss], 'legend');
  }
  // every raid boss has a table of raid-forged pieces (a weapon and a chestplate); the raid engine rolls them
  for (const R of Object.values(RAIDS)) for (const W of R.wings) for (const b of W.bosses) {
    const e = ENEMIES[b.key]; if (!e) continue; const zone = { lvl: W.lvl, name: `${R.name} - ${W.name}` }, seed = hash(b.key), g = SHAPE_GEAR[e.shape] ?? [['sword', 'Edge']], [arch, noun] = pickH(g, seed), chest = pickH(archList('chest'), seed >>> 5);
    const nm = e.name.replace(/,.*$/, '');
    make(b.key, 'raid', zone, e, arch, noun); make(b.key, 'raid', zone, e, chest, ARCH[chest].name, `${nm}'s ${ARCH[chest].name}`);
    // and two more pieces of its own: a helm, leggings, boots, ring or charm (so every boss leaves four things worth fighting for)
    const k1 = seed % SLOT_ROLL.length, k2 = (k1 + 1 + ((seed >>> 7) % (SLOT_ROLL.length - 1))) % SLOT_ROLL.length;
    [[k1, 'x'], [k2, 'y']].forEach(([k, sf]) => { const a2 = pickH(archList(SLOT_ROLL[k]), seed >>> (3 + k)); make(b.key, 'raid', zone, e, a2, ARCH[a2].name, `${nm}'s ${ARCH[a2].name}`, sf); });
  }
  return UNIQUE_IDS.length;
}
