// SIGNATURE ATTACKS — every raid boss that is not one of the great serpents has two attacks that belong to it alone: its own names, its own geometry and its own way of using the room (a leap, a charge down the hall, a sweeping
// lighthouse of cones, rows of slams with one gap, pillars bound by lines, a minefield that hatches, an echo of where you stood...). The recipes below are the geometry; the table at the bottom gives each boss its pair with its own parameters,
// words and theme (the theme colours the pixel effects the client draws, see bossview.js). A fight with a boss leads with these and keeps two of the older patterns as filler.
import { ENEMIES } from '../data.js';
import { getMap, blockedAt, dist } from '../world.js';

const TAU = Math.PI * 2, R_ = Math.random, ang = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const W = (c, base) => Math.round(base * (1.18 - 0.38 * c.d) * (c.ph >= 3 ? 0.92 : 1));
const open = (mob, x, y) => !blockedAt(getMap(mob.map), x, y, 0.4);
const spot = (c) => { const T = c.aim(); return T ? [T.x, T.y] : [c.mob.x + Math.cos(R_() * TAU) * 5, c.mob.y + Math.sin(R_() * TAU) * 5]; };
const fx = (c, x, y, sh, th, delay = 0) => c.after(delay, () => c.srv.emit(c.mob.map, { t: 'bossfx', k: 'sig', x, y, sh, th, id: c.mob.id }));

