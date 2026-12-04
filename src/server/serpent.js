// ───────────────────────────────────────────────────────────────────────────────────────────────────
// SEGMENTED GIANTS — the great worms, serpents and wyrmlords of the raids are not a sprite standing on a dais: they are a HEAD and a long BODY that
// slithers round the arena (the body follows the exact path the head took), and every part of it can be hit. All of it is one boss: whatever part
// you strike, the damage goes into the one health pool (the head is a weak point and takes more).
//
//   body        `mob` is the head; `mob.sg.segs` are the body and tail parts (light hit-circles that point back at the head: `segOf`).
//               An attack hits a boss ONCE even when it covers many parts (see bodyPick), so area skills never multiply.
//   movement    it circles the arena along a ring of waypoints, sometimes hunting a raider, and steers round walls. Touching any part hurts.
//   attacks     patterns of its own, each of them a body movement with a telegraph:
//     sg_rush     the head dashes the length of the arena along a lit lane and the whole body sweeps through it
//     sg_cyclone  it coils round a point and thrashes its tail in a full circle - except along one straight SAFE lane - then rushes across it
//     sg_burrow   it dives (untargetable) and rises under every raider who stood still; the last eruption is where it surfaces
//     sg_spit     it rears, turns to you and sprays a cone of venom that leaves pools
// ───────────────────────────────────────────────────────────────────────────────────────────────────
import { ENEMIES } from '../data.js';
import { dist, getMap, blockedAt } from '../world.js';
import { mobHit } from '../units.js';

const TAU = Math.PI * 2, MOB_DMG = 1.3;
export const SEG_SHAPES = new Set(['worm', 'serpent', 'wyrmlord']);
const SPEC = {
  worm:     { n: 17, sp: 0.95, rh: 1.15, rb: 0.85, rt: 0.45, v: 5.4, turn: 2.3, head: 1.35 },
  serpent:  { n: 21, sp: 0.85, rh: 1.0,  rb: 0.72, rt: 0.35, v: 6.4, turn: 2.9, head: 1.35 },
  wyrmlord: { n: 28, sp: 1.05, rh: 1.55, rb: 1.1,  rt: 0.55, v: 6.0, turn: 2.2, head: 1.3 },
};
const ang = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R_ = Math.random;

// open ground test for a disc (the head steers with a little margin so it never grinds along a wall)
const roomAt = (map, x, y, r) => !blockedAt(map, x, y, r) && !blockedAt(map, x + r, y, 0.2) && !blockedAt(map, x - r, y, 0.2) && !blockedAt(map, x, y + r, 0.2) && !blockedAt(map, x, y - r, 0.2);
// how far a ray from (x,y) along `a` stays on open ground (so a telegraphed lane stops where the wall does)
function rayLen(map, x, y, a, max = 36) { let l = 0; while (l < max && !blockedAt(map, x + Math.cos(a) * (l + 1), y + Math.sin(a) * (l + 1), 0.8)) l++; return l; }
// the centre of the most open ground we can coil on, near (x, y)
function openCentre(map, x, y, R) {
  const cand = [[x, y], [32, 26]]; for (let cy = 10; cy < 40; cy += 2) for (let cx = 8; cx < 56; cx += 2) cand.push([cx, cy]); for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) cand.push([x + dx, y + dy]);
  const rest = cand.slice(2).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)); cand.length = 2; cand.push(...rest);
  for (const [cx, cy] of cand) { let ok = true; for (let i = 0; i < 12 && ok; i++) { const a = (i / 12) * TAU; if (blockedAt(map, cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.9, 0.9)) ok = false; } if (ok && roomAt(map, cx, cy, 1)) return [cx, cy]; }
  return null;
}

