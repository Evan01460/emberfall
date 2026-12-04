// BALANCE AUDIT - real server, real classes, real gear, real monsters.
//   1. DPS: each class variant (6 base x its 15 ascension paths, hidden, mythic) is levelled, geared with the pieces the gear-aware model expects (or nothing), and spends 20 s
//      casting its four best damage skills plus the basic attack on a pinned dummy of the same level and role. That is sustained single-target damage, measured on the live server.
//   2. Every real monster of that level band (all zones, mobs / elites / bosses) is then run through the same formulas the server uses: time to kill = its HP / the class's DPS,
//      and how hard its typical hit lands = mobHitFor(...) against the class's real defence and HP.
//   node scripts/fightsim.mjs [--levels=10,30,60,100] [--classes=warrior,mage] [--gear=bare,expected] [--json] [--duel]   (--duel runs a free melee fight on the server instead)
import { GameServer } from '../src/server/gameserver.js';
import { CLASSES, SKILLS, ZONES, ITEMS, PATHS, ENEMIES, MOVES, fits } from '../src/data.js';
import { loadoutOf } from '../src/loadout.js';
import { expectedTier, expectedUp, expectedParagon, expectedTrain, expectedDealt, expectedTaken, dmgFactor, enemyStats, mobHitFor, typicalPower, hitsToKill, refPlayer, calFor } from '../src/units.js';
import * as R from '../src/rules.js';
import { PLAYER_SPEED } from '../src/world.js';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const LEVELS = arg('levels', '10,20,30,40,50,60,70,80,90,100').split(',').map(Number), ROLES = arg('roles', 'mob,elite,boss').split(','), GEARS = arg('gear', 'bare,expected').split(',');
const WANT = arg('classes', 'all').split(','), JSON_OUT = process.argv.includes('--json');
const RANGED = new Set(['mage', 'archer', 'alchemist', 'merchant']);
const SLOTS = ['weapon', 'head', 'chest', 'legs', 'feet', 'ring', 'charm'];

// every class, and every ascension path of the base classes, as its own variant
export function variants() {
  const out = [];
  for (const c of Object.values(CLASSES)) {
    const paths = Object.values(PATHS).filter((p) => p.cls === c.id);
    if (paths.length) for (const p of paths) out.push({ id: `${c.id}/${p.id}`, cls: c.id, path: p.id, kind: 'base' }); else out.push({ id: c.id, cls: c.id, kind: c.mythic ? 'mythic' : c.hidden ? 'hidden' : 'base' });
  }
  return WANT[0] === 'all' ? out : out.filter((v) => WANT.includes(v.cls) || WANT.includes(v.id));
}
const pieceCache = new Map();
function piece(tier, slot, cls) { const k = `${tier}|${slot}|${cls}`; if (pieceCache.has(k)) return pieceCache.get(k); let best = null, bs = -1; for (const [id, it] of Object.entries(ITEMS)) { if (!id.startsWith(`${tier}_`) || it.slot !== slot || !fits(id, cls)) continue; const sc = (it.atk ?? 0) * 3 + (it.def ?? 0) * 2 + (it.hp ?? 0) / 5; if (sc > bs) { bs = sc; best = id; } } pieceCache.set(k, best); return best; }
const skillScore = (s) => { const pw = (s.power ?? 0) + (s.steps ?? []).reduce((a, st) => a + (st.power ?? 0) * (st.n ?? st.count ?? 1) * (st.rep?.n ?? 1) * (st.hits ?? 1), 0); return pw / Math.max(1, (s.cd ?? 4000) / 1000); };

const zones = Object.values(ZONES).filter((z) => z.enemies?.length && !/_\d$/.test(z.id) && !/raid|spire/.test(z.id));
const zoneFor = (L, role) => [...zones].filter((z) => role === 'mob' || z[role === 'boss' ? 'boss' : 'elite']).sort((a, b) => Math.abs(a.lvl - L) - Math.abs(b.lvl - L))[0];

const A = { map: 'quarry', x: 8.5, y: 44.5 };
let clock, srv, conn, S, P;
function fresh() {                                    // a brand-new server and player for every measurement: nothing (zones, summons, timers, rng) leaks from one fight into the next
  clock = { t: 1_000_000 }; srv = new GameServer({ seed: 5, now: () => clock.t }); conn = { msgs: [], send() {}, session: null };
  srv.join(conn, { name: 'FightBot', create: { classId: 'warrior' } }); S = conn.session; P = S.P; srv.wakeMap(A.map);
}
fresh();

