// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// RAID BOSS LOOK AND GIMMICKS — every raid boss is a massive creature (`big`: its sprite is drawn that many times larger, with its own aura,
// entrance, wind-up poses, phase flashes and death sequence, see src/client/bossview.js) and has gimmicks of its own (engine: src/server/gimmicks.js).
//
//   gimmick types (every one is shown to the raid when it starts, and has its own colour and name):
//   root    {n, ms, pct}          n raiders are ROOTED where they stand for ms, thorns/ice/webs biting them: the others must cope without them
//   reflect {ms, pct}             the boss throws back what you hit it with: stop attacking until the glow fades (it takes a fraction while it lasts)
//   siphon  {key, n, heal}        servants plant themselves and channel life into the boss every second: kill them all and the boss is EXPOSED (+damage)
//   tether  {pct}                 twin bosses are joined by a beam; whoever crosses it is hurt
//   pull    {ms, speed, pct}      everyone is dragged towards the boss, then it detonates round itself: run away from the middle
//   knock   {dist, r, pct}        a shockwave throws everyone near it outward
//   creep   {r, life, max, pct}   hazard pools keep appearing under the raid and stay: the arena fills up
//   rewind  {back, pct}           time snaps back: everyone is returned to where they stood a few seconds ago
//   warp    {pct}                 everyone is scattered to random places round the room
//   veil    {ms, r}               the light goes out: only a small circle round you can be seen
//   decoy   {n, ms, pct, r}       illusions of the boss appear and explode when their time is up unless they are killed first
// A gimmick starts when the boss is down to `at` of its health (default: from the start) and repeats every `every` ms.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const g = (t, name, every, p = {}) => ({ t, name, every, ...p });