const RECIPE = {
  // it jumps onto you: the landing is marked, it arrives as the mark goes off, and a shockwave rolls out of the crater
  leap(c, p) { const [x, y] = spot(c), warn = W(c, p.warn ?? 1500), mob = c.mob, ok = open(mob, x, y) ? [x, y] : [mob.x, mob.y], srv = c.srv, D = dist(mob.x, mob.y, ok[0], ok[1]);
    c.add({ k: 'circle', x: ok[0], y: ok[1], r: p.r, warn, act: 300, pow: p.pow });
    if (p.how === 'drop') {   // it goes UP and out of sight, and comes down on the mark: it cannot be hit while it is gone
      const dur = Math.min(1350, warn - 120), at = warn - dur;
      c.after(at, () => { mob.leap = { t0: srv.now(), dur, how: 'drop' }; });
      c.after(at + dur * 0.4, () => { mob.submerged = true; mob.x = ok[0]; mob.y = ok[1]; });
      c.after(warn - 30, () => { mob.submerged = false; mob.leap = null; srv.emit(mob.map, { t: 'bossfx', k: 'sig', x: ok[0], y: ok[1], sh: 'crater', th: p.th, id: mob.id }); });
    } else {          // it jumps: an arc across the room that ends on the mark as it goes off
      const dur = Math.max(450, Math.min(950, (D / 13) * 1000 + 280)), at = Math.max(0, warn - dur - 30);
      c.after(at, () => { if (D < 0.5) return; const t = srv.now(); mob.dash = { a: ang(mob.x, mob.y, ok[0], ok[1]), speed: D / (dur / 1000), t0: t, until: t + dur, power: 0, safe: 1, how: 'arc', hit: new Set() }; });
      c.after(warn - 30, () => { srv.emit(mob.map, { t: 'bossfx', k: 'sig', x: ok[0], y: ok[1], sh: 'crater', th: p.th, id: mob.id }); });
    }
    if (p.ring) c.add({ k: 'ring', x: ok[0], y: ok[1], r: 12, speed: p.ring, w: 1.2, warn: warn + 250, act: 2600, pow: p.pow * 0.55 });
    if (p.cross) for (let i = 0; i < 4; i++) c.add({ k: 'line', x: ok[0], y: ok[1], a: i * Math.PI / 2 + Math.PI / 4, len: p.cross, w: 1.2, warn: warn + 350, act: 260, pow: p.pow * 0.7 });
    c.busy(warn + 1600); },
  // it runs a lane through the room at speed, dragging fire, frost or rot behind it
  dashline(c, p) { const [tx, ty] = spot(c), mob = c.mob, warn = W(c, p.warn ?? 1400), a = ang(mob.x, mob.y, tx, ty), len = p.len;
    c.add({ k: 'line', x: mob.x, y: mob.y, a, len, w: p.w, warn, act: 120, pow: 0, tell: true });
    if (p.trail) for (let i = 1; i <= p.trail; i++) c.add({ k: 'circle', x: mob.x + Math.cos(a) * (len * i / p.trail), y: mob.y + Math.sin(a) * (len * i / p.trail), r: p.r ?? 1.6, warn: warn + ((len * i / p.trail) / p.speed) * 1000, act: 3600, pow: p.pow * 0.3, tick: 560 });
    c.after(warn, () => { mob.dash = { a, speed: p.speed, t0: c.srv.now(), until: c.srv.now() + (len / p.speed) * 1000, power: p.pow * (ENEMIES[mob.key]?.pwr ?? 1), hit: new Set() }; c.srv.emit(mob.map, { t: 'dashfx', who: `m${mob.id}`, x: mob.x, y: mob.y }); fx(c, mob.x, mob.y, 'rush', p.th); });
    c.busy(warn + (len / p.speed) * 1000 + 900); },
  // rows of blows marching across the room, each with a gap to slip through
  rows(c, p) { const mob = c.mob, [tx, ty] = spot(c), a = ang(mob.x, mob.y, tx, ty), warn = W(c, p.warn ?? 1500), ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
    for (let j = 0; j < p.rows; j++) { const gap = Math.floor(R_() * p.n), base = 3 + j * (p.spacing ?? 4.5); for (let i = 0; i < p.n; i++) { if (Math.abs(i - gap) <= (p.gapW ?? 1)) continue; const o = (i - (p.n - 1) / 2) * p.step; c.add({ k: 'circle', x: mob.x + ux * base + px * o, y: mob.y + uy * base + py * o, r: p.r, warn: warn + j * 650, act: 220, pow: p.pow }); } fx(c, mob.x + ux * base, mob.y + uy * base, 'row', p.th, warn + j * 650 - 80); }
    c.busy(warn + p.rows * 650 + 700); },
  // arms of bursts spiralling out of the boss
  spiral(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1300), a0 = R_() * TAU; for (let k = 0; k < p.arms; k++) for (let i = 1; i <= p.n; i++) { const a = a0 + k * TAU / p.arms + i * p.turn * (p.rev ?? 1), d = 2 + i * p.step; c.add({ k: 'circle', x: mob.x + Math.cos(a) * d, y: mob.y + Math.sin(a) * d, r: p.r, warn: warn + i * p.gap, act: 200, pow: p.pow }); }
    fx(c, mob.x, mob.y, 'spiral', p.th, warn - 300); c.busy(warn + p.n * p.gap + 700); },
  // totems rise round the room and fire lanes at the raid
  totems(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1400), a0 = R_() * TAU; for (let i = 0; i < p.n; i++) { const a = a0 + i * TAU / p.n, x = mob.x + Math.cos(a) * p.dist, y = mob.y + Math.sin(a) * p.dist; if (!open(mob, x, y)) continue;
      c.add({ k: 'circle', x, y, r: 1.0, warn: warn * 0.6, act: 700, pow: 0, tell: true }); const T = c.aim(); const aa = T ? ang(x, y, T.x, T.y) : a + Math.PI;
      c.add({ k: 'line', x, y, a: aa, len: p.len, w: 1.3, warn: warn + 500 + i * 250, act: 260, pow: p.pow }); fx(c, x, y, 'column', p.th, warn * 0.6); }
    c.busy(warn + p.n * 250 + 1100); },
  // lightning (or a curse) hopping from place to place
  chain(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1200); let [x, y] = spot(c); for (let i = 0; i < p.hops; i++) { c.add({ k: 'circle', x, y, r: p.r, warn: warn + i * p.step, act: 220, pow: p.pow }); fx(c, x, y, 'column', p.th, warn + i * p.step - 60); const a = R_() * TAU, d = 3 + R_() * 3; const nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d; if (open(mob, nx, ny)) { x = nx; y = ny; } }
    c.busy(warn + p.hops * p.step + 700); },
  // volleys of cones fanned across the room, each wave offset from the one before
  fanwave(c, p) { const mob = c.mob, [tx, ty] = spot(c), a = ang(mob.x, mob.y, tx, ty), warn = W(c, p.warn ?? 1400), step = p.span / p.n;
    for (let w = 0; w < p.waves; w++) for (let i = 0; i < p.n; i++) c.add({ k: 'cone', x: mob.x, y: mob.y, a: a + (i - (p.n - 1) / 2 + (w % 2 ? 0.5 : 0)) * step, arc: step * 0.56, len: p.len, warn: warn + w * 700, act: 230, pow: p.pow });
    fx(c, mob.x, mob.y, 'fan', p.th, warn - 100); c.busy(warn + p.waves * 700 + 700); },
  // a wide cone turning like a lighthouse: you have to run round behind it
  sweepcone(c, p) { const mob = c.mob, [tx, ty] = spot(c), a = ang(mob.x, mob.y, tx, ty) - p.span / 2, warn = W(c, p.warn ?? 1500); for (let i = 0; i < p.steps; i++) c.add({ k: 'cone', x: mob.x, y: mob.y, a: a + (i + 0.5) * p.span / p.steps, arc: (p.span / p.steps) * 1.15, len: p.len, warn: warn + i * p.gap, act: 220, pow: p.pow });
    fx(c, mob.x, mob.y, 'fan', p.th, warn - 100); c.busy(warn + p.steps * p.gap + 800); },
  // pillars at where the raid stands, tied together by lines
  pillars(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1700), pts = c.players.map((s) => [s.x, s.y]); while (pts.length < 3) { const a = R_() * TAU, d = 3 + R_() * 4, b = pts[0] ?? [mob.x + 4, mob.y]; pts.push([b[0] + Math.cos(a) * d, b[1] + Math.sin(a) * d]); }
    pts.slice(0, 5).forEach(([x, y], i, arr) => { c.add({ k: 'circle', x, y, r: p.r, warn, act: 260, pow: p.pow }); const [nx, ny] = arr[(i + 1) % arr.length]; if (arr.length > 1) c.add({ k: 'line', x, y, a: ang(x, y, nx, ny), len: dist(x, y, nx, ny), w: 0.9, warn: warn + 250, act: 230, pow: p.pow * 0.8 }); fx(c, x, y, 'column', p.th, warn - 80); });
    c.busy(warn + 900); },
  // a minefield: circles all over the room, each with its own fuse, then a second smaller blast in the same place
  mines(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1300); for (let i = 0; i < p.n; i++) { const a = R_() * TAU, d = Math.sqrt(R_()) * p.spread, x = mob.x + Math.cos(a) * d, y = mob.y + Math.sin(a) * d; if (!open(mob, x, y)) continue; const t = warn + R_() * 1300;
      c.add({ k: 'circle', x, y, r: p.r, warn: t, act: 220, pow: p.pow }); c.add({ k: 'circle', x, y, r: p.r * 0.7, warn: t + 650, act: 220, pow: p.pow * 0.8 }); fx(c, x, y, 'burst', p.th, t - 60); }
    c.busy(warn + 2800); },
  // the boss remembers where you stood: three marks, each where you were a moment ago
  echo(c, p) { const mob = c.mob, warn = W(c, p.warn ?? 1200), T = c.aim(); if (!T) { c.busy(500); return; } const id = T.id;
    for (let i = 0; i < p.n; i++) c.after(i * p.step, () => { const S = c.srv.sessions.get(id); if (!S || S.dead || S.map !== mob.map) return; c.add({ k: 'circle', x: S.x, y: S.y, r: p.r, warn, act: 240, pow: p.pow }); fx(c, S.x, S.y, 'burst', p.th, warn - 60); });
    c.busy(p.n * p.step + warn + 700); },
};

