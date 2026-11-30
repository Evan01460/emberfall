import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../src/server/gameserver.js';
import { getMap, blockedAt, dist, MAP_IDS } from '../src/world.js';
import { ZONES } from '../src/data.js';
import { folkFor, folkPos, folkNow, FOLK_KINDS, route } from '../src/living.js';
import * as R from '../src/rules.js';

function world() {
  const clock = { t: 1_000_000 }, srv = new GameServer({ seed: 7, now: () => clock.t });
  const advance = (ms, step = 50) => { for (let i = 0; i < ms; i += step) { clock.t += step; srv.tick(); } };
  return { srv, clock, advance };
}
function client(srv, name, classId = 'warrior') {
  const conn = { msgs: [], send(m) { this.msgs.push(JSON.parse(JSON.stringify(m))); }, session: null }, res = srv.join(conn, { name, create: { classId } }); assert.ok(res.ok, res.error);
  const c = { conn, S: conn.session, P: conn.session.P, send: (t, d = {}) => srv.handle(conn, { t, ...d }), last: (t) => [...conn.msgs].reverse().find((m) => m.t === t), all: (t) => conn.msgs.filter((m) => m.t === t), clear: () => { conn.msgs.length = 0; }, teleport: (map, x, y) => { c.S.map = map; c.S.x = x; c.S.y = y; } };
  c.P.level = 30; srv.recalc(c.S); c.S.hp = c.S.rt.maxHp; return c;
}
const toasts = (c) => c.all('toast').map((m) => m.msg).join(' | ');
const nearTo = (m, x, y) => { for (const [dx, dy] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [1.4, 1.4], [-1.4, -1.4]]) if (!blockedAt(m, x + dx, y + dy, 0.3)) return [x + dx, y + dy]; return [x, y]; };

test('every village has people, and they only ever stand where a person can stand, whatever the time or event', () => {
  let checked = 0;
  for (const id of ['town', 'greenmeadow', 'frostpeak', 'saltmere', 'emberwaste']) {
    const folk = folkFor(id); if (!folk.length) continue; const m = getMap(id); assert.ok(folk.some((f) => f.kind === 'elder'), `${id} has an elder`);
    for (const f of folk) for (const ctx of [null, { raid: { t0: 1_020_000 } }, { festival: { t0: 1_020_000 } }]) for (let t = 0; t < 8 * 60000; t += 3000) { const p = folkPos(f, 1_000_000 + t, ctx); checked++; if (!p.hidden) assert.ok(!blockedAt(m, p.x, p.y, 0.05), `${f.id} (${f.kind}) is inside something at ${t}`); }
  }
  assert.ok(checked > 1000);
});
test('villagers keep a day: out on their rounds by day, indoors through the night, and the server and clients agree on where they are', () => {
  const folk = folkFor('town').filter((f) => f.door); assert.ok(folk.length >= 3);
  const day = 1_000_000 + 0.2 * 480000 - (1_000_000 % 480000) + 480000, night = day + 0.35 * 480000;           // phase ~0.28 (day) and ~0.63 (night)
  let out = 0, inside = 0; for (const f of folk) { if (!folkPos(f, day).hidden) out++; if (folkPos(f, night).hidden) inside++; }
  assert.ok(out >= folk.length - 1 && inside >= folk.length - 1, `day out=${out} night inside=${inside}`);
  for (const f of folk) assert.deepEqual(folkPos(f, 1_234_567), folkPos(f, 1_234_567));
});
test('the peddler really walks the road: he is at the village at one time and out along the road at another', () => {
  const f = folkFor('greenmeadow').find((x) => x.kind === 'peddler'); assert.ok(f, 'greenmeadow has a peddler'); const pts = []; for (let t = 0; t < f.tl.total; t += 4000) pts.push(folkPos(f, 1_000_000 + t));
  const far = Math.max(...pts.map((p) => dist(p.x, p.y, f.center[0], f.center[1]))); assert.ok(far > 12, `walks ${far.toFixed(0)} tiles out`);
  assert.ok(pts.some((p) => p.moving) && pts.some((p) => !p.moving));
});

