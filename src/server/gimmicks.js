// BOSS GIMMICKS — the things only THIS boss does (the data is in src/bossfx.js, the look is in src/client/bossview.js). Mixed into GameServer; the raid engine calls
// tickGimmicks every tick for every living raid boss. Each gimmick announces itself to the raid by name, shows itself with its own effect, and has a fair answer.
import { ENEMIES, ZONES } from '../data.js';
import { dist, getMap, blockedAt } from '../world.js';
import { planFor, elementOf, ELEMENT_COLOR } from './bosses.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const gimmickMethods = {
  // `alive`: raiders still standing; `live`: living bosses; `arena`: the map id; `run`: the raid run.
  tickGimmicks(run, W, live, alive, nw, arena) {
    const gm = (run.gm ??= {});
    for (const b of live) {
      const list = ENEMIES[b.key]?.gm; if (!list) continue; const ratio = b.hp / b.maxHp, el = elementOf(ENEMIES[b.key].color), col = ELEMENT_COLOR[el];
      list.forEach((spec, i) => {
        const key = `${b.id}:${i}`, st = (gm[key] ??= { next: nw + 4500 + i * 3500, on: false });
        if (ratio > (spec.at ?? 1.01)) return;
        if (!st.on) { st.on = true; st.next = Math.max(st.next, nw + 2500); if (spec.at != null && spec.at < 1) this.emit(arena, { t: 'bossfx', k: 'phase', x: b.x, y: b.y, c: col, id: b.id }); }
        const f = this[`gm_${spec.t}`]; if (f) f.call(this, { run, W, b, spec, st, live, alive, nw, arena, col, el });
      });
    }
    // the siphoning servants, the decoys and the pull in progress are tracked on the mobs / run themselves
    this.tickGimmickMobs(run, live, alive, nw, arena);
  },
  gmSay(c, text, title = null) { this.raidSay(c.alive, (title ?? c.spec.name).toUpperCase(), text); },
  // move a raider somewhere (the client is told to put them there)
  forceMove(o, x, y) { o.x = x; o.y = y; o.conn.send({ t: 'correct', x, y }); },
  // push a raider `d` tiles along (dx,dy), stopping at walls
  shove(o, dx, dy, d) { const m = getMap(o.map), n = Math.max(1, Math.ceil(d / 0.4)); let x = o.x, y = o.y; for (let i = 0; i < n; i++) { const nx = x + (dx * d) / n, ny = y + (dy * d) / n; if (blockedAt(m, nx, ny, 0.3)) break; x = nx; y = ny; } if (x !== o.x || y !== o.y) this.forceMove(o, x, y); },
  gmHurt(o, pct) { if (!o.dead) this.hurtPlayer(o, Math.round(o.rt.maxHp * pct), { hpUnits: true }); },

  // ── ROOT: the raider cannot move for a while, and the thing that holds them hurts ──
  gm_root(c) {
    const { spec, st, alive, nw, b, arena, col } = c; if (nw < st.next || !alive.length) return; st.next = nw + spec.every;
    const pool = [...alive].sort(() => Math.random() - 0.5).slice(0, Math.min(spec.n, Math.max(1, alive.length - (alive.length > 2 ? 1 : 0))));
    for (const o of pool) { o.rootUntil = nw + spec.ms; this.emit(arena, { t: 'bind', who: o.id, ms: spec.ms, c: col }); this.addHazard(b, { k: 'circle', x: o.x, y: o.y, r: 1.5, warn: 300, act: spec.ms, tick: 700, pow: 4 }, b.bs ??= planFor(b.key, b.level)); }
    this.gmSay(c, `${pool.map((o) => o.P.name).join(', ')} ${pool.length > 1 ? 'are' : 'is'} held fast! Cover them.`);
  },
  // ── REFLECT: hit it now and it hits you back ──
  gm_reflect(c) {
    const { spec, st, b, nw, arena, col } = c; if (nw < st.next) return; st.next = nw + spec.every; b.reflectUntil = nw + spec.ms; b.reflectPct = spec.pct;
    this.emit(arena, { t: 'bossfx', k: 'flare', x: b.x, y: b.y, c: col, id: b.id }); this.gmSay(c, `It throws back every blow for ${(spec.ms / 1000).toFixed(0)} seconds. Back off - or use the time for the others.`);
  },
  // ── SIPHON: servants channel life into the boss; kill them all and it is exposed ──
  gm_siphon(c) {
    const { spec, st, b, nw, arena, W } = c; if (nw < st.next) return; st.next = nw + spec.every;
    const have = this.mobs.filter((x) => x.siphon === b.id && !x.deadUntil && x.hp > 0).length; if (have >= spec.n) return;
    for (let i = have; i < spec.n; i++) { const a = (i / spec.n) * TAU + Math.random(), x = b.x + Math.cos(a) * 5, y = b.y + Math.sin(a) * 4, m = getMap(arena); if (blockedAt(m, x, y, 0.4)) continue;
      const add = this.newMob(arena, ZONES[arena], x, y, false, false, { forceKey: spec.key, forceLevel: W.lvl, temp: true, raidAdd: true }); add.siphon = b.id; add.speed = 0; add.hx = x; add.hy = y; this.mobs.push(add); st.had = true; }
    this.gmSay(c, 'Servants plant themselves and drink life into it. Cut them down!');
  },
  // ── TETHER: twin bosses are bound by a beam ──
  gm_tether(c) {
    const { spec, run, live, alive, nw, arena, b } = c; if (live.length < 2 || live[0] !== b) return; const A = live[0], B = live[1], st = c.st;
    if (!st.said) { st.said = true; this.gmSay(c, 'A beam joins the twins. Do not cross it.'); }
    if (nw < (st.fx ?? 0)) return; st.fx = nw + 350;
    this.emit(arena, { t: 'beam', x1: A.x, y1: A.y - 1, x2: B.x, y2: B.y - 1, c: c.col, ms: 420, w: 3 });
    const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
    for (const o of alive) { const t = clamp(((o.x - A.x) * dx + (o.y - A.y) * dy) / L2, 0, 1), px = A.x + dx * t, py = A.y + dy * t; if (Math.hypot(o.x - px, o.y - py) < 1.1 && nw >= (o.gmTetherAt ?? 0)) { o.gmTetherAt = nw + 800; this.gmHurt(o, spec.pct); this.emit(arena, { t: 'aura', x: o.x, y: o.y, r: 1.2, c: 'rage' }); } }
    void run;
  },
  // ── PULL: dragged in, then a detonation round the boss ──
  gm_pull(c) {
    const { spec, st, b, nw, arena, alive, col } = c;
    if (st.pull) { const p = st.pull;
      if (nw >= p.until) { st.pull = null; this.emit(arena, { t: 'boom', x: b.x, y: b.y, r: 4.2, ty: 'blunt', who: 'm0', g: 'void' }); this.emit(arena, { t: 'bossfx', k: 'slam', x: b.x, y: b.y, c: col, id: b.id }); for (const o of alive) if (dist(o.x, o.y, b.x, b.y) < 4.2) this.gmHurt(o, spec.pct); return; }
      const dt = Math.min(0.2, (nw - p.last) / 1000); p.last = nw; if (nw >= p.fx) { p.fx = nw + 450; this.emit(arena, { t: 'bossfx', k: 'suck', x: b.x, y: b.y, c: col, id: b.id }); }
      for (const o of alive) { const d = dist(o.x, o.y, b.x, b.y); if (d > 2.6) { const k = Math.min(d - 2.4, spec.speed * dt) / d; this.shove(o, (b.x - o.x) * k, (b.y - o.y) * k, 1); } }
      return; }
    if (nw < st.next || !alive.length) return; st.next = nw + spec.every; st.pull = { until: nw + spec.ms, last: nw, fx: 0 };
    this.gmSay(c, 'Everything is being dragged in! Fight the pull, and get away from the middle before it goes off.');
  },
  // ── KNOCK: a shockwave throws everyone outward ──
  gm_knock(c) {
    const { spec, st, b, nw, arena, alive, col } = c; if (nw < st.next) return; st.next = nw + spec.every;
    this.emit(arena, { t: 'bossfx', k: 'slam', x: b.x, y: b.y, c: col, id: b.id }); this.emit(arena, { t: 'boom', x: b.x, y: b.y, r: spec.r, ty: 'blunt', who: 'm0', g: 'flame' });
    for (const o of alive) { const d = dist(o.x, o.y, b.x, b.y); if (d < spec.r) { const a = Math.atan2(o.y - b.y, o.x - b.x); this.shove(o, Math.cos(a), Math.sin(a), spec.dist); this.gmHurt(o, spec.pct * (1 - 0.5 * (d / spec.r))); } }
    this.gmSay(c, 'A shockwave hurls everyone back.');
  },
  // ── CREEP: pools keep appearing and stay ──
  gm_creep(c) {
    const { spec, st, b, nw, alive } = c; if (nw < st.next || !alive.length) return; st.next = nw + spec.every;
    const mine = this.haz.filter((h) => h.owner === b.id && h.gmCreep).length; if (mine >= spec.max) return;
    const t = alive[Math.floor(Math.random() * alive.length)], hz = this.addHazard(b, { k: 'circle', x: t.x, y: t.y, r: spec.r, warn: 1500, act: spec.life, tick: 650, pow: spec.pct }, b.bs ??= planFor(b.key, b.level)); hz.gmCreep = true;
    if (!st.said) { st.said = true; this.gmSay(c, 'The ground is going bad. Pools will keep spreading - do not let them box you in.'); }
  },
  // ── REWIND: everybody is put back where they stood a few seconds ago ──
  gm_rewind(c) {
    const { spec, st, nw, arena, alive, b, col } = c;
    for (const o of alive) { const tr = (o.gmTrail ??= []); if (!tr.length || nw - tr.at(-1)[0] >= 400) tr.push([nw, o.x, o.y]); while (tr.length && nw - tr[0][0] > spec.back + 1500) tr.shift(); }
    if (nw < st.next || !alive.length) return; st.next = nw + spec.every;
    this.emit(arena, { t: 'bossfx', k: 'rewind', x: b.x, y: b.y, c: col, id: b.id }); this.emit(arena, { t: 'veil', ms: 900, r: 99, c: '#e8f0ff', flash: 1 });
    for (const o of alive) { const tr = o.gmTrail ?? [], past = tr.find((p) => nw - p[0] <= spec.back) ?? tr[0]; if (past) { this.emit(arena, { t: 'aura', x: o.x, y: o.y, r: 1.6, c: 'taunt' }); this.forceMove(o, past[1], past[2]); this.gmHurt(o, spec.pct); } }
    this.gmSay(c, 'Time snaps back. You are where you were a moment ago.');
  },
  // ── WARP: everyone is thrown to random places ──
  gm_warp(c) {
    const { spec, st, b, nw, arena, alive, col } = c; if (nw < st.next || !alive.length) return; st.next = nw + spec.every; const m = getMap(arena);
    this.emit(arena, { t: 'bossfx', k: 'flare', x: b.x, y: b.y, c: col, id: b.id });
    for (const o of alive) for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, r = 4 + Math.random() * 8, x = b.x + Math.cos(a) * r, y = b.y + Math.abs(Math.sin(a)) * r * 0.9 + 1; if (blockedAt(m, x, y, 0.45)) continue; this.emit(arena, { t: 'dashfx', who: o.id, x: o.x, y: o.y }); this.forceMove(o, x, y); this.emit(arena, { t: 'dashfx', who: o.id, x, y }); this.gmHurt(o, spec.pct); break; }
    this.gmSay(c, 'Everyone is scattered across the room!');
  },
  // ── VEIL: the light goes out ──
  gm_veil(c) {
    const { spec, st, nw, arena, col } = c; if (nw < st.next) return; st.next = nw + spec.every;
    this.emit(arena, { t: 'veil', ms: spec.ms, r: spec.r, c: col }); this.gmSay(c, 'The light goes out. Only what is right beside you can be seen.');
  },
  // ── DECOY: illusions that explode if they are not dispelled ──
  gm_decoy(c) {
    const { spec, st, b, nw, arena, W, alive } = c; if (nw < st.next || !alive.length) return; st.next = nw + spec.every;
    const have = this.mobs.filter((x) => x.decoy && x.decoy.of === b.id && !x.deadUntil && x.hp > 0).length; if (have >= spec.n) return; const m = getMap(arena);
    for (let i = have; i < spec.n; i++) for (let t = 0; t < 20; t++) { const a = Math.random() * TAU, r = 5 + Math.random() * 5, x = b.x + Math.cos(a) * r, y = b.y + Math.abs(Math.sin(a)) * r * 0.8 + 1; if (blockedAt(m, x, y, 0.5)) continue;
      const mob = this.newMob(arena, ZONES[arena], x, y, true, false, { forceKey: b.key, forceLevel: W.lvl, temp: true, raidAdd: true }); mob.maxHp = mob.hp = Math.round(b.maxHp * 0.04); mob.atk = Math.round(mob.atk * 0.3); mob.decoy = { of: b.id, until: nw + spec.ms, pct: spec.pct, r: spec.r }; mob.boss = false; mob.name = `Illusion of ${ENEMIES[b.key].name.replace(/,.*$/, '')}`; this.mobs.push(mob);
      this.emit(arena, { t: 'bossfx', k: 'flare', x, y, c: c.col, id: b.id }); break; }
    this.gmSay(c, `Illusions of ${ENEMIES[b.key].name.replace(/,.*$/, '')} appear. Destroy them before they detonate!`);
  },

  // per-tick upkeep of the things gimmicks leave on mobs
  tickGimmickMobs(run, live, alive, nw, arena) {
    let gone = null;
    for (const m of this.mobs) {
      if (m.map !== arena || m.deadUntil || m.hp <= 0) continue;
      if (m.siphon) { const b = live.find((x) => x.id === m.siphon); if (b && nw >= (m.gmFx ?? 0)) { m.gmFx = nw + 600; const heal = (ENEMIES[b.key].gm.find((g) => g.t === 'siphon')?.heal ?? 0.01) * b.maxHp * 0.6; b.hp = Math.min(b.maxHp, b.hp + heal); this.emit(arena, { t: 'beam', x1: m.x, y1: m.y - 0.8, x2: b.x, y2: b.y - 1.5, c: '#8aff8a', ms: 520, w: 2 }); } }
      if (m.decoy && nw >= m.decoy.until) { this.emit(arena, { t: 'boom', x: m.x, y: m.y, r: m.decoy.r, ty: 'blunt', who: 'm0', g: 'void' }); for (const o of alive) if (dist(o.x, o.y, m.x, m.y) < m.decoy.r) this.gmHurt(o, m.decoy.pct); (gone ??= new Set()).add(m); }
    }
    if (gone) this.mobs = this.mobs.filter((x) => !gone.has(x));   // the illusions are gone
    // when the last siphoning servant of a boss falls, the boss is exposed
    for (const b of live) { const n = this.mobs.filter((x) => x.siphon === b.id && !x.deadUntil && x.hp > 0).length, g = (run.gm[`sf:${b.id}`] ??= { n: 0 }); if (g.n > 0 && n === 0) { b.vulnUntil = nw + 7000; this.emit(arena, { t: 'bossfx', k: 'exposed', x: b.x, y: b.y, c: '#ff9ad5', id: b.id }); this.raidSay(alive, 'EXPOSED', 'The servants are down. It takes extra damage for a few seconds!'); } g.n = n; }
  },
};