// ── what each boss does ────────────────────────────────────────────────────────────────────────────────────────────────
// id: [recipe, name, hint, params]. Each boss gets two.
const B = (th, a, b) => ({ th, a, b });
const S = (recipe, name, hint, p) => ({ recipe, name, hint, p });
const SIGS = {
  vc_krosh: B('stone', S('dashline', 'Gate-Breaker Rush', 'It runs the hall - leave the lane', { len: 17, w: 2.3, speed: 19, trail: 5, r: 1.5, pow: 36 }), S('rows', 'Portcullis Fall', 'Slams march down the hall - find the gap', { n: 9, step: 2.3, r: 1.6, rows: 3, pow: 30 })),
  vc_oracle_a: B('flame', S('spiral', 'Cinder Prophecy', 'Fire spirals outward - weave between the arms', { arms: 3, n: 8, step: 1.5, turn: 0.55, r: 1.4, gap: 150, pow: 28 }), S('echo', 'Foretold Ash', 'Where you stood, ash falls again', { n: 4, step: 650, r: 2.1, pow: 30 })),
  vc_oracle_f: B('ice', S('fanwave', 'Rime Rays', 'Stand between the rays - the next wave fills the gaps', { n: 6, span: 3.0, waves: 3, len: 13, pow: 30 }), S('pillars', 'Frostbound Verse', 'Pillars bind you in ice - stay out of the lines', { r: 1.7, pow: 32 })),
  vc_choir: B('void', S('totems', 'Wailing Voices', 'The voices rise and each fires at you', { n: 5, dist: 8, len: 15, pow: 28 }), S('chain', 'Dirge Chain', 'The song hops from one of you to the next', { hops: 6, r: 1.7, step: 480, pow: 26 })),
  vc_emperor: B('void', S('leap', 'Throne Descent', 'The Emperor drops onto you - then the floor cracks', { how: 'drop', r: 3.8, ring: 6.5, cross: 8, pow: 44 }), S('sweepcone', 'Imperial Decree', 'A sweep of judgement - run round behind it', { span: 3.6, steps: 9, gap: 200, len: 14, pow: 36 })),
  wc_brood: B('web', S('mines', 'Clutch Hatching', 'Eggs burst across the hall - twice', { n: 10, spread: 9, r: 1.9, pow: 28 }), S('leap', "Matriarch's Pounce", 'She leaps onto you - get clear of the crater', { r: 3.2, ring: 5.5, pow: 36 })),
  wc_storm: B('storm', S('chain', 'Stormcall', 'Lightning leaps from raider to raider', { hops: 7, r: 1.6, step: 420, pow: 28 }), S('fanwave', 'Thunder Fan', 'Cones of lightning in waves', { n: 7, span: 3.2, waves: 3, len: 14, pow: 30 })),
  wc_hollow: B('bone', S('echo', 'Hollow Echo', 'It remembers where you were', { n: 4, step: 600, r: 2.3, pow: 32 }), S('spiral', 'Whisper Spiral', 'The whispers spiral out - move with them', { arms: 4, n: 7, step: 1.6, turn: -0.5, r: 1.4, gap: 140, pow: 26 })),
  hb_oak: B('leaf', S('rows', 'Rootwall', 'Roots burst in rows - find the gap', { n: 10, step: 2.2, r: 1.5, rows: 3, pow: 26 }), S('pillars', 'Thornbind', 'Thorned vines tie the raid together', { r: 1.6, pow: 28 })),
  hb_moss: B('spore', S('mines', 'Hex Cauldrons', 'Cauldrons bubble over, then boil again', { n: 9, spread: 8, r: 1.8, pow: 24 }), S('chain', "Hag's Hop", 'The curse hops between you', { hops: 5, r: 1.8, step: 520, pow: 24 })),
  hb_rot: B('rot', S('leap', 'Weeping Flop', 'It flops onto you - the bog bursts out', { r: 3.0, ring: 5.0, pow: 30 }), S('rows', 'Bog Belch', 'Belches of rot in rows', { n: 8, step: 2.4, r: 1.7, rows: 2, pow: 26 })),
  hb_king: B('bone', S('fanwave', 'Crown of Bones', 'The bone crown fires its spikes in waves', { n: 6, span: 3.4, waves: 3, len: 12, pow: 28 }), S('echo', 'Hollow Reign', 'The king marks where you stood', { n: 3, step: 750, r: 2.2, pow: 30 })),
  tg_brine: B('brine', S('dashline', 'Gate-Crab Scuttle', 'It scuttles the length of the gate', { len: 15, w: 2.2, speed: 17, trail: 4, r: 1.5, pow: 34 }), S('totems', 'Bubble Vents', 'Vents open round the room and spit', { n: 4, dist: 7, len: 12, pow: 26 })),
  tg_naia: B('wave', S('spiral', 'Siren Spiral', 'The song spirals - weave through it', { arms: 3, n: 8, step: 1.5, turn: 0.6, r: 1.4, gap: 150, pow: 26 }), S('chain', 'Lure Chain', 'The lure hops to the next of you', { hops: 5, r: 1.7, step: 500, pow: 26 })),
  tg_thessa: B('wave', S('sweepcone', 'Drowning Sweep', 'A wave sweeps the room - run round the back', { span: 3.3, steps: 8, gap: 210, len: 13, pow: 32 }), S('mines', 'Pearl Mines', 'Pearls swell and burst - twice', { n: 10, spread: 9, r: 1.7, pow: 26 })),
  tg_vess: B('brine', S('rows', 'Broadside', 'Cannons fire in rows - find the gap', { n: 9, step: 2.3, r: 1.7, rows: 3, pow: 32 }), S('dashline', 'Ramming Speed', 'The admiral rams down the deck', { len: 16, w: 2.4, speed: 18, trail: 0, pow: 38 })),
  tg_ulm: B('ink', S('totems', 'Maw Vents', 'The tide opens vents - and fires through them', { n: 5, dist: 8, len: 15, pow: 32 }), S('sweepcone', 'Tidal Maw', 'The black tide sweeps round', { span: 3.8, steps: 10, gap: 190, len: 15, pow: 36 })),
  rf_grukk: B('ice', S('leap', 'Avalanche Leap', 'The yeti leaps and the snow comes down', { r: 3.6, ring: 6.0, cross: 7, pow: 36 }), S('rows', 'Snowdrift Slams', 'Fists in rows across the floor', { n: 9, step: 2.3, r: 1.6, rows: 3, pow: 30 })),
  rf_isolde: B('crystal', S('pillars', 'Icicle Binding', 'Icicles pin you and tie you together', { r: 1.6, pow: 30 }), S('fanwave', 'Shard Fan', 'Shards fan out in waves', { n: 7, span: 3.0, waves: 3, len: 13, pow: 28 })),
  rf_skoll: B('ice', S('dashline', 'Rimehorn Charge', 'The stag charges down the hall', { len: 17, w: 2.1, speed: 19, trail: 5, r: 1.4, pow: 34 }), S('echo', "Stampede's Echo", 'Hooves fall where you were', { n: 5, step: 550, r: 1.9, pow: 28 })),
  rf_boreas: B('storm', S('chain', 'Blizzard Chain', 'A bolt hops between you in the whiteout', { hops: 7, r: 1.6, step: 430, pow: 28 }), S('sweepcone', 'Whiteout Sweep', 'The gale sweeps round - get behind it', { span: 3.6, steps: 9, gap: 200, len: 14, pow: 32 })),
  rf_fang: B('ice', S('dashline', 'Frost Dive', 'The wyrm dives the length of the hall', { len: 18, w: 2.4, speed: 20, trail: 6, r: 1.5, pow: 40 }), S('spiral', 'Frostbreath Spiral', 'Frost spirals out of the wyrm', { arms: 3, n: 9, step: 1.5, turn: 0.5, r: 1.5, gap: 140, pow: 30 })),
  sk_ankhet: B('sand', S('dashline', 'Scarab Roll', 'She rolls the length of the tomb', { len: 15, w: 2.2, speed: 16, trail: 5, r: 1.5, pow: 32 }), S('mines', 'Brood Tombs', 'The sand heaves - scarabs burst out, twice', { n: 10, spread: 9, r: 1.8, pow: 26 })),
  sk_nebet: B('sand', S('echo', "Embalmer's Cut", 'The blade falls where you stood', { n: 4, step: 600, r: 2.0, pow: 30 }), S('fanwave', 'Linen Blades', 'Wrapped blades in waves', { n: 6, span: 2.8, waves: 3, len: 11, pow: 28 })),
  sk_zaph: B('storm', S('chain', 'Djinn Chain', 'The djinn hops between you', { hops: 6, r: 1.7, step: 460, pow: 28 }), S('spiral', 'Whirlwind Spiral', 'A whirlwind spirals out - weave in', { arms: 4, n: 7, step: 1.6, turn: 0.55, r: 1.5, gap: 150, pow: 26 })),
  sk_rav: B('gold', S('pillars', 'Lamp Bindings', 'Gilded lamps bind the raid with light', { r: 1.7, pow: 30 }), S('sweepcone', 'Sandstorm Sweep', 'The storm sweeps the tomb', { span: 3.6, steps: 9, gap: 200, len: 14, pow: 32 })),
  sk_sun: B('gold', S('leap', 'Sun-Fall', 'The Sun-King falls - the floor blazes', { how: 'drop', r: 3.8, ring: 6.5, cross: 9, pow: 44 }), S('totems', 'Obelisks of Ra', 'Obelisks rise and burn lanes through you', { n: 5, dist: 8, len: 16, pow: 32 })),
  my_vessa: B('spore', S('mines', 'Spore Caps', 'Caps swell and burst - twice', { n: 11, spread: 9, r: 1.8, pow: 26 }), S('spiral', 'Spore Spiral', 'Spores spiral out of the Capmother', { arms: 3, n: 8, step: 1.5, turn: 0.55, r: 1.5, gap: 150, pow: 26 })),
  my_isk: B('web', S('dashline', 'Silk Rush', 'Isk shoots down a thread - leave the lane', { len: 16, w: 2.0, speed: 20, trail: 4, r: 1.4, pow: 32 }), S('pillars', 'Web Tether', 'Webs tie you together - stay out of the lines', { r: 1.6, pow: 28 })),
  my_osk: B('web', S('leap', 'Silk Drop', 'Osk drops on you from above', { how: 'drop', r: 3.0, ring: 5.2, pow: 32 }), S('echo', "Weaver's Mark", 'Silk marks where you were', { n: 4, step: 600, r: 2.0, pow: 28 })),
  my_oak: B('rot', S('rows', 'Blight Roots', 'Roots burst in rows - find the gap', { n: 10, step: 2.2, r: 1.6, rows: 3, pow: 30 }), S('fanwave', 'Branch Fan', 'Branches lash out in waves', { n: 6, span: 3.2, waves: 3, len: 12, pow: 28 })),
  my_heart: B('spore', S('totems', 'Mycelium Vents', 'The network opens vents - and fires through them', { n: 6, dist: 8, len: 14, pow: 28 }), S('chain', 'Network Pulse', 'The pulse runs from one of you to the next', { hops: 7, r: 1.6, step: 420, pow: 26 })),
  or_brass: B('gear', S('rows', 'Piston Rows', 'Pistons fire in rows - find the gap', { n: 10, step: 2.2, r: 1.5, rows: 3, pow: 30 }), S('sweepcone', 'Gear Sweep', 'The gearwork sweeps round', { span: 3.4, steps: 9, gap: 200, len: 13, pow: 32 })),
  or_dawn: B('gold', S('dashline', 'Dawn Dive', 'She dives the length of the orrery', { len: 16, w: 2.0, speed: 19, trail: 5, r: 1.4, pow: 32 }), S('fanwave', 'Sunrise Feathers', 'Feathers of light fan out in waves', { n: 7, span: 3.2, waves: 3, len: 13, pow: 28 })),
  or_dusk: B('star', S('echo', 'Dusk Dust', 'The dust falls where you stood', { n: 4, step: 600, r: 2.0, pow: 28 }), S('spiral', 'Moonlit Spiral', 'Moondust spirals out', { arms: 3, n: 8, step: 1.5, turn: -0.55, r: 1.5, gap: 150, pow: 26 })),
  or_calib: B('gear', S('leap', 'Calibration Crash', 'The Calibrator drops to measure you', { how: 'drop', r: 3.6, ring: 6.0, cross: 8, pow: 40 }), S('pillars', 'Orbit Locks', 'Orbit locks bind you in lines', { r: 1.7, pow: 32 })),
  or_horo: B('gear', S('totems', 'Clockwork Gates', 'Gates swing open and fire', { n: 6, dist: 8, len: 15, pow: 32 }), S('chain', 'Time Chain', 'Time skips from one of you to the next', { hops: 7, r: 1.6, step: 400, pow: 30 })),
  lv_bell: B('wave', S('mines', 'Bell Tolls', 'Each toll bursts the floor - twice', { n: 10, spread: 9, r: 1.8, pow: 24 }), S('spiral', 'Choir Spiral', 'The choir spirals out', { arms: 3, n: 8, step: 1.5, turn: 0.55, r: 1.5, gap: 150, pow: 24 })),
  lv_oro: B('coral', S('rows', 'Tidal Slams', 'Slams in rows - find the gap', { n: 9, step: 2.3, r: 1.7, rows: 3, pow: 30 }), S('leap', 'Shell Drop', 'He drops his shell on you', { how: 'drop', r: 3.2, ring: 5.2, pow: 34 })),
  lv_scylla: B('ink', S('sweepcone', 'Whirlpool Sweep', 'The whirlpool sweeps round - get behind it', { span: 3.8, steps: 10, gap: 190, len: 14, pow: 34 }), S('pillars', 'Tentacle Binds', 'Tentacles rise and bind you together', { r: 1.7, pow: 32 })),
  un_censor: B('ink', S('rows', 'Strikethrough', 'Black bars strike across the page - find the gap', { n: 10, step: 2.2, r: 1.5, rows: 3, pow: 30 }), S('echo', 'Redaction', 'The censor strikes out where you were', { n: 4, step: 600, r: 2.0, pow: 30 })),
  un_halley: B('star', S('dashline', 'Comet Pass', 'Halley sweeps the hall in a streak of light', { len: 18, w: 2.2, speed: 22, trail: 6, r: 1.4, pow: 34 }), S('spiral', 'Tail Spiral', 'The comet tail spirals out', { arms: 3, n: 9, step: 1.5, turn: 0.5, r: 1.4, gap: 140, pow: 28 })),
  un_vael: B('star', S('fanwave', 'Starlit Feathers', 'Feathers of starlight in waves', { n: 7, span: 3.2, waves: 3, len: 13, pow: 28 }), S('pillars', 'Constellation Binds', 'Stars bind you together in lines', { r: 1.6, pow: 30 })),
  un_auriel: B('star', S('sweepcone', 'Fallen Judgement', 'Judgement sweeps the nave', { span: 3.6, steps: 9, gap: 200, len: 14, pow: 36 }), S('chain', 'Broken Hymn', 'The hymn leaps from one of you to the next', { hops: 6, r: 1.7, step: 440, pow: 30 })),
  un_echo: B('gold', S('leap', "Champion's Leap", 'The echo leaps and lands like the real thing', { r: 3.6, ring: 6.0, cross: 8, pow: 40 }), S('totems', 'Banners of Memory', 'Banners rise and fire lanes', { n: 5, dist: 8, len: 15, pow: 30 })),
  un_king: B('ink', S('spiral', 'Unwritten Verse', 'The verse spirals out - weave through', { arms: 4, n: 9, step: 1.5, turn: 0.6, r: 1.5, gap: 140, pow: 32 }), S('rows', 'Blank Page', 'The page turns - find the gap', { n: 10, step: 2.2, r: 1.6, rows: 4, pow: 34 })),
};

export const SIG_PATTERNS = {}, SIG_NAMES = {}, SIG_OF = {}, SIG_THEME = {};
for (const [key, b] of Object.entries(SIGS)) {
  const ids = []; for (const [n, s] of [['a', b.a], ['b', b.b]]) { const id = `sig_${key}_${n}`; ids.push(id); SIG_THEME[key] = b.th; SIG_NAMES[id] = [s.name, s.hint, 1]; SIG_PATTERNS[id] = (c) => RECIPE[s.recipe](c, { ...s.p, th: b.th }); }
  SIG_OF[key] = ids;
}
