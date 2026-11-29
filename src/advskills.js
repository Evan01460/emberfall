// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// ADVANCEMENTS — what a class becomes after level 20. Every path has three more tiers (levels 35, 55 and 80). Each tier raises your stats and
// teaches ONE new skill that is a mechanic of its own — not a stronger version of an old skill:
//   orbit   blades / orbs that circle you and cut        rings   expanding shockwaves aimed or centred
//   beams   rotating beams                               rain    meteors / arrows / bombs falling over an area
//   lanes   lines that strike one after another          chain   a bolt that jumps from target to target
//   vortex  drags enemies together, then detonates       leap    a jump with a landing shockwave
//   blink   vanish, reappear behind a target, cut        summon  familiars that fight beside you
//   totem   a fixed ally with an aura                    wall    a moving wall of force
//   bombs   mark enemies; each one detonates later       zone    ground that heals, slows, shields or burns
// Each skill combines these in its own way and has its own look (the theme decides the shapes that fly around). The engine is
// src/server/skillscripts.js; the visuals are src/client/scriptfx.js.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// Levels are earlier than the first design (35 / 55 / 80, rank levels 12-80 and 20-90): levelling got much slower, so the things that define a build
// - advancements, ranks, mastery - come sooner. The skill tables below were written against the old numbers and are remapped on registration.
export const ADV_LEVELS = [28, 46, 66], ADV_OLD = [35, 55, 80];
// stat tiers: [name, mods] per path (multipliers, applied cumulatively as you reach each level)
const T = (a, b, c) => [a, b, c];
export const ADV_NAMES = {
  mana_sword: T('Spellknight', 'Arcane Duelist', 'Aeon Blade'), brute: T('Warlord', 'Colossus', 'Worldbreaker'), bulwark: T('Sentinel', 'Warden', 'Dawn Bastion'),
  pyromancer: T('Flamecaller', 'Inferno Lord', 'Sunbringer'), warlock: T('Hexmaster', 'Shadelord', 'Doomcaller'), sage: T('Luminary', 'Arbiter', 'Seraph'),
  ranger: T('Huntsman', 'Beastmaster', 'Moon Hunter'), sniper: T('Marksman', 'Overwatcher', "Death's Hand"), windrunner: T('Galedancer', 'Stormwalker', 'Tempest King'),
  weaponsmith: T('Bladewright', 'Edgemaster', 'Weaponlord'), armorsmith: T('Plate-Warden', 'Ironheart', 'Bulwarksmith'),
  apothecary: T('Herbmaster', 'Elixirist', 'Panacean'), bombardier: T('Demolitionist', 'Chain-Reactor', 'Annihilator'),
  auctioneer: T('Dealmaker', 'Magnate', 'Grand Auctioneer'), caravan_master: T('Trailblazer', 'Convoy Chief', 'Caravan King'),
};
// what each class group gains per tier (the last tier is the biggest)
const GROUP_MODS = {
  W: [{ hp: 1.07, def: 1.05, dmg: 1.04 }, { hp: 1.08, def: 1.06, atk: 1.05, dmg: 1.05 }, { hp: 1.1, def: 1.08, atk: 1.06, dmg: 1.08 }],
  M: [{ mp: 1.1, dmg: 1.06, mpRegen: 1.08 }, { mp: 1.12, dmg: 1.07, atk: 1.05, mpRegen: 1.1 }, { mp: 1.15, dmg: 1.1, atk: 1.07, mpRegen: 1.12 }],
  A: [{ move: 1.03, dmg: 1.06, atk: 1.04 }, { move: 1.03, dmg: 1.07, atk: 1.05, hp: 1.05 }, { move: 1.04, dmg: 1.1, atk: 1.07, hp: 1.06 }],
  X: [{ hp: 1.06, mp: 1.06, dmg: 1.04 }, { hp: 1.07, mp: 1.08, dmg: 1.05, def: 1.05 }, { hp: 1.09, mp: 1.1, dmg: 1.07, def: 1.06 }],
};
// ── HIDDEN and MYTHIC classes ──────────────────────────────────────────────────────────────────────────────────────────────
// They do not ascend; instead they RANK UP five times (hidden: 12 / 24 / 40 / 60 / 80, mythic: 20 / 35 / 50 / 70 / 90). Every rank gives a title, a
// stat tier that is bigger than anything an ordinary class earns, and one new signature skill (src/hmskills.js).
export const HM_OLD = { hidden: [12, 24, 40, 60, 80], mythic: [20, 35, 50, 70, 90] };
export const HM = {
  desperado: { lv: [10, 20, 32, 46, 62], names: ['Gambler', 'Card Shark', 'High Roller', 'Outlaw Legend', 'The House'] },
  archivist: { lv: [10, 20, 32, 46, 62], names: ['Scribe', 'Lorekeeper', 'Grand Archivist', 'Author of Ends', 'The Last Page'] },
  soulsmith: { lv: [10, 20, 32, 46, 62], names: ['Emberhand', 'Soulforger', 'Coldforge Master', 'Starsmith', 'Heart of the Forge'] },
  broker: { lv: [10, 20, 32, 46, 62], names: ['Floor Trader', 'Market Maker', 'Hedge Lord', 'Oracle of the Exchange', 'The Invisible Hand'] },
  transmuter: { lv: [10, 20, 32, 46, 62], names: ['Adept', 'Royal Alchemist', 'Quicksilver Sage', 'Opus Weaver', 'The Great Work'] },
  apostle: { lv: [16, 28, 40, 54, 70], names: ['Seedbearer', 'Rootwalker', 'Canopy Warden', 'Heartwood Saint', 'Voice of Yggdrasil'] },
  void_sovereign: { lv: [16, 28, 40, 54, 70], names: ['Rift Walker', 'Null Prince', 'Horizon King', 'Unmaker', 'The Last Dark'] },
  titan_forgemaster: { lv: [16, 28, 40, 54, 70], names: ['Hammerlord', 'Slagking', 'Colossus Smith', 'Worldsmith', 'Anvil of Ages'] },
  philosopher: { lv: [16, 28, 40, 54, 70], names: ['Quicksilver Heir', 'Stonebearer', 'Lord of Equivalence', 'Quintessent', 'Philosopher Eternal'] },
  gilded: { lv: [16, 28, 40, 54, 70], names: ['Tycoon', 'Magnate Sovereign', 'Vaultlord', 'Golden Tyrant', 'Sovereign of Gold'] },
};
const HM_TIERS = [{ hp: 1.05, dmg: 1.04 }, { hp: 1.06, mp: 1.06, dmg: 1.05 }, { hp: 1.07, def: 1.06, dmg: 1.06, atk: 1.04 }, { hp: 1.08, mp: 1.08, dmg: 1.07, atk: 1.05 }, { hp: 1.1, def: 1.08, dmg: 1.1, atk: 1.07, mp: 1.1 }];
const MYTHIC_ID = new Set(['apostle', 'void_sovereign', 'titan_forgemaster', 'philosopher', 'gilded']);
export const hmTier = (cls, level) => (HM[cls] ? HM[cls].lv.filter((l) => level >= l).length : 0);
export const hmRank = (cls, level) => { const t = hmTier(cls, level); return t ? HM[cls].names[t - 1] : null; };
export const hmLevels = (cls) => HM[cls]?.lv ?? null;
// the power ladder: hidden classes sit a little above ascended base classes, mythic classes far above hidden ones (see tools/ladder.mjs)
export const LADDER = { hidden: { dmg: 1.0 }, mythic: { dmg: 1.8, hp: 1.3, def: 1.12 } };
export const hmMods = (cls, level) => {
  const m = { ...(MYTHIC_ID.has(cls) ? LADDER.mythic : LADDER.hidden) }, k = MYTHIC_ID.has(cls) ? 1.25 : 1;
  for (let i = 0; i < hmTier(cls, level); i++) for (const [key, v] of Object.entries(HM_TIERS[i])) m[key] = (m[key] ?? 1) * (1 + (v - 1) * k);
  return m;
};
export const advGroup = (cls) => (cls === 'warrior' ? 'W' : cls === 'mage' ? 'M' : cls === 'archer' ? 'A' : 'X');
// the mods of everything a character at `level` has reached; `pathId` null = a hidden/mythic class (the same stat tiers, no named rank)
export function advMods(level, cls) {
  if (HM[cls]) return hmMods(cls, level);   // hidden and mythic classes rank up on their own ladder
  const g = GROUP_MODS[advGroup(cls)], m = {};
  ADV_LEVELS.forEach((lv, i) => { if (level >= lv) for (const [k, v] of Object.entries(g[i])) m[k] = (m[k] ?? 1) * v; });
  return m;
}
export const advTier = (level, cls = null) => (cls && HM[cls] ? hmTier(cls, level) : ADV_LEVELS.filter((l) => level >= l).length);
export const advName = (pathId, level, cls = null) => { if (cls && HM[cls]) return hmRank(cls, level); const n = ADV_NAMES[pathId], t = advTier(level); return n && t ? n[t - 1] : null; };

