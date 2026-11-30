// WORLD EVENTS — short, announced happenings that make a region feel inhabited and give people something to do together:
//   · CARAVAN     a merchant caravan walks the road; bandits ambush it half-way; drive them off and it carries on (rewards for everyone who helped)
//   · RAID        raiders descend on a village; the villagers run for their doors; clear them out
//   · FESTIVAL    the Lantern Festival in Lanternfall: the whole town dances in the plaza and the lanterns wait to be lit
//   · LOST CHILD  a child has wandered off; find them, and lead them home to the elder
// Events own a few "actors" (people and objects that exist only for the event) which are sent along with the snapshot of the map they are in.
import { getMap, dist, blockedAt, reachableFrom } from '../world.js';
import { ZONES, ENEMIES } from '../data.js';
import { GOLD_RATE } from '../economy.js';
import { folkFor, folkPos, folkNow, route, along, routeLength, dirOf } from '../living.js';
import * as R from '../rules.js';

const MIN = 60000, EV_FIRST = 80000;
const TITLES = { caravan: 'Merchant Caravan', raid: 'Raiders at the Gates', festival: 'Lantern Festival', lostchild: 'A Child Is Missing' };

export const eventMethods = {
  initEvents() { this.events = []; this.actors = []; this.nextEventAt = this.now() + EV_FIRST; this.lastEventKind = null; this.actorSeq = 1; this.eventSeq = 1; },
  eventsIn(mapId) { return this.events.filter((e) => e.map === mapId && !e.over).map((e) => ({ id: e.id, kind: e.kind, guard: e.guard ?? '' })); },
  eventCtx(mapId) { let c = null; for (const e of this.events) if (e.map === mapId && !e.over) { if (e.kind === 'raid') (c ??= {}).raid = { t0: e.t0 }; if (e.kind === 'festival') (c ??= {}).festival = { t0: e.t0 }; } return c; },
  announceMap(mapId, title, text) { for (const S of this.sessions.values()) if (S.map === mapId) S.conn.send({ t: 'announce', title, text }); },
  addActor(ev, a) { const act = { id: `ac:${this.actorSeq++}`, ev: ev.id, map: ev.map, x: 0, y: 0, d: 'd', mv: 0, ...a }; this.actors.push(act); return act; },
  openSpot(mapId, cx, cy, r0, r1, tries = 80) { const m = getMap(mapId); for (let i = 0; i < tries; i++) { const a = this.rng.next() * Math.PI * 2, r = this.rng.range(r0, r1), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (x > 3 && y > 3 && x < m.w - 3 && y < m.h - 3 && !blockedAt(m, x, y, 0.45)) return [x, y]; } return null; },

  // ── scheduling ────────────────────────────────────────────────────────────
  tickEvents(nw) {
    if (nw >= this.nextEventAt && this.sessions.size > 0) { this.nextEventAt = nw + (3.5 + this.rng.next() * 3) * MIN; this.startRandomEvent(); }
    for (const ev of this.events) { if (ev.over) continue; const dt = Math.min(0.5, (nw - (ev.last ?? nw)) / 1000); ev.last = nw; this[`tick_${ev.kind}`](ev, nw, dt); if (!ev.over && nw >= ev.until) this.endEvent(ev, false); }
    if (this.events.some((e) => e.over)) { this.events = this.events.filter((e) => !e.over); const live = new Set(this.events.map((e) => e.id)); this.actors = this.actors.filter((a) => live.has(a.ev)); }
  },
  startRandomEvent(kind = null, mapId = null) {
    if (this.events.length >= 2) return null; const maps = [...new Set([...this.sessions.values()].map((S) => S.map))];
    const kinds = kind ? [kind] : ['caravan', 'raid', 'festival', 'lostchild'].filter((k) => k !== this.lastEventKind).sort(() => this.rng.next() - 0.5);
    for (const k of kinds) for (const mp of (mapId ? [mapId] : maps.sort(() => this.rng.next() - 0.5))) { if (this.events.some((e) => e.map === mp && !e.over)) continue; const ev = this[`start_${k}`](mp); if (ev) { this.lastEventKind = k; return ev; } }
    return null;
  },
  mkEvent(kind, map, life, extra = {}) { const ev = { id: `ev${this.eventSeq++}`, kind, map, t0: this.now(), until: this.now() + life, last: this.now(), over: false, part: new Set(), ...extra }; this.events.push(ev); return ev; },
  endEvent(ev, success) { if (ev.over) return; ev.over = true; this.mobs = this.mobs.filter((m) => m.ev !== ev.id || (m.deadUntil && !m.temp)); this[`end_${ev.kind}`]?.(ev, success); },
  // everyone who took part (hit an event creature, helped light a lantern, ...) or stands nearby gets the reward
  rewardEvent(ev, scale = 1, near = null) {
    const z = ZONES[ev.map], L = Math.max(1, z?.lvl ?? 1), who = new Set(); for (const id of ev.part) { const S = this.sessions.get(id); if (S && !S.dead) who.add(S); }
    if (near) for (const S of this.sessions.values()) if (S.map === ev.map && !S.dead && dist(S.x, S.y, near[0], near[1]) < 16) who.add(S);
    for (const S of who) {
      const P = S.P, gold = Math.max(1, Math.round((90 + L * 30) * scale * GOLD_RATE)), xp = Math.round((140 + L * 50) * scale); P.gilt += gold; const ups = R.gainXp(P, xp), got = [`${gold}g`, `${xp} XP`];
      const pool = this.lootFor(ev.map).mats; for (let i = 0; i < 2; i++) { const [id, a, b] = this.rng.pick(pool); const n = this.rng.int(a, b); R.addItem(P, id, n); got.push(`${n}× ${id.replace(/_/g, ' ')}`); }
      P.stats.events = (P.stats.events ?? 0) + 1; this.toast(S, `* ${TITLES[ev.kind]} — thank you! ${got.join(', ')}${ups.length ? ` — LEVEL ${ups.at(-1)}!` : ''}`, 'good'); S.conn.send({ t: 'chest', id: ev.id, name: TITLES[ev.kind], loot: got, rows: [{ k: 'gilt', n: gold }] }); this.afterChange(S);
    }
    return who.size;
  },
  evKill(S, mob) { if (!mob.ev) return; const ev = this.events.find((e) => e.id === mob.ev); if (!ev || ev.over) return; ev.part.add(S.id); ev.killed = (ev.killed ?? 0) + 1; },
  spawnEventMob(ev, x, y, { elite = false, name = null, home = null } = {}) {
    const zone = ZONES[ev.map], mob = this.newMob(ev.map, zone, x, y, false, elite, { temp: true, forceLevel: Math.max(1, zone.lvl) }); mob.ev = ev.id; if (name) mob.name = name; if (home) { mob.hx = home[0]; mob.hy = home[1]; } this.mobs.push(mob); return mob;
  },
  evMobsAlive(ev) { return this.mobs.filter((m) => m.ev === ev.id && !m.deadUntil && m.hp > 0).length; },

  // ── what the client is told ───────────────────────────────────────────────
  eventsView(mapId) {
    const out = [], nw = this.now();
    for (const e of this.events) { if (e.over) continue; if (e.map !== mapId && !(e.kind === 'festival' && mapId === 'town')) continue; out.push({ id: e.id, k: e.kind, ti: TITLES[e.kind], ob: e.obj?.() ?? '', left: Math.max(0, Math.round((e.until - nw) / 1000)), t0: e.t0, x: e.px ?? null, y: e.py ?? null, map: e.map }); }
    return out;
  },
  actorsView(mapId) { return this.actors.filter((a) => a.map === mapId).map((a) => ({ id: a.id, k: a.kind, n: a.name ?? '', x: +a.x.toFixed(2), y: +a.y.toFixed(2), d: a.d, mv: a.mv ? 1 : 0, b: a.bubble && this.now() < a.bubbleUntil ? a.bubble : '', lit: a.lit ? 1 : 0, c: a.col ?? null })); },
  actorSay(a, text, ms = 4500) { a.bubble = text; a.bubbleUntil = this.now() + ms; },

  // ── talking to event actors and to villagers during an event ──────────────
  interactActor(S, id) {
    const a = this.actors.find((x) => x.id === id.slice(3)); if (!a || a.map !== S.map || S.dead) return; if (dist(S.x, S.y, a.x, a.y) > 3) return this.toast(S, 'Move closer.');
    const ev = this.events.find((e) => e.id === a.ev); if (!ev || ev.over) return;
    if (a.kind === 'lantern') return this.lightLantern(S, ev, a);
    if (a.kind === 'child') return this.meetChild(S, ev, a);
    const lines = { trader: ev.halted ? ['Bandits! They came out of nowhere! Please — drive them off and I will make it worth your while!'] : ['Thank you for the escort, friend. The road gets lonelier every year.', 'I carry salt, lamp-oil, and gossip. The gossip is free.'], guard: ev.halted ? ['Hold the line! We cannot leave the wagon!'] : ['Eyes up. This stretch of road has a bad name.'], wagon: ['A heavy wagon, tightly lashed. Whatever is inside smells of cinnamon.'] }[a.kind] ?? ['...'];
    ev.part.add(S.id); S.conn.send({ t: 'ui', panel: 'dialog', name: a.name ?? 'Traveller', icon: '', lines });
  },
  folkEventTalk(S, f, p) {
    const ev = this.events.find((e) => e.map === S.map && !e.over); if (!ev) return false; let lines = null;
    if (ev.kind === 'festival') lines = f.kind === 'elder' ? ['Look at them dance! The lanterns bring luck for a whole year — light them all and the town is blessed.'] : f.kind === 'bard' ? ['Lantern night! The only night I play for free. Mostly.'] : null;
    else if (ev.kind === 'raid') lines = f.kind === 'guard' ? ['Raiders at the edge of the village! Everyone who can fight — to arms!'] : f.kind === 'elder' ? ['They came out of the hills at dawn. Please, drive them off!'] : null;
    else if (ev.kind === 'lostchild' && f.kind === 'elder') lines = ev.found ? ['My grandchild! Bless you, bless you!'] : ['My little one has wandered off again... the hills, I fear. Please, find them, and lead them back to me.'];
    if (!lines) return false; S.conn.send({ t: 'ui', panel: 'dialog', name: f.name, icon: '', lines }); return true;
  },

  // ═══ CARAVAN ═════════════════════════════════════════════════════════════
  start_caravan(mapId) {
    const m = getMap(mapId), z = ZONES[mapId]; if (!m.shape || m.cave || m.dungeon || !z?.enemies?.length || m.portals.length < 2) return null;
    const pa = m.portals[0], pb = m.portals[m.portals.length - 1], tile = (p) => [Math.max(2, Math.min(m.w - 3, Math.floor(p.x + p.w / 2) + (p.x <= 2 ? 6 : p.x >= m.w - 3 ? -6 : 0))), Math.max(2, Math.min(m.h - 3, Math.floor(p.y + p.h / 2) + (p.y <= 2 ? 6 : p.y >= m.h - 3 ? -6 : 0)))];
    const rt = route(m, tile(pa), tile(pb)); if (!rt || rt.length < 2) return null; const len = routeLength(rt); if (len < 40) return null;
    const ev = this.mkEvent('caravan', mapId, 9 * MIN, { rt, len, s: 0, halted: false, ambushed: false, bandits: [], guard: 'A merchant caravan is on the road — and I hear raiders are about.', obj: () => ev.halted ? `Defeat the raiders ambushing the caravan (${this.evMobsAlive(ev)} left)` : ev.ambushed ? 'The caravan moves on — see it safely through' : 'Escort the merchant caravan along the road' });
    ev.parts = [this.addActor(ev, { kind: 'wagon', name: 'Merchant Wagon' }), this.addActor(ev, { kind: 'trader', name: 'Caravan Merchant', cls: 'merchant', col: '#caa24a' }), this.addActor(ev, { kind: 'guard', name: 'Caravan Guard', cls: 'warrior', col: '#6a7a9a' }), this.addActor(ev, { kind: 'guard', name: 'Caravan Guard', cls: 'warrior', col: '#6a7a9a' })];
    this.placeCaravan(ev); this.announceMap(mapId, 'Merchant Caravan', `A merchant caravan sets out along the road through ${m.name}. Raiders have been seen. Keep an eye on it — and be ready.`); return ev;
  },
  placeCaravan(ev) {
    const offs = [[0, 0], [-1.6, 0], [1.9, 0.9], [-2.7, -0.9]], base = along(ev.rt, ev.s), ang = Math.atan2(base.dy, base.dx), nx = -Math.sin(ang), ny = Math.cos(ang);
    ev.parts.forEach((a, i) => { const p = along(ev.rt, Math.max(0, ev.s + offs[i][0])); a.x = p.x + nx * offs[i][1]; a.y = p.y + ny * offs[i][1]; a.d = dirOf(base.dx, base.dy); a.mv = ev.halted ? 0 : 1; }); ev.px = base.x; ev.py = base.y;
  },
  tick_caravan(ev, nw, dt) {
    const m = getMap(ev.map);
    if (!ev.ambushed && ev.s > ev.len * 0.45) {                                                                     // the ambush
      ev.ambushed = ev.halted = true; const base = along(ev.rt, ev.s), n = 4 + Math.min(4, this.sessions.size * 2), bl = Math.hypot(base.dx, base.dy) || 1, ux = base.dx / bl, uy = base.dy / bl;
      for (let i = 0; i < n; i++) { const sp = this.openSpot(ev.map, base.x + ux * 5, base.y + uy * 5, 4, 8); if (sp) { const mob = this.spawnEventMob(ev, sp[0], sp[1], { elite: i === 0, name: i === 0 ? 'Raider Captain' : 'Caravan Raider', home: [base.x, base.y] }); ev.bandits.push(mob.id); } }
      if (!this.evMobsAlive(ev)) ev.halted = false; else this.actorSay(ev.parts[1], 'Bandits! Help us!'); this.announceMap(ev.map, 'Ambush!', 'Raiders have ambushed the caravan! Drive them off!');
    }
    if (ev.halted && this.evMobsAlive(ev) === 0) { ev.halted = false; this.actorSay(ev.parts[1], 'Bless you! On we go!'); this.actorSay(ev.parts[2], 'Clear! Move out!'); }
    if (!ev.halted) ev.s += 1.5 * dt;
    if (ev.s >= ev.len) return this.endEvent(ev, true);
    this.placeCaravan(ev); void m;
  },
  end_caravan(ev, ok) { if (ok) { this.rewardEvent(ev, ev.ambushed ? 1 : 0.4, [ev.px, ev.py]); this.announceMap(ev.map, 'Caravan Arrives', 'The caravan reached its destination safely. The merchants are grateful!'); } else this.announceMap(ev.map, 'Caravan Lost', 'The caravan turned back. Perhaps next time.'); },

  // ═══ RAID ═════════════════════════════════════════════════════════════════
  start_raid(mapId) {
    const f = folkFor(mapId); if (mapId === 'town' || !f.length || !ZONES[mapId]?.enemies?.length) return null; const [cx, cy] = f[0].center, n = 5 + Math.min(5, this.sessions.size * 2);
    const ev = this.mkEvent('raid', mapId, 5 * MIN, { guard: 'Raiders are at the village! Every blade is welcome.', px: cx, py: cy, obj: () => `Drive the raiders out of the village (${this.evMobsAlive(ev)} left)` });
    for (let i = 0; i < n; i++) { const sp = this.openSpot(mapId, cx, cy, 10, 16); if (sp) this.spawnEventMob(ev, sp[0], sp[1], { elite: i === 0, name: i === 0 ? 'Raid Leader' : 'Village Raider', home: [cx + this.rng.range(-3, 3), cy + this.rng.range(-3, 3)] }); }
    if (this.evMobsAlive(ev) < 3) { this.events = this.events.filter((e) => e !== ev); this.mobs = this.mobs.filter((x) => x.ev !== ev.id); return null; }
    this.announceMap(mapId, 'Raiders!', 'Raiders are attacking the village! The villagers have run for cover. Drive them out!'); return ev;
  },
  tick_raid(ev) { if (this.evMobsAlive(ev) === 0) this.endEvent(ev, true); },
  end_raid(ev, ok) { if (ok) { this.rewardEvent(ev, 1.1, [ev.px, ev.py]); this.announceMap(ev.map, 'Village Saved', 'The raiders are gone. The villagers come out of hiding and cheer.'); } else this.announceMap(ev.map, 'The Raiders Withdrew', 'The raiders slipped away with what they could carry.'); },

  // ═══ FESTIVAL ═════════════════════════════════════════════════════════════
  start_festival(mapId) {
    if (mapId !== 'town') return null; const f = folkFor('town'); if (!f.length) return null; const ring = f[0].ring.length ? f[0].ring : [f[0].center], [cx, cy] = f[0].center;
    const ev = this.mkEvent('festival', 'town', 6 * MIN, { px: cx, py: cy, lit: 0, total: Math.min(6, ring.length), guard: 'It is the Lantern Festival! Have you lit a lantern yet?', obj: () => `Light the festival lanterns (${ev.lit}/${ev.total}) — press E beside each` });
    const spots = ring.filter((_, i) => i % Math.max(1, Math.floor(ring.length / ev.total)) === 0).slice(0, ev.total); ev.total = spots.length;
    spots.forEach(([x, y], i) => this.addActor(ev, { kind: 'lantern', name: 'Festival Lantern', x, y, lit: 0, tint: i }));
    this.announceAll('Lantern Festival!', 'Lanternfall is celebrating! Come to the plaza, dance, and light the festival lanterns — the whole town earns a blessing if they all burn.'); return ev;
  },
  lightLantern(S, ev, a) {
    if (a.lit) return this.toast(S, 'This lantern already glows.'); a.lit = 1; ev.lit++; ev.part.add(S.id); const L = 1, g = Math.round(35 * GOLD_RATE * 2); S.P.gilt += g; R.gainXp(S.P, 60 + L * 20);
    this.toast(S, `You light the lantern. A warm glow spreads. (+${g}g)`, 'good'); this.emit(S.map, { t: 'aura', x: a.x, y: a.y, r: 1.6, c: 'heal' }); this.afterChange(S);
    if (ev.lit >= ev.total) { ev.allLit = true; this.endEvent(ev, true); }
  },
  tick_festival() {},
  end_festival(ev, ok) {
    if (!ok) { this.announceMap('town', 'The Festival Ends', 'The last music fades. Some lanterns never got lit this year.'); return; }
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, x = ev.px + Math.cos(a) * 4, y = ev.py + Math.sin(a) * 3.4; this.emit('town', { t: 'aura', x, y, r: 2.2, c: i % 2 ? 'heal' : 'rage' }); }
    const now = this.now(); for (const S of this.sessions.values()) if (S.map === 'town' && !S.dead) { S.buff = { ...(this.buffOf(S) ?? {}), id: 'blessing', until: now + 10 * MIN, dmg: 0.05, regen: 0.003 }; S.conn.send({ t: 'buff', id: 'blessing', ms: 10 * MIN }); this.toast(S, '* The lanterns blaze! Lanternfall is blessed: +5% damage and light regeneration for 10 minutes.', 'secret'); this.afterChange(S); }
    this.rewardEvent(ev, 0.7); this.announceMap('town', 'Festival Blessing', 'Every lantern is lit. The whole town is blessed for the year to come!');
  },

  // ═══ LOST CHILD ═══════════════════════════════════════════════════════════
  start_lostchild(mapId) {
    const f = folkFor(mapId); if (!f.length) return null; const [cx, cy] = f[0].center, sp = this.openSpot(mapId, cx, cy, 24, 42); if (!sp) return null;
    const ev = this.mkEvent('lostchild', mapId, 8 * MIN, { px: sp[0], py: sp[1], found: false, guard: 'The elder\'s grandchild is missing. Search the hills.', obj: () => ev.found ? 'Lead the child back to the village elder' : 'Find the lost child (look beyond the village)' });
    ev.child = this.addActor(ev, { kind: 'child', name: 'Lost Child', cls: 'villager', col: '#c8a060', x: sp[0], y: sp[1] }); ev.home = [cx, cy];
    this.announceMap(mapId, 'A Child Is Missing', 'The elder\'s grandchild has wandered off. Search the surroundings and bring them home.'); return ev;
  },
  meetChild(S, ev, a) {
    if (ev.follow && ev.follow !== S.id && this.sessions.get(ev.follow)?.map === ev.map) return this.toast(S, 'The little one is already holding someone\'s hand.');
    ev.follow = S.id; ev.found = true; ev.part.add(S.id); this.actorSay(a, 'You found me! Take me home?'); S.conn.send({ t: 'ui', panel: 'dialog', name: 'Lost Child', icon: '', lines: ['*sniff* I got lost chasing a butterfly... I want my grandma.', 'Will you walk me home? Stay close!'] });
  },
  tick_lostchild(ev, nw, dt) {
    const a = ev.child; if (!ev.follow) { a.mv = 0; ev.px = a.x; ev.py = a.y; return; }
    const S = this.sessions.get(ev.follow); if (!S || S.map !== ev.map || S.dead) { ev.follow = null; this.actorSay(a, 'Where did you go?'); return; }
    const d = dist(a.x, a.y, S.x, S.y), m = getMap(ev.map);
    if (d > 28) { ev.follow = null; return; }
    // the child follows in your footsteps (a trail of the places you have stood), not in a straight line to you, so it gets round whatever you got round
    const trail = (ev.trail ??= []), lastC = trail.at(-1); if (!lastC || dist(lastC[0], lastC[1], S.x, S.y) > 0.9) trail.push([S.x, S.y]); if (trail.length > 80) trail.shift();
    while (trail.length && dist(a.x, a.y, trail[0][0], trail[0][1]) < 0.7) trail.shift();
    if (d > 1.7) {
      const tg = trail.length ? trail[0] : [S.x, S.y], dd = dist(a.x, a.y, tg[0], tg[1]), sp = Math.min(dd, 3.2 * dt), nx = a.x + (tg[0] - a.x) / (dd || 1) * sp, ny = a.y + (tg[1] - a.y) / (dd || 1) * sp;
      if (!blockedAt(m, nx, ny, 0.3)) { a.x = nx; a.y = ny; ev.stuck = 0; } else if (!blockedAt(m, nx, a.y, 0.3)) a.x = nx; else if (!blockedAt(m, a.x, ny, 0.3)) a.y = ny; else if ((ev.stuck = (ev.stuck ?? 0) + dt) > 2.5 && trail.length) { a.x = trail[0][0]; a.y = trail[0][1]; ev.stuck = 0; }   // wedged: hurries along to the next footstep
      a.d = dirOf(tg[0] - a.x, tg[1] - a.y); a.mv = 1;
    } else a.mv = 0;
    ev.px = a.x; ev.py = a.y; const el = folkNow(ev.map, nw, null).find((q) => q.f.kind === 'elder'), tgt = el && !el.p.hidden ? [el.p.x, el.p.y] : ev.home;
    if (dist(a.x, a.y, tgt[0], tgt[1]) < 3.5) { this.actorSay(a, 'Grandma! I missed you!', 6000); this.endEvent(ev, true); }
  },
  end_lostchild(ev, ok) { if (ok) { this.rewardEvent(ev, 1, [ev.px, ev.py]); this.announceMap(ev.map, 'Reunited', 'The child is home safe. The elder weeps with joy.'); } else this.announceMap(ev.map, 'The Child Found Its Own Way', 'The little one wandered home by themselves, muddy and unrepentant.'); },
};