export const serpentMethods = {
  makeSerpent(mob) {
    const info = ENEMIES[mob.key], spec = { ...(SPEC[info.shape] ?? SPEC.worm) };
    mob.radius = spec.rh; mob.moves = []; mob.speed = Math.max(mob.speed, 2.4);
    const sg = mob.sg = { profile: SG_PROFILE[mob.key] ?? SG_PROFILE._default, spec, h: Math.PI / 2, trail: [[mob.x, mob.y]], segs: [], script: null, wp: null, ang: R_() * TAU, dirn: R_() < 0.5 ? 1 : -1, stuck: 0, contact: {}, emergeAt: this.now() + 2400, headMult: spec.head, since: this.now() }; spec.v *= sg.profile.v ?? 1;
    for (let i = 0; i < spec.n; i++) { const k = i / (spec.n - 1), r = spec.rb + (spec.rt - spec.rb) * Math.pow(k, 1.6); sg.segs.push({ id: this.nextEnt++, segOf: mob, idx: i, map: mob.map, x: mob.x, y: mob.y, radius: r, isSeg: true, boss: false }); }
    mob.submerged = true; mob.immune = false; sg.subUntil = sg.emergeAt;
    return sg;
  },

  // pick which one part of a segmented boss an attack lands on (`q`: the attack's shape: {x, y, r} circle, optionally with an arc {arc, a} in front of it)
  bodyPick(m, q) {
    const sg = m.sg; if (!sg || m.submerged) return null;
    const ok = (t) => { const d = dist(q.x, q.y, t.x, t.y); if (d > q.r + t.radius) return false; return !(q.arc !== undefined && q.arc < 359 && d > 0.6 && Math.abs(norm(ang(q.x, q.y, t.x, t.y) - q.a)) > (q.arc * Math.PI) / 360); };
    if (ok(m)) return null;                     // the head itself is in the attack: it is already a target
    let best = null, bd = 1e9; for (const s of sg.segs) if (ok(s)) { const d = dist(q.x, q.y, s.x, s.y); if (d < bd) { bd = d; best = s; } }
    return best;
  },

  tickSerpent(mob, dt, nw) {
    const sg = mob.sg, map = getMap(mob.map), spec = sg.spec;
    const players = [...this.sessions.values()].filter((p) => p.map === mob.map && !p.dead);
    { let best = 1e9, pick = null; for (const p of players) { const d = dist(p.x, p.y, mob.x, mob.y); if (d < best) { best = d; pick = p; } } mob.target = pick?.id ?? null; }   // in its arena everyone is prey
    mob.submerged = nw < sg.subUntil;
    // the rise out of the ground at the start of the fight
    if (sg.emergeAt && nw >= sg.emergeAt) { sg.emergeAt = 0; this.emit(mob.map, { t: 'sgfx', k: 'emerge', x: mob.x, y: mob.y, id: mob.id }); }
    if (mob.submerged && sg.emergeAt) return;
    const sc = sg.script; if (sc && nw >= sc.until) { sg.script = null; sc.end?.(); }
    const tgt = mob.target ? this.sessions.get(mob.target) : null;
    let v = spec.v * (mob.speed / 2.4) * (mob.slowUntil > nw ? 0.55 : 1), turn = spec.turn, want = sg.h;
    const mode = sg.script?.mode ?? 'roam', S2 = sg.script;
    if (mode === 'dash') { want = S2.a; v = S2.v; turn = 7; }
    else if (mode === 'orbit') {
      const a = Math.atan2(mob.y - S2.cy, mob.x - S2.cx), Rr = typeof S2.R === 'function' ? S2.R(nw) : S2.R, la = a + S2.dirn * 0.55;
      want = ang(mob.x, mob.y, S2.cx + Math.cos(la) * Rr, S2.cy + Math.sin(la) * Rr * 0.92); v = S2.v; turn = 5.5;
    }
    else if (mode === 'hold') { v = 0; }
    else if (mode === 'rear') { v = 0.5; turn = S2.turn ?? 2.6; want = (tgt ? ang(mob.x, mob.y, tgt.x, tgt.y) : sg.h) + (S2.off ?? 0); }
    else if (mode === 'sweep') { v = 0; turn = 9; want = S2.a0 + S2.rate * ((nw - S2.t0) / 1000); }   // the head turns steadily and whatever it breathes goes where it points
    else if (mode === 'under') { const dd = dist(mob.x, mob.y, S2.x, S2.y); want = ang(mob.x, mob.y, S2.x, S2.y); v = dd < 0.6 ? 0 : Math.min(11, dd * 3 + 2); turn = 8; }   // burrowed: it travels beneath the floor, ignoring the bodies above it
    else {
      // ── the roam: a ring of waypoints round the arena, now and then breaking off to hunt a raider ──
      if (!sg.wp || dist(mob.x, mob.y, sg.wp.x, sg.wp.y) < 3 || sg.stuck > 1.1) { sg.wp = this.serpentWaypoint(mob, map, tgt); sg.stuck = 0; }
      want = ang(mob.x, mob.y, sg.wp.x, sg.wp.y); v *= 0.9 + 0.2 * Math.sin(nw / 900 + mob.id);
    }
    // steer (limited turn rate) and slide round walls
    const dh = norm(want - sg.h); sg.h = norm(sg.h + clamp(dh, -turn * dt, turn * dt));
    const step = v * dt; let moved = false;
    for (const off of mode === 'under' ? [0] : [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9]) {
      const h = sg.h + off, nx = mob.x + Math.cos(h) * step, ny = mob.y + Math.sin(h) * step;
      if (mode !== 'under' && (blockedAt(map, nx, ny, 0.75) || blockedAt(map, mob.x + Math.cos(h) * (step + 1.2), mob.y + Math.sin(h) * (step + 1.2), 0.6))) continue;
      if (mode === 'under' && blockedAt(map, nx, ny, 0.2)) continue;
      if (off) sg.h = norm(sg.h + off * 0.35); mob.x = nx; mob.y = ny; moved = true; break;
    }
    if (mode === 'dash' && sg.profile.trail && nw >= (sg.trailAt ?? 0)) { sg.trailAt = nw + 420; this.addHazard(mob, { k: 'circle', x: mob.x, y: mob.y, r: 1.7, warn: 0, act: 4200, pow: 8, tick: 520 }, mob.bs ?? { el: null }); }   // fire and frost leave their element on the floor
    if (!moved) { sg.stuck += dt; if (mode === 'dash') { S2.until = nw; } } else sg.stuck = Math.max(0, sg.stuck - dt * 0.5);
    this.serpentBody(mob);
    this.serpentContact(mob, players, nw);
  },

  serpentWaypoint(mob, map, tgt) {
    const sg = mob.sg;
    if (tgt && R_() < 0.3) { const a = ang(mob.x, mob.y, tgt.x, tgt.y), d = Math.min(8, dist(mob.x, mob.y, tgt.x, tgt.y)); const p = { x: mob.x + Math.cos(a) * d, y: mob.y + Math.sin(a) * d }; if (roomAt(map, p.x, p.y, 1.1)) return p; }
    for (let tries = 0; tries < 14; tries++) {
      sg.ang += sg.dirn * (0.75 + R_() * 0.6); const R = 7 + R_() * 8, p = { x: 32 + Math.cos(sg.ang) * R * 1.45, y: 26 + Math.sin(sg.ang) * R * 0.95 };
      if (roomAt(map, p.x, p.y, 1.2)) return p;
    }
    sg.dirn *= -1; return { x: 32 + (R_() - 0.5) * 24, y: 26 + (R_() - 0.5) * 14 };
  },

  // lay the body along the path the head took
  serpentBody(mob) {
    const sg = mob.sg, tr = sg.trail, sp = sg.spec.sp, last = tr[0];
    if (!last || Math.hypot(mob.x - last[0], mob.y - last[1]) >= 0.2) { tr.unshift([mob.x, mob.y]); const max = Math.ceil((sg.spec.n * sp) / 0.2) + 24; if (tr.length > max) tr.length = max; }
    let prev = [mob.x, mob.y], acc = 0, i = 0; const segs = sg.segs;
    for (let k = 0; k < tr.length && i < segs.length; k++) {
      const p = tr[k], d = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      while (i < segs.length && d > 0 && acc + d >= (i + 1) * sp) { const f = ((i + 1) * sp - acc) / d; segs[i].x = prev[0] + (p[0] - prev[0]) * f; segs[i].y = prev[1] + (p[1] - prev[1]) * f; i++; }
      acc += d; prev = p;
    }
    for (; i < segs.length; i++) { segs[i].x = prev[0]; segs[i].y = prev[1]; }   // the part of the body still underground at the start
  },

  // touching any part of it hurts (and shoves)
  serpentContact(mob, players, nw) {
    const sg = mob.sg; if (mob.submerged || mob.stunUntil > nw) return;
    const pw = 9 * (ENEMIES[mob.key]?.pwr ?? 1);
    for (const S of players) {
      if ((sg.contact[S.id] ?? 0) > nw) continue;
      let hitPart = dist(S.x, S.y, mob.x, mob.y) <= mob.radius + 0.35 ? mob : null;
      if (!hitPart) for (const s of sg.segs) if (dist(S.x, S.y, s.x, s.y) <= s.radius + 0.35) { hitPart = s; break; }
      if (!hitPart) continue;
      sg.contact[S.id] = nw + 900;
      this.hurtPlayer(S, Math.round(mobHit(pw, mob.atk, S.rt.def) * MOB_DMG * this.gapMult(mob, S)), { mob });
      const a = ang(hitPart.x, hitPart.y, S.x, S.y), map = getMap(mob.map);
      for (const d of [2.2, 1.4, 0.7]) { const nx = S.x + Math.cos(a) * d, ny = S.y + Math.sin(a) * d; if (!blockedAt(map, nx, ny, 0.3)) { S.x = nx; S.y = ny; break; } }
    }
  },

  // the death: the body comes apart part by part (client: sgdeath)
  serpentDeath(mob) { const sg = mob.sg; if (!sg) return; this.emit(mob.map, { t: 'sgdeath', id: mob.id, k: mob.key, x: mob.x, y: mob.y, p: [mob.x, mob.y, ...sg.segs.flatMap((s) => [+s.x.toFixed(1), +s.y.toFixed(1)])], r: [mob.radius, ...sg.segs.map((s) => +s.radius.toFixed(2))] }); },
  // what the clients need to draw it
  serpentView(m) { const sg = m.sg; const p = new Array(sg.segs.length * 2); sg.segs.forEach((s, i) => { p[i * 2] = +s.x.toFixed(1); p[i * 2 + 1] = +s.y.toFixed(1); });
    const o = { sg: p, hd: +sg.h.toFixed(2), sm: m.submerged ? (sg.sky ? 2 : 1) : 0 }; if (sg.script?.mode === 'rear' || sg.script?.mode === 'sweep') o.rr = 1; if (m.submerged && sg.sky && sg.land) { o.lx = +sg.land[0].toFixed(1); o.ly = +sg.land[1].toFixed(1); } return o; },
};