// steps: { t: <primitive>, at: ms after the cast, ... }.  from: 'self' | 'cursor'.  See skillscripts.js for every parameter.
export function registerAdvanced(add, sk, PATHS) {
  const W = 'warrior', M = 'mage', A = 'archer', B = 'blacksmith', AL = 'alchemist', ME = 'merchant';
  const def = (pid, cls, id, name, lvl0, o) => { const lvl = ADV_LEVELS[ADV_OLD.indexOf(lvl0)] ?? lvl0; add(sk(id, name, 'script', cls, { src: 'path', path: pid, lvl, ...o })); PATHS[pid].kit.push([id, lvl]); };
  // ── WARRIOR ──
  def('mana_sword', W, 'spectral_orbit', 'Spectral Orbit', 35, { cd: 18000, mp: 26, cast: 200, power: 30, theme: 'blade', col: '#9ad8ff', type: 'arcane', g: 'star', steps: [{ t: 'orbit', n: 5, R: 2.3, dur: 9000, tick: 450, power: 30, r: 0.8, spin: 3.2 }, { t: 'buff', dur: 9000, buff: { ls: 0.06, dmg: 0.08 } }], desc: 'Five spectral blades circle you for 9 seconds, cutting everything they touch and healing you a little. +8% damage while they spin.' });
  def('mana_sword', W, 'runic_cataclysm', 'Runic Cataclysm', 55, { cd: 24000, mp: 40, cast: 500, power: 78, at: 'cursor', range: 9, theme: 'rune', col: '#7fa8ff', type: 'arcane', g: 'void', steps: [{ t: 'rings', from: 'cursor', n: 3, gap: 650, speed: 7, w: 1.3, power: 78, warn: 900 }, { t: 'nova', at: 2300, from: 'cursor', r: 3.4, power: 120, stun: 1200 }], desc: 'Carve a rune at your cursor. After a breath it sends three shockwaves outward, then collapses in a stunning blast.' });
  def('mana_sword', W, 'aeon_execution', 'Aeon Execution', 80, { cd: 40000, mp: 60, cast: 300, power: 210, theme: 'rune', col: '#bfe0ff', type: 'arcane', g: 'sun', steps: [{ t: 'blink', to: 'nearest', hits: 5, interval: 140, power: 70, finisher: { power: 210, r: 3.6 }, heal: 0.1 }], desc: 'Vanish and reappear behind the nearest enemy, cut it five times in a heartbeat, then end it with a rune blast that heals you.' });
  def('brute', W, 'quake_charge', 'Quake Charge', 35, { cd: 16000, mp: 24, cast: 150, power: 85, theme: 'rock', col: '#d0a060', type: 'blunt', g: 'wind', steps: [{ t: 'leap', dist: 7, power: 85, r: 2.4, stun: 900, rings: 2 }], desc: 'Hurl yourself across the ground and crash down; two quake rings roll out from the landing.' });
  def('brute', W, 'gravity_stomp', 'Gravity Stomp', 55, { cd: 26000, mp: 38, cast: 400, power: 140, theme: 'rock', col: '#c08a4a', type: 'blunt', g: 'void', steps: [{ t: 'vortex', from: 'self', r: 6.5, dur: 2200, pull: 5, power: 30, tick: 400, then: { power: 140, r: 3.2, stun: 1400 } }], desc: 'Slam the earth and everything near you is dragged to your feet for two seconds — then crushed.' });
  def('brute', W, 'worldbreaker', 'Worldbreaker', 80, { cd: 42000, mp: 60, cast: 600, power: 105, at: 'cursor', range: 10, theme: 'rock', col: '#e0a860', type: 'blunt', g: 'skull', steps: [{ t: 'rain', from: 'cursor', n: 14, area: 7, over: 2600, r: 2.2, power: 105, warn: 800, fall: 'boulder', stun: 900 }], desc: 'Tear boulders from the sky across a huge area. Each one stuns what it lands on.' });
  def('bulwark', W, 'aegis_dome', 'Aegis Dome', 35, { cd: 22000, mp: 28, cast: 250, power: 0, theme: 'shield', col: '#7fb8ff', type: 'blunt', g: 'shield', steps: [{ t: 'zone', from: 'self', follow: true, r: 4.2, dur: 8000, effect: 'aegis', red: 0.45, reflect: 0.25, tick: 500 }], desc: 'A dome of light follows you for 8 seconds: allies inside take 45% less damage and enemies who strike them take a quarter back.' });
  def('bulwark', W, 'rallying_banner', 'Rallying Banner', 55, { cd: 30000, mp: 36, cast: 400, power: 0, theme: 'light', col: '#ffe08a', type: 'blunt', g: 'sun', steps: [{ t: 'totem', kind: 'banner', from: 'self', dur: 12000, every: 1000, aura: { heal: 0.03, dmg: 0.12 }, r: 6 }], desc: 'Plant a banner. Everyone near it heals 3% a second and hits 12% harder for 12 seconds.' });
  def('bulwark', W, 'bastion_of_dawn', 'Bastion of Dawn', 80, { cd: 45000, mp: 55, cast: 500, power: 90, theme: 'light', col: '#fff0b0', type: 'arcane', g: 'sun', steps: [{ t: 'rings', from: 'self', n: 3, gap: 1200, speed: 6, w: 1.2, power: 90, warn: 300 }, { t: 'zone', from: 'self', follow: true, r: 6, dur: 10000, effect: 'holy', tick: 800, power: 50, heal: 0.05 }], desc: 'A sunrise on your shoulders: for 10 seconds the ground around you heals allies and burns enemies, and golden shockwaves pulse out.' });
  // ── MAGE ──
  def('pyromancer', M, 'meteor_swarm', 'Meteor Swarm', 35, { cd: 20000, mp: 36, cast: 450, power: 70, at: 'cursor', range: 10, theme: 'flame', col: '#ff7a2e', type: 'arcane', g: 'flame', steps: [{ t: 'rain', from: 'cursor', n: 9, area: 6, over: 2800, r: 1.9, power: 70, warn: 900, fall: 'meteor' }], desc: 'Call nine meteors down on the ground around your cursor.' });
  def('pyromancer', M, 'inferno_wheel', 'Inferno Wheel', 55, { cd: 26000, mp: 42, cast: 400, power: 42, theme: 'flame', col: '#ff9a3a', type: 'arcane', g: 'flame', steps: [{ t: 'beams', from: 'self', follow: true, n: 4, len: 8, w: 1.1, spin: 1.6, dur: 5000, tick: 350, power: 42, warn: 400 }], desc: 'Four jets of fire spin around you for five seconds, burning a wide ring.' });
  def('pyromancer', M, 'sun_collapse', 'Sun Collapse', 80, { cd: 45000, mp: 65, cast: 700, power: 260, at: 'cursor', range: 9, theme: 'sun', col: '#ffd36a', type: 'arcane', g: 'sun', steps: [{ t: 'vortex', from: 'cursor', r: 7, dur: 2600, pull: 4.5, power: 40, tick: 350, then: { power: 260, r: 4.4, stun: 2000 } }], desc: 'Fold a small sun into being: it drags everything in, then explodes.' });
  def('warlock', M, 'soul_chain', 'Soul Chain', 35, { cd: 14000, mp: 30, cast: 300, power: 62, theme: 'soul', col: '#a07aff', type: 'arcane', g: 'void', steps: [{ t: 'chain', jumps: 7, range: 5.5, power: 62, falloff: 0.92, steal: 0.12 }], desc: 'A bolt of stolen soul leaps from enemy to enemy — up to seven — and heals you from each.' });
  def('warlock', M, 'shade_legion', 'Shade Legion', 55, { cd: 32000, mp: 44, cast: 500, power: 52, theme: 'soul', col: '#8a6aff', type: 'arcane', g: 'skull', steps: [{ t: 'summon', kind: 'shade', n: 3, dur: 14000, power: 52, every: 1100, range: 7 }], desc: 'Three shades rise and fight for you for 14 seconds, hurling bolts at your enemies.' });
  def('warlock', M, 'doom_hex', 'Doom Hex', 80, { cd: 42000, mp: 60, cast: 600, power: 170, theme: 'void', col: '#c060ff', type: 'arcane', g: 'void', steps: [{ t: 'bombs', count: 8, delay: 3000, power: 170, r: 2.4, cascade: 0.5 }], desc: 'Hex the eight nearest enemies. Three seconds later every one detonates — and a detonation can set off its neighbours.' });
  def('sage', M, 'sanctuary_bloom', 'Sanctuary Bloom', 35, { cd: 24000, mp: 34, cast: 400, power: 38, at: 'cursor', range: 8, theme: 'petal', col: '#ff9ad0', type: 'arcane', g: 'leaf', steps: [{ t: 'zone', from: 'cursor', r: 4, dur: 9000, effect: 'bloom', tick: 1000, heal: 0.07, power: 38 }], desc: 'A flower of light opens where you point: allies in it heal 7% a second and enemies are scorched, for 9 seconds.' });
  def('sage', M, 'divine_judgment', 'Divine Judgment', 55, { cd: 28000, mp: 48, cast: 500, power: 90, theme: 'light', col: '#fff0b0', type: 'arcane', g: 'sun', steps: [{ t: 'lanes', aim: 'mobs', n: 6, len: 14, w: 1.6, gap: 380, power: 90, warn: 700 }, { t: 'heal', pct: 0.15, radius: 9 }], desc: 'Beams of judgment descend on six enemies one after another; your party is mended by 15%.' });
  def('sage', M, 'celestial_choir', 'Celestial Choir', 80, { cd: 44000, mp: 62, cast: 500, power: 55, theme: 'light', col: '#e8f4ff', type: 'arcane', g: 'star', steps: [{ t: 'orbit', n: 4, R: 2.8, dur: 12000, tick: 700, power: 55, r: 0.9, spin: -2.4, heal: 0.025 }], desc: 'Four seraph lights circle you for 12 seconds, smiting enemies and mending allies near them.' });
  // ── ARCHER ──
  def('ranger', A, 'thorn_barrage', 'Thorn Barrage', 35, { cd: 18000, mp: 30, cast: 350, power: 46, at: 'cursor', range: 11, theme: 'thorn', col: '#7fe05a', type: 'pierce', g: 'leaf', steps: [{ t: 'rain', from: 'cursor', n: 16, area: 5, over: 1800, r: 1.3, power: 46, warn: 600, fall: 'arrow' }, { t: 'zone', from: 'cursor', r: 5, dur: 5000, effect: 'slow', tick: 500, power: 0 }], desc: 'Sixteen arrows fall across an area, then thorns grow to slow everything in it.' });
  def('ranger', A, 'wild_companion', 'Wild Companion', 55, { cd: 34000, mp: 42, cast: 400, power: 60, theme: 'spirit', col: '#cfae7a', type: 'slash', g: 'fang', steps: [{ t: 'summon', kind: 'wolf', n: 2, dur: 16000, power: 60, every: 900, range: 6 }], desc: 'Two wolves of the wild answer your call for 16 seconds and run down your enemies.' });
  def('ranger', A, 'hunters_moon', "Hunter's Moon", 80, { cd: 40000, mp: 58, cast: 500, power: 96, theme: 'feather', col: '#cfe8ff', type: 'pierce', g: 'star', steps: [{ t: 'chain', jumps: 10, range: 9, power: 96, falloff: 0.96, vuln: { v: 0.2, ms: 6000 } }], desc: 'A silver arrow that never stops: it seeks up to ten enemies, leaving each one more vulnerable.' });
  def('sniper', A, 'piercing_rail', 'Piercing Rail', 35, { cd: 15000, mp: 26, cast: 700, power: 190, theme: 'bolt', col: '#ffe36b', type: 'pierce', g: 'bolt', steps: [{ t: 'lanes', aim: 'cursor', n: 1, len: 22, w: 1.2, gap: 0, power: 190, warn: 900 }], desc: 'Line up a shot: after a breath, a rail of force punches through everything in a long, straight line.' });
  def('sniper', A, 'overwatch_nest', 'Overwatch Nest', 55, { cd: 32000, mp: 40, cast: 500, power: 38, theme: 'gear', col: '#b0b8c8', type: 'pierce', g: 'eye', steps: [{ t: 'totem', kind: 'turret', from: 'self', dur: 12000, every: 550, power: 38, range: 10 }], desc: 'Deploy an automatic turret that shoots the nearest enemy twice a second for 12 seconds.' });
  def('sniper', A, 'deaths_mark', "Death's Mark", 80, { cd: 40000, mp: 58, cast: 500, power: 240, theme: 'bomb', col: '#ff5a5a', type: 'pierce', g: 'skull', steps: [{ t: 'bombs', count: 6, delay: 2500, power: 240, r: 1.6, cascade: 0 }], desc: 'Mark the six toughest enemies. Two and a half seconds later each takes a massive hit.' });
  def('windrunner', A, 'gale_dance', 'Gale Dance', 35, { cd: 15000, mp: 26, cast: 150, power: 55, theme: 'wind', col: '#d0f0ff', type: 'slash', g: 'wind', steps: [{ t: 'blink', to: 'nearest', hits: 4, interval: 200, power: 55, finisher: { power: 80, r: 2.4 } }], desc: 'Become the wind: appear behind the nearest enemy and slash it four times, ending with a gust.' });
  def('windrunner', A, 'cyclone_wall', 'Cyclone Wall', 55, { cd: 24000, mp: 36, cast: 350, power: 70, theme: 'wind', col: '#bfe8ff', type: 'arcane', g: 'wind', steps: [{ t: 'wall', span: 9, w: 1.2, speed: 7, dur: 2200, power: 70, push: 3.5 }], desc: 'Throw a wall of wind ahead of you; it sweeps everything before it and shoves it back.' });
  def('windrunner', A, 'tempest_crown', 'Tempest Crown', 80, { cd: 42000, mp: 60, cast: 400, power: 45, theme: 'feather', col: '#e0f4ff', type: 'arcane', g: 'wind', steps: [{ t: 'orbit', n: 6, R: 3, dur: 10000, tick: 400, power: 45, r: 0.8, spin: 3.6 }, { t: 'rings', from: 'self', n: 3, gap: 1800, speed: 7, w: 1.3, power: 80, warn: 200 }], desc: 'A crown of six storm feathers circles you for 10 seconds, and shockwaves roll out of the eye.' });
  // ── BLACKSMITH ──
  def('weaponsmith', B, 'blade_rain', 'Rain of Blades', 35, { cd: 16000, mp: 28, cast: 300, power: 62, theme: 'blade', col: '#d8e4f0', type: 'slash', g: 'anvil', steps: [{ t: 'lanes', aim: 'fan', n: 7, spread: 1.5, len: 11, w: 1.0, gap: 90, power: 62, warn: 350 }], desc: 'Hurl seven forged blades in a fan; each strikes a long line.' });
  def('weaponsmith', B, 'molten_tide', 'Molten Tide', 55, { cd: 26000, mp: 40, cast: 450, power: 88, theme: 'flame', col: '#ff8a3a', type: 'blunt', g: 'flame', steps: [{ t: 'wall', span: 7, w: 1.5, speed: 5, dur: 3500, power: 88, push: 0 }], desc: 'Pour a wave of molten metal ahead of you; it scorches everything in its path.' });
  def('weaponsmith', B, 'masterwork_strike', 'Masterwork Strike', 80, { cd: 42000, mp: 60, cast: 300, power: 280, theme: 'gear', col: '#ffd36a', type: 'blunt', g: 'anvil', steps: [{ t: 'blink', to: 'nearest', hits: 3, interval: 260, power: 120, finisher: { power: 280, r: 3.2 } }], desc: 'Your greatest piece of work: strike the nearest enemy three times with the hammer, then bring down the anvil.' });
  def('armorsmith', B, 'spiked_bastion', 'Spiked Bastion', 35, { cd: 22000, mp: 28, cast: 300, power: 40, theme: 'gear', col: '#9aa3ad', type: 'blunt', g: 'shield', steps: [{ t: 'zone', from: 'self', follow: true, r: 3.2, dur: 8000, effect: 'aegis', red: 0.35, reflect: 0.5, tick: 700, power: 40 }], desc: 'Plates of spikes rise around you for 8 seconds: you take 35% less, enemies in reach are cut and take half of what they deal back.' });
  def('armorsmith', B, 'iron_totem', 'Iron Totem', 55, { cd: 30000, mp: 38, cast: 450, power: 30, theme: 'gear', col: '#8a929c', type: 'blunt', g: 'anvil', steps: [{ t: 'totem', kind: 'anvil', from: 'self', dur: 12000, every: 800, power: 30, range: 6, aura: { taunt: true, red: 0.3 }, r: 6 }], desc: 'An iron totem drags every enemy near it into a fight with you — and makes you tougher while it stands.' });
  def('armorsmith', B, 'colossus_plating', 'Colossus Plating', 80, { cd: 44000, mp: 58, cast: 500, power: 100, theme: 'rock', col: '#c8d0d8', type: 'blunt', g: 'shield', steps: [{ t: 'buff', dur: 10000, buff: { red: 0.35 }, shield: 200 }, { t: 'rings', from: 'self', n: 4, gap: 2000, speed: 5.5, w: 1.5, power: 100, warn: 200 }], desc: 'Clad yourself in colossal plate: a huge shield, 35% less damage and a shockwave every two seconds.' });
  // ── ALCHEMIST ──
  def('apothecary', AL, 'healing_mist', 'Healing Mist', 35, { cd: 22000, mp: 30, cast: 350, power: 0, theme: 'potion', col: '#7fe0a0', type: 'arcane', g: 'drop', steps: [{ t: 'zone', from: 'self', follow: true, r: 4.5, dur: 8000, effect: 'bloom', tick: 800, heal: 0.06, power: 0 }], desc: 'A green mist drifts with you for 8 seconds, healing allies inside by 6% every moment.' });
  def('apothecary', AL, 'elixir_orbs', 'Elixir Orbs', 55, { cd: 30000, mp: 40, cast: 400, power: 40, theme: 'potion', col: '#ffb0e0', type: 'arcane', g: 'drop', steps: [{ t: 'orbit', n: 3, R: 2.4, dur: 10000, tick: 600, power: 40, r: 0.85, spin: 2.2, heal: 0.02 }], desc: 'Three bubbling elixirs circle you, splashing enemies and mending allies near them.' });
  def('apothecary', AL, 'panacea_rain', 'Panacea Rain', 80, { cd: 44000, mp: 60, cast: 500, power: 55, theme: 'potion', col: '#aaf0ff', type: 'arcane', g: 'drop', steps: [{ t: 'rain', from: 'self', n: 14, area: 8, over: 3000, r: 2, power: 55, warn: 500, fall: 'drop', healAllies: 0.04 }], desc: 'Fourteen droplets of liquid cure fall around you: enemies are burned, allies are healed 4% by each.' });
  def('bombardier', AL, 'cluster_bomb', 'Cluster Bomb', 35, { cd: 16000, mp: 28, cast: 350, power: 52, at: 'cursor', range: 10, theme: 'bomb', col: '#ff9a4a', type: 'blunt', g: 'flame', steps: [{ t: 'rain', from: 'cursor', n: 12, area: 4, over: 1500, r: 1.5, power: 52, warn: 450, fall: 'bomb' }], desc: 'Lob a cluster of twelve bombs that rain down on a small area.' });
  def('bombardier', AL, 'sticky_charges', 'Sticky Charges', 55, { cd: 28000, mp: 40, cast: 450, power: 150, theme: 'bomb', col: '#ffd24a', type: 'blunt', g: 'bolt', steps: [{ t: 'bombs', count: 5, delay: 2200, power: 150, r: 2.2, cascade: 0 }], desc: 'Stick a charge to each of the five nearest enemies. Each blows up two seconds later.' });
  def('bombardier', AL, 'chain_reaction', 'Chain Reaction', 80, { cd: 42000, mp: 60, cast: 500, power: 130, theme: 'bomb', col: '#ff5a2a', type: 'blunt', g: 'flame', steps: [{ t: 'chain', jumps: 9, range: 6, power: 130, falloff: 0.97, blast: 1.8 }], desc: 'A fuse leaps from enemy to enemy — nine of them — and every one blows up in a fireball.' });
  // ── MERCHANT ──
  def('auctioneer', ME, 'gavel_slam', 'Gavel Slam', 35, { cd: 16000, mp: 26, cast: 150, power: 90, theme: 'coin', col: '#ffd36a', type: 'blunt', g: 'coin', steps: [{ t: 'leap', dist: 5, power: 90, r: 2.6, stun: 1500, rings: 1 }], desc: 'Leap and bring down a golden gavel: "Sold!" — everything near the landing is stunned.' });
  def('auctioneer', ME, 'bidding_war', 'Bidding War', 55, { cd: 30000, mp: 42, cast: 400, power: 42, theme: 'coin', col: '#ffe36b', type: 'blunt', g: 'coin', steps: [{ t: 'orbit', n: 4, R: 2.6, dur: 9000, tick: 500, power: 42, r: 0.8, spin: 2.8 }, { t: 'nova', at: 9000, from: 'self', r: 4, power: 110, stun: 800 }], desc: 'Four gold coins circle you for 9 seconds, and when the bidding closes they all burst outward.' });
  def('auctioneer', ME, 'sold', 'Sold!', 80, { cd: 44000, mp: 62, cast: 500, power: 80, at: 'cursor', range: 9, theme: 'coin', col: '#fff0a0', type: 'blunt', g: 'coin', steps: [{ t: 'rings', from: 'cursor', n: 2, gap: 700, speed: 6, w: 1.4, power: 90, warn: 700 }, { t: 'rain', from: 'cursor', n: 16, area: 6, over: 2200, r: 1.6, power: 80, warn: 600, fall: 'coin' }], desc: 'The hammer falls: two golden shockwaves, then a shower of coins heavy enough to hurt.' });
  def('caravan_master', ME, 'pack_mule', 'Pack Mule', 35, { cd: 26000, mp: 30, cast: 400, power: 70, theme: 'spirit', col: '#c8a070', type: 'blunt', g: 'fang', steps: [{ t: 'summon', kind: 'mule', n: 1, dur: 14000, power: 70, every: 1300, range: 4 }], desc: 'Your mule joins the fight for 14 seconds and kicks like a mule.' });
  def('caravan_master', ME, 'trade_winds', 'Trade Winds', 55, { cd: 26000, mp: 36, cast: 350, power: 50, theme: 'wind', col: '#a8e8ff', type: 'arcane', g: 'wind', steps: [{ t: 'wall', span: 8, w: 1.4, speed: 6, dur: 2600, power: 50, push: 4 }, { t: 'buff', dur: 6000, buff: { dmg: 0.1 }, radius: 8 }], desc: 'A gale pushes enemies back and fills your party\'s sails: +10% damage for 6 seconds.' });
  def('caravan_master', ME, 'grand_caravan', 'Grand Caravan', 80, { cd: 46000, mp: 60, cast: 500, power: 60, theme: 'gear', col: '#ffd890', type: 'blunt', g: 'coin', steps: [{ t: 'totem', kind: 'wagon', from: 'self', dur: 14000, every: 900, power: 60, range: 7, aura: { heal: 0.035, dmg: 0.15 }, r: 7 }], desc: 'A great wagon rolls in and parks: allies near it heal 3.5% a second and hit 15% harder, and its guards shoot your enemies.' });
}