export const BOSS_LOOK = {
  // ── The Barrow of the Hollow King
  hb_oak: { big: 3, gm: [g('root', 'Grasping Roots', 17000, { n: 1, ms: 3500, pct: 0.05, at: 0.9 }), g('reflect', 'Thornhide', 26000, { ms: 4500, pct: 0.04, at: 0.6 })] },
  hb_moss: { big: 3, gm: [g('tether', 'Cauldron Link', 0, { pct: 0.05 })] },
  hb_rot: { big: 3, shape: 'toad', gm: [g('creep', 'Rot Spreads', 9000, { r: 2.2, life: 22000, max: 6, pct: 8 })] },
  hb_king: { big: 4, adorn: 'crown', gm: [g('decoy', 'Barrow Wights', 24000, { n: 2, ms: 8000, pct: 0.3, r: 3.6, at: 0.8 }), g('veil', 'Grave Mist', 30000, { ms: 8000, r: 150, at: 0.5 })] },
  // ── The Tidegrave Reliquary
  tg_brine: { big: 3, gm: [g('knock', 'Claw Shockwave', 16000, { dist: 6, r: 9, pct: 0.12, at: 0.9 }), g('root', 'Pinned by the Claw', 24000, { n: 1, ms: 3000, pct: 0.05, at: 0.55 })] },
  tg_naia: { big: 3, gm: [g('tether', 'Siren Chord', 0, { pct: 0.06 })] },
  tg_thessa: { big: 3, gm: [g('pull', 'The Siren\'s Lure', 22000, { ms: 2600, speed: 4.2, pct: 0.28, at: 0.8 })] },
  tg_vess: { big: 3, gm: [g('knock', 'Broadside', 18000, { dist: 6, r: 10, pct: 0.1, at: 0.8 }), g('creep', 'Flooding Deck', 10000, { r: 2.3, life: 24000, max: 6, pct: 8, at: 0.5 })] },
  tg_ulm: { big: 3, gm: [g('pull', 'The Undertow', 24000, { ms: 3000, speed: 4.4, pct: 0.3, at: 0.85 }), g('veil', 'Ink Cloud', 32000, { ms: 8000, r: 150, at: 0.5 })] },
  // ── Rimefang's Aerie
  rf_grukk: { big: 3, gm: [g('knock', 'Avalanche Roar', 17000, { dist: 7, r: 10, pct: 0.12, at: 0.9 }), g('root', 'Frozen Feet', 25000, { n: 1, ms: 3200, pct: 0.05, at: 0.55 })] },
  rf_isolde: { big: 3, shape: 'shardling', gm: [g('tether', 'Frost Chain', 0, { pct: 0.06 })] },
  rf_skoll: { big: 3, shape: 'stag', gm: [g('decoy', 'The Herd Stampedes', 22000, { n: 2, ms: 8000, pct: 0.3, r: 3.4, at: 0.85 })] },
  rf_boreas: { big: 3, gm: [g('pull', 'Eye of the Storm', 24000, { ms: 2800, speed: 4.4, pct: 0.28, at: 0.85 }), g('warp', 'Gale Scatter', 30000, { pct: 0.06, at: 0.5 })] },
  rf_fang: { big: 4, gm: [g('veil', 'Whiteout', 30000, { ms: 8000, r: 150, at: 0.7 }), g('reflect', 'Rime Armour', 28000, { ms: 4500, pct: 0.045, at: 0.6 }), g('creep', 'Ice Spikes', 10000, { r: 2.1, life: 22000, max: 6, pct: 8, at: 0.4 })] },
  // ── The Tomb of the Sun-King
  sk_ankhet: { big: 3, gm: [g('siphon', 'Scarab Swarm', 20000, { key: 'sk_scarab', n: 3, heal: 0.012, at: 0.85 })] },
  sk_nebet: { big: 3, shape: 'mantis', gm: [g('root', 'Linen Binding', 18000, { n: 1, ms: 3500, pct: 0.05, at: 0.8 }), g('decoy', 'Mummy Wraps', 26000, { n: 2, ms: 8000, pct: 0.28, r: 3.4, at: 0.5 })] },
  sk_zaph: { big: 3, gm: [g('tether', 'Wind Bridge', 0, { pct: 0.06 }), g('warp', 'Wish: Elsewhere', 28000, { pct: 0.05, at: 0.5 })] },
  sk_rav: { big: 3, gm: [g('pull', 'Dust Devil', 23000, { ms: 2600, speed: 4.2, pct: 0.28, at: 0.7 })] },
  sk_sun: { big: 4, adorn: 'crown', gm: [g('veil', 'Eclipse', 30000, { ms: 8000, r: 140, at: 0.75 }), g('knock', 'Solar Flare', 19000, { dist: 7, r: 11, pct: 0.13, at: 0.6 }), g('reflect', 'Golden Aegis', 30000, { ms: 4500, pct: 0.045, at: 0.4 })] },
  // ── The Mycelial Heart
  my_vessa: { big: 3, gm: [g('creep', 'Spore Fields', 9000, { r: 2.3, life: 24000, max: 7, pct: 8 }), g('siphon', 'Sporelings', 22000, { key: 'my_spore', n: 3, heal: 0.01, at: 0.6 })] },
  my_isk: { big: 3, gm: [g('tether', 'Silk Line', 0, { pct: 0.06 }), g('root', 'Web Snare', 19000, { n: 1, ms: 3200, pct: 0.05, at: 0.7 })] },
  my_osk: { big: 3, gm: [g('warp', 'Web Teleport', 24000, { pct: 0.05, at: 0.75 })] },
  my_oak: { big: 3, gm: [g('reflect', 'Bark Armour', 26000, { ms: 4500, pct: 0.045, at: 0.9 }), g('knock', 'Rootquake', 18000, { dist: 7, r: 10, pct: 0.12, at: 0.6 })] },
  my_heart: { big: 3, gm: [g('siphon', 'Heart Pods', 22000, { key: 'my_pod', n: 3, heal: 0.012, at: 0.8 }), g('pull', 'The Inhale', 26000, { ms: 3000, speed: 4.4, pct: 0.3, at: 0.55 }), g('veil', 'Spore Haze', 32000, { ms: 8000, r: 150, at: 0.35 })] },
  // ── The Grand Orrery
  or_brass: { big: 3, gm: [g('knock', 'Piston Slam', 16000, { dist: 7, r: 10, pct: 0.12, at: 0.9 }), g('creep', 'Steam Vents', 10000, { r: 2.1, life: 22000, max: 6, pct: 8, at: 0.5 })] },
  or_dawn: { big: 3, shape: 'harpy', gm: [g('tether', 'Beam of Dawn', 0, { pct: 0.06 })] },
  or_dusk: { big: 3, shape: 'moth', gm: [g('warp', 'Mirror Shuffle', 25000, { pct: 0.05, at: 0.7 })] },
  or_calib: { big: 3, gm: [g('reflect', 'Deflector Field', 26000, { ms: 4500, pct: 0.045, at: 0.9 }), g('root', 'Clamp', 20000, { n: 1, ms: 3200, pct: 0.05, at: 0.6 })] },
  or_horo: { big: 4, gm: [g('rewind', 'Time Rewind', 24000, { back: 4500, pct: 0.08, at: 0.8 }), g('veil', 'Time Stops', 32000, { ms: 7000, r: 150, at: 0.4 })] },
  // ── Maw of the Leviathan
  lv_bell: { big: 3, gm: [g('knock', 'The Great Toll', 17000, { dist: 6, r: 10, pct: 0.1, at: 0.9 }), g('siphon', 'Jelly Choir', 23000, { key: 'lv_jelly', n: 3, heal: 0.01, at: 0.6 })] },
  lv_nerissa: { big: 3, shape: 'serpent', gm: [g('tether', 'Pearl Chain', 0, { pct: 0.06 })] },
  lv_oro: { big: 3, gm: [g('reflect', 'Shell Guard', 25000, { ms: 4500, pct: 0.045, at: 0.9 }), g('root', 'Coral Grip', 20000, { n: 1, ms: 3200, pct: 0.05, at: 0.6 })] },
  lv_scylla: { big: 3, gm: [g('pull', 'The Whirlpool', 23000, { ms: 3000, speed: 4.4, pct: 0.3, at: 0.9 }), g('creep', 'Spreading Tide', 10000, { r: 2.3, life: 24000, max: 7, pct: 8, at: 0.5 })] },
  lv_leviathan: { big: 3, shape: 'wyrmlord', gm: [g('pull', 'The Inhale of the Deep', 25000, { ms: 3200, speed: 4.6, pct: 0.32, at: 0.85 }), g('knock', 'Breach', 19000, { dist: 8, r: 12, pct: 0.14, at: 0.6 }), g('veil', 'Abyss', 34000, { ms: 8000, r: 140, at: 0.35 })] },
  // ── The Unwritten Throne
  un_censor: { big: 3, adorn: 'halo', gm: [g('veil', 'Redaction', 28000, { ms: 8000, r: 150, at: 0.85 }), g('warp', 'Struck Out', 26000, { pct: 0.05, at: 0.5 })] },
  un_halley: { big: 3, gm: [g('creep', 'Comet Trails', 9000, { r: 2.2, life: 22000, max: 7, pct: 8 })] },
  un_vael: { big: 3, gm: [g('tether', 'Star-Chart Line', 0, { pct: 0.06 })] },
  un_auriel: { big: 3, adorn: 'halo', gm: [g('reflect', 'Halo Ward', 26000, { ms: 4500, pct: 0.045, at: 0.9 }), g('decoy', 'Seraph Echoes', 25000, { n: 2, ms: 8000, pct: 0.3, r: 3.6, at: 0.55 })] },
  un_echo: { big: 4, shape: 'warden', gm: [g('rewind', 'Replay', 24000, { back: 4500, pct: 0.08, at: 0.85 }), g('decoy', 'Echoes', 26000, { n: 2, ms: 8000, pct: 0.3, r: 3.4, at: 0.5 })] },
  un_king: { big: 3, adorn: 'crown', gm: [g('veil', 'The Page Turns Black', 30000, { ms: 8000, r: 140, at: 0.9 }), g('rewind', 'Unwrite the Last Seconds', 24000, { back: 4500, pct: 0.08, at: 0.7 }), g('warp', 'Struck From the Record', 26000, { pct: 0.05, at: 0.55 }), g('pull', 'The Ending Draws In', 28000, { ms: 3000, speed: 4.6, pct: 0.32, at: 0.35 })] },
  // ── The Citadel of the Void Emperor and the Wyrmcrown Sanctum
  vc_krosh: { big: 3, gm: [g('knock', 'Gate-stone Slam', 17000, { dist: 7, r: 10, pct: 0.12, at: 0.9 }), g('root', 'Chained Down', 24000, { n: 1, ms: 3200, pct: 0.05, at: 0.5 })] },
  vc_oracle_a: { big: 3, shape: 'phoenix', gm: [g('tether', 'Oracle Bond', 0, { pct: 0.06 })] },
  vc_oracle_f: { big: 3, adorn: 'halo', shape: 'seraph', gm: [g('warp', 'Unwritten Step', 26000, { pct: 0.05, at: 0.6 })] },
  vc_choir: { big: 3, gm: [g('veil', 'The Hollow Hymn', 28000, { ms: 8000, r: 150, at: 0.7 }), g('siphon', 'Choir Acolytes', 24000, { key: 'vc_acolyte', n: 3, heal: 0.01, at: 0.5 })] },
  vc_emperor: { big: 4, adorn: 'crown', gm: [g('pull', 'The Void Maw', 25000, { ms: 3000, speed: 4.6, pct: 0.32, at: 0.8 }), g('reflect', 'Void Mantle', 28000, { ms: 4500, pct: 0.045, at: 0.55 }), g('warp', 'The Unmaking', 26000, { pct: 0.05, at: 0.3 })] },
  wc_brood: { big: 3, gm: [g('siphon', 'The Clutch', 22000, { key: 'wc_hatchling', n: 3, heal: 0.012, at: 0.85 }), g('creep', 'Acid Pools', 10000, { r: 2.2, life: 24000, max: 6, pct: 8, at: 0.5 })] },
  wc_cinderfang: { big: 3, gm: [g('knock', 'Burning Wingbeat', 17000, { dist: 7, r: 10, pct: 0.12, at: 0.9 }), g('creep', 'Lava Pools', 10000, { r: 2.2, life: 24000, max: 6, pct: 8, at: 0.5 })] },
  wc_frostmaw: { big: 3, gm: [g('tether', 'Fire and Frost', 0, { pct: 0.06 }), g('root', 'Frostbind', 19000, { n: 1, ms: 3200, pct: 0.05, at: 0.6 })] },
  wc_storm: { big: 3, gm: [g('pull', 'Eye of the Gale', 23000, { ms: 2800, speed: 4.4, pct: 0.28, at: 0.85 }), g('warp', 'Chain Lightning Jump', 28000, { pct: 0.06, at: 0.5 })] },
  wc_hollow: { big: 4, adorn: 'halo', gm: [g('veil', 'The Hollow Dark', 30000, { ms: 8000, r: 140, at: 0.8 }), g('decoy', 'Hollow Brood', 25000, { n: 2, ms: 8000, pct: 0.3, r: 3.6, at: 0.5 })] },
  wc_aurelian: { big: 3, shape: 'wyrmlord', gm: [g('knock', 'Wingbeat of the World', 18000, { dist: 8, r: 12, pct: 0.14, at: 0.9 }), g('reflect', 'Golden Scales', 28000, { ms: 4500, pct: 0.045, at: 0.7 }), g('veil', 'The Dragon Dims the Sun', 32000, { ms: 8000, r: 140, at: 0.5 }), g('pull', 'The Worldwyrm Inhales', 27000, { ms: 3200, speed: 4.6, pct: 0.32, at: 0.3 })] },
};
