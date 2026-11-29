// Per-skill balance check: every skill a class can use, measured in the real server loop at the level it unlocks.
//   node tools/skillbalance.mjs [seconds=24]       -> prints a table and flags outliers
// For each skill we run the class with ONLY that skill, spammed on cooldown with unlimited mana, against a stunned target dummy (1 target, and 5
// clustered targets); its damage per cast and per second of cooldown is compared with the other skills unlocked at similar levels, and with the class's
// own basic-attack DPS at that level (measured separately). Mana cost and cooldown are reported separately (sustain = mana burned per second).
import { GameServer } from '../src/server/gameserver.js';
import { CLASSES, SKILLS } from '../src/data.js';
const MINDUR = (+(process.argv[2] ?? 12)) * 1000, ONLY = process.argv[3] ?? null;
const BASE = ['warrior', 'mage', 'archer', 'blacksmith', 'alchemist', 'merchant'];
function run(cid, level, skillId, targets, asc = null, DUR = MINDUR, basic = true) {
  const clock = { t: 1_000_000 }; const srv = new GameServer({ seed: 5, now: () => clock.t }); const conn = { msgs: [], send() {}, session: null };
  srv.join(conn, { name: 'Tester', create: { classId: BASE.includes(cid) ? cid : 'warrior' } }); const S = conn.session, P = S.P;
  P.classId = cid; P.level = level; P.asc = asc; P.learned = skillId ? [skillId] : []; P.loadout = [skillId ?? null, null, null, null]; srv.recalc(S);
  S.hp = S.rt.maxHp; S.mp = S.rt.maxMp; S.immuneUntil = 1e12;
  const A = { map: 'quarry', x: 38.5, y: 21.5 }; S.map = A.map; S.x = A.x; S.y = A.y; srv.mobs = srv.mobs.filter((m) => m.map !== A.map);
  const mobs = [], pts = targets === 1 ? [[1.4, 0]] : [[1.4, 0], [2.4, 1.2], [2.4, -1.2], [3.4, 0], [1.6, 1.8]];
  for (const [dx, dy] of pts) { const m = { id: srv.nextEnt++, map: A.map, x: A.x + dx, y: A.y + dy, hx: A.x + dx, hy: A.y + dy, boss: false, elite: false, deadUntil: 0, temp: true, forceKey: 'rock_hound', forceLevel: level }; srv.rollMob(m, { lvl: level, enemies: ['rock_hound'] }); m.maxHp = m.hp = 1e12; m.stunUntil = 1e12; m.x = A.x + dx; m.y = A.y + dy; srv.mobs.push(m); mobs.push(m); }
  let dmg = 0, heal = 0; const oe = srv.emit.bind(srv); srv.emit = (map, e) => { if (e.t === 'dmg' && (e.k === 'mob' || e.k === 'crit')) dmg += e.v; else if (e.t === 'dmg' && e.k === 'heal') heal += e.v; return oe(map, e); };
  const hp0 = mobs.reduce((a, m) => a + m.hp, 0), tgt = mobs[0], sk = SKILLS[skillId]; let casts = 0, mpUsed = 0;
  for (let t = 0; t < DUR; t += 50) {
    clock.t += 50; S.stunUntil = 0; S.dashLock = 0; S.hp = S.rt.maxHp; S.x = A.x; S.y = A.y; const mpBefore = S.mp; S.mp = S.rt.maxMp;
    if (sk && (S.cds[sk.id] ?? 0) <= clock.t) { srv.handle(conn, { t: 'skill', i: 0, a: 0, tx: tgt.x, ty: tgt.y }); if ((S.cds[sk.id] ?? 0) > clock.t) { casts++; mpUsed += S.rt.maxMp - S.mp; } }
    if (basic) srv.handle(conn, { t: 'atk', a: 0, tx: tgt.x, ty: tgt.y });
    srv.tick(); void mpBefore;
  }
  const real = hp0 - mobs.reduce((a, m) => a + m.hp, 0);
  return { dps: Math.max(dmg, real) / (DUR / 1000), heal: heal / (DUR / 1000), casts, mpUsed, maxMp: S.rt.maxMp, maxHp: S.rt.maxHp };
}
const rows = [], baseCache = {}, t0 = Date.now();
for (const sk of Object.values(SKILLS)) {
  const cid = sk.cls?.[0]; if (!cid || !CLASSES[cid]) continue; if (ONLY && !ONLY.split(',').some((o) => o === cid || o === sk.path || o === sk.id)) continue;
  const L = Math.max(1, sk.src === 'tome' || sk.src === 'hidden' ? 20 : (sk.lv?.[cid] ?? sk.lvl ?? 1)), asc = sk.path ? { path: sk.path, ...(sk.mastery ? { mastery: sk.mastery } : {}) } : null;
  const DUR = Math.min(70000, Math.max(MINDUR, (sk.cd ?? 0) + 5000)), bk = `${cid}:${L}:${asc?.path ?? ''}:${DUR}`;
  baseCache[bk] ??= { 1: run(cid, L, null, 1, asc, DUR).dps, 5: run(cid, L, null, 5, asc, DUR).dps };
  const a = run(cid, L, sk.id, 1, asc, DUR, false), b = run(cid, L, sk.id, 5, asc, DUR, false), base = baseCache[bk];   // the skill ALONE (no basic attacks): its own gross damage
  const extra1 = a.dps, extra5 = b.dps, cdS = Math.max(0.5, (sk.cd ?? 0) / 1000), per1 = a.casts ? extra1 * (DUR / 1000) / a.casts : 0, per5 = b.casts ? extra5 * (DUR / 1000) / b.casts : 0;
  rows.push({ cid, kind: CLASSES[cid].mythic ? 'mythic' : CLASSES[cid].hidden ? 'hidden' : 'base', src: sk.src, path: sk.path ?? null, id: sk.id, name: sk.name, k: sk.kind, L, mp: sk.mp ?? 0, cd: (sk.cd ?? 0) / 1000, casts: a.casts,
    x1: base[1] > 0 ? per1 / cdS / base[1] : 0, x5: base[5] > 0 ? per5 / cdS / base[5] : 0, per1: Math.round(per1), per5: Math.round(per5), secs1: base[1] > 0 ? +(per1 / base[1]).toFixed(1) : 0, dps1: Math.round(extra1), dps5: Math.round(extra5), base1: Math.round(base[1]), heal: Math.round(a.heal), mpps: +(a.mpUsed / (DUR / 1000)).toFixed(1), pool: a.maxMp, hp: a.maxHp });
  if (rows.length % 25 === 0) console.error(rows.length, Math.round((Date.now() - t0) / 1000) + 's');
}
import { writeFileSync } from 'node:fs'; writeFileSync(process.env.OUT ?? 'skillbalance.json', JSON.stringify(rows));
console.log(rows.length, 'skill rows');
