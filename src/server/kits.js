// SPECIES ATTACKS, BUILT — the 'kit' moves of src/mobkits.js. Each builder lays floor hazards (the same ones the boss engine draws, in pixel art) with the wind-up as their warning, so what a creature is about to do is
// always on the ground before it happens. A stun cancels the attack and wipes its warnings. A builder may return a function that runs when the wind-up ends (a leap or a charge moves the creature then).
import { ENEMIES } from '../data.js';
import { dist, blockedAt, getMap } from '../world.js';
import { elementOf } from '../elements.js';

const TAU = Math.PI * 2, rnd = Math.random, ang = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reach = (c, r) => { const d = dist(c.mob.x, c.mob.y, c.tx, c.ty); if (d <= r) return [c.tx, c.ty]; return [c.mob.x + Math.cos(c.a) * r, c.mob.y + Math.sin(c.a) * r]; };   // a target point, no further than the move can reach
const clear = (mob, x, y) => !blockedAt(getMap(mob.map), x, y, 0.3);
const BUILD = {
  // a flurry of cones fanning out in front, striking one after another
  rake(c, m) { for (let i = 0; i < m.n; i++) c.add({ k: 'cone', x: c.mob.x, y: c.mob.y, a: c.a + (m.n === 1 ? 0 : (i / (m.n - 1) - 0.5) * 2 * m.spread), arc: m.arc * Math.PI / 180, len: m.len, warn: c.warn + i * m.step, act: 170 }); },
  // one cone straight ahead (a bite, a beat of the wings, a breath)
  swing(c, m) { c.add({ k: 'cone', x: c.mob.x, y: c.mob.y, a: c.a, arc: m.arc * Math.PI / 180, len: m.len, warn: c.warn, act: m.arc < 60 ? 600 : 220 }); },
  // pincers: two cones either side of the front, safe in the middle
  twin(c, m) { for (const s of [-1, 1]) c.add({ k: 'cone', x: c.mob.x, y: c.mob.y, a: c.a + s * 0.62, arc: m.arc * Math.PI / 180, len: m.len, warn: c.warn, act: 190 }); },
  // scissors: two lines crossing at the creature's feet
  xcut(c, m) { for (const s of [-1, 1]) c.add({ k: 'line', x: c.mob.x - Math.cos(c.a + s * 0.5) * 0.6, y: c.mob.y - Math.sin(c.a + s * 0.5) * 0.6, a: c.a + s * 0.5, len: m.len, w: m.w, warn: c.warn, act: 190 }); },
  // a straight lane (a tail barb, a tongue, a beam)
  line(c, m) { c.add({ k: 'line', x: c.mob.x, y: c.mob.y, a: c.a, len: m.len, w: m.w, warn: c.warn, act: 220 }); },
  // lanes crossing over the target: X marks the spot; or on the creature itself
  cross(c, m) { const [x, y] = m.self ? [c.mob.x, c.mob.y] : reach(c, m.range), a0 = m.self ? c.a : c.a + 0.4; for (let i = 0; i < 2; i++) c.add({ k: 'line', x: x - Math.cos(a0 + i * Math.PI / 2) * m.len / 2, y: y - Math.sin(a0 + i * Math.PI / 2) * m.len / 2, a: a0 + i * Math.PI / 2, len: m.len, w: m.w, warn: c.warn, act: 230 }); },
  // a ring of damage around the creature, safe in the middle and outside it
  donut(c, m) { c.add({ k: 'donut', x: c.mob.x, y: c.mob.y, r0: m.r0, r: m.r, warn: c.warn, act: 240 }); },
  // a shockwave rolling outward
  ring(c, m) { c.add({ k: 'circle', x: c.mob.x, y: c.mob.y, r: m.rr, warn: c.warn, act: 200 }); const R = m.range + 2.5; c.add({ k: 'ring', x: c.mob.x, y: c.mob.y, r: R, speed: m.speed, w: m.w, warn: c.warn + 150, act: (R / m.speed) * 1000 + 100 }); },
  // a stomp: a circle under the creature, a ring rolling out of it, lines cracking across the floor
  slam(c, m) { c.add({ k: 'circle', x: c.mob.x, y: c.mob.y, r: m.r, warn: c.warn, act: 220 });
    if (m.ring) c.add({ k: 'ring', x: c.mob.x, y: c.mob.y, r: m.r + 3.2, speed: 6, w: 1.0, warn: c.warn + 250, act: ((m.r + 3.2) / 6) * 1000, pow: m.power * 0.6 });
    if (m.cross) for (let i = 0; i < 4; i++) c.add({ k: 'line', x: c.mob.x, y: c.mob.y, a: c.a + i * Math.PI / 2 + Math.PI / 4, len: m.cross, w: 0.9, warn: c.warn + 300, act: 220, pow: m.power * 0.7 }); },
  // a lingering pool at the creature's feet
  pool(c, m) { c.add({ k: 'circle', x: c.mob.x, y: c.mob.y, r: m.r, warn: c.warn, act: m.act, pow: m.power, tick: 620 }); },
  // thrown at the target: lands as a burst and (sometimes) stays as a pool
  lob(c, m) { const [x, y] = reach(c, m.range); c.add({ k: 'circle', x, y, r: m.r, warn: c.warn, act: 220 }); if (m.poolR) c.add({ k: 'circle', x, y, r: m.poolR, warn: c.warn + 400, act: m.poolAct, pow: m.poolPow, tick: 650 }); },
  // lightning from above: strikes at the target and around it, one after another
  column(c, m) { for (let i = 0; i < m.n; i++) { const a = rnd() * TAU, d = i ? 0.8 + rnd() * m.spread : 0; c.add({ k: 'circle', x: c.tx + Math.cos(a) * d, y: c.ty + Math.sin(a) * d, r: m.r, warn: c.warn + i * m.step, act: 200 }); } },
  // a shower round the target
  rain(c, m) { for (let i = 0; i < m.n; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * m.spread; c.add({ k: 'circle', x: c.tx + Math.cos(a) * d, y: c.ty + Math.sin(a) * d, r: m.r, warn: c.warn + i * m.step, act: 190 }); } },
  // beams turning round the creature for a moment
  spiral(c, m) { c.add({ k: 'beams', x: c.mob.x, y: c.mob.y, a: c.a, n: m.n, len: m.len, w: m.w, spin: m.spin, warn: c.warn, act: m.act, pow: m.power * 0.55, tick: 360 }); },
  // one beam that turns across the floor
  sweep(c, m) { const s = rnd() < 0.5 ? 1 : -1; c.add({ k: 'beams', x: c.mob.x, y: c.mob.y, a: c.a - s * 0.9, n: 1, len: m.len, w: m.w, spin: s * m.spin * 1.2, warn: c.warn, act: m.act, pow: m.power * 0.6, tick: 340 }); },
  // a line of blows marching out from the creature toward you
  quake(c, m) { for (let i = 0; i < m.n; i++) c.add({ k: 'circle', x: c.mob.x + Math.cos(c.a) * (1.5 + i * m.step), y: c.mob.y + Math.sin(c.a) * (1.5 + i * m.step), r: m.r, warn: c.warn + i * m.gap, act: 190 }); },
  // a jump: the landing is marked and the creature gets there as it goes off
  leap(c, m) { const [x0, y0] = reach(c, m.range); let x = x0, y = y0; if (!clear(c.mob, x, y)) { x = c.mob.x + (x - c.mob.x) * 0.5; y = c.mob.y + (y - c.mob.y) * 0.5; }
    const D = dist(c.mob.x, c.mob.y, x, y), sp = 14, travel = (D / sp) * 1000; c.add({ k: 'circle', x, y, r: m.r, warn: c.warn + travel, act: 240 });
    return (mob, nw) => { if (D > 0.3) mob.dash = { a: ang(mob.x, mob.y, x, y), speed: sp, t0: nw, until: nw + travel, power: 0, safe: 1, how: 'arc', hit: new Set() }; c.srv.emit(mob.map, { t: 'dashfx', who: `m${mob.id}`, x: mob.x, y: mob.y }); }; },
  // a rush down a marked lane, hurting whatever it runs through
  charge(c, m) { const len = Math.min(m.len, Math.max(3, dist(c.mob.x, c.mob.y, c.tx, c.ty) + 2));
    c.add({ k: 'line', x: c.mob.x, y: c.mob.y, a: c.a, len, w: m.w, warn: c.warn, act: 140, pow: 0, tell: true });
    return (mob, nw) => { mob.dash = { a: c.a, speed: m.speed, until: nw + (len / m.speed) * 1000, power: m.power * (ENEMIES[mob.key]?.pwr ?? 1), hit: new Set() }; c.srv.emit(mob.map, { t: 'dashfx', who: `m${mob.id}`, x: mob.x, y: mob.y }); }; },
  // a rush that leaves fire (or poison) burning behind it
  trail(c, m) { const len = Math.min(m.len, Math.max(3.5, dist(c.mob.x, c.mob.y, c.tx, c.ty) + 2)), n = 5;
    c.add({ k: 'line', x: c.mob.x, y: c.mob.y, a: c.a, len, w: m.r * 2, warn: c.warn, act: 140, pow: 0, tell: true });
    for (let i = 1; i <= n; i++) c.add({ k: 'circle', x: c.mob.x + Math.cos(c.a) * (len * i / n), y: c.mob.y + Math.sin(c.a) * (len * i / n), r: m.r, warn: c.warn + ((len * i / n) / m.speed) * 1000, act: 2800, pow: m.power * 0.45, tick: 620 });
    return (mob, nw) => { mob.dash = { a: c.a, speed: m.speed, until: nw + (len / m.speed) * 1000, power: m.power * (ENEMIES[mob.key]?.pwr ?? 1) * 0.8, hit: new Set() }; c.srv.emit(mob.map, { t: 'dashfx', who: `m${mob.id}`, x: mob.x, y: mob.y }); }; },
};
// what follows a blow: a pool where it landed, a ring rolling out of it, fire along a breath
export function rider(srv, mob, mv, x, y, a) {
  if (!mv.rd) return; const plan = { el: mob.kel ??= elementOf(ENEMIES[mob.key]?.color) }, pow = mv.power;
  const add = (h) => srv.addHazard(mob, { pow, act: 260, ...h }, plan);
  if (mv.rd === 'pool') add({ k: 'circle', x, y, r: Math.max(1.6, (mv.radius ?? mv.r ?? 1.6) + 0.4), warn: 350, act: 3200, pow: pow * 0.3, tick: 650 });
  else if (mv.rd === 'ring') add({ k: 'ring', x, y, r: 6, speed: 5.5, w: 1.0, warn: 250, act: 1100, pow: pow * 0.6 });
  else if (mv.rd === 'trail') for (let i = 1; i <= 3; i++) add({ k: 'circle', x: x + Math.cos(a) * i * 2.0, y: y + Math.sin(a) * i * 2.0, r: 1.1, warn: 350 + i * 120, act: 2600, pow: pow * 0.3, tick: 650 });
}
export const kitMethods = {
  // called when a creature starts a 'kit' attack: lays its hazards and remembers what to do when the wind-up ends
  kitStart(mob, mv, S, a, nw) {
    const B = BUILD[mv.b]; if (!B) return; const id = this.nextEnt++, plan = { el: mob.kel ??= elementOf(ENEMIES[mob.key]?.color) }, warn = mv.windup * (mob.enraged ? 0.85 : 1);
    const ctx = { srv: this, mob, S, a, tx: S.x, ty: S.y, warn, plan, add: (h) => { const hz = this.addHazard(mob, { pow: mv.power, act: 260, ...h }, plan); hz.kit = id; return hz; } };
    const fin = B(ctx, { ...mv, range: mv.range }); mob.wind.kit = id; mob.wind.fin = fin ?? null;
  },
  // a stun (or anything that breaks the wind-up) wipes the warnings
  cancelKit(mob) { const k = mob.wind?.kit; mob.wind = null; if (k && this.haz) this.haz = this.haz.filter((h) => h.kit !== k); },
};