export function fight(v, L, role, gear) {
  fresh();
  P.classId = v.cls; P.level = L; P.para = gear === 'expected' ? expectedParagon(L) : 0; P.train = expectedTrain(L);   /* the expected hero has bought about half of the Training their level allows */ P.gear = []; P.equip = Object.fromEntries(Object.keys(P.equip).map((k) => [k, null])); P.asc = v.path ? { path: v.path, mastery: null } : undefined; P.learned = []; P.loadout = null;
  if (v.path && L >= 16) P.asc.mastery = PATHS[v.path].masteries?.[0]?.id ?? null;
  const tier = gear === 'expected' ? expectedTier(L) : null;
  if (tier) for (const sl of SLOTS) { const id = piece(tier, sl, v.cls); if (id) R.equip(P, R.addGear(P, { id, q: 0.85, up: expectedUp(L) }).uid); }
  srv.recalc(S);
  const known = Object.values(SKILLS).filter((s) => s.cls?.includes(v.cls)).filter((s) => { P.loadout = [s.id, null, null, null]; return loadoutOf(P)[0] === s.id; });
  const pick = known.filter((s) => !['heal', 'taunt', 'guard', 'mark'].includes(s.kind)).sort((a, b) => skillScore(b) - skillScore(a)).slice(0, 4).map((s) => s.id); while (pick.length < 4) pick.push(null);
  P.loadout = pick; const lo = loadoutOf(P);
  const z = zoneFor(L, role); srv.mobs = srv.mobs.filter((m) => m.map !== A.map);
  const key = role === 'mob' ? (z.enemies.find((k) => !ENEMIES[k].kite) ?? z.enemies[0]) : role === 'elite' ? z.elite : z.boss;
  S.map = A.map; S.x = A.x; S.y = A.y; S.hp = S.rt.maxHp; S.mp = S.rt.maxMp; S.dead = false; S.deadUntil = 0; S.immuneUntil = 0; S.iframeUntil = 0; S.cds = {}; S.shield = 0; S.buff = null; S.combo = null;
  const m = srv.newMob(A.map, { ...z, lvl: L }, A.x + 1.3, A.y, role === 'boss', role === 'elite', { forceKey: key, forceLevel: L + (role === 'mob' ? 0 : 2), temp: true }); srv.mobs.push(m); m.target = S.id; m.hx = m.x; m.hy = m.y;
  let taken = 0, deaths = 0, dealt = 0; const oe = srv.emit.bind(srv); srv.emit = (map, e) => { if (e.t === 'dmg' && e.k === 'player') taken += e.v; if (e.t === 'dmg' && (e.k === 'mob' || e.k === 'crit')) dealt += e.v; return oe(map, e); };
  const cap = { mob: 120, elite: 240, boss: 480 }[role] * 1000; let t = 0;
  for (; t < cap && !m.deadUntil && m.hp > 0; t += 50) {
    clock.t += 50; S.stunUntil = 0; S.rootUntil = 0; S.dashLock = 0; S.mp = Math.max(S.mp, S.rt.maxMp * 0.05);
    if (S.dead || S.hp <= 0) { deaths++; S.dead = false; S.deadUntil = 0; S.hp = S.rt.maxHp; }
    { const dx = m.x - S.x, dy = m.y - S.y, d = Math.hypot(dx, dy), want = RANGED.has(v.cls) ? 4.5 : 1.4; if (d > want + 0.3) { const st = Math.min(d - want, PLAYER_SPEED * 0.05); S.x += (dx / d) * st; S.y += (dy / d) * st; } if (Math.hypot(S.x - A.x, S.y - A.y) > 8) { S.x = A.x; S.y = A.y; } }
    for (let i = 0; i < 4; i++) { const sk = SKILLS[lo[i]]; if (!sk) continue; if ((S.cds[sk.id] ?? 0) <= clock.t && S.mp >= (sk.mp ?? 0)) srv.handle(conn, { t: 'skill', i, a: 0, tx: m.x, ty: m.y }); }
    srv.handle(conn, { t: 'atk', a: 0, tx: m.x, ty: m.y }); srv.tick();
  }
  srv.emit = oe; const killed = !!m.deadUntil || m.hp <= 0;
  return { ttk: t / 1000, killed, takenPct: (100 * taken) / S.rt.maxHp, deaths, maxHp: S.rt.maxHp, def: Math.round(S.rt.def), atk: Math.round(S.rt.atk), enemyHp: m.maxHp, dps: Math.round(dealt / Math.max(1, t / 1000)), key: m.key, kit: lo.filter(Boolean).join(',') };
}