// ─── the serpent patterns (cast by the ordinary boss script, bosses.js) ───────────────────────────────────────────────────────────────
const W = (c, base) => Math.round(base * (1.18 - 0.38 * c.d) * (c.ph >= 3 ? 0.92 : 1));
const lane = (c, x, y, a, warn, act, pow = 32, w = 3.4) => c.add({ k: 'line', x, y, a, len: rayLen(getMap(c.mob.map), x, y, a), w, warn, act, pow });
// timed from NOW (c.after counts from the moment the pattern was cast, which is wrong inside a callback)
const later = (c, ms, fn) => c.srv.timers.push({ at: c.srv.now() + ms, fn: () => { if (!c.mob.deadUntil && c.mob.hp > 0) fn(); } });
// THE DIG: it plunges into the floor (client: the head leaps and dives, the body is swallowed after it), runs beneath it and LEAPS OUT at (x, y) facing h. `then` runs once it has landed.
// Everything planned round it is timed from the moment of the call: it is out at DIG_OUT and settled at DIG_DONE.
export const DIG_OUT = 1500, DIG_DONE = 2150;
function digTo(c, x, y, h, then) {
  const mob = c.mob, sg = mob.sg, srv = c.srv, nw = srv.now(); sg.sky = false; sg.land = null; sg.subUntil = nw + 60000; sg.script = { mode: 'under', x, y, until: nw + DIG_OUT + 200 };
  srv.emit(mob.map, { t: 'sgfx', k: 'dive', x: mob.x, y: mob.y, a: sg.h, id: mob.id });
  later(c, DIG_OUT, () => { mob.x = x; mob.y = y; sg.h = h; sg.trail.length = 0; sg.trail.push([x, y]); for (const s of sg.segs) { s.x = x; s.y = y; } sg.subUntil = 0; sg.script = { mode: 'rear', until: srv.now() + 650 }; srv.emit(mob.map, { t: 'sgfx', k: 'emerge', x, y, a: h, id: mob.id }); });
  later(c, DIG_DONE, then);
}
// a spot of open floor round (x, y) at about distance d (where it will surface)
function surfaceSpot(map, x, y, d, rng) { for (let i = 0; i < 18; i++) { const a = rng() * TAU, px = x + Math.cos(a) * (d + (rng() - 0.5) * 3), py = y + Math.sin(a) * (d + (rng() - 0.5) * 3); if (roomAt(map, px, py, 1.7)) return [px, py]; } return null; }
function startDash(c, a, warn, dur) { const mob = c.mob; later(c, warn, () => { mob.sg.script = { mode: 'dash', a, v: 15 + 5 * c.d, until: c.srv.now() + dur }; c.srv.emit(mob.map, { t: 'sgfx', k: 'rush', x: mob.x, y: mob.y, a, id: mob.id }); }); }
export const SG_PATTERNS = {
  // Serpent Rush: the head runs at you along a telegraphed lane; the body sweeps through it
  sg_rush(c) {
    const mob = c.mob, sg = mob.sg, T = c.aim() ?? mob, warn = W(c, 1500), a = ang(mob.x, mob.y, T.x, T.y), len = rayLen(getMap(mob.map), mob.x, mob.y, a), dur = Math.min(2600, (len / (15 + 5 * c.d)) * 1000 + 700);
    sg.script = { mode: 'rear', until: c.nw + warn }; lane(c, mob.x, mob.y, a, warn, dur + 200); startDash(c, a, warn, dur); c.busy(warn + dur + 500);
    if (c.ph >= 2) { const a2 = a + (R_() < 0.5 ? 1 : -1) * 1.2, w2 = 1000; c.after(warn + dur + 400, () => { if (sg.script) return; const m2 = mob; const aa = ang(m2.x, m2.y, (c.aim() ?? m2).x, (c.aim() ?? m2).y) || a2; lane(c, m2.x, m2.y, aa, w2, 1300); sg.script = { mode: 'rear', until: c.srv.now() + w2 }; startDash(c, aa, w2, 1100); }); c.busy(warn + dur + 400 + 2600); }
  },
  // Tail Cyclone: it digs in and LEAPS OUT in the middle of the arena, coils and thrashes its tail in a full circle EXCEPT along one straight safe lane; then it digs out across the lane
  sg_cyclone(c) {
    const mob = c.mob, sg = mob.sg, map = getMap(mob.map), T = c.aim() ?? mob; let R = 9.5, ctr = null;
    while (!ctr && R > 5) { ctr = openCentre(map, T.x, T.y, R); R -= 1.5; } if (!ctr) { c.busy(500); return; } R += 1.5;
    const [cx, cy] = ctr, wRel = W(c, 1100), warn = DIG_DONE + wRel, act = 1900, laneA = R_() * TAU, dirn = R_() < 0.5 ? 1 : -1, a0 = R_() * TAU, orR = R * 0.62;
    c.add({ k: 'lanecircle', x: cx, y: cy, r: R, a: laneA, w: 3.2, warn, act, pow: 36 });
    // ...and then it breaks out across the lane (a second, thinner lane at a right angle): it digs in where the cyclone ends and leaps out at the far edge of it
    const a2 = laneA + Math.PI / 2 * (R_() < 0.5 ? 1 : -1), w2 = 1100, x0 = cx - Math.cos(a2) * R * 0.9, y0 = cy - Math.sin(a2) * R * 0.9, brk = warn + act + 150;
    c.add({ k: 'line', x: x0, y: y0, a: a2, len: rayLen(map, x0, y0, a2), w: 3.4, warn: DIG_DONE + w2, delay: brk, act: 1500, pow: 36 });
    c.busy(brk + DIG_DONE + w2 + 1300 + 1500);
    digTo(c, cx + Math.cos(a0) * orR, cy + Math.sin(a0) * orR, a0 + dirn * Math.PI / 2, () => { sg.script = { mode: 'orbit', cx, cy, R: orR, dirn, v: 15, until: c.srv.now() + wRel + act }; });
    later(c, brk, () => digTo(c, x0, y0, a2, () => { sg.script = { mode: 'rear', until: c.srv.now() + w2 }; startDash(c, a2, w2, 1300); }));
  },
  // Burrow: it dives and rises under every raider who stands still; where the last eruption was is where it surfaces
  sg_burrow(c) {
    const mob = c.mob, sg = mob.sg, srv = c.srv, ps = c.players.length ? c.players : [mob], waves = c.ph >= 3 ? 3 : 2, gap = 1500 - 250 * c.d, warn = W(c, 1500);
    sg.subUntil = c.nw + warn + waves * gap + 600; sg.script = { mode: 'under', x: mob.x, y: mob.y, until: sg.subUntil };
    srv.emit(mob.map, { t: 'sgfx', k: 'dive', x: mob.x, y: mob.y, id: mob.id }); let last = [mob.x, mob.y];
    for (let w = 0; w < waves; w++) for (const S of ps) { const x = S.x + (R_() - 0.5) * 2.5, y = S.y + (R_() - 0.5) * 2.5; c.add({ k: 'circle', x, y, r: 2.5, warn, act: 380, pow: 34, delay: w * gap }); last = [x, y]; if (w === waves - 1) sg.script.x = x, sg.script.y = y; }
    c.after(warn + (waves - 1) * gap + 250, () => { sg.script = { mode: 'under', x: last[0], y: last[1], until: c.srv.now() + 700 }; });
    c.after(warn + (waves - 1) * gap + 560, () => { mob.x = last[0]; mob.y = last[1]; sg.trail.length = 0; sg.trail.push([mob.x, mob.y]); for (const s of sg.segs) { s.x = mob.x; s.y = mob.y; } srv.emit(mob.map, { t: 'sgfx', k: 'emerge', x: mob.x, y: mob.y, id: mob.id }); sg.subUntil = 0; sg.script = { mode: 'rear', until: srv.now() + 600 }; });
    c.busy(warn + waves * gap + 1400);
  },
  // Venom Spray: it rears and sprays a cone that follows you for a moment, then locks; pools stay behind
  sg_spit(c) {
    const mob = c.mob, sg = mob.sg, T = c.aim() ?? mob, warn = W(c, 1600), a = ang(mob.x, mob.y, T.x, T.y);
    sg.script = { mode: 'rear', until: c.nw + warn + 900 }; c.add({ k: 'cone', x: mob.x, y: mob.y, a, len: 13, arc: 1.25 + 0.1 * c.ph, warn, act: 800, pow: 30, aimAt: T.id });
    c.add({ k: 'cone', x: mob.x, y: mob.y, a: a + 0.9, len: 11, arc: 0.7, warn: warn + 400, act: 600, pow: 24, delay: 700 }); c.busy(warn + 1700);
    c.after(warn + 500, () => c.srv.emit(mob.map, { t: 'sgfx', k: 'spit', x: mob.x, y: mob.y, a, id: mob.id }));
  },
};
export const SG_NAMES = {
  sg_rush: ['Serpent Rush', 'Leave the lane - the whole body runs through it', 1], sg_cyclone: ['Tail Cyclone', 'Stand in the SAFE lane - then leave it before the rush', 1],
  sg_burrow: ['It dives', 'Keep moving - it rises under whoever stands still', 1], sg_spit: ['Venom Spray', 'Step out of the cone - it follows you, then locks', 1],
};