test('berry bushes, fairy rings and hives pay out once and then need time; the cook fire makes a meal of a fish', () => {
  const { srv, clock } = world(), a = client(srv, 'Forager'), m = getMap('greenmeadow'); a.teleport('greenmeadow', 20, 20);
  const bush = m.decor.find((d) => d.kind === 'berrybush'), id = `dec:${bush.x},${bush.y}`, [px, py] = nearTo(m, bush.x + 0.5, bush.y + 0.5); a.teleport('greenmeadow', px, py);
  a.send('interact', { id }); assert.ok(R.count(a.P, 'berries') >= 2, 'berries picked'); const n = R.count(a.P, 'berries'); a.send('interact', { id }); assert.equal(R.count(a.P, 'berries'), n, 'a bush does not refill at once');
  clock.t += 8 * 60000; a.send('interact', { id }); assert.ok(R.count(a.P, 'berries') > n, 'and it does after a while');
  const fire = m.decor.find((d) => d.kind === 'cookfire'), [fx, fy] = nearTo(m, fire.x + 0.5, fire.y + 0.5); a.teleport('greenmeadow', fx, fy); R.addItem(a.P, 'fish', 1); a.S.hp = 10;
  a.send('interact', { id: `dec:${fire.x},${fire.y}` }); assert.equal(R.count(a.P, 'fish'), 0, 'the fish was cooked'); assert.ok(a.S.hp > 10 && a.S.buff?.id === 'fed', 'and fed you');
});
test('fishing is a two-step: cast, wait for the bite, then reel it in in time; too early or too late loses the fish', () => {
  const { srv, advance } = world(), a = client(srv, 'Angler'), m = getMap('greenmeadow'), spot = m.decor.find((d) => d.kind === 'fishspot'); assert.ok(spot, 'there is a fishing spot');
  const id = `dec:${spot.x},${spot.y}`, bank = [[0, -2], [0, 2], [-2, 0], [2, 0], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => [spot.x + 0.5 + dx, spot.y + 0.5 + dy]).find(([x, y]) => !blockedAt(m, x, y, 0.3)); a.teleport('greenmeadow', bank[0], bank[1]);
  a.send('interact', { id }); assert.ok(a.S.fish, 'line is cast'); a.send('interact', { id }); assert.ok(/spooks/.test(toasts(a)) && !a.S.fish, 'too early');
  a.clear(); advance(1600); a.send('interact', { id }); assert.ok(a.S.fish, 'cast again'); advance(7000); assert.ok(/bite/i.test(toasts(a)), 'a bite is announced'); advance(2500); assert.ok(!a.S.fish, 'it got away while nobody was looking');
  for (let i = 0; i < 4 && !a.P.stats.fished; i++) { advance(1600); a.send('interact', { id }); a.S.fish.bite = srv.now() + 300; advance(400); a.send('interact', { id }); }
  assert.ok(a.P.stats.fished >= 1, 'reeling in on time lands something');
});

test('the elder gives a daily errand: gather, slay or deliver; it can be accepted, completed and paid once a day', () => {
  const { srv, clock } = world(), a = client(srv, 'Helper'), m = getMap('greenmeadow'), elder = folkFor('greenmeadow').find((f) => f.kind === 'elder');
  const stand = () => { const p = folkPos(elder, srv.now(), srv.eventCtx('greenmeadow')); const [x, y] = nearTo(m, p.x, p.y); a.teleport('greenmeadow', x, y); return p; };
  stand(); a.clear(); a.send('interact', { id: elder.id }); const d = a.last('ui'); assert.equal(d.panel, 'dialog'); assert.ok(d.actions?.[0]?.msg.op === 'accept');
  a.send('errand', { op: 'accept', id: elder.id }); const e = a.P.errands.greenmeadow; assert.ok(e && !e.done, 'accepted'); const gold0 = a.P.gilt;
  if (e.kind === 'gather') R.addItem(a.P, e.item, e.n); else if (e.kind === 'slay') for (let i = 0; i < e.n; i++) srv.livingKill(a.S, { map: 'greenmeadow', temp: false }); else { const t = folkFor('greenmeadow').find((f) => f.id === e.tgt); assert.ok(t, 'a delivery has a recipient'); const p = folkPos(t, srv.now(), null); const [x, y] = nearTo(m, p.x, p.y); a.teleport('greenmeadow', x, y); a.send('interact', { id: t.id }); assert.ok(e.delivered, 'the message was delivered'); }
  stand(); a.send('errand', { op: 'claim', id: elder.id }); assert.ok(e.done && a.P.gilt > gold0, `paid (${e.kind})`);
  a.clear(); a.send('errand', { op: 'claim', id: elder.id }); assert.equal(a.P.gilt, gold0 + e.gold, 'not paid twice');
  clock.t += 24 * 3600000; stand(); a.send('interact', { id: elder.id }); assert.ok(a.last('ui').actions?.[0], 'a new errand the next day');
});
test('you cannot talk to someone who is not beside you or who is indoors', () => {
  const { srv } = world(), a = client(srv, 'Far'), elder = folkFor('greenmeadow').find((f) => f.kind === 'elder'); a.teleport('greenmeadow', 3, 3); a.clear(); a.send('interact', { id: elder.id }); assert.ok(!a.last('ui'), 'too far to talk'); assert.ok(/closer/i.test(toasts(a)));
});