// ---------- sustained DPS on a pinned dummy ----------
export function dpsRun(v, L, role, gear, secs = 60) {
  fresh(); setup(v, L, gear); const lo = loadoutOf(P);
  const z = zoneFor(L, role); srv.mobs = srv.mobs.filter((m) => m.map !== A.map); clean();
  const key = role === 'mob' ? (z.enemies.find((k) => !ENEMIES[k].kite) ?? z.enemies[0]) : role === 'elite' ? z.elite : z.boss;
  S.map = A.map; S.x = A.x; S.y = A.y; S.hp = S.rt.maxHp; S.mp = S.rt.maxMp; S.dead = false; S.immuneUntil = 1e15; S.cds = {};
  const m = srv.newMob(A.map, { ...z, lvl: L }, A.x + 1.2, A.y, role === 'boss', role === 'elite', { forceKey: key, forceLevel: L + (role === 'mob' ? 0 : 2), temp: true }); srv.mobs.push(m);
  m.maxHp = m.hp = 1e12; m.heal = 0; const def = m.def; let sum = 0; const oe = srv.emit.bind(srv); srv.emit = (map, e) => { if (e.t === 'dmg' && (e.k === 'mob' || e.k === 'crit')) sum += e.v; return oe(map, e); };
  for (let t = 0; t < secs * 1000; t += 50) {
    clock.t += 50; S.stunUntil = 0; S.rootUntil = 0; S.dashLock = 0; S.x = A.x; S.y = A.y; m.stunUntil = 1e15; m.x = A.x + 1.2; m.y = A.y; m.hp = Math.max(m.hp, 1e11); if (S.mp < S.rt.maxMp * 0.05) S.mp = S.rt.maxMp * 0.05; S.hp = S.rt.maxHp;
    for (let i = 0; i < 4; i++) { const sk = SKILLS[lo[i]]; if (!sk || ['heal', 'taunt', 'guard', 'mark'].includes(sk.kind)) continue; if ((S.cds[sk.id] ?? 0) <= clock.t && S.mp >= (sk.mp ?? 0)) srv.handle(conn, { t: 'skill', i, a: 0, tx: m.x, ty: m.y }); }
    srv.handle(conn, { t: 'atk', a: 0, tx: m.x, ty: m.y }); srv.tick();
  }
  srv.emit = oe; srv.mobs = srv.mobs.filter((x) => x !== m);
  return { dps: sum / secs, maxHp: S.rt.maxHp, def: Math.round(S.rt.def), atk: Math.round(S.rt.atk), rt: S.rt, kit: lo.filter(Boolean).join(','), enemyDef: def };
}
function clean() {                                  // nothing of the previous fight (orbiting blades, ground zones, pets, queued hits) may keep hitting the next dummy
  srv.projs = []; srv.zones = []; srv.timers = []; srv.pz = []; srv.pets = []; srv.hazards = []; srv.scripts = []; S.combo = null; S.shield = 0; S.buff = null; S.buffs = []; S.cds = {}; S.casting = null; S.status = {};
}
function setup(v, L, gear) {
  P.classId = v.cls; P.level = L; P.para = gear === 'expected' ? expectedParagon(L) : 0; P.gear = []; P.equip = Object.fromEntries(Object.keys(P.equip).map((k) => [k, null])); P.asc = v.path ? { path: v.path, mastery: null } : undefined; P.learned = []; P.loadout = null;
  if (v.path && L >= 16) P.asc.mastery = PATHS[v.path].masteries?.[0]?.id ?? null;
  const tier = gear === 'expected' ? expectedTier(L) : null;
  if (tier) for (const sl of SLOTS) { const id = piece(tier, sl, v.cls); if (id) R.equip(P, R.addGear(P, { id, q: 0.85, up: expectedUp(L) }).uid); }
  srv.recalc(S);
  const known = Object.values(SKILLS).filter((s) => s.cls?.includes(v.cls)).filter((s) => { P.loadout = [s.id, null, null, null]; return loadoutOf(P)[0] === s.id; });
  const pick = known.filter((s) => !['heal', 'taunt', 'guard', 'mark'].includes(s.kind)).sort((a, b) => skillScore(b) - skillScore(a)).slice(0, 4).map((s) => s.id); while (pick.length < 4) pick.push(null);
  P.loadout = pick;
}