// ─── more patterns: each is a different thing a great body can do ───────────────────────────────────────────────────────────────────────
const bodyAt = (mob, i) => (i < 0 ? mob : mob.sg.segs[Math.min(mob.sg.segs.length - 1, i)]);
Object.assign(SG_PATTERNS, {
  // Body Vents: it freezes and bursts at six points along its own body at once, leaving burning pools
  sg_vent(c) {
    const mob = c.mob, sg = mob.sg, warn = W(c, 1700), n = 5 + c.ph, idx = new Set(); while (idx.size < n) idx.add(1 + Math.floor(R_() * (sg.segs.length - 1)));
    sg.script = { mode: 'hold', until: c.nw + warn + 900 };
    for (const i of idx) { const s = bodyAt(mob, i); c.add({ k: 'circle', x: s.x, y: s.y, r: 3.1, warn, act: 420, pow: 33 }); c.add({ k: 'circle', x: s.x, y: s.y, r: 2.4, warn: warn + 450, act: 4200, pow: 9, tick: 520 }); }
    c.after(warn - 300, () => c.srv.emit(mob.map, { t: 'sgfx', k: 'vent', id: mob.id, idx: [...idx] })); c.busy(warn + 1400);
  },
  // Shiver: a wave of bursts runs down the body from head to tail (outrun it - or step in behind it)
  sg_shiver(c) {
    const mob = c.mob, sg = mob.sg, warn = W(c, 1300), gap = 150 - 30 * c.d; sg.script = { mode: 'hold', until: c.nw + warn + sg.segs.length * gap + 600 };
    for (let i = -1; i < sg.segs.length; i++) { const s = bodyAt(mob, i); c.add({ k: 'circle', x: s.x, y: s.y, r: 2.5, warn: warn + (i + 1) * gap, act: 300, pow: 27 }); }
    if (c.ph >= 2) for (let i = sg.segs.length - 1; i >= 0; i -= 2) { const s = bodyAt(mob, i); c.add({ k: 'circle', x: s.x, y: s.y, r: 2.2, warn: warn + sg.segs.length * gap + 500 + (sg.segs.length - i) * gap, act: 300, pow: 27 }); }
    c.after(warn, () => c.srv.emit(mob.map, { t: 'sgfx', k: 'wave', id: mob.id, gap })); c.busy(warn + (sg.segs.length * (c.ph >= 2 ? 2 : 1)) * gap + 1200);
  },
  // Breath: it digs in, rises at the edge of the arena facing you, and breathes a beam out of its MOUTH: the beam is wherever the head points, and the head turns across the sector it has lit on the floor
  sg_breath(c) {
    const mob = c.mob, sg = mob.sg, srv = c.srv, map = getMap(mob.map), T = c.aim() ?? mob, warn = W(c, 1100), sign = c.rng() < 0.5 ? 1 : -1, rate = sign * (0.75 + 0.2 * c.d), act = 3200, half = Math.abs(rate) * act / 2000;
    const spot = surfaceSpot(map, T.x, T.y, 9.5, c.rng), dig = spot ? DIG_DONE : 0, sx = spot ? spot[0] : mob.x, sy = spot ? spot[1] : mob.y, h = spot ? ang(sx, sy, T.x, T.y) : sg.h, mouth = mob.radius * 0.95;
    const secs = [{ sign, delay: dig, warn, act, rate }]; if (c.ph >= 3) secs.push({ sign: -sign, delay: dig + warn + act + 300, warn: 650, act: 2600, rate: -rate * 1.1 });   // in the last phase it sweeps back
    for (const sc of secs) {
      const hf = Math.abs(sc.rate) * sc.act / 2000, cone = c.add({ k: 'cone', follow: mob.id, off: 0, aoff: sc.sign * hf, x: sx, y: sy, a: h, arc: 2 * hf + 0.2, len: 15, delay: sc.delay, warn: sc.warn + sc.act, act: 0, pow: 0 }); cone.lockAt = cone.ws + sc.warn;   // the sector it is about to sweep
      c.add({ k: 'beams', follow: mob.id, off: mouth, aoff: 0, x: sx, y: sy, a: h, n: 1, len: 15, w: 2.4, spin: 0, delay: sc.delay, warn: sc.warn, act: sc.act, pow: 12, tick: 330 });
    }
    c.busy(dig + warn + act + (secs.length > 1 ? 300 + 650 + 2600 : 0) + 700);
    const start = () => { sg.script = { mode: 'rear', off: -sign * half, turn: 4, until: srv.now() + warn + 50 }; };
    const sweep = (rt, ms) => { sg.script = { mode: 'sweep', a0: sg.h, rate: rt, t0: srv.now(), until: srv.now() + ms }; srv.emit(mob.map, { t: 'sgfx', k: 'breath', x: mob.x, y: mob.y, a: sg.h, id: mob.id }); };
    const go = () => { start(); later(c, warn, () => { sweep(rate, act); if (secs[1]) later(c, act + 300, () => { sg.script = { mode: 'rear', off: sign * half * 0.4, turn: 5, until: srv.now() + 680 }; later(c, 650, () => sweep(secs[1].rate, secs[1].act)); }); }); };
    if (spot) digTo(c, sx, sy, h, go); else go();
  },
  // Sky Dive: it leaves the ground, climbs out of sight and CRASHES where you will be, a shockwave rolling out from the hole
  sg_ascend(c) {
    const mob = c.mob, sg = mob.sg, srv = c.srv, climb = 1700, warn = W(c, 1500);
    sg.sky = true; sg.land = null; sg.subUntil = c.nw + climb + warn + 700; sg.script = { mode: 'under', x: mob.x, y: mob.y, until: sg.subUntil }; srv.emit(mob.map, { t: 'sgfx', k: 'climb', x: mob.x, y: mob.y, id: mob.id }); c.busy(climb + warn + 2400);
    c.after(climb, () => { const T = c.aim() ?? mob, x = T.x, y = T.y; sg.script.x = x; sg.script.y = y; sg.land = [x, y]; c.add({ k: 'circle', x, y, r: 4.6, warn, act: 450, pow: 48 }); c.add({ k: 'ring', x, y, r: 12, speed: 6.5, w: 1.2, warn: warn + 150, act: 2600, pow: 24 });
      later(c, warn, () => { mob.x = x; mob.y = y; sg.trail.length = 0; sg.trail.push([x, y]); for (const s of sg.segs) { s.x = x; s.y = y; } sg.subUntil = 0; sg.sky = false; sg.land = null; sg.script = { mode: 'hold', until: srv.now() + 800 }; srv.emit(mob.map, { t: 'sgfx', k: 'crash', x, y, id: mob.id }); }); });
  },
  // Halo: it digs in and LEAPS OUT onto the ring, coils into it, and radial beams burn out of the ring
  sg_halo(c) {
    const mob = c.mob, sg = mob.sg, map = getMap(mob.map), T = c.aim() ?? mob; let R = 11, ctr = null; while (!ctr && R > 6) { ctr = openCentre(map, T.x, T.y, R); R -= 1.5; } if (!ctr) { c.busy(500); return; }
    const [cx, cy] = ctr, wRel = W(c, 1000), warn = DIG_DONE + wRel, act = 3600, ring = 3.4 + 0.1 * c.ph, dirn = R_() < 0.5 ? 1 : -1, a0 = R_() * TAU;
    c.add({ k: 'circle', x: cx, y: cy, r: ring + 0.8, warn: 0, act: warn + act, pow: 0, tell: true });
    c.add({ k: 'beams', x: cx, y: cy, a: R_() * TAU, n: 5 + (c.ph >= 3 ? 2 : 0), len: 15, w: 1.5, spin: 0.38 * (R_() < 0.5 ? 1 : -1), warn, act, pow: 12, tick: 330 }); c.busy(warn + act + 900);
    digTo(c, cx + Math.cos(a0) * ring, cy + Math.sin(a0) * ring, a0 + dirn * Math.PI / 2, () => { sg.script = { mode: 'orbit', cx, cy, R: ring, dirn, v: 13, until: c.srv.now() + wRel + act }; });
  },
  // Constrict / Maelstrom: it digs in and LEAPS OUT at the rim, the body wheels round you and the safe ground closes in
  sg_coil(c) {
    const mob = c.mob, sg = mob.sg, map = getMap(mob.map), T = c.aim() ?? mob; let R = 12, ctr = null; while (!ctr && R > 7) { ctr = openCentre(map, T.x, T.y, R); R -= 1.5; } if (!ctr) { c.busy(500); return; } R += 1.5;
    const [cx, cy] = ctr, wRel = W(c, 1100), warn = DIG_DONE + wRel, act = 6400, dirn = R_() < 0.5 ? 1 : -1, r1 = 4.2, a0 = R_() * TAU, rr0 = R + 0.7;
    c.add({ k: 'closing', x: cx, y: cy, r: R - 0.8, r1, warn, act, pow: 9, tick: 420 }); c.busy(warn + act + 600);
    digTo(c, cx + Math.cos(a0) * rr0, cy + Math.sin(a0) * rr0, a0 + dirn * Math.PI / 2, () => { const t0 = c.srv.now() + wRel; sg.script = { mode: 'orbit', cx, cy, R: (nw) => (R - 0.4) + (r1 - R) * clamp((nw - t0) / act, 0, 1) + 1.1, dirn, v: 14, until: t0 + act }; });
  },
});
Object.assign(SG_NAMES, {
  sg_vent: ['Body Vents', 'Get off the glowing body - it bursts and leaves fire', 1], sg_shiver: ['Shiver', 'The wave runs head to tail - time your steps', 1], sg_breath: ['Breath Sweep', 'Outpace the beam - it sweeps through you', 1],
  sg_ascend: ['Sky Dive', 'It climbs out of sight - leave where you stand', 1], sg_halo: ['Halo', 'Stand between the beams, outside the ring', 1], sg_coil: ['Constrict', 'Stay inside the coil - it closes in', 1],
});

