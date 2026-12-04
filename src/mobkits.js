// SPECIES ATTACK KITS — what every creature actually does. Each of the 44 body shapes has its own three attacks (a basic one and two specials) with their own names, geometry, timing and wind-up pose,
// so a hound pounces, a crab pinches, a stormcloud calls lightning and a golem sends a quake rolling down a line. A common creature fights with its basic and ONE of the two specials
// (which one varies from species to species); an elite uses all three; a boss gets all three, bigger. Casters keep to the attacks they can throw from range.
// The plain kinds (melee / aoe / proj / dash) go through the old resolver and its telegraphs; the 'kit' kind builds floor hazards (src/server/kits.js) so it can draw shapes the old kinds can't:
// claw rakes, scissors, lines, rows of quakes, columns of lightning, rain, spirals, pools and trails.
// `ps` is the body pose while winding up (drawn by the client), `rd` a rider that follows the hit: pool | ring | trail | echo.
const T = {};
const mk = (id, nm, kind, o) => { T[id] = { id, nm, kind, cd: 3000, ...o }; return id; };

// ── the moves ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// canines
mk('snap', 'Snap', 'melee', { range: 1.15, arc: 60, windup: 330, cd: 1300, power: 7, type: 'slash', ps: 'lunge' });
mk('rake3', 'Savage Rake', 'kit', { b: 'rake', n: 3, arc: 46, len: 1.7, spread: 0.55, step: 150, range: 2.0, windup: 520, cd: 2800, power: 7, type: 'slash', ps: 'lunge' });
mk('run_down', 'Run Down', 'dash', { range: 6.5, dist: 5.4, windup: 520, cd: 4600, power: 10, type: 'slash', speed: 13, ps: 'back' });
mk('pounce', 'Pounce', 'kit', { b: 'leap', r: 1.5, range: 6.5, windup: 560, cd: 4400, power: 12, type: 'slash', ps: 'hop' });
mk('howl_ring', 'Pack Howl', 'kit', { b: 'ring', w: 1.0, speed: 6.5, rr: 1.4, range: 5, windup: 900, cd: 6000, power: 9, type: 'arcane', ps: 'rear' });
// imps and little devils
mk('imp_claw', 'Scratch & Flee', 'kit', { b: 'rake', n: 2, arc: 50, len: 1.5, spread: 0.45, step: 130, range: 1.8, windup: 380, cd: 1700, power: 7, type: 'slash', ps: 'lunge' });
mk('fire_dart', 'Fire Dart', 'proj', { range: 8.5, speed: 8.5, radius: 0.25, count: 1, windup: 420, cd: 1900, power: 8, type: 'arcane', ps: 'back' });
mk('cackle_burst', 'Cackle Burst', 'kit', { b: 'slam', r: 2.1, ring: 0, range: 2.4, windup: 700, cd: 4200, power: 12, type: 'arcane', ps: 'squash', rd: 'pool' });
mk('brimstone_trio', 'Brimstone Trio', 'kit', { b: 'column', n: 3, r: 1.2, spread: 2.2, step: 260, range: 8, windup: 700, cd: 4800, power: 11, type: 'arcane', ps: 'back' });
// brutes, boars and horned things
mk('haymaker', 'Haymaker', 'melee', { range: 1.55, arc: 90, windup: 700, cd: 2400, power: 14, type: 'blunt', ps: 'rear' });
mk('ground_pound', 'Ground Pound', 'kit', { b: 'slam', r: 2.0, ring: 1, range: 2.6, windup: 850, cd: 4600, power: 15, type: 'blunt', ps: 'rear' });
mk('shoulder_rush', 'Shoulder Rush', 'kit', { b: 'charge', len: 6, w: 1.6, speed: 11, range: 6.5, windup: 760, cd: 5200, power: 14, type: 'blunt', ps: 'back' });
mk('antler_gore', 'Antler Gore', 'kit', { b: 'charge', len: 5.5, w: 1.2, speed: 13, range: 6.5, windup: 560, cd: 4600, power: 11, type: 'pierce', ps: 'back' });
mk('hoof_stamp', 'Hoof Stamp', 'kit', { b: 'slam', r: 1.7, ring: 1, range: 2.2, windup: 620, cd: 3600, power: 10, type: 'blunt', ps: 'hop' });
mk('antler_sweep', 'Antler Sweep', 'melee', { range: 1.8, arc: 150, windup: 640, cd: 2600, power: 11, type: 'pierce', ps: 'back' });
mk('tusk_charge', 'Tusk Charge', 'kit', { b: 'charge', len: 6.5, w: 1.4, speed: 12.5, range: 7, windup: 620, cd: 4800, power: 12, type: 'pierce', ps: 'back' });
mk('mud_stomp', 'Mud Stomp', 'kit', { b: 'slam', r: 1.9, ring: 0, range: 2.4, windup: 700, cd: 3800, power: 10, type: 'blunt', ps: 'hop', rd: 'pool' });
mk('tusk_sweep', 'Tusk Sweep', 'melee', { range: 1.5, arc: 120, windup: 480, cd: 2000, power: 9, type: 'pierce', ps: 'lunge' });
mk('labyrinth_charge', 'Labyrinth Charge', 'kit', { b: 'charge', len: 9, w: 2.0, speed: 14, range: 9, windup: 900, cd: 6200, power: 20, type: 'pierce', ps: 'back' });
mk('axe_cleave', 'Axe Cleave', 'melee', { range: 2.2, arc: 170, windup: 760, cd: 3000, power: 17, type: 'slash', ps: 'rear' });
mk('horn_hurl', 'Horn Hurl', 'kit', { b: 'slam', r: 1.6, ring: 1, range: 2.2, windup: 600, cd: 3600, power: 12, type: 'pierce', ps: 'lunge' });
// spirits, wisps and the dead
mk('wisp_dart', 'Wisp Dart', 'proj', { range: 9, speed: 10, radius: 0.22, count: 1, windup: 380, cd: 1500, power: 6, type: 'arcane', ps: 'shake' });
mk('flare_burst', 'Flare Burst', 'proj', { range: 7, speed: 6, radius: 0.25, count: 8, spread: 360, windup: 800, cd: 4800, power: 7, type: 'arcane', ps: 'squash' });
mk('will_spiral', "Will-o'-Spiral", 'kit', { b: 'spiral', n: 3, len: 5.5, w: 0.9, spin: 1.1, act: 2200, range: 6, windup: 800, cd: 6200, power: 6, type: 'arcane', ps: 'shake' });
mk('soul_drain', 'Soul Drain', 'kit', { b: 'donut', r0: 1.2, r: 3.0, range: 3.4, windup: 900, cd: 4400, power: 12, type: 'arcane', ps: 'rear' });
mk('fade_slash', 'Fade Slash', 'melee', { range: 1.6, arc: 150, windup: 360, cd: 1800, power: 9, type: 'slash', ps: 'lunge' });
mk('banshee_wail', 'Banshee Wail', 'kit', { b: 'ring', w: 1.3, speed: 7, rr: 1.2, range: 6, windup: 1000, cd: 6200, power: 12, type: 'arcane', ps: 'rear' });
mk('rusty_slash', 'Rusty Slash', 'melee', { range: 1.4, arc: 100, windup: 520, cd: 1900, power: 8, type: 'slash', ps: 'lunge' });
mk('bone_toss', 'Bone Toss', 'proj', { range: 7.5, speed: 7, radius: 0.3, count: 1, windup: 520, cd: 2300, power: 9, type: 'pierce', ps: 'back' });
mk('skull_charge', 'Skull Charge', 'kit', { b: 'charge', len: 5, w: 1.3, speed: 11.5, range: 6, windup: 640, cd: 4600, power: 11, type: 'blunt', ps: 'back' });
mk('shamble_swipe', 'Shamble Swipe', 'melee', { range: 1.4, arc: 130, windup: 640, cd: 2200, power: 8, type: 'blunt', ps: 'lunge' });
mk('rot_burst', 'Rot Burst', 'kit', { b: 'lob', r: 1.4, poolR: 1.9, poolAct: 3600, poolPow: 4, range: 7, windup: 760, cd: 5000, power: 10, type: 'arcane', ps: 'back' });
mk('clutching_leap', 'Clutching Leap', 'kit', { b: 'leap', r: 1.3, range: 5.5, windup: 640, cd: 4600, power: 10, type: 'blunt', ps: 'hop' });
mk('mirror_slash', 'Mirror Slash', 'melee', { range: 1.5, arc: 110, windup: 420, cd: 1700, power: 9, type: 'slash', ps: 'lunge' });
mk('shatter', 'Shatter', 'kit', { b: 'ring', w: 1.1, speed: 7.5, rr: 1.3, range: 5, windup: 760, cd: 5000, power: 11, type: 'pierce', ps: 'squash' });
mk('reflection_rush', 'Reflection Rush', 'kit', { b: 'charge', len: 6.5, w: 1.3, speed: 14, range: 7, windup: 460, cd: 4200, power: 11, type: 'slash', ps: 'back' });
mk('unwrite', 'Unwrite', 'kit', { b: 'line', len: 9, w: 1.3, range: 9, windup: 900, cd: 4600, power: 14, type: 'arcane', ps: 'back' });
mk('erase', 'Erase', 'kit', { b: 'lob', r: 2.1, poolR: 0, poolAct: 0, poolPow: 0, range: 8, windup: 900, cd: 4400, power: 14, type: 'arcane', ps: 'rear' });
mk('margin_notes', 'Margin Notes', 'kit', { b: 'cross', len: 5.5, w: 1.1, range: 8, windup: 1000, cd: 5600, power: 13, type: 'arcane', ps: 'shake' });
// the cursed and the cunning
mk('hex_bolt', 'Hex Bolt', 'proj', { range: 8.5, speed: 7.5, radius: 0.3, count: 1, windup: 520, cd: 2100, power: 9, type: 'arcane', ps: 'back' });
mk('curse_mark', 'Curse Mark', 'kit', { b: 'lob', r: 2.1, poolR: 0, poolAct: 0, poolPow: 0, range: 8, windup: 1000, cd: 4600, power: 15, type: 'arcane', ps: 'rear' });
mk('cauldron_splash', 'Cauldron Splash', 'kit', { b: 'lob', r: 1.5, poolR: 2.2, poolAct: 3800, poolPow: 4, range: 7.5, windup: 760, cd: 5000, power: 10, type: 'arcane', ps: 'back' });
mk('knife_jab', 'Knife Jab', 'melee', { range: 1.2, arc: 50, windup: 300, cd: 1300, power: 7, type: 'pierce', ps: 'lunge' });
mk('dirty_throw', 'Dirty Throw', 'proj', { range: 6.5, speed: 8, radius: 0.28, count: 3, spread: 28, windup: 460, cd: 2800, power: 6, type: 'pierce', ps: 'back' });
mk('smoke_leap', 'Smoke & Stab', 'kit', { b: 'leap', r: 1.3, range: 6, windup: 560, cd: 4400, power: 11, type: 'pierce', ps: 'hop' });
mk('stone_fist', 'Stone Fist', 'melee', { range: 1.6, arc: 90, windup: 760, cd: 2600, power: 15, type: 'blunt', ps: 'rear' });
mk('quake_line', 'Quake Line', 'kit', { b: 'quake', n: 5, r: 1.2, step: 1.7, gap: 150, range: 8.5, windup: 900, cd: 5200, power: 14, type: 'blunt', ps: 'rear' });
mk('boulder_toss', 'Boulder Toss', 'kit', { b: 'lob', r: 1.8, poolR: 0, poolAct: 0, poolPow: 0, range: 8, windup: 900, cd: 4600, power: 15, type: 'blunt', ps: 'rear' });
mk('titan_fist', 'Titan Fist', 'melee', { range: 2.2, arc: 110, windup: 980, cd: 3200, power: 22, type: 'blunt', ps: 'rear' });
mk('earthshatter', 'Earthshatter', 'kit', { b: 'slam', r: 2.6, ring: 1, cross: 6, range: 3, windup: 1200, cd: 6500, power: 22, type: 'blunt', ps: 'rear' });
mk('boulder_hurl', 'Boulder Hurl', 'kit', { b: 'lob', r: 2.2, poolR: 0, poolAct: 0, poolPow: 0, range: 9.5, windup: 1000, cd: 5200, power: 20, type: 'blunt', ps: 'rear' });
mk('shield_bash', 'Shield Bash', 'melee', { range: 1.4, arc: 80, windup: 520, cd: 2000, power: 10, type: 'blunt', ps: 'lunge', stun: 600 });
mk('sentinel_cleave', 'Sentinel Cleave', 'melee', { range: 2.0, arc: 160, windup: 860, cd: 3200, power: 16, type: 'slash', ps: 'rear' });
mk('binding_verdict', 'Binding Verdict', 'kit', { b: 'cross', len: 6.5, w: 1.3, range: 8, windup: 1100, cd: 5800, power: 17, type: 'blunt', ps: 'rear' });
// the many-legged
mk('pincer_snap', 'Pincer Snap', 'kit', { b: 'twin', arc: 62, len: 1.8, range: 2.2, windup: 560, cd: 2400, power: 9, type: 'pierce', ps: 'squash' });
mk('venom_sting', 'Venom Sting', 'kit', { b: 'line', len: 4.6, w: 0.9, range: 4.6, windup: 640, cd: 3200, power: 11, type: 'pierce', ps: 'back', rd: 'pool' });
mk('venom_spray', 'Venom Spray', 'proj', { range: 6.5, speed: 7, radius: 0.28, count: 5, spread: 62, windup: 640, cd: 3800, power: 6, type: 'arcane', ps: 'back' });
mk('fang_bite', 'Fang Bite', 'melee', { range: 1.2, arc: 70, windup: 380, cd: 1500, power: 8, type: 'pierce', ps: 'lunge' });
mk('web_shot', 'Web Shot', 'kit', { b: 'lob', r: 1.2, poolR: 1.9, poolAct: 3600, poolPow: 3, range: 7.5, windup: 560, cd: 4600, power: 7, type: 'arcane', ps: 'back' });
mk('stalker_pounce', 'Stalker Pounce', 'kit', { b: 'leap', r: 1.4, range: 6.5, windup: 520, cd: 4400, power: 11, type: 'pierce', ps: 'hop' });
mk('scythe_cross', 'Scythe Cross', 'kit', { b: 'xcut', len: 2.6, w: 0.9, range: 2.8, windup: 640, cd: 3000, power: 12, type: 'slash', ps: 'rear' });
mk('mantis_leap', 'Ambush Strike', 'kit', { b: 'leap', r: 1.2, range: 6, windup: 480, cd: 4200, power: 12, type: 'slash', ps: 'hop' });
mk('blade_flurry', 'Blade Flurry', 'kit', { b: 'rake', n: 4, arc: 40, len: 1.9, spread: 0.4, step: 120, range: 2.1, windup: 600, cd: 3600, power: 7, type: 'slash', ps: 'lunge' });
// the winged
mk('talon_dive', 'Talon Dive', 'kit', { b: 'charge', len: 6.5, w: 1.1, speed: 15, range: 7, windup: 520, cd: 4200, power: 11, type: 'pierce', ps: 'hop' });
mk('gale_beat', 'Gale Beat', 'kit', { b: 'swing', arc: 130, len: 3.2, range: 3.2, windup: 700, cd: 3600, power: 10, type: 'arcane', ps: 'rear' });
mk('feather_volley', 'Feather Volley', 'proj', { range: 8.5, speed: 8.5, radius: 0.22, count: 5, spread: 50, windup: 620, cd: 3600, power: 6, type: 'pierce', ps: 'rear' });
mk('dive_talons', 'Dive Talons', 'kit', { b: 'leap', r: 1.3, range: 7, windup: 560, cd: 4200, power: 11, type: 'pierce', ps: 'hop' });
mk('harpy_shriek', 'Harpy Shriek', 'kit', { b: 'ring', w: 1.1, speed: 7, rr: 1.2, range: 5.5, windup: 800, cd: 5200, power: 9, type: 'arcane', ps: 'rear' });
mk('feather_rain', 'Feather Rain', 'kit', { b: 'rain', n: 6, r: 1.0, spread: 4.0, step: 170, range: 8, windup: 800, cd: 5400, power: 7, type: 'pierce', ps: 'rear' });
mk('screech', 'Screech', 'kit', { b: 'ring', w: 0.9, speed: 8, rr: 1.0, range: 4.5, windup: 560, cd: 4000, power: 7, type: 'arcane', ps: 'rear' });
mk('swoop', 'Swoop', 'kit', { b: 'charge', len: 5.5, w: 1.0, speed: 14, range: 6, windup: 460, cd: 3800, power: 9, type: 'slash', ps: 'hop' });
mk('fang_nip', 'Fang Nip', 'melee', { range: 1.05, arc: 80, windup: 300, cd: 1200, power: 6, type: 'pierce', ps: 'lunge' });
mk('wyvern_barb', 'Tail Barb', 'kit', { b: 'line', len: 5.2, w: 1.0, range: 5.2, windup: 700, cd: 3600, power: 14, type: 'pierce', ps: 'back' });
mk('fire_breath', 'Fire Breath', 'kit', { b: 'swing', arc: 44, len: 7, range: 7, windup: 950, cd: 5000, power: 15, type: 'arcane', ps: 'rear', rd: 'trail' });
mk('wing_buffet', 'Wing Buffet', 'kit', { b: 'ring', w: 1.2, speed: 8, rr: 1.4, range: 4, windup: 760, cd: 4400, power: 11, type: 'blunt', ps: 'rear' });
// the sea
mk('tentacle_lash', 'Tentacle Lash', 'kit', { b: 'rake', n: 3, arc: 50, len: 2.8, spread: 0.7, step: 170, range: 3.0, windup: 760, cd: 3200, power: 12, type: 'blunt', ps: 'rear' });
mk('ink_burst', 'Ink Burst', 'kit', { b: 'lob', r: 1.5, poolR: 2.4, poolAct: 4200, poolPow: 4, range: 8, windup: 800, cd: 5200, power: 11, type: 'arcane', ps: 'back' });
mk('maelstrom_coil', 'Maelstrom Coil', 'kit', { b: 'donut', r0: 1.2, r: 3.4, range: 3.8, windup: 980, cd: 5000, power: 16, type: 'blunt', ps: 'squash', rd: 'ring' });
mk('claw_chop', 'Claw Chop', 'melee', { range: 1.5, arc: 70, windup: 600, cd: 2300, power: 11, type: 'blunt', ps: 'rear' });
mk('bubble_burst', 'Bubble Burst', 'kit', { b: 'lob', r: 1.6, poolR: 0, poolAct: 0, poolPow: 0, range: 7, windup: 760, cd: 4000, power: 10, type: 'arcane', ps: 'squash' });
mk('tongue_lash', 'Tongue Lash', 'kit', { b: 'line', len: 5.0, w: 0.7, range: 5.0, windup: 520, cd: 3000, power: 9, type: 'blunt', ps: 'back' });
mk('belly_flop', 'Belly Flop', 'kit', { b: 'leap', r: 1.9, range: 5.5, windup: 640, cd: 4600, power: 13, type: 'blunt', ps: 'hop' });
mk('poison_croak', 'Poison Croak', 'kit', { b: 'ring', w: 1.1, speed: 6, rr: 1.3, range: 4.5, windup: 800, cd: 5200, power: 8, type: 'arcane', ps: 'squash', rd: 'pool' });
mk('tidal_spit', 'Tidal Spit', 'proj', { range: 8, speed: 8, radius: 0.35, count: 2, spread: 20, windup: 620, cd: 3000, power: 9, type: 'arcane', ps: 'back' });
mk('shell_bash', 'Shell Bash', 'melee', { range: 1.4, arc: 100, windup: 640, cd: 2400, power: 11, type: 'blunt', ps: 'squash' });
mk('retract_spin', 'Retract Spin', 'kit', { b: 'donut', r0: 0.8, r: 2.4, range: 2.8, windup: 700, cd: 4000, power: 11, type: 'blunt', ps: 'shake' });
// dragons
mk('dragon_bite', 'Dragon Bite', 'melee', { range: 2.0, arc: 75, windup: 560, cd: 2300, power: 16, type: 'pierce', ps: 'lunge' });
mk('dragonfire', 'Dragonfire', 'kit', { b: 'swing', arc: 52, len: 8, range: 8, windup: 1100, cd: 5600, power: 20, type: 'arcane', ps: 'rear', rd: 'trail' });
mk('tail_sweep', 'Tail Sweep', 'kit', { b: 'donut', r0: 1.2, r: 3.6, range: 4, windup: 840, cd: 4400, power: 16, type: 'blunt', ps: 'shake' });
// the heavens
mk('radiant_smite', 'Radiant Smite', 'kit', { b: 'column', n: 3, r: 1.3, spread: 2.4, step: 320, range: 9, windup: 900, cd: 5000, power: 15, type: 'arcane', ps: 'rear' });
mk('wing_slash', 'Wing Slash', 'melee', { range: 2.0, arc: 160, windup: 560, cd: 2300, power: 12, type: 'slash', ps: 'rear' });
mk('halo_burst', 'Halo Burst', 'kit', { b: 'ring', w: 1.3, speed: 7, rr: 1.5, range: 6, windup: 1000, cd: 5800, power: 14, type: 'arcane', ps: 'rear' });
mk('meteor_dive', 'Meteor Dive', 'kit', { b: 'leap', r: 2.2, range: 8, windup: 760, cd: 5200, power: 16, type: 'arcane', ps: 'hop', rd: 'ring' });
mk('tail_spray', 'Tail Spray', 'proj', { range: 7.5, speed: 8, radius: 0.24, count: 6, spread: 100, windup: 600, cd: 3600, power: 6, type: 'arcane', ps: 'back' });
mk('stardust_ring', 'Stardust Ring', 'kit', { b: 'ring', w: 1.1, speed: 7.5, rr: 1.3, range: 5.5, windup: 800, cd: 5200, power: 9, type: 'arcane', ps: 'squash' });
mk('shard_barrage', 'Shard Barrage', 'proj', { range: 8.5, speed: 9, radius: 0.24, count: 5, spread: 56, windup: 640, cd: 3400, power: 7, type: 'pierce', ps: 'back' });
mk('crystal_burst', 'Crystal Burst', 'kit', { b: 'ring', w: 1.1, speed: 8, rr: 1.2, range: 4.5, windup: 760, cd: 4800, power: 9, type: 'pierce', ps: 'squash' });
mk('shard_slash', 'Shard Slash', 'melee', { range: 1.4, arc: 90, windup: 440, cd: 1800, power: 8, type: 'slash', ps: 'lunge' });
mk('dust_scatter', 'Dust Scatter', 'kit', { b: 'slam', r: 2.0, ring: 0, range: 2.4, windup: 700, cd: 4200, power: 7, type: 'arcane', ps: 'shake', rd: 'pool' });
mk('wing_flutter', 'Wing Flutter', 'kit', { b: 'swing', arc: 110, len: 2.8, range: 2.8, windup: 520, cd: 2200, power: 7, type: 'arcane', ps: 'shake' });
mk('lure_flame', 'Lure Flame', 'kit', { b: 'lob', r: 1.3, poolR: 1.9, poolAct: 3400, poolPow: 4, range: 7.5, windup: 700, cd: 4800, power: 8, type: 'arcane', ps: 'back' });
mk('jelly_lash', 'Sting Lash', 'kit', { b: 'rake', n: 2, arc: 60, len: 2.2, spread: 0.6, step: 170, range: 2.4, windup: 540, cd: 2400, power: 8, type: 'arcane', ps: 'rear' });
mk('shock_pulse', 'Shock Pulse', 'kit', { b: 'ring', w: 1.0, speed: 8, rr: 1.1, range: 4, windup: 640, cd: 4200, power: 9, type: 'arcane', ps: 'squash' });
mk('bell_slam', 'Bell Slam', 'kit', { b: 'slam', r: 1.9, ring: 1, range: 2.3, windup: 760, cd: 4000, power: 11, type: 'blunt', ps: 'hop' });
// machines, lights and growths
mk('piston_punch', 'Piston Punch', 'melee', { range: 1.5, arc: 80, windup: 620, cd: 2300, power: 13, type: 'blunt', ps: 'lunge' });
mk('laser_sweep', 'Laser Sweep', 'kit', { b: 'sweep', len: 8, w: 0.9, spin: 0.9, act: 1500, range: 8, windup: 1000, cd: 5600, power: 12, type: 'arcane', ps: 'back' });
mk('overclock_slam', 'Overclock Slam', 'kit', { b: 'cross', len: 4.6, w: 1.2, self: 1, range: 4, windup: 1000, cd: 5600, power: 17, type: 'blunt', ps: 'rear' });
mk('lure_light', 'Lure Light', 'kit', { b: 'line', len: 8.5, w: 1.0, range: 8.5, windup: 1000, cd: 4600, power: 11, type: 'arcane', ps: 'back' });
mk('will_burn', 'Will Burn', 'kit', { b: 'lob', r: 1.4, poolR: 2.0, poolAct: 3600, poolPow: 4, range: 8, windup: 760, cd: 4800, power: 9, type: 'arcane', ps: 'back' });
mk('gleam_burst', 'Gleam Burst', 'kit', { b: 'ring', w: 1.0, speed: 7.5, rr: 1.4, range: 5, windup: 900, cd: 5000, power: 9, type: 'arcane', ps: 'squash' });
mk('cap_slam', 'Cap Slam', 'kit', { b: 'slam', r: 1.7, ring: 0, range: 2.1, windup: 680, cd: 3000, power: 9, type: 'blunt', ps: 'squash' });
mk('spore_cloud', 'Spore Cloud', 'kit', { b: 'pool', r: 2.5, act: 3800, range: 3.6, windup: 760, cd: 5600, power: 6, type: 'arcane', ps: 'squash' });
mk('spore_shot', 'Spore Shot', 'proj', { range: 7.5, speed: 6, radius: 0.3, count: 4, spread: 52, windup: 640, cd: 3600, power: 6, type: 'arcane', ps: 'back' });
mk('fungal_fist', 'Fungal Fist', 'melee', { range: 1.5, arc: 100, windup: 640, cd: 2300, power: 11, type: 'blunt', ps: 'rear' });
mk('sporefall', 'Sporefall', 'kit', { b: 'rain', n: 7, r: 1.1, spread: 4.4, step: 190, range: 8, windup: 900, cd: 5600, power: 7, type: 'arcane', ps: 'rear', rd: 'pool' });
mk('mycelium_web', 'Mycelium Web', 'kit', { b: 'column', n: 4, r: 1.5, spread: 3.2, step: 200, range: 8, windup: 900, cd: 5400, power: 8, type: 'arcane', ps: 'squash', rd: 'pool' });
// the burning
mk('flame_dive', 'Flame Dive', 'kit', { b: 'trail', len: 7, r: 1.0, speed: 13, range: 7.5, windup: 640, cd: 5000, power: 12, type: 'arcane', ps: 'hop' });
mk('cinder_feathers', 'Cinder Feathers', 'proj', { range: 9, speed: 8.5, radius: 0.24, count: 7, spread: 90, windup: 700, cd: 3800, power: 8, type: 'arcane', ps: 'rear' });
mk('rebirth_nova', 'Rebirth Nova', 'kit', { b: 'slam', r: 3.6, ring: 1, range: 4.2, windup: 1200, cd: 6600, power: 18, type: 'arcane', ps: 'rear' });
mk('flame_lick', 'Flame Lick', 'kit', { b: 'swing', arc: 70, len: 3.2, range: 3.2, windup: 560, cd: 2400, power: 10, type: 'arcane', ps: 'lunge' });
mk('lava_trail', 'Lava Trail', 'kit', { b: 'trail', len: 6.5, r: 0.9, speed: 12, range: 7, windup: 600, cd: 4800, power: 10, type: 'arcane', ps: 'back' });
mk('fire_pool', 'Fire Pool', 'kit', { b: 'lob', r: 1.3, poolR: 2.1, poolAct: 3800, poolPow: 4, range: 7.5, windup: 700, cd: 5000, power: 9, type: 'arcane', ps: 'back' });
// storms
mk('lightning_strike', 'Lightning Strike', 'kit', { b: 'column', n: 3, r: 1.1, spread: 2.0, step: 300, range: 9, windup: 800, cd: 4400, power: 13, type: 'arcane', ps: 'rear' });
mk('thunder_ring', 'Thunder Ring', 'kit', { b: 'ring', w: 1.2, speed: 8, rr: 1.4, range: 5, windup: 900, cd: 5200, power: 12, type: 'arcane', ps: 'rear' });
mk('static_cross', 'Static Cross', 'kit', { b: 'cross', len: 5.0, w: 1.1, range: 8, windup: 1000, cd: 5400, power: 14, type: 'arcane', ps: 'shake' });
// serpents
mk('venom_fang', 'Venom Fang', 'melee', { range: 1.9, arc: 55, windup: 420, cd: 1800, power: 10, type: 'pierce', ps: 'lunge' });
mk('constrict', 'Constrict', 'kit', { b: 'donut', r0: 0.8, r: 2.6, range: 3, windup: 820, cd: 4400, power: 12, type: 'blunt', ps: 'squash' });
mk('serpent_spit', 'Venom Spit', 'proj', { range: 7.5, speed: 7.5, radius: 0.28, count: 3, spread: 32, windup: 560, cd: 3000, power: 7, type: 'arcane', ps: 'back' });
// ── which shape fights how ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const SHAPE_KITS = {
  hound: ['snap', 'pounce', 'run_down'], imp: ['imp_claw', 'fire_dart', 'brimstone_trio'], brute: ['haymaker', 'ground_pound', 'shoulder_rush'], stag: ['antler_sweep', 'antler_gore', 'hoof_stamp'],
  wisp: ['wisp_dart', 'flare_burst', 'will_spiral'], witch: ['hex_bolt', 'curse_mark', 'cauldron_splash'], wraith: ['fade_slash', 'soul_drain', 'banshee_wail'], worm: ['clutching_leap', 'serpent_spit', 'tail_sweep'],
  warden: ['shield_bash', 'sentinel_cleave', 'binding_verdict'], husk: ['shamble_swipe', 'rot_burst', 'clutching_leap'], mirror: ['mirror_slash', 'shatter', 'reflection_rush'], unwritten: ['unwrite', 'erase', 'margin_notes'],
  bandit: ['knife_jab', 'dirty_throw', 'smoke_leap'], skeleton: ['rusty_slash', 'bone_toss', 'skull_charge'], golem: ['stone_fist', 'quake_line', 'boulder_toss'], boar: ['tusk_sweep', 'tusk_charge', 'mud_stomp'],
  scorpion: ['pincer_snap', 'venom_sting', 'venom_spray'], spider: ['fang_bite', 'web_shot', 'stalker_pounce'], titan: ['titan_fist', 'earthshatter', 'boulder_hurl'], serpent: ['venom_fang', 'constrict', 'serpent_spit'],
  mantis: ['scythe_cross', 'mantis_leap', 'blade_flurry'], owl: ['talon_dive', 'gale_beat', 'feather_volley'], beetle: ['shoulder_rush', 'cap_slam', 'ink_burst'], stormcloud: ['lightning_strike', 'thunder_ring', 'static_cross'],
  crab: ['claw_chop', 'pincer_snap', 'bubble_burst'], harpy: ['dive_talons', 'harpy_shriek', 'feather_rain'], wyvern: ['wyvern_barb', 'fire_breath', 'wing_buffet'], kraken: ['tentacle_lash', 'ink_burst', 'maelstrom_coil'],
  toad: ['tongue_lash', 'belly_flop', 'poison_croak'], wyrmlord: ['dragon_bite', 'dragonfire', 'tail_sweep'], seraph: ['wing_slash', 'radiant_smite', 'halo_burst'], comet: ['meteor_dive', 'tail_spray', 'stardust_ring'],
  bat: ['fang_nip', 'swoop', 'screech'], shardling: ['shard_slash', 'shard_barrage', 'crystal_burst'], tortoise: ['shell_bash', 'retract_spin', 'tidal_spit'], moth: ['wing_flutter', 'dust_scatter', 'lure_flame'],
  jelly: ['jelly_lash', 'shock_pulse', 'bell_slam'], automaton: ['piston_punch', 'laser_sweep', 'overclock_slam'], lantern: ['will_burn', 'lure_light', 'gleam_burst'], mushroom: ['cap_slam', 'spore_cloud', 'spore_shot'],
  myconid: ['fungal_fist', 'sporefall', 'mycelium_web'], minotaur: ['axe_cleave', 'labyrinth_charge', 'horn_hurl'], phoenix: ['cinder_feathers', 'flame_dive', 'rebirth_nova'], salamander: ['flame_lick', 'lava_trail', 'fire_pool'],
};
export const KIT_MOVES = T;
const RANGED = (m) => m.kind === 'proj' || m.range >= 4.5;
const hashStr = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
// Give every enemy its species' attacks. A common creature: basic + one special (the species' two specials alternate between its variants); elites and bosses: all three.
export function applyKits(ENEMIES, MOVES, ZONES = {}) {
  Object.assign(MOVES, T); const bosses = new Set(); for (const z of Object.values(ZONES)) if (typeof z.boss === 'string') bosses.add(z.boss);
  for (const [key, e] of Object.entries(ENEMIES)) {
    const kit = SHAPE_KITS[e.shape]; if (!kit || e.keepMoves) continue;
    let ids = e.tough >= 1.2 || e.big > 1 || bosses.has(key) || /_b$/.test(key) ? kit.slice() : [kit[0], kit[1 + (hashStr(key) % 2)]];
    if (e.kite) { const far = ids.filter((i) => RANGED(T[i])); if (far.length) ids = far; else { const f = kit.filter((i) => RANGED(T[i])); ids = f.length ? [f[0]] : ids; } if (!ids.some((i) => RANGED(T[i]))) e.kite = 0; else if (ids.every((i) => T[i].range < e.kite)) e.kite = Math.max(2.5, Math.min(...ids.map((i) => T[i].range)) - 0.8); }
    e.moves = ids;
  }
}
