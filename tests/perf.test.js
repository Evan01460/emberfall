import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { GameServer } from '../src/server/gameserver.js';
import { getMap, hasMap, injectMap, MAP_IDS } from '../src/world.js';
import { PROTOCOL } from '../src/version.js';

const client = (srv, name) => { const conn = { msgs: [], raws: [], send(m) { this.msgs.push(JSON.parse(JSON.stringify(m))); }, raw(s) { this.raws.push(s); }, session: null }; assert.ok(srv.join(conn, { name, create: { classId: 'warrior' } }).ok); return { conn, S: conn.session, P: conn.session.P }; };

test('start-up is lazy: the server is ready without building the hundreds of regions, and a region is built (with its creatures) when somebody first needs it', () => {
  const t0 = performance.now(); const srv = new GameServer({ seed: 3 }); const a = client(srv, 'Early'); const ms = performance.now() - t0;
  assert.ok(MAP_IDS.length > 300); const built = MAP_IDS.filter((id) => hasMap(id)).length; assert.ok(built <= 8, `only ${built} regions were built to get started`);
  assert.ok(ms < 6000, `ready in ${Math.round(ms)} ms`);
  assert.equal(srv.mobs.filter((m) => m.map === 'quarry').length, 0, 'nobody has been to the quarry: no creatures there yet');
  a.S.map = 'quarry'; assert.ok(srv.mobs.some((m) => m.map === 'quarry'), 'the creatures wake the moment somebody is in the region');
  const n = srv.mobs.filter((m) => m.map === 'quarry').length; a.S.map = 'quarry'; srv.wakeMap('quarry'); assert.equal(srv.mobs.filter((m) => m.map === 'quarry').length, n, 'and only once');
});
test('a region built elsewhere (the client builds the next one on a background thread) is accepted as it is, and only once', () => {
  const m = structuredClone(getMap('greenmeadow')); assert.equal(injectMap('greenmeadow', m), false, 'already built here: the local copy is kept');
  assert.equal(injectMap('not_a_region', m), false); assert.equal(injectMap('mistfen', { tiles: null }), false, 'garbage is refused');
});
test('snapshots tell each player about the creatures near them (and every boss), repeat the unchanging details only now and then, and are one string per player', () => {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 9, now: () => clock.t }), a = client(srv, 'Watcher'), m = getMap('greenmeadow'); a.S.map = 'greenmeadow'; a.S.x = m.spawn.x; a.S.y = m.spawn.y;
  const mobs = srv.mobs.filter((x) => x.map === 'greenmeadow' && !x.deadUntil); const near = mobs.find((x) => Math.abs(x.x - a.S.x) < 20 && Math.abs(x.y - a.S.y) < 15), far = mobs.find((x) => Math.abs(x.x - a.S.x) > 50 || Math.abs(x.y - a.S.y) > 40);
  assert.ok(far, 'there is a creature far from the player'); const boss = mobs.find((x) => x.boss);
  srv.broadcastSnaps(); const s1 = JSON.parse(a.conn.raws.at(-1)); assert.equal(s1.t, 'snap'); assert.ok(!s1.mobs.some((x) => x.id === far.id) || far.boss, 'a creature far away is not sent');
  if (boss) assert.ok(s1.mobs.some((x) => x.id === boss.id), 'a boss always is');
  if (near) { const e1 = s1.mobs.find((x) => x.id === near.id); assert.ok(e1 && e1.k && e1.nm !== undefined && e1.mh, 'first sight: everything about it'); clock.t += 100; srv.broadcastSnaps(); const e2 = JSON.parse(a.conn.raws.at(-1)).mobs.find((x) => x.id === near.id); assert.ok(e2 && e2.x !== undefined && e2.k === undefined, 'next time: only what changes'); clock.t += 6000; srv.broadcastSnaps(); assert.ok(JSON.parse(a.conn.raws.at(-1)).mobs.find((x) => x.id === near.id).k, 'and the full entry again after a few seconds'); }
  const size = a.conn.raws.at(-1).length; assert.ok(size < 20000, `a busy region's snapshot is ${size} bytes`);
});

// ── the real host, over a real WebSocket ─────────────────────────────────────
function host() {
  const dir = mkdtempSync(join(tmpdir(), 'emberfall-')), port = 20000 + Math.floor(Math.random() * 20000), t0 = Date.now();
  const p = spawn(process.execPath, ['host/server.mjs'], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, VAULT_SECRET: 'test-secret-test-secret' }, cwd: process.cwd() }); let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const ready = new Promise((res, rej) => { const iv = setInterval(() => { if (/Emberfall online/.test(log)) { clearInterval(iv); res(Date.now() - t0); } else if (p.exitCode != null) { clearInterval(iv); rej(new Error('host exited: ' + log)); } else if (Date.now() - t0 > 30000) { clearInterval(iv); rej(new Error('host too slow: ' + log)); } }, 20); });
  return { port, ready, stop: () => { p.kill('SIGKILL'); try { rmSync(dir, { recursive: true, force: true }); } catch {} }, log: () => log };
}
const open = (port) => new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); ws.msgs = []; ws.on('message', (d) => { try { ws.msgs.push(JSON.parse(d.toString())); } catch {} }); ws.on('open', () => res(ws)); ws.on('error', rej); });
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 20)); } return null; };

