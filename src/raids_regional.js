// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// THE REGIONAL RAIDS — eight more multi-boss raids, one for a region of every level band. Pure data; the engine is src/server/raids.js and the
// boss scripts are src/server/bosses.js (every boss below has its own ordered list of floor patterns, see RAID_MECH).
//
//   The Barrow of the Hollow King  Lv  8+  Gloomwood        3 wings      The Tidegrave Reliquary   Lv 16+  Saltmere Coast  4 wings
//   Rimefang's Aerie               Lv 24+  Frostpeak        4 wings      The Tomb of the Sun-King  Lv 32+  Sunscorch Dunes 4 wings
//   The Mycelial Heart             Lv 56+  the Sporewilds   4 wings      The Grand Orrery          Lv 68+  Clockwork       4 wings
//   Maw of the Leviathan           Lv 78+  the Archipelago  4 wings      The Unwritten Throne      Lv 96+  Starfall        5 wings
//
// Every boss leaves a CORE (one is guaranteed) and SHARDS, every wing leaves raid ESSENCE, and the set recipes (src/raidsets.js) need all three: a
// raid's whole armoury is forged from what its bosses drop. They also drop unique raid-forged pieces of their own.
// New phase effects used here (on top of adds / meteors / soak / interrupt / shield / enrage, see the older raids):
//   pulse { name, every, pct }              the whole raid takes pct of its maximum health at every beat: heal through it
//   bomb  { name, every, r, pct, ms }       one raider is marked; ms later it detonates: everyone within r (the marked one too) takes pct. SPREAD OUT.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const RAID_MECH = {};   // boss key -> the floor patterns it knows, in the order it learns them (read by src/server/bosses.js)