// ---------- the real monsters ----------
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const LEAN = { mob: 'enemies', elite: 'elite', boss: 'boss' };
const avgPower = (key) => { const mv = ENEMIES[key].moves.map((id) => MOVES[id]).filter((m) => m?.power > 0); return (mv.reduce((a, m) => a + m.power, 0) / Math.max(1, mv.length)) * (ENEMIES[key].pwr ?? 1); };
export function monstersAt(L, role, band = 6) {      // [{ key, level, maxHp, atk, def, pwr }] of every real monster of that role whose zone is within `band` levels of L
  const out = [];
  for (const z of zones) {
    if (Math.abs(z.lvl - L) > band) continue;
    const keys = role === 'mob' ? z.enemies : z[LEAN[role]] ? [z[LEAN[role]]] : [];
    for (const key of keys) { if (!ENEMIES[key]) continue; const lvl = z.lvl + (role === 'mob' ? 1 : 2), st = enemyStats(key, lvl, role); out.push({ key, level: lvl, hp: Math.round(st.maxHp * calFor(role, lvl) * (role === 'elite' ? 1.8 : 1)), atk: st.atk + (role === 'elite' ? 3 : 0), def: st.def, pwr: ENEMIES[key].pwr ?? 1, power: avgPower(key) }); }
  }
  return out;
}
export function audit(v, L, gear) {
  const res = { v: v.id, kind: v.kind, L, gear }, d = dpsRun(v, L, 'mob', gear);       // one 60 s run on an ordinary monster's defence; elites, bosses and every real monster are then scaled by what their own defence does to that damage
  res.maxHp = d.maxHp; res.def = d.def; res.atk = d.atk; res.kit = d.kit;
  for (const role of ROLES) {
    const mons = monstersAt(L, role); if (!mons.length) { res[role] = null; continue; }
    const dps = (m) => Math.max(1, d.dps * expectedDealt(L) * dmgFactor(d.atk, m.def) / dmgFactor(d.atk, d.enemyDef));   // (the Bestiary: the expected hero knows the families of the road)
    const ttk = mons.map((m) => m.hp / dps(m)), hit = mons.map((m) => 100 * mobHitFor({ atk: m.atk, atk0: m.atk, level: m.level, role }, m.power, d.rt) * expectedTaken(L) * 1.3 * 10 / d.maxHp);
    res[role] = { ttk: median(ttk), ttkMax: Math.max(...ttk), hitPct: median(hit), dps: median(mons.map(dps)), n: mons.length };
  }
  return res;
}

if (process.argv[1]?.endsWith('fightsim.mjs')) {
  const rows = [];
  if (process.argv.includes('--duel')) { for (const v of variants()) for (const L of LEVELS) for (const role of ROLES) for (const g of GEARS) rows.push({ v: v.id, L, role, gear: g, ...fight(v, L, role, g) }); for (const r of rows) console.log(`${r.v.padEnd(26)} L${String(r.L).padStart(3)} ${r.role.padEnd(5)} ${r.gear.padEnd(8)} kill ${r.ttk.toFixed(1).padStart(6)}s${r.killed ? ' ' : '!'} takes ${r.takenPct.toFixed(0).padStart(5)}% HP deaths ${r.deaths}`); }
  else {
    for (const v of variants()) for (const L of LEVELS) for (const g of GEARS) rows.push(audit(v, L, g));
    if (JSON_OUT) console.log(JSON.stringify(rows));
    else for (const r of rows) { const f = (x) => x ? `${x.ttk.toFixed(1).padStart(6)}s ${x.hitPct.toFixed(1).padStart(5)}%` : '   -        '; console.log(`${r.v.padEnd(24)} L${String(r.L).padStart(3)} ${r.gear.padEnd(8)} HP ${String(r.maxHp).padStart(6)} def ${String(r.def).padStart(4)} | mob ${f(r.mob)} | elite ${f(r.elite)} | boss ${f(r.boss)}`); }
  }
}