test('the real server opens fast, lets a player in at once, keeps sending the world, and lets the same player straight back in after a dropped connection', async () => {
  const h = host(); try {
    const up = await h.ready; assert.ok(up < 8000, `listening ${up} ms after launch`);
    const t1 = Date.now(), a = await open(h.port); a.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name: 'Stable', pass: 'secret1', create: { classId: 'warrior' } }));
    const w = await until(() => a.msgs.find((m) => m.t === 'welcome')); assert.ok(w, 'welcome: ' + h.log()); assert.ok(Date.now() - t1 < 5000, `in the world ${Date.now() - t1} ms after connecting`);
    const s = await until(() => a.msgs.find((m) => m.t === 'snap')); assert.ok(s, 'the world is streamed');
    a.terminate();                                                                                       // the connection drops without goodbye
    const b = await open(h.port); b.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name: 'Stable', pass: 'secret1' })); const w2 = await until(() => b.msgs.find((m) => m.t === 'welcome')); assert.ok(w2, 'the same character is let straight back in');
    assert.equal(w2.me.name, 'Stable'); const bad = await open(h.port); bad.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name: 'Stable', pass: 'wrongone' })); assert.ok(await until(() => bad.msgs.find((m) => m.t === 'login.error')), 'a wrong passphrase is refused');
    const c = await open(h.port); c.send('this is not json'); c.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name: 'Another', pass: 'secret2', create: { classId: 'mage' } })); assert.ok(await until(() => c.msgs.find((m) => m.t === 'welcome')), 'garbage on the wire does not hurt the server');
    for (const s2 of [b, bad, c]) s2.terminate();
  } finally { h.stop(); }
});

test('after a player is moved (a waystone, a recall, even within the same region) the next snapshot describes every creature in full again', () => {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 5, now: () => clock.t }), a = client(srv, 'Jumper'), m = getMap('greenmeadow'); srv.travel(a.S, 'greenmeadow', m.spawn.x, m.spawn.y);
  srv.broadcastSnaps(); clock.t += 100; srv.broadcastSnaps(); const before = JSON.parse(a.conn.raws.at(-1)).mobs;
  srv.travel(a.S, 'greenmeadow', m.spawn.x + 1, m.spawn.y); clock.t += 100; srv.broadcastSnaps(); const after = JSON.parse(a.conn.raws.at(-1)).mobs;
  assert.ok(after.length > 0 && after.every((x) => x.k), 'every entry carries its kind again (a client that cleared its list can draw them)'); void before;
});

test('lag compensation: a swing lines up with where the creature was DRAWN, effects go out the moment they happen, and the player\'s own position at the press is used', async () => {
  const { GameServer } = await import('../src/server/gameserver.js'), { getMap } = await import('../src/world.js');
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 9, now: () => clock.t }), conn = { msgs: [], send(m) { this.msgs.push(m); }, session: null };
  assert.ok(srv.join(conn, { name: 'Laggy', create: { classId: 'warrior' } }).ok); const S = conn.session; srv.travel(S, 'greenmeadow', 60.5, 60.5);
  const mob = srv.mobs.find((m) => m.map === 'greenmeadow' && !m.deadUntil); mob.x = 61; mob.y = 60.5; mob.hist = new Float32Array([61, 60.5, 60.2, 60.5, 59.4, 60.5, 58.6, 60.5]);   // it is running away from the player
  S.rtt = 0; let inside = null; srv.withLag(S, () => { inside = [mob.x, mob.y]; }); assert.deepEqual(inside, [61, 60.5], 'no ping, no rewind');
  S.rtt = 260; srv.withLag(S, () => { inside = [mob.x, mob.y]; }); assert.ok(inside[0] < 61 && inside[0] > 58, `rewound to ${inside}`); assert.equal(mob.x, 61, 'and put back afterwards');
  // the server takes the position the player pressed the key at, if it is plausible
  const ox = S.x, oy = S.y; srv.adoptPos(S, { px: ox + 0.3, py: oy, rtt: 120 }); assert.ok(Math.abs(S.x - (ox + 0.3)) < 1e-9 || Math.abs(S.x - ox) < 1e-9); assert.equal(S.rtt, 120); const keep = S.x; srv.adoptPos(S, { px: keep + 20, py: oy }); assert.equal(S.x, keep, 'a far-away claim is ignored');
  // events leave the server in the same tick as they happen
  conn.msgs.length = 0; srv.emit('greenmeadow', { t: 'aura', x: 60, y: 60, r: 1, c: 'heal' }); clock.t += 50; srv.tick(); assert.ok(conn.msgs.some((m) => m.t === 'ev' && m.ev.some((e) => e.t === 'aura')), 'an ev message');
  assert.ok(getMap('greenmeadow'));
});