// ─── who fights how: every serpent has its own list, its own names and its own temper ────────────────────────────────────────────────────
export const SG_PROFILE = {
  _default: { pats: ['sg_rush', 'sg_cyclone', 'sg_burrow', 'sg_spit'] },
  // the molten worm: fast, leaves fire behind it, bursts along its own body
  wc_cinderfang: { v: 1.2, trail: true, pats: ['sg_rush', 'sg_vent', 'sg_burrow', 'sg_spit'], rename: { sg_rush: ['Magma Charge', 'Leave the lane - it burns the floor behind it', 1], sg_burrow: ['Magma Dive', 'Keep moving - geysers rise under you', 1], sg_spit: ['Cinder Breath', 'Step out of the cone - then the pools', 1] } },
  // the frost worm: slow, huge and cold; its shivers run down its body and it squeezes the arena shut
  wc_frostmaw: { v: 0.9, trail: true, pats: ['sg_shiver', 'sg_coil', 'sg_spit', 'sg_cyclone'], rename: { sg_coil: ['Glacial Coil', 'Stay inside the coil - the ice closes in', 1], sg_spit: ['Frost Breath', 'Step out of the cone - the cold lingers', 1], sg_cyclone: ['Rime Whirl', 'Stand in the SAFE lane - then leave before the rush', 1] } },
  // the Worldwyrm: it burns the sky - sweeping breath, crashing dives, a halo of beams
  wc_aurelian: { v: 1.1, pats: ['sg_breath', 'sg_ascend', 'sg_halo', 'sg_rush'], rename: { sg_rush: ['Wyrm Charge', 'Leave the lane - the whole wyrm runs through it', 1], sg_ascend: ['Heaven-Fall', 'It climbs out of sight - leave where you stand', 1] } },
  // the sea-serpent queen: tail lashes, tides and a song
  lv_nerissa: { v: 1.25, pats: ['sg_cyclone', 'sg_shiver', 'sg_rush', 'sg_spit'], rename: { sg_cyclone: ['Tidal Lash', 'Stand in the SAFE lane - then leave before the rush', 1], sg_shiver: ['Wave of Scales', 'The wave runs head to tail - time your steps', 1], sg_spit: ['Brine Spray', 'Step out of the cone - it follows you, then locks', 1] } },
  // the leviathan: a maelstrom, a dive from the deep, breath like a tide
  lv_leviathan: { v: 1.0, pats: ['sg_coil', 'sg_burrow', 'sg_breath', 'sg_shiver'], rename: { sg_coil: ['Maelstrom', 'Stay inside the whirl - it closes in', 1], sg_burrow: ['Deep Dive', 'Keep moving - it rises under whoever stands still', 1], sg_breath: ['Tide Breath', 'Outpace the beam - it sweeps through you', 1] } },
};