export function buildRegionalRaids({ RAIDS, add, tier, mobDef, bossDef }) {
  const NT = { ore: 'coal', ing: 'coal' }, vt = tier('voidglass'), dt = tier('drakesteel'), ct = tier('celestine'), et = tier('eternium'), nt = tier('nullsteel'), st = tier('solarite'), mt = tier('mythril'), wt = tier('worldsteel');
  // a boss: its own name, look, level, attack moves and floor patterns
  const boss = (id, name, shape, color, L, tr, moves, pats, extra = {}) => { RAID_MECH[id] = pats; return add(id, { ...bossDef(name, shape, color, L, tr, moves), mech: id, ...extra }); };
  const mob = (id, name, shape, color, L, role, tr = NT, xp = 1) => add(id, { ...mobDef(name, shape, color, L, role, tr), xp: Math.round(L * 6 * xp) });
  // phase helpers
  const A = (key, n, every, cap) => ({ key, n, every, cap }), M = (every, radius, pct) => ({ every, radius, pct }), S = (every, r, pct) => ({ every, r, pct }), I = (name, every, ms, pct) => ({ name, every, ms, pct });
  const P = (name, every, pct) => ({ name, every, pct }), B = (name, every, r, pct, ms = 4600) => ({ name, every, r, pct, ms });
  const E = (speed, atk) => ({ speed, atk }), b = (key, hpMult = 1, fx) => ({ key, hpMult, ...(fx != null ? { fx } : {}) });

  // ═════════════ 1 · THE BARROW OF THE HOLLOW KING (Gloomwood) ═════════════
  mob('hb_thorn', 'Thornling', 'imp', '#6aa84a', 9, 'fast'); mob('hb_spore', 'Gravemoss Wisp', 'wisp', '#9ad08a', 10, 'caster'); mob('hb_guard', 'Barrow Guard', 'skeleton', '#b8c0a8', 11, 'tank');
  boss('hb_oak', 'Oakheart, the Thorn Warden', 'golem', '#5a8a3a', 9, NT, ['smash', 'slam', 'root_lash', 'thorn_volley'], ['fan', 'brood', 'rings', 'walls', 'rain']);
  boss('hb_moss', 'Mossveil the Hag', 'witch', '#6ab07a', 10, NT, ['spit', 'nova', 'root_lash'], ['molten', 'orbs', 'spots', 'rain']);
  boss('hb_rot', 'Rotmaw the Weeping', 'witch', '#a07ab8', 10, NT, ['spit', 'nova', 'rift_beam'], ['brood', 'lanes', 'molten', 'nova']);
  boss('hb_king', 'Aldous, the Hollow King', 'skeleton', '#c8d0b8', 12, NT, ['smash', 'void_slam', 'sentence', 'lunge'], ['blades', 'crossfire', 'nova', 'spots', 'closing']);
  RAIDS.hollow_barrow = {
    id: 'hollow_barrow', name: 'The Barrow of the Hollow King', short: 'the Barrow', minLevel: 8, size: 5, entry: { map: 'gloomwood', npc: 'Barrow-Warden Ysmeine', say: ['The old king did not die. He was buried alive, and he has had a very long time to think about it.'] },
    theme: 'cave', color: '#7ab86a', tier: ['hollow', 'sun'], lootLevel: 11, title: 'Barrow-Breaker', blurb: 'The first great raid: a barrow under Gloomwood. A warden of living roots, two hags who keep the rot, and a king who would not stay buried. Three wings for a small party at the start of the long road.',
    set: { name: 'Barrowforged', def: ['rootbound', 'Rootbound', { thorns: 0.1, regen: 0.006 }], off: ['hollowbane', 'Hollowbane', { ls: 0.03, dmg: 0.05 }], two: { dmg: 0.03, regen: 0.003 }, four: { thorns: 0.12, ls: 0.025, dmg: 0.04 } },
    essence: 'Barrow Dust', cores: { hb_oak: ['Heartwood of Oakheart', 'A knot of living wood that still tries to grow.'], hb_moss: ['Moss-Hag\'s Eye', 'It watches you from the jar.'], hb_rot: ['Rotmaw\'s Last Tear', 'Salt, grave-water and sorrow.'], hb_king: ['Crown-Shard of Aldous', 'A splinter of the king\'s hollow crown.'] },
    shards: { hb_oak: 'Thorn Splinter', hb_moss: 'Hag-Moss', hb_rot: 'Rotbloom Petal', hb_king: 'Barrow Bone' },
    wings: [
      { id: 'hb_1', lvl: 9, name: 'The Thorn Gate', theme: 'swamp', seed: 8301, bosses: [b('hb_oak', 1)], intro: ['WING 1 — THE THORN GATE', 'Oakheart wakes. The roots remember every axe.'],
        phases: [{ at: 0.75, say: ['THORNLINGS', 'The hedges split and the thornlings pour out.'], adds: A('hb_thorn', 2, 14000, 6) }, { at: 0.5, say: ['ROOT SLAM', 'Oakheart drives a root under one of you. Share the blow.'], soak: S(18000, 3.2, 0.85) }, { at: 0.25, say: ['OAKHEART ENRAGES', 'The Warden is done being patient.'], enrage: E(1.25, 1.15), meteors: M(6000, 2.2, 0.18) }] },
      { id: 'hb_2', lvl: 10, name: 'The Hags\' Hollow', theme: 'swamp', seed: 8302, bosses: [b('hb_moss', 1, 0.3), b('hb_rot', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE HAGS\' HOLLOW', 'Mossveil and Rotmaw share one cauldron and one grudge. Kill them close together.'],
        phases: [{ at: 0.9, say: ['THE ROT SPREADS', 'The air itself is sick. Keep your people healed.'], pulse: P('Blight', 6500, 0.05) }, { at: 0.6, say: ['A HEX IS BREWING', 'Mossveil starts a long cast. Stun her or the whole party pays.'], interrupt: I('Hag\'s Hex', 26000, 5200, 0.4) }, { at: 0.35, say: ['GRAVEMOSS', 'Wisps rise from the water to guard the pair.'], adds: A('hb_spore', 2, 15000, 5) }] },
      { id: 'hb_3', lvl: 12, name: 'The Barrow Throne', theme: 'cave', seed: 8303, bosses: [b('hb_king', 1.6)], intro: ['WING 3 — THE BARROW THRONE', 'Aldous lifts his head. "Is it spring already?"'],
        phases: [{ at: 0.8, say: ['THE ROYAL GUARD', 'The king\'s guard rise. He cannot be hurt while they stand.'], shield: true, adds: A('hb_guard', 2, 18000, 4) }, { at: 0.55, say: ['GRAVE-CHILL', 'The king marks a raider. SPREAD OUT before it breaks.'], bomb: B('Grave-chill', 15000, 4.2, 0.45) }, { at: 0.3, say: ['THE CEILING FALLS', 'The barrow roof comes down in pieces.'], meteors: M(5500, 2.3, 0.22), enrage: E(1.15, 1.15) }] },
    ],
  };

  // ═════════════ 2 · THE TIDEGRAVE RELIQUARY (Saltmere Coast) ═════════════
  mob('tg_crab', 'Reliquary Crab', 'crab', '#d8805a', 17, 'tank'); mob('tg_drowned', 'Drowned Sailor', 'husk', '#7aa8b8', 19, 'grunt'); mob('tg_wisp', 'Deep Lantern', 'lantern', '#8ad8f0', 20, 'caster'); mob('tg_spawn', 'Ink Spawn', 'jelly', '#2a3a6a', 21, 'fast');
  boss('tg_brine', 'Brineclaw, the Gate Crab', 'crab', '#d8805a', 17, NT, ['smash', 'slam', 'lunge', 'colossus_stomp'], ['charge', 'tide', 'rings', 'grid']);
  boss('tg_naia', 'Siren Naia', 'harpy', '#8ad8c8', 19, NT, ['nova', 'spit', 'rift_beam'], ['orbs', 'tide', 'spots', 'rain']);
  boss('tg_thessa', 'Siren Thessa', 'harpy', '#c8a8e8', 19, NT, ['nova', 'spit', 'sentence'], ['lanes', 'orbs', 'nova', 'eclipse']);
  boss('tg_vess', 'Admiral Vess the Drowned', 'warden', '#4a7a8a', 20, NT, ['smash', 'slam', 'lunge', 'magma_burst'], ['barrage', 'charge', 'rings', 'crossfire', 'walls']);
  boss('tg_ulm', 'Ulmaroth, the Black Tide', 'kraken', '#2a5a8a', 22, NT, ['slam', 'colossus_stomp', 'rift_beam', 'void_slam'], ['tide', 'closing', 'barrage', 'maelstrom', 'rain']);
  RAIDS.tidegrave = {
    id: 'tidegrave', name: 'The Tidegrave Reliquary', short: 'the Reliquary', minLevel: 16, size: 5, entry: { map: 'saltmere', npc: 'Tide-Warden Corra', say: ['The sea gives back what it takes, eventually. The Reliquary is where it keeps the receipts.'] },
    theme: 'swamp', color: '#4ab0d8', tier: ['moon', 'cinder'], lootLevel: 20, title: 'Tidebreaker', blurb: 'A drowned temple under the Saltmere cliffs. A crab the size of a house, two sirens who must fall together, an admiral who never left his ship, and the thing that sleeps below it all.',
    set: { name: 'Tidegrave', def: ['tidewarded', 'Tidewarded', { def: 4, regen: 0.008 }], off: ['riptide', 'Riptide', { slowOnHit: 1600, dmg: 0.05 }], two: { dmg: 0.035, regen: 0.004 }, four: { slowOnHit: 1500, thorns: 0.1, dmg: 0.05 } },
    essence: 'Salt of the Deep', cores: { tg_brine: ['Brineclaw\'s Pincer-Tip', 'Barnacled, enormous, still twitching.'], tg_naia: ['Naia\'s Pearl', 'It sings when the tide is out.'], tg_thessa: ['Thessa\'s Lament-Shell', 'Hold it to your ear and weep.'], tg_vess: ['Admiral\'s Compass', 'Points at whoever wronged him.'], tg_ulm: ['Heart of the Black Tide', 'It beats once a tide.'] },
    shards: { tg_brine: 'Reliquary Chitin', tg_naia: 'Siren Scale', tg_thessa: 'Lament Pearl-Dust', tg_vess: 'Barnacled Brass', tg_ulm: 'Inkstone' },
    wings: [
      { id: 'tg_1', lvl: 17, name: 'The Brine Gate', theme: 'swamp', seed: 8311, bosses: [b('tg_brine', 1)], intro: ['WING 1 — THE BRINE GATE', 'Brineclaw has been holding this door since before the temple sank.'],
        phases: [{ at: 0.8, say: ['CRABLINGS', 'The tide pools boil with crabs.'], adds: A('tg_crab', 2, 15000, 6) }, { at: 0.55, say: ['CLAW SMASH', 'A claw slams down on one of you. Share it.'], soak: S(17000, 3.4, 0.88) }, { at: 0.3, say: ['BRINECLAW ENRAGES', 'Foam and fury.'], enrage: E(1.25, 1.15), meteors: M(5800, 2.2, 0.2) }] },
      { id: 'tg_2', lvl: 19, name: 'The Pearl Choir', theme: 'swamp', seed: 8312, bosses: [b('tg_naia', 1, 0.3), b('tg_thessa', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE PEARL CHOIR', 'Two sirens, one harmony. Break it together or the survivor sings louder.'],
        phases: [{ at: 0.85, say: ['THE SONG BEGINS', 'Their voices drag at your lungs.'], pulse: P('Drowning song', 6000, 0.055) }, { at: 0.65, say: ['SIREN\'S LAMENT', 'A long note. Stun a siren before it ends.'], interrupt: I('Siren\'s Lament', 25000, 5200, 0.42) }, { at: 0.35, say: ['DEEP LANTERNS', 'The Choir calls its lights up from below.'], adds: A('tg_wisp', 2, 16000, 5) }] },
      { id: 'tg_3', lvl: 20, name: 'The Sunken Armoury', theme: 'cave', seed: 8313, bosses: [b('tg_vess', 1.3)], intro: ['WING 3 — THE SUNKEN ARMOURY', 'Admiral Vess has been defending his ship for three hundred years. It is not a ship.'],
        phases: [{ at: 1.01, say: ['THE DROWNED CREW', 'The admiral cannot be harmed while his crew stands.'], shield: true, adds: A('tg_drowned', 2, 17000, 6) }, { at: 0.6, say: ['BROADSIDE', 'Cannonballs, aimed at you.'], meteors: M(5200, 2.3, 0.22) }, { at: 0.35, say: ['MARKED FOR THE DEEP', 'The Admiral marks a raider. Spread out.'], bomb: B('Powder keg', 15000, 4.2, 0.45) }] },
      { id: 'tg_4', lvl: 22, name: 'The Black Tide', theme: 'swamp', seed: 8314, bosses: [b('tg_ulm', 1.8)], intro: ['WING 4 — THE BLACK TIDE', 'The floor is already wet. It should not be wet in here.'],
        phases: [{ at: 0.8, say: ['INK', 'Ink spawn bloom from the dark water.'], adds: A('tg_spawn', 3, 14000, 7) }, { at: 0.6, say: ['THE UNDERTOW', 'Ulmaroth pulls. Stack where the ring lands.'], soak: S(16000, 3.6, 0.9) }, { at: 0.4, say: ['THE TIDE RISES', 'Everything you stand on is a little less solid.'], pulse: P('Rising tide', 7000, 0.06), meteors: M(5500, 2.3, 0.22) }, { at: 0.2, say: ['THE BLACK TIDE', 'It breaks. Everything, at once.'], enrage: E(1.2, 1.2), bomb: B('Ink bloom', 14000, 4.4, 0.5), interrupt: I('Maelstrom Call', 30000, 5600, 0.5) }] },
    ],
  };

  // ═════════════ 3 · RIMEFANG'S AERIE (Frostpeak) ═════════════
  mob('rf_imp', 'Rime Imp', 'imp', '#aee0ff', 27, 'fast'); mob('rf_witch', 'Frost Acolyte', 'witch', '#bfe8ff', 28, 'caster'); mob('rf_wolf', 'Ice Wolf', 'hound', '#d8ecf8', 29, 'fast'); mob('rf_drake', 'Rime Drakeling', 'wyvern', '#8ad0ff', 30, 'grunt');
  boss('rf_grukk', 'Grukk, the Yeti Chieftain', 'brute', '#e0ecf4', 26, NT, ['smash', 'slam', 'lunge', 'stomp'], ['charge', 'walls', 'rings', 'fan']);
  boss('rf_isolde', 'Isolde the Frost-Witch', 'witch', '#9ad8ff', 28, NT, ['nova', 'spit', 'rift_beam'], ['closing', 'grid', 'orbs', 'spots', 'eclipse']);
  boss('rf_skoll', 'Skoll, the Rimehorn Stag', 'stag', '#c8e0f0', 28, NT, ['bite', 'lunge', 'claw', 'slam'], ['charge', 'blades', 'lanes', 'rain']);
  boss('rf_boreas', 'Boreas, the Raging Storm', 'stormcloud', '#b8c8ff', 29, NT, ['nova', 'rift_beam', 'rift_collapse'], ['lanes', 'crossfire', 'barrage', 'wheel', 'rain']);
  boss('rf_fang', 'Rimefang, the Frost Wyrm', 'wyvern', '#7ac8ff', 31, NT, ['colossus_stomp', 'world_slam', 'rift_beam', 'smash'], ['fan', 'closing', 'tide', 'grid', 'maelstrom']);
  RAIDS.rimefang = {
    id: 'rimefang', name: 'Rimefang\'s Aerie', short: 'the Aerie', minLevel: 24, size: 5, entry: { map: 'frostpeak', npc: 'Aerie Warden Hjalmar', say: ['Everything above the snow line answers to the wyrm. We stopped sending men up to ask it politely.'] },
    theme: 'snow', color: '#9ad8ff', tier: ['aether', 'voidglass'], lootLevel: 30, title: 'Wyrm-Frost', blurb: 'The summit of Frostpeak. A yeti chieftain, a frost-witch and her stag (who must fall together), a storm with a grudge, and the wyrm that makes the winter.',
    set: { name: 'Rimeforged', def: ['rimeward', 'Rimeward', { def: 5, hp: 30 }], off: ['frostbite', 'Frostbite', { slowOnHit: 1800, crit: 0.04 }], two: { crit: 0.02, regen: 0.003 }, four: { slowOnHit: 1600, dmg: 0.06, crit: 0.03 } },
    essence: 'Rime-Dust', cores: { rf_grukk: ['Grukk\'s Frozen Tusk', 'Cold enough to hurt through a glove.'], rf_isolde: ['Isolde\'s Winter-Eye', 'It has never once blinked.'], rf_skoll: ['Skoll\'s Fang-Tooth', 'Still sharp, still hungry.'], rf_boreas: ['Eye of the Storm', 'A scrap of sky in a bottle.'], rf_fang: ['Rimefang\'s Heart-Ice', 'It never melts. Some have tried.'] },
    shards: { rf_grukk: 'Yeti Fur-Mat', rf_isolde: 'Frost-Thread', rf_skoll: 'Wolfpelt Scrap', rf_boreas: 'Stormglass', rf_fang: 'Wyrm-Scale' },
    wings: [
      { id: 'rf_1', lvl: 26, name: 'The Frozen Approach', theme: 'snow', seed: 8321, bosses: [b('rf_grukk', 1)], intro: ['WING 1 — THE FROZEN APPROACH', 'Grukk beats his chest. The mountain answers.'],
        phases: [{ at: 0.8, say: ['THE HERD', 'Rime imps scramble down the ice.'], adds: A('rf_imp', 3, 13000, 7) }, { at: 0.55, say: ['AVALANCHE STOMP', 'Grukk stamps. Stack where it lands.'], soak: S(16000, 3.5, 0.9) }, { at: 0.3, say: ['GRUKK ENRAGES', 'He\'s done throwing snowballs.'], enrage: E(1.3, 1.15), meteors: M(5600, 2.3, 0.22) }] },
      { id: 'rf_2', lvl: 28, name: 'The Hall of Seers', theme: 'snow', seed: 8322, bosses: [b('rf_isolde', 1, 0.3), b('rf_skoll', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE HALL OF SEERS', 'Isolde and her stag fight as one. If one falls, the other howls.'],
        phases: [{ at: 0.85, say: ['FROSTBITE', 'The cold bites through your boots.'], pulse: P('Frostbite', 6000, 0.055) }, { at: 0.65, say: ['WINTER\'S EYE', 'Isolde opens the Eye. Stun her before it finishes.'], interrupt: I('Winter\'s Eye', 25000, 5200, 0.44) }, { at: 0.4, say: ['THE HERD', 'Ice wolves answer the call.'], adds: A('rf_wolf', 2, 15000, 6) }] },
      { id: 'rf_3', lvl: 29, name: 'The Avalanche Run', theme: 'snow', seed: 8323, bosses: [b('rf_boreas', 1.2)], intro: ['WING 3 — THE AVALANCHE RUN', 'Boreas is not a boss so much as a weather event that noticed you.'],
        phases: [{ at: 1.01, say: ['THE STORM BREAKS', 'Lightning and ice from the first heartbeat.'], meteors: M(5800, 2.2, 0.2) }, { at: 0.65, say: ['CHAIN STORM', 'The storm marks a raider. Stack to split the bolt.'], soak: S(15000, 3.6, 0.92) }, { at: 0.4, say: ['WHITEOUT', 'Everything is white and everything hurts.'], pulse: P('Whiteout', 6500, 0.05), bomb: B('Static charge', 16000, 4.2, 0.45) }] },
      { id: 'rf_4', lvl: 31, name: 'The Aerie', theme: 'snow', seed: 8324, bosses: [b('rf_fang', 1.9)], intro: ['WING 4 — THE AERIE', 'Rimefang unfolds from the ice like a coat being taken off.'],
        phases: [{ at: 0.8, say: ['THE BROOD', 'Drakelings drop from the nest.'], adds: A('rf_drake', 2, 15000, 6) }, { at: 0.6, say: ['FROST BREATH', 'The wyrm inhales. Stun it.'], interrupt: I('Frost Breath', 26000, 5400, 0.48) }, { at: 0.4, say: ['FALLING ICE', 'The cavern roof starts to let go.'], meteors: M(5200, 2.4, 0.24), bomb: B('Shatter', 15000, 4.4, 0.5) }, { at: 0.18, say: ['THE LONG WINTER', 'The wyrm gives everything.'], enrage: E(1.25, 1.2), soak: S(14000, 4, 0.95), pulse: P('Long winter', 7000, 0.055) }] },
    ],
  };

  // ═════════════ 4 · THE TOMB OF THE SUN-KING (Sunscorch Dunes) ═════════════
  mob('sk_scarab', 'Tomb Scarab', 'beetle', '#c8a030', 33, 'fast'); mob('sk_canopic', 'Canopic Guardian', 'golem', '#a89868', 35, 'tank'); mob('sk_mummy', 'Gilded Mummy', 'husk', '#e0c878', 36, 'grunt'); mob('sk_sand', 'Sand Wisp', 'wisp', '#ffb060', 35, 'caster');
  boss('sk_ankhet', 'Matriarch Ankhet', 'beetle', '#c8a030', 33, vt, ['smash', 'slam', 'lunge', 'thorn_volley'], ['brood', 'molten', 'rings', 'fan']);
  boss('sk_nebet', 'Embalmer Nebet-Ka', 'witch', '#a8a0d0', 34, vt, ['nova', 'spit', 'sentence'], ['orbs', 'spots', 'lanes', 'nova']);
  boss('sk_zaph', 'Djinn Zaphira', 'stormcloud', '#ffb060', 35, vt, ['nova', 'rift_beam', 'magma_burst'], ['fan', 'crossfire', 'rain', 'wheel']);
  boss('sk_rav', 'Djinn Ravael', 'wisp', '#60c8e8', 35, vt, ['nova', 'rift_beam', 'rift_collapse'], ['tide', 'blades', 'barrage', 'grid']);
  boss('sk_sun', 'Amun-Khet, the Sun-King', 'warden', '#ffd040', 37, vt, ['colossus_stomp', 'magma_burst', 'ember_fan', 'sentence', 'void_slam'], ['eclipse', 'fan', 'wheel', 'rings', 'maelstrom']);
  RAIDS.sunking = {
    id: 'sunking', name: 'The Tomb of the Sun-King', short: 'the Tomb', minLevel: 32, size: 5, entry: { map: 'sunscorch', npc: 'Sand-Warden Khepri', say: ['The dunes moved in the night and there is a door where there was not one. Nobody who went through has come back to complain.'] },
    theme: 'volcano', color: '#f0c040', tier: ['voidglass'], lootLevel: 36, title: 'Sunbreaker', blurb: 'A buried tomb under the Sunscorch Dunes. A beetle matriarch, an embalmer with a use for you, two djinn who must fall together, and a king who ruled the sun.',
    set: { name: 'Sunforged', def: ['sunward', 'Sunward', { hp: 40, regen: 0.007 }], off: ['solarflare', 'Solarflare', { dmg: 0.07, crit: 0.04 }], two: { dmg: 0.035, crit: 0.015 }, four: { dmg: 0.06, crit: 0.03, ls: 0.03 } },
    essence: 'Sun-Gold Dust', cores: { sk_ankhet: ['Ankhet\'s Scarab-Heart', 'Green gold, warm to the touch.'], sk_nebet: ['Nebet-Ka\'s Canopic Jar', 'Do not open. Do not ask.'], sk_zaph: ['Zaphira\'s Sand-Heart', 'Pours out and back in again.'], sk_rav: ['Ravael\'s Wind-Bottle', 'A trapped breeze with opinions.'], sk_sun: ['Heart of the Sun-King', 'A little sun, kept for later.'] },
    shards: { sk_ankhet: 'Scarab Carapace', sk_nebet: 'Embalming Resin', sk_zaph: 'Djinn-Glass', sk_rav: 'Wind-Etched Ivory', sk_sun: 'Sun-Gold Leaf' },
    wings: [
      { id: 'sk_1', lvl: 33, name: 'The Scarab Gate', theme: 'volcano', seed: 8331, bosses: [b('sk_ankhet', 1)], intro: ['WING 1 — THE SCARAB GATE', 'The walls are moving. The walls are scarabs.'],
        phases: [{ at: 0.85, say: ['THE SWARM', 'Scarabs boil from the stone.'], adds: A('sk_scarab', 3, 12000, 9) }, { at: 0.55, say: ['ACID SPRAY', 'Acid lands under one of you. Share it.'], soak: S(16000, 3.5, 0.9) }, { at: 0.3, say: ['ANKHET ENRAGES', 'The matriarch quickens.'], enrage: E(1.25, 1.2), meteors: M(5600, 2.2, 0.22) }] },
      { id: 'sk_2', lvl: 34, name: 'The Embalmers\' Hall', theme: 'cave', seed: 8332, bosses: [b('sk_nebet', 1.2)], intro: ['WING 2 — THE EMBALMERS\' HALL', 'Nebet-Ka measures you with her eyes.'],
        phases: [{ at: 1.01, say: ['THE CANOPIC GUARD', 'She cannot be hurt while her jars stand.'], shield: true, adds: A('sk_canopic', 2, 20000, 4) }, { at: 0.6, say: ['THE LINEN CURSE', 'A long cast. Stun her.'], interrupt: I('Curse of Linen', 26000, 5400, 0.45) }, { at: 0.35, say: ['BANDAGE-STORM', 'Strips of linen start looking for you.'], bomb: B('Wrapped', 15000, 4.2, 0.45), meteors: M(5800, 2.2, 0.2) }] },
      { id: 'sk_3', lvl: 35, name: 'The Sandstorm Court', theme: 'volcano', seed: 8333, bosses: [b('sk_zaph', 1, 0.3), b('sk_rav', 1, 0.7)], link: 'twin', intro: ['WING 3 — THE SANDSTORM COURT', 'Zaphira and Ravael were bound together as a punishment. They have grown fond of it.'],
        phases: [{ at: 0.8, say: ['THE DESERT WIND', 'Sand cuts everything.'], pulse: P('Sandstorm', 6000, 0.05) }, { at: 0.55, say: ['SAND MINES', 'A raider is marked. Spread out.'], bomb: B('Sand mine', 15000, 4.2, 0.45) }, { at: 0.35, say: ['WISH GRANTED', 'The djinn call wisps to the dance.'], adds: A('sk_sand', 2, 15000, 6), soak: S(17000, 3.6, 0.9) }] },
      { id: 'sk_4', lvl: 37, name: 'The Throne of the Sun', theme: 'volcano', seed: 8334, bosses: [b('sk_sun', 1.9)], intro: ['WING 4 — THE THRONE OF THE SUN', 'Amun-Khet raises one hand and the ceiling opens on a sun that is not there.'],
        phases: [{ at: 0.8, say: ['THE GILDED GUARD', 'The royal dead rise.'], adds: A('sk_mummy', 3, 15000, 7) }, { at: 0.6, say: ['SUNFALL', 'Fire from a sky that should not exist.'], meteors: M(5000, 2.4, 0.25) }, { at: 0.4, say: ['THE ECLIPSE', 'He drinks the light. Stun him before it ends.'], interrupt: I('Eclipse', 26000, 5600, 0.5), pulse: P('Scorching', 7000, 0.055) }, { at: 0.2, say: ['SOLAR FLARE', 'Everything, burning.'], enrage: E(1.25, 1.2), bomb: B('Solar flare', 14000, 4.5, 0.5), soak: S(14000, 4, 0.95) }] },
    ],
  };

  // ═════════════ 5 · THE MYCELIAL HEART (Sporewilds) ═════════════
  mob('my_spore', 'Sporeling', 'myconid', '#e07a6a', 57, 'fast', ct); mob('my_cap', 'Capguard', 'mushroom', '#c8e07a', 59, 'tank', ct); mob('my_wisp', 'Mycelial Wisp', 'wisp', '#e0ff8a', 60, 'caster', ct); mob('my_pod', 'Heart Pod', 'jelly', '#ff9ac0', 62, 'tank', ct);
  boss('my_vessa', 'Capmother Vessa', 'mushroom', '#e07a6a', 57, ct, ['smash', 'slam', 'spit', 'thorn_volley'], ['molten', 'brood', 'nova', 'spots']);
  boss('my_isk', 'Weaver Isk', 'spider', '#c8d890', 59, ct, ['bite', 'lunge', 'spit', 'rift_beam'], ['lanes', 'blades', 'grid', 'orbs']);
  boss('my_osk', 'Weaver Osk', 'spider', '#90c8a8', 59, ct, ['bite', 'lunge', 'spit', 'nova'], ['crossfire', 'brood', 'closing', 'rain']);
  boss('my_oak', 'Elder Blightoak', 'golem', '#7a9a4a', 60, et, ['smash', 'slam', 'root_lash', 'world_slam'], ['walls', 'rings', 'charge', 'molten', 'tide']);
  boss('my_heart', 'Ur-Mycelium, the Heart', 'myconid', '#e0ff8a', 63, et, ['colossus_stomp', 'rift_beam', 'void_slam', 'unwrite'], ['closing', 'eclipse', 'orbs', 'maelstrom', 'fan']);
  RAIDS.mycelium = {
    id: 'mycelium', name: 'The Mycelial Heart', short: 'the Heart', minLevel: 56, size: 5, entry: { map: 'rlm_spore_00', npc: 'Spore-Warden Pallo', say: ['It is one animal. The whole forest. It has been thinking for a very long time, and it has just thought of you.'] },
    theme: 'swamp', color: '#b8e060', tier: ['celestine', 'eternium'], lootLevel: 62, title: 'Heartcutter', blurb: 'Beneath the Sporewilds the whole forest is one body. A capmother and her spores, two weavers who must fall together, a blighted elder tree, and the Heart that holds it all.',
    set: { name: 'Sporebound', def: ['sporebloom', 'Sporebloom', { regen: 0.012, hp: 30 }], off: ['blightstrike', 'Blightstrike', { ls: 0.04, dmg: 0.05 }], two: { regen: 0.004, dmg: 0.03 }, four: { ls: 0.04, regen: 0.006, dmg: 0.05 } },
    essence: 'Spore Essence', cores: { my_vessa: ['Vessa\'s Gill-Heart', 'Pulses gently. Breathes out.'], my_isk: ['Isk\'s Spinneret', 'Spools silk by itself, quietly.'], my_osk: ['Osk\'s Silk-Gland', 'The thread of the other half of a mind.'], my_oak: ['Blightoak Knot', 'Black wood, wet from the inside.'], my_heart: ['Seed of the Heart', 'A new forest, waiting.'] },
    shards: { my_vessa: 'Cap-Flesh', my_isk: 'Isk-Silk', my_osk: 'Osk-Silk', my_oak: 'Blightwood Bark', my_heart: 'Heartroot' },
    wings: [
      { id: 'my_1', lvl: 57, name: 'The Fruiting Gate', theme: 'swamp', seed: 8341, bosses: [b('my_vessa', 1)], intro: ['WING 1 — THE FRUITING GATE', 'Vessa exhales a cloud that is mostly children.'],
        phases: [{ at: 0.9, say: ['SPORE CLOUDS', 'Everything you breathe is trying to live in you.'], pulse: P('Spores', 6500, 0.05) }, { at: 0.7, say: ['SPORELINGS', 'The caps burst and the spores walk.'], adds: A('my_spore', 3, 13000, 8) }, { at: 0.45, say: ['A GREAT CAP FALLS', 'Stack where the ring lands.'], soak: S(16000, 3.6, 0.9) }, { at: 0.25, say: ['VESSA ENRAGES', 'The cloud thickens.'], enrage: E(1.25, 1.2), meteors: M(5600, 2.3, 0.22) }] },
      { id: 'my_2', lvl: 59, name: 'The Chorus of Hyphae', theme: 'swamp', seed: 8342, bosses: [b('my_isk', 1, 0.3), b('my_osk', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE CHORUS OF HYPHAE', 'Isk and Osk think with the same web. Cut them down together.'],
        phases: [{ at: 0.85, say: ['THE WEB TIGHTENS', 'Silk everywhere. Everything is a thread.'], bomb: B('Silk-snare', 15000, 4.2, 0.45) }, { at: 0.6, say: ['THE CHORUS', 'A long note down the web. Stun a weaver.'], interrupt: I('Hyphal Chorus', 25000, 5200, 0.44) }, { at: 0.35, say: ['CAPGUARD', 'The web calls its guards.'], adds: A('my_cap', 2, 18000, 4) }] },
      { id: 'my_3', lvl: 60, name: 'The Rotwood', theme: 'swamp', seed: 8343, bosses: [b('my_oak', 1.3)], intro: ['WING 3 — THE ROTWOOD', 'The Blightoak has been dying for a thousand years. It is nowhere near finished.'],
        phases: [{ at: 0.85, say: ['THE ROT SPREADS', 'Blight in every breath.'], pulse: P('Blight', 6500, 0.055) }, { at: 0.6, say: ['ROOTQUAKE', 'A root drives up under a raider. Share it.'], soak: S(15000, 3.8, 0.92) }, { at: 0.35, say: ['WISPS', 'Mycelial wisps rise from the deadwood.'], adds: A('my_wisp', 2, 15000, 5), meteors: M(5400, 2.3, 0.22) }] },
      { id: 'my_4', lvl: 63, name: 'The Heart', theme: 'cave', seed: 8344, bosses: [b('my_heart', 2)], intro: ['WING 4 — THE HEART', 'The floor has a pulse. So does the ceiling. So do you, in time with it.'],
        phases: [{ at: 1.01, say: ['THE POD WALL', 'The Heart cannot be hurt while its pods live.'], shield: true, adds: A('my_pod', 2, 22000, 4) }, { at: 0.65, say: ['HEARTBEAT', 'The whole room pulses. Keep healing.'], pulse: P('Heartbeat', 6000, 0.06) }, { at: 0.45, say: ['SPORE-BURST', 'A raider is marked. Spread out.'], bomb: B('Spore-burst', 14500, 4.4, 0.5) }, { at: 0.22, say: ['THE HEART RACES', 'Faster, louder, everywhere.'], enrage: E(1.25, 1.2), interrupt: I('Mycelial Surge', 30000, 5600, 0.5), meteors: M(5000, 2.4, 0.25) }] },
    ],
  };

  // ═════════════ 6 · THE GRAND ORRERY (Clockwork Dominion) ═════════════
  mob('or_cog', 'Brass Cogling', 'automaton', '#d0a860', 69, 'fast', nt); mob('or_sentry', 'Orrery Sentry', 'automaton', '#a0a8b8', 71, 'tank', nt); mob('or_shard', 'Mirror Shard', 'shardling', '#c0e0ff', 72, 'caster', nt); mob('or_spark', 'Loose Spark', 'wisp', '#ffe080', 74, 'fast', nt);
  boss('or_brass', 'Piston-Warden Brassgrim', 'automaton', '#c8a060', 69, nt, ['smash', 'slam', 'lunge', 'colossus_stomp'], ['wheel', 'charge', 'grid', 'crossfire']);
  boss('or_dawn', 'The Reflection of Dawn', 'mirror', '#ffd8a8', 71, nt, ['lunge', 'nova', 'sentence'], ['blades', 'fan', 'lanes', 'orbs']);
  boss('or_dusk', 'The Reflection of Dusk', 'mirror', '#a8b8ff', 71, nt, ['lunge', 'nova', 'rift_beam'], ['blades', 'crossfire', 'spots', 'nova']);
  boss('or_calib', 'The Calibrator', 'titan', '#9aa0b0', 73, st, ['smash', 'world_slam', 'colossus_stomp', 'void_slam'], ['grid', 'barrage', 'rings', 'walls', 'eclipse']);
  boss('or_horo', 'Grandmaster Horologe', 'automaton', '#ffe080', 75, st, ['colossus_stomp', 'rift_beam', 'world_slam', 'unwrite', 'sentence'], ['maelstrom', 'wheel', 'eclipse', 'grid', 'barrage']);
  RAIDS.orrery = {
    id: 'orrery', name: 'The Grand Orrery', short: 'the Orrery', minLevel: 68, size: 5, entry: { map: 'rlm_gear_00', npc: 'Orrery Steward Cog-9', say: ['It models the heavens in brass. Lately the heavens have been doing the same to us.'] },
    theme: 'cave', color: '#ffc860', tier: ['nullsteel', 'solarite'], lootLevel: 74, title: 'Clockbreaker', blurb: 'The great brass heart of the Clockwork Dominion. A piston-warden, two reflections that must fall together, a calibrator that checks you for flaws, and the Grandmaster who winds it all.',
    set: { name: 'Clockwork', def: ['cogwork', 'Cogwork', { def: 6, spd: 1 }], off: ['precision', 'Precision', { crit: 0.07, dmg: 0.04 }], two: { crit: 0.02, dmg: 0.03 }, four: { crit: 0.04, dmg: 0.06, spd: 1 } },
    essence: 'Brass Filings', cores: { or_brass: ['Brassgrim\'s Piston-Heart', 'It does not stop. It has never stopped.'], or_dawn: ['Shard of the Dawn Mirror', 'Shows you at your best. It is unsettling.'], or_dusk: ['Shard of the Dusk Mirror', 'Shows you at your worst. It is accurate.'], or_calib: ['The Calibrator\'s Lens', 'It has found something wrong with you.'], or_horo: ['Horologe\'s Mainspring', 'Wound once, at the beginning of everything.'] },
    shards: { or_brass: 'Piston Rod', or_dawn: 'Dawnglass', or_dusk: 'Duskglass', or_calib: 'Calibration Gear', or_horo: 'Chronosteel Spring' },
    wings: [
      { id: 'or_1', lvl: 69, name: 'The Escapement Hall', theme: 'cave', seed: 8351, bosses: [b('or_brass', 1)], intro: ['WING 1 — THE ESCAPEMENT HALL', 'Brassgrim does not announce himself. The floor starts counting.'],
        phases: [{ at: 0.85, say: ['COGLINGS', 'The gears shed their children.'], adds: A('or_cog', 3, 12000, 9) }, { at: 0.6, say: ['PRESSURE VENT', 'A ring of steam lands on a raider. Share it.'], soak: S(15000, 3.6, 0.9) }, { at: 0.35, say: ['OVERWIND', 'Faster. Hotter.'], enrage: E(1.3, 1.2), pulse: P('Steam', 6500, 0.05) }] },
      { id: 'or_2', lvl: 71, name: 'The Mirror Gallery', theme: 'snow', seed: 8352, bosses: [b('or_dawn', 1, 0.3), b('or_dusk', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE MIRROR GALLERY', 'Dawn and Dusk, bound by one hinge. Break them together.'],
        phases: [{ at: 0.85, say: ['SHATTERED LIGHT', 'Glass splinters hang in the air.'], adds: A('or_shard', 2, 15000, 6) }, { at: 0.6, say: ['REFLECTED LIGHT', 'A long cast. Stun a mirror.'], interrupt: I('Reflected Light', 25000, 5200, 0.45) }, { at: 0.35, say: ['TWO FACES', 'A raider is marked. Spread out.'], bomb: B('Refraction', 15000, 4.2, 0.45), meteors: M(5600, 2.2, 0.22) }] },
      { id: 'or_3', lvl: 73, name: 'The Calibration Chamber', theme: 'cave', seed: 8353, bosses: [b('or_calib', 1.4)], intro: ['WING 3 — THE CALIBRATION CHAMBER', '"Deviation detected," the Calibrator says, looking at you.'],
        phases: [{ at: 1.01, say: ['THE SENTRIES', 'The Calibrator cannot be harmed while its sentries stand.'], shield: true, adds: A('or_sentry', 2, 19000, 4) }, { at: 0.65, say: ['CALIBRATION BEAT', 'A pulse every few seconds. Keep healing.'], pulse: P('Calibration', 6000, 0.055) }, { at: 0.4, say: ['RECALIBRATING', 'Stack where the ring lands.'], soak: S(15000, 3.8, 0.92), interrupt: I('Recalibrate', 28000, 5400, 0.48) }] },
      { id: 'or_4', lvl: 75, name: 'The Planetarium', theme: 'cave', seed: 8354, bosses: [b('or_horo', 2)], intro: ['WING 4 — THE PLANETARIUM', 'Horologe winds a spring that is also the sky.'],
        phases: [{ at: 0.8, say: ['SPARKS', 'Loose sparks drift from the orrery.'], adds: A('or_spark', 3, 14000, 8) }, { at: 0.6, say: ['COMETS', 'Falling comets, aimed at you.'], meteors: M(4800, 2.4, 0.25) }, { at: 0.4, say: ['TIME STOPS', 'He stops the spring. Stun him before it finishes.'], interrupt: I('Stopped Time', 26000, 5600, 0.5), bomb: B('Chronal charge', 15000, 4.4, 0.5) }, { at: 0.2, say: ['THE GRAND ALIGNMENT', 'Everything, in order, at once.'], enrage: E(1.25, 1.25), soak: S(14000, 4, 0.95), pulse: P('Alignment', 7000, 0.06) }] },
    ],
  };

  // ═════════════ 7 · MAW OF THE LEVIATHAN (Sunken Archipelago) ═════════════
  mob('lv_jelly', 'Bell Jelly', 'jelly', '#80e0d0', 79, 'caster', st); mob('lv_guard', 'Pearl Guard', 'crab', '#e8d0b8', 81, 'tank', st); mob('lv_eel', 'Reef Eel', 'serpent', '#40a8c0', 82, 'fast', st); mob('lv_spawn', 'Maw-Spawn', 'kraken', '#2a5a8a', 84, 'fast', st);
  boss('lv_bell', 'Bellringer Coralis', 'jelly', '#80e0d0', 79, st, ['nova', 'spit', 'rift_beam'], ['rings', 'orbs', 'spots', 'nova']);
  boss('lv_nerissa', 'Queen Nerissa', 'serpent', '#40c8c0', 81, st, ['nova', 'sentence', 'rift_beam', 'lunge'], ['tide', 'lanes', 'fan', 'eclipse']);
  boss('lv_oro', 'Prince Oro', 'tortoise', '#e0c890', 81, st, ['smash', 'slam', 'lunge', 'colossus_stomp'], ['charge', 'walls', 'rain', 'grid']);
  boss('lv_scylla', 'Scylla, Mother of Whirlpools', 'kraken', '#2a8ab8', 83, mt, ['slam', 'colossus_stomp', 'rift_beam', 'world_slam'], ['tide', 'maelstrom', 'closing', 'barrage', 'blades']);
  boss('lv_leviathan', 'Ur-Thalassa, the Leviathan', 'worm', '#2080c0', 86, mt, ['colossus_stomp', 'world_slam', 'rift_beam', 'void_slam', 'sentence'], ['maelstrom', 'tide', 'eclipse', 'closing', 'barrage']);
  RAIDS.leviathan = {
    id: 'leviathan', name: 'Maw of the Leviathan', short: 'the Maw', minLevel: 78, size: 5, entry: { map: 'rlm_reef_00', npc: 'Tide-Singer Marlowe', say: ['Every island out here is a back of something. We do not walk the long one at night.'] },
    theme: 'swamp', color: '#40d0e0', tier: ['solarite', 'mythril'], lootLevel: 84, title: 'Leviathan-Bane', blurb: 'The drowned court of the Archipelago and the beast that carries it. A bellringer, a queen and her prince (who must fall together), a mother of whirlpools, and the Leviathan itself.',
    set: { name: 'Abyssal', def: ['abyssal', 'Abyssal', { hp: 55, def: 4 }], off: ['maelstrom', 'Maelstrom', { power: 0.09, mpOnHit: 2 }], two: { power: 0.03, dmg: 0.03 }, four: { power: 0.06, mpOnHit: 2, dmg: 0.05 } },
    essence: 'Abyssal Brine', cores: { lv_bell: ['Coralis\' Bell-Heart', 'Rings once a tide, very low.'], lv_nerissa: ['Nerissa\'s Pearl-Crown', 'Heavy with every wish ever drowned.'], lv_oro: ['Oro\'s Shell-Heart', 'A prince\'s armour, still warm.'], lv_scylla: ['Scylla\'s Whirlpool-Eye', 'Always turning.'], lv_leviathan: ['Heart of the Leviathan', 'A drum for something larger than the sea.'] },
    shards: { lv_bell: 'Coral-Glass', lv_nerissa: 'Nacre', lv_oro: 'Tortoise-Plate', lv_scylla: 'Whirlpool-Pearl', lv_leviathan: 'Leviathan-Scale' },
    wings: [
      { id: 'lv_1', lvl: 79, name: 'The Drowned Nave', theme: 'swamp', seed: 8361, bosses: [b('lv_bell', 1)], intro: ['WING 1 — THE DROWNED NAVE', 'Coralis rings. The bell is a person.'],
        phases: [{ at: 0.85, say: ['THE TOLLING', 'Each toll is a wave through your chest.'], pulse: P('Tolling', 6000, 0.055) }, { at: 0.65, say: ['BELL JELLIES', 'The choir lights float up.'], adds: A('lv_jelly', 2, 15000, 6) }, { at: 0.4, say: ['A WIDE TOLL', 'Stack where the ring lands.'], soak: S(15000, 3.6, 0.9) }, { at: 0.2, say: ['CORALIS ENRAGES', 'Louder, lower.'], enrage: E(1.25, 1.2), meteors: M(5600, 2.3, 0.22) }] },
      { id: 'lv_2', lvl: 81, name: 'The Pearl Throne', theme: 'swamp', seed: 8362, bosses: [b('lv_nerissa', 1, 0.3), b('lv_oro', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE PEARL THRONE', 'The queen and her prince. If one falls the other remembers it.'],
        phases: [{ at: 0.85, say: ['THE PEARL GUARD', 'The court rises.'], adds: A('lv_guard', 2, 18000, 4) }, { at: 0.6, say: ['QUEEN\'S COMMAND', 'A long cast. Stun the queen.'], interrupt: I('Queen\'s Command', 25000, 5200, 0.45) }, { at: 0.35, say: ['MARKED BY THE COURT', 'A raider is marked. Spread out.'], bomb: B('Royal decree', 15000, 4.2, 0.45), meteors: M(5800, 2.2, 0.22) }] },
      { id: 'lv_3', lvl: 83, name: 'The Whirlpool', theme: 'swamp', seed: 8363, bosses: [b('lv_scylla', 1.4)], intro: ['WING 3 — THE WHIRLPOOL', 'Scylla turns. Everything in the room turns with her.'],
        phases: [{ at: 0.9, say: ['THE EELS', 'Reef eels pour through the walls.'], adds: A('lv_eel', 3, 13000, 8) }, { at: 0.65, say: ['THE UNDERTOW', 'Stack where it lands.'], soak: S(15000, 3.8, 0.92) }, { at: 0.4, say: ['THE VORTEX', 'The room tightens.'], pulse: P('Vortex', 6000, 0.06), meteors: M(5200, 2.4, 0.24) }] },
      { id: 'lv_4', lvl: 86, name: 'The Maw', theme: 'cave', seed: 8364, bosses: [b('lv_leviathan', 2.1)], intro: ['WING 4 — THE MAW', 'The floor is a tongue. You have been standing on it for a while.'],
        phases: [{ at: 0.8, say: ['MAW-SPAWN', 'It sheds its children like water.'], adds: A('lv_spawn', 3, 14000, 8) }, { at: 0.6, say: ['THE INHALE', 'The Leviathan draws breath. Stun it.'], interrupt: I('The Inhale', 26000, 5600, 0.5) }, { at: 0.4, say: ['DEPTH CHARGE', 'A raider is marked. Spread out.'], bomb: B('Depth charge', 14500, 4.5, 0.5), meteors: M(5000, 2.4, 0.25) }, { at: 0.2, say: ['THE TIDE TURNS', 'All of it.'], enrage: E(1.25, 1.25), soak: S(14000, 4, 0.95), pulse: P('Riptide', 6500, 0.06) }] },
    ],
  };

  // ═════════════ 8 · THE UNWRITTEN THRONE (Starfall Reaches) ═════════════
  mob('un_blank', 'Blank Page', 'unwritten', '#e8e8f4', 97, 'tank', wt); mob('un_mote', 'Starfall Mote', 'comet', '#ffe0a0', 98, 'fast', wt); mob('un_halo', 'Fallen Halo', 'seraph', '#f0e8ff', 99, 'caster', wt); mob('un_echo', 'Echo', 'mirror', '#c8b8f0', 100, 'fast', wt);
  boss('un_censor', 'The Censor', 'unwritten', '#e0e0f0', 97, wt, ['unwrite', 'page_storm', 'sentence', 'void_slam'], ['spots', 'closing', 'blades', 'lanes']);
  boss('un_halley', 'Comet-Warden Halley', 'comet', '#ffd890', 98, wt, ['nova', 'rift_beam', 'magma_burst'], ['barrage', 'rain', 'fan', 'crossfire']);
  boss('un_vael', 'Stargazer Vael', 'owl', '#b8c8ff', 98, wt, ['nova', 'rift_beam', 'sentence'], ['eclipse', 'orbs', 'wheel', 'nova']);
  boss('un_auriel', 'Auriel, the Fallen Seraph', 'seraph', '#fff0b0', 99, wt, ['sentence', 'void_slam', 'rift_collapse', 'colossus_stomp'], ['fan', 'wheel', 'lanes', 'eclipse', 'maelstrom']);
  boss('un_echo', 'The Echo of the Champion', 'mirror', '#c8b8f0', 100, wt, ['lunge', 'void_slam', 'sentence', 'smash'], ['blades', 'crossfire', 'charge', 'grid', 'barrage']);
  boss('un_king', 'The Unwritten King', 'unwritten', '#ffffff', 100, wt, ['unwrite', 'world_slam', 'rift_collapse', 'void_slam', 'sentence', 'page_storm'], ['eclipse', 'maelstrom', 'closing', 'fan', 'barrage', 'blades']);
  RAIDS.unwritten = {
    id: 'unwritten', name: 'The Unwritten Throne', short: 'the Throne', minLevel: 96, size: 5, entry: { map: 'rlm_star_00', npc: 'Archivist of Endings', say: ['Everything that was ever written ends. This is where the pen is kept.'] },
    theme: 'snow', color: '#e8d8ff', tier: ['mythril', 'worldsteel'], lootLevel: 100, title: 'Unwriter', blurb: 'The last raid: a hall at the end of the story. A censor, a comet-warden and a stargazer (who must fall together), a fallen seraph, the echo of someone who once beat all of this, and the king who has not been written yet.',
    set: { name: 'Unwritten', def: ['unwrittenward', 'Unwritten Ward', { def: 7, hp: 50, regen: 0.006 }], off: ['finalword', 'Final Word', { dmg: 0.08, crit: 0.06, power: 0.06 }], two: { dmg: 0.04, crit: 0.02 }, four: { dmg: 0.08, crit: 0.04, power: 0.05, ls: 0.03 } },
    essence: 'Unwritten Ink', cores: { un_censor: ['The Censor\'s Black Quill', 'It strikes lines out of the air.'], un_halley: ['Halley\'s Tail-Ember', 'Burns cold, lasts a thousand years.'], un_vael: ['Vael\'s Star-Chart', 'The stars it shows are still moving.'], un_auriel: ['Auriel\'s Broken Halo', 'It still tries to light the room.'], un_echo: ['The Champion\'s Echo-Blade', 'A sword that remembers winning.'], un_king: ['A Page Yet Unwritten', 'Blank. Looking at it for too long is a mistake.'] },
    shards: { un_censor: 'Redacted Page', un_halley: 'Comet-Dust', un_vael: 'Star-Glass', un_auriel: 'Halo-Fragment', un_echo: 'Echo-Silver', un_king: 'Unwritten Vellum' },
    wings: [
      { id: 'un_1', lvl: 97, name: 'The Hall of Blank Pages', theme: 'snow', seed: 8371, bosses: [b('un_censor', 1.1)], intro: ['WING 1 — THE HALL OF BLANK PAGES', 'The Censor strikes your name from the air and it stays struck.'],
        phases: [{ at: 0.85, say: ['BLANK PAGES', 'Pages stand up from the floor.'], adds: A('un_blank', 2, 16000, 6) }, { at: 0.6, say: ['REDACTION', 'A long cast. Stun the Censor.'], interrupt: I('Redaction', 25000, 5200, 0.45) }, { at: 0.35, say: ['STRUCK OUT', 'A raider is marked. Spread out.'], bomb: B('Struck out', 15000, 4.2, 0.45), pulse: P('Erasure', 6500, 0.055) }] },
      { id: 'un_2', lvl: 98, name: 'The Observatory', theme: 'snow', seed: 8372, bosses: [b('un_halley', 1, 0.3), b('un_vael', 1, 0.7)], link: 'twin', intro: ['WING 2 — THE OBSERVATORY', 'Halley falls and Vael watches. Kill them together.'],
        phases: [{ at: 0.85, say: ['A STARFALL', 'Motes come down in fistfuls.'], adds: A('un_mote', 3, 13000, 9) }, { at: 0.6, say: ['METEOR SHOWER', 'Falling stars, aimed at you.'], meteors: M(5000, 2.3, 0.24) }, { at: 0.35, say: ['CONSTELLATION', 'Stack where the ring lands.'], soak: S(15000, 3.8, 0.93), interrupt: I('The Great Conjunction', 28000, 5400, 0.48) }] },
      { id: 'un_3', lvl: 99, name: 'The Seraph\'s Fall', theme: 'snow', seed: 8373, bosses: [b('un_auriel', 1.5)], intro: ['WING 3 — THE SERAPH\'S FALL', 'Auriel is still falling. She has been for a very long time.'],
        phases: [{ at: 1.01, say: ['THE HALOS', 'She cannot be hurt while her halos spin.'], shield: true, adds: A('un_halo', 2, 18000, 4) }, { at: 0.6, say: ['JUDGEMENT', 'A raider is marked. Spread out.'], bomb: B('Judgement', 15000, 4.4, 0.5), pulse: P('Radiance', 6500, 0.055) }, { at: 0.35, say: ['THE LAST LIGHT', 'She gives everything.'], meteors: M(5000, 2.4, 0.25), enrage: E(1.25, 1.2) }] },
      { id: 'un_4', lvl: 100, name: 'The Mirror of What-Was', theme: 'cave', seed: 8374, bosses: [b('un_echo', 1.6)], intro: ['WING 4 — THE MIRROR OF WHAT-WAS', 'It wears the armour of the one who won, once, long ago.'],
        phases: [{ at: 0.8, say: ['ECHOES', 'Every blow remembered, shed as a copy.'], adds: A('un_echo', 3, 14000, 8) }, { at: 0.6, say: ['REPLAY', 'It stops, and everything happens again. Stun it.'], interrupt: I('Replay', 26000, 5400, 0.5) }, { at: 0.35, say: ['REMEMBERED', 'Stack where the ring lands.'], soak: S(14000, 4, 0.95), bomb: B('Echo-blast', 14500, 4.4, 0.5) }] },
      { id: 'un_5', lvl: 100, name: 'The Unwritten Throne', theme: 'snow', seed: 8375, bosses: [b('un_king', 2.4)], intro: ['WING 5 — THE UNWRITTEN THRONE', 'The king looks at you as though trying to remember the next word.'],
        phases: [{ at: 0.85, say: ['PHASE 2 — THE COURT OF PAGES', 'He writes his court into being.'], adds: A('un_blank', 3, 15000, 9) }, { at: 0.65, say: ['PHASE 3 — THE GREAT CONJUNCTION', 'Everything is aligned. Stun him.'], interrupt: I('The Last Word', 26000, 5600, 0.5), pulse: P('Unwriting', 6000, 0.06) }, { at: 0.45, say: ['PHASE 4 — STRUCK FROM THE RECORD', 'He marks one of you for deletion.'], bomb: B('Deletion', 14000, 4.6, 0.5), meteors: M(4800, 2.5, 0.26) }, { at: 0.2, say: ['PHASE 5 — THE END OF THE STORY', 'There is only the ending. Finish it.'], enrage: E(1.3, 1.3), soak: S(13000, 4.2, 0.95), meteors: M(3500, 2.5, 0.3) }] },
    ],
  };
}