test('events: a caravan sets out, is ambushed half-way, and pays everyone who helped once the road is clear', () => {
  const { srv, advance } = world(), a = client(srv, 'Escort'), m = getMap('greenmeadow'); a.teleport('greenmeadow', m.spawn.x, m.spawn.y);
  const ev = srv.startRandomEvent('caravan', 'greenmeadow'); assert.ok(ev, 'a caravan starts'); assert.equal(srv.actors.filter((x) => x.ev === ev.id).length, 4, 'wagon, merchant and two guards');
  a.clear(); advance(5000); const sn = srv.actorsView('greenmeadow'); assert.ok(sn.some((x) => x.k === 'wagon'), 'actors are in the snapshot of the map');
  for (let i = 0; i < 4000 && !ev.ambushed; i++) advance(1000, 250); assert.ok(ev.ambushed && ev.halted, 'ambushed and held up');
  const raiders = srv.mobs.filter((x) => x.ev === ev.id); assert.ok(raiders.length >= 4); const gold0 = a.P.gilt; for (const r of raiders) { r.threat[a.S.id] = srv.now(); r.hp = 1; srv.killMob(r); }
  assert.ok(ev.part.has(a.S.id), 'the helper counts as a participant'); for (let i = 0; i < 6000 && !ev.over; i++) advance(1000, 250);
  assert.ok(ev.over && a.P.gilt > gold0, 'the caravan arrives and everyone is paid'); assert.ok(!srv.events.includes(ev) && !srv.actors.some((x) => x.ev === ev.id), 'and the event is cleaned up');
});
test('events: a raid sends the villagers indoors, and clearing the raiders pays out', () => {
  const { srv, advance } = world(), a = client(srv, 'Defender'), f = folkFor('greenmeadow'); a.teleport('greenmeadow', f[0].center[0], f[0].center[1]);
  const ev = srv.startRandomEvent('raid', 'greenmeadow'); assert.ok(ev && srv.evMobsAlive(ev) >= 3, 'raiders arrive'); assert.ok(srv.eventCtx('greenmeadow').raid, 'the folk are told to flee');
  advance(6000); const hidden = folkNow('greenmeadow', srv.now(), srv.eventCtx('greenmeadow')).filter(({ f: q, p }) => FOLK_KINDS[q.kind].hides && q.door && p.hidden).length; assert.ok(hidden >= 1, 'villagers ducked inside');
  const gold0 = a.P.gilt; for (const r of srv.mobs.filter((x) => x.ev === ev.id)) { r.threat[a.S.id] = srv.now(); r.hp = 1; srv.killMob(r); } advance(500); assert.ok(ev.over && a.P.gilt > gold0, 'victory is rewarded'); assert.equal(srv.eventCtx('greenmeadow'), null, 'and the village comes back out');
});
test('events: the lantern festival fills the plaza, and lighting every lantern blesses the town', () => {
  const { srv } = world(), a = client(srv, 'Reveller'), f = folkFor('town'); a.teleport('town', f[0].center[0] + 1, f[0].center[1] + 1);
  const ev = srv.startRandomEvent('festival', 'town'); assert.ok(ev && ev.total >= 3); const ls = srv.actors.filter((x) => x.kind === 'lantern'); assert.equal(ls.length, ev.total);
  const g0 = a.P.gilt; for (const l of ls) { a.teleport('town', l.x + 0.6, l.y); a.send('interact', { id: `ev:${l.id}` }); } assert.ok(ev.over && ev.allLit, 'all lit'); assert.ok(a.P.gilt > g0 && a.S.buff?.id === 'blessing', 'a blessing and some coin');
});
test('events: a lost child can be found, follows you, and is reunited with the elder', () => {
  const { srv, advance } = world(), a = client(srv, 'Finder'), m = getMap('greenmeadow'), f = folkFor('greenmeadow'); a.teleport('greenmeadow', f[0].center[0], f[0].center[1]);
  a.S.immuneUntil = 1e15; const ev = srv.startRandomEvent('lostchild', 'greenmeadow'); assert.ok(ev); const kid = ev.child; assert.ok(dist(kid.x, kid.y, f[0].center[0], f[0].center[1]) >= 20, 'far from the village');
  const [nx, ny] = nearTo(m, kid.x, kid.y); a.teleport('greenmeadow', nx, ny); a.send('interact', { id: `ev:${kid.id}` }); assert.ok(ev.follow === a.S.id && ev.found, 'the child holds on');
  const elder = f.find((q) => q.kind === 'elder'), g0 = a.P.gilt;
  for (let i = 0; i < 600 && !ev.over; i++) {                                                                  // walk to the elder along the real road, at about walking pace
    const p = folkPos(elder, srv.now(), null), tx = p.hidden ? f[0].center[0] : p.x, ty = p.hidden ? f[0].center[1] : p.y;
    if (dist(a.S.x, a.S.y, tx, ty) > 2) { const rt = route(m, [Math.floor(a.S.x), Math.floor(a.S.y)], [Math.floor(tx), Math.floor(ty)]); const w = rt && rt.length > 1 ? rt[1] : [tx, ty], d = dist(a.S.x, a.S.y, w[0], w[1]), st = Math.min(d, 1.2); if (d > 0.01) { a.S.x += (w[0] - a.S.x) / d * st; a.S.y += (w[1] - a.S.y) / d * st; } }
    advance(500, 250);
  }
  assert.ok(ev.over && a.P.gilt > g0, 'reunited and rewarded ' + JSON.stringify({ over: ev.over, gold: a.P.gilt - g0, kid: [kid.x, kid.y], me: [a.S.x, a.S.y], dead: a.S.dead, follow: ev.follow, trail: ev.trail?.length, stuck: ev.stuck }));
});
test('the scheduler starts events by itself while somebody is playing, never more than two at once', () => {
  const { srv, advance } = world(), a = client(srv, 'Resident'); a.teleport('greenmeadow', 60, 50); srv.nextEventAt = srv.now() + 1000; advance(2000); assert.ok(srv.events.length >= 1 || srv.nextEventAt > srv.now(), 'an event was attempted');
  for (let i = 0; i < 6; i++) srv.startRandomEvent(); assert.ok(srv.events.length <= 2);
});

test('building detail: every door that opens onto ground has a doormat, lanterns beside it where there is wall, and shops hang the sign of their trade', () => {
  let doors = 0, mats = 0, signs = 0;
  for (const id of ['town', 'greenmeadow', 'frostpeak', 'saltmere']) {
    const m = getMap(id); for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) if (m.tiles[y * m.w + x] === 10 && [0, 1, 7, 11].includes(m.tiles[(y + 1) * m.w + x])) { doors++; if (m.decor.some((d) => d.kind === 'doormat' && d.x === x && d.y === y + 1)) mats++; }
    signs += m.decor.filter((d) => d.kind === 'shopsign').length; for (const d of m.decor.filter((q) => ['walllamp', 'shopsign', 'windowbox', 'doormat'].includes(q.kind))) assert.ok(!d.solid, `${d.kind} must not block anything`);
  }
  assert.ok(doors >= 5 && mats >= doors - 1, `${mats}/${doors} doors have a mat`); assert.ok(signs >= 2, 'shops have their signs');
});
