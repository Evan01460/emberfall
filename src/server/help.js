// HELP REQUESTS — somebody in a village needs a hand, and you go and do something about it.
//
// Every half hour a different villager in each village has a problem (the same few people for everyone: walk through a village and the ones who
// need help have a yellow "!" over their head). Talk to one and you hear what is wrong. If you say yes, it becomes YOUR request (nobody else
// sees the objects it puts out in the world, and nothing is announced to anyone), you go and do it, and then you walk back and tell them:
//
//   lostitem   something was dropped out in the wilds       find it (a glinting satchel lies where it fell) and bring it back
//   lostpet    an animal slipped its pen                    find it, coax it, and walk it home (it follows your footsteps)
//   rescue     a relative went out and did not come back    find them, deal with whatever has them pinned down, and bring word home
//   pests      the local beasts are into the stores         thin out a number of one kind of creature near the village
//   gather     the village is short of something            bring them so many of it
//   deliver    a parcel for somebody else in the village    find that person and hand it over, then report back
//
// Rewards are gilt, experience and a few materials of the region. One request at a time; it lapses after 50 minutes. Where everyone stands and who
// needs help is a pure function of the clock and the map, so a villager only counts as "needing help" while you are standing next to them.
import { getMap, dist, blockedAt, reachableFrom } from '../world.js';
import { ZONES, ENEMIES, ITEMS, NODE_TYPES } from '../data.js';
import { GOLD_RATE } from '../economy.js';
import { folkFor, folkById, folkPos, dirOf } from '../living.js';
import * as R from '../rules.js';
import { activityXp } from '../units.js';

const MIN = 60000, SLOT_MS = 30 * MIN, LIFE_MS = 50 * MIN;
const mixh = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const strSeed = (s) => { let h = 7; for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) | 0; return Math.abs(h); };
const GATHER_ITEMS = ['herb', 'hide', 'berries', 'fish', 'honey', 'coal'];
const ELIGIBLE = new Set(['villager', 'child', 'guard']);
const KINDS = { child: ['lostpet', 'lostitem', 'gather'], guard: ['pests', 'rescue', 'deliver'], villager: ['lostitem', 'gather', 'pests', 'deliver', 'rescue', 'lostpet'] };
const LABELS = ['satchel', 'locket', 'lantern', 'ledger', 'wedding ring', 'tool-pouch', 'hunting horn'];
const PETS = [['Biscuit', 'rabbit'], ['Pip', 'rabbit'], ['Moss', 'deer'], ['Clover', 'deer'], ['Nutmeg', 'rabbit'], ['Bramble', 'deer']];
const RELATIVES = ['brother', 'sister', 'father', 'uncle', 'cousin', 'old friend'];
const TRAVELLERS = ['Tam', 'Orla', 'Fenwick', 'Brigid', 'Hale', 'Cora'];
const MULT = { lostitem: 1.1, lostpet: 1.25, rescue: 1.9, pests: 1.2, gather: 0.9, deliver: 0.8 };
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const plural = (n) => (/(s|x|ch|sh)$/i.test(n) ? `${n}es` : /[^aeiou]y$/i.test(n) ? `${n.slice(0, -1)}ies` : /(lf|fe)$/i.test(n) ? n.replace(/fe?$/i, 'ves') : `${n}s`);
const compass = (dx, dy) => COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];

// who needs help in a village during a given half hour (deterministic, one or two people)
const helperCache = new Map();
export function helperIds(mapId, slot) {
  const key = `${mapId}/${slot}`; let v = helperCache.get(key); if (v) return v;
  const folk = folkFor(mapId).filter((f) => ELIGIBLE.has(f.kind)), sd = strSeed(mapId);
  v = folk.length ? folk.map((f, i) => ({ id: f.id, k: mixh(f.seed ?? i, slot, sd) })).sort((a, b) => a.k - b.k).slice(0, Math.min(folk.length, 1 + (mixh(sd, slot, 1) < 0.45 ? 1 : 0))).map((o) => o.id) : [];
  if (helperCache.size > 500) helperCache.clear(); helperCache.set(key, v); return v;
}

export const helpMethods = {
  initHelp() { this.actors = []; this.actorSeq = 1; },
  helpSlot(nw = this.now()) { return Math.floor(nw / SLOT_MS); },
  helpDone(P, f, slot) { return !!P.helpDone?.[`${f.id}:${slot}`]; },

  // ── what is being asked (the same for everybody, from the villager, the map and the half hour) ─────────────────────────────────────────────────
  helpOffer(mapId, f, slot) {
    const r = (k) => mixh(strSeed(f.id), slot, k), z = ZONES[mapId] ?? { lvl: 1, enemies: [] }, L = Math.max(1, z.lvl), m = getMap(mapId), folk = folkFor(mapId);
    const list = KINDS[f.kind] ?? KINDS.villager; let kind = list[Math.floor(r(1) * list.length)];
    const o = { id: `${f.id}:${slot}`, folk: f.id, name: f.name, map: mapId, slot, L, kind };
    const center = folk[0]?.center ?? [m.w / 2, m.h / 2];
    const place = () => {                                                    // somewhere out in the wilds that can be walked to from the village
      const open = reachableFrom(m, Math.floor(center[0]), Math.floor(center[1]));
      for (let i = 0; i < 160; i++) { const a = mixh(strSeed(o.id), i, 11) * Math.PI * 2, d = 15 + mixh(strSeed(o.id), i, 12) * 20, x = center[0] + Math.cos(a) * d, y = center[1] + Math.sin(a) * d;
        if (x < 4 || y < 4 || x > m.w - 4 || y > m.h - 4 || blockedAt(m, x, y, 0.5) || !open[Math.floor(y) * m.w + Math.floor(x)] || m.portals.some((p) => dist(x, y, p.x + p.w / 2, p.y + p.h / 2) < 7)) continue; return [+x.toFixed(2), +y.toFixed(2)]; }
      return null;
    };
    if (kind === 'pests') { const pool = (z.enemies ?? []).filter((k) => ENEMIES[k] && !ENEMIES[k].boss); if (!pool.length) kind = 'gather'; else { o.mk = pool[Math.floor(r(2) * pool.length)]; o.n = 4 + Math.floor(r(3) * 4); } }
    if (kind === 'deliver') { const t = folk.filter((q) => q.id !== f.id).sort((a, b) => mixh(a.seed ?? 0, slot, 5) - mixh(b.seed ?? 0, slot, 5))[0]; if (!t) kind = 'gather'; else { o.tgt = t.id; o.tgtName = t.name; } }
    if (kind === 'lostitem' || kind === 'lostpet' || kind === 'rescue') { const sp = place(); if (!sp) kind = 'gather'; else { o.x = sp[0]; o.y = sp[1]; o.dir = compass(sp[0] - center[0], sp[1] - center[1]); o.far = Math.round(dist(sp[0], sp[1], center[0], center[1])); } }
    if (kind === 'gather') { const nodes = [...new Set(m.points.filter((p) => p.kind === 'node').map((p) => NODE_TYPES[p.node]?.item).filter(Boolean))], pool = nodes.length ? nodes : GATHER_ITEMS; o.item = pool[Math.floor(r(4) * pool.length)]; o.n = 3 + Math.floor(r(5) * 4); }
    if (kind === 'lostitem') o.label = LABELS[Math.floor(r(6) * LABELS.length)];
    if (kind === 'lostpet') { const [nm, sp] = PETS[Math.floor(r(7) * PETS.length)]; o.pet = nm; o.species = sp; }
    if (kind === 'rescue') { o.rel = RELATIVES[Math.floor(r(8) * RELATIVES.length)]; o.who = TRAVELLERS[Math.floor(r(9) * TRAVELLERS.length)]; o.guards = 3 + Math.floor(r(10) * 2); }
    o.kind = kind; o.gold = Math.max(1, Math.round((45 + L * 14) * (MULT[kind] ?? 1) * GOLD_RATE)); o.xp = activityXp(L, 7 * (MULT[kind] ?? 1));
    return o;
  },
  helpText(o) {
    switch (o.kind) {
      case 'lostitem': return `I lost my ${o.label} out in the wilds. It must have dropped somewhere ${o.dir} of here, a good ${o.far} paces out. It was my mother's. Would you look for it?`;
      case 'lostpet': return `${o.pet} has run off again! My ${o.species} slipped its pen and went ${o.dir}. If you can find it and walk it home, I would be so grateful.`;
      case 'rescue': return `My ${o.rel} ${o.who} went out ${o.dir} of here this morning and has not come back. I fear bandits. Please — find them and see them safe.`;
      case 'pests': return `${plural(ENEMIES[o.mk]?.name ?? 'Beast')} keep getting into our stores. Could you thin out ${o.n} of them around the village?`;
      case 'gather': return `We are short of ${ITEMS[o.item]?.n ?? o.item} and I cannot leave my post. Could you bring me ${o.n} of it?`;
      default: return `Could you take a parcel to ${o.tgtName}? I would go myself but I cannot leave. Just hand it over, then come back and tell me it is done.`;
    }
  },
  helpGoal(P, h) {                                                        // what the player is told to do right now
    if (this.helpIsReady(P, h)) return `Go back to ${h.name} and tell them.`;
    switch (h.kind) {
      case 'lostitem': return `Find ${h.name}'s lost ${h.label}, out ${h.dir} of the village.`;
      case 'lostpet': return h.following ? `Walk ${h.pet} home to ${h.name}.` : `Find ${h.pet} (${h.dir} of the village) and coax it to follow you.`;
      case 'rescue': return h.cleared ? `Free ${h.who}.` : `Find ${h.who}, ${h.dir} of the village, and deal with the bandits.`;
      case 'pests': return `Slay ${h.n - Math.min(h.n, h.prog ?? 0)} more ${plural(ENEMIES[h.mk]?.name ?? 'beast')} (${Math.min(h.n, h.prog ?? 0)}/${h.n}).`;
      case 'gather': return `Collect ${h.n} ${ITEMS[h.item]?.n ?? h.item} (${Math.min(h.n, R.count(P, h.item))}/${h.n}).`;
      default: return h.delivered ? `Go back to ${h.name}.` : `Hand the parcel to ${h.tgtName}.`;
    }
  },
  helpIsReady(P, h) {
    if (h.kind === 'gather') return R.count(P, h.item) >= h.n;
    if (h.ready) return true;
    if (h.kind === 'gather') return R.count(P, h.item) >= h.n;
    if (h.kind === 'pests') return (h.prog ?? 0) >= h.n;
    if (h.kind === 'deliver') return !!h.delivered;
    return false;
  },

  // ── talking to a villager ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  helpTalk(S, f) {
    const P = S.P, h = P.help, slot = this.helpSlot(), nm = f.name;
    const send = (lines, actions) => S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines, ...(actions ? { actions } : {}) });
    if (h && h.folk === f.id) {
      if (this.helpIsReady(P, h)) { send(['You did it! I do not know how to thank you.', 'Please — take this.'], [{ label: `Claim: ${h.gold}g and ${h.xp} XP`, msg: { t: 'help', op: 'claim', id: f.id } }]); return true; }
      send([`Any luck? ${this.helpText(h)}`, `(${this.helpGoal(P, h)})`], [{ label: 'I cannot do this after all', msg: { t: 'help', op: 'abandon', id: f.id } }]); return true;
    }
    if (!helperIds(S.map, slot).includes(f.id) || this.helpDone(P, f, slot)) return false;
    const o = this.helpOffer(S.map, f, slot);
    if (h) { send([this.helpText(o), `(You are already helping ${h.name}. Finish that first, and come back.)`]); return true; }
    send([this.helpText(o), `They will give ${o.gold} gilt and ${o.xp} experience, and whatever the village can spare.`], [{ label: 'I will help', msg: { t: 'help', op: 'accept', id: f.id } }, { label: 'Not now', msg: { t: 'help', op: 'close', id: f.id } }]);
    return true;
  },
  on_help(S, m) {
    const f = folkById(m.id); if (!f || f.map !== S.map || S.dead) return; const p = folkPos(f, this.now(), null);
    if (p.hidden || dist(S.x, S.y, p.x, p.y) > 3.8) return this.toast(S, 'Move closer.');
    const P = S.P, h = P.help, slot = this.helpSlot();
    if (m.op === 'accept') {
      if (h || !helperIds(S.map, slot).includes(f.id) || this.helpDone(P, f, slot)) return;
      const o = this.helpOffer(S.map, f, slot); P.help = { ...o, until: this.now() + LIFE_MS, ready: false, prog: 0, found: false, following: false, delivered: false, gk: 0, cleared: false };
      this.toast(S, `Request accepted: ${this.helpGoal(P, P.help)}`, 'secret'); S.hqDirty = true; this.ensureHelpActors(S); return this.afterChange(S);
    }
    if (!h || h.folk !== f.id) return;
    if (m.op === 'abandon') { this.endHelp(S, false, 'You let the request go.'); return this.afterChange(S); }
    if (m.op === 'claim') {
      if (!this.helpIsReady(P, h)) return this.toast(S, 'Not yet.', 'bad');
      if (h.kind === 'gather') R.removeItem(P, h.item, h.n);
      P.gilt += h.gold; const ups = R.gainXp(P, h.xp), got = [`${h.gold}g`, `${h.xp} XP`], pool = this.lootFor?.(h.map)?.mats ?? [];
      for (let i = 0; i < 2 && pool.length; i++) { const [id, a, b] = this.rng.pick(pool); const n = this.rng.int(a, b); R.addItem(P, id, n); got.push(`${n}x ${ITEMS[id]?.n ?? id}`); }
      P.stats.helped = (P.stats.helped ?? 0) + 1; (P.helpDone ??= {})[`${h.folk}:${h.slot}`] = 1; for (const k of Object.keys(P.helpDone)) if (+k.split(':').pop() < this.helpSlot() - 2) delete P.helpDone[k];
      this.endHelp(S, true, `${h.name} thanks you: ${got.join(', ')}.${ups.length ? ` LEVEL ${ups.at(-1)}!` : ''}`); return this.afterChange(S);
    }
  },
  endHelp(S, done, msg) {
    const h = S.P.help; if (!h) return; this.actors = this.actors.filter((a) => a.req !== h.id || a.owner !== S.id);
    this.mobs = this.mobs.filter((x) => x.hq !== h.id || x.hqo !== S.id); S.P.help = null; S.hqDirty = true; S.hqNull = true; this.toast(S, msg, done ? 'good' : '');
  },

  // ── things the request puts out in the world ───────────────────────────────────────────────────────────────────────────────────────────────────
  actorFor(S, req) { return this.actors.find((a) => a.owner === S.id && a.req === req); },
  ensureHelpActors(S) {
    const h = S.P.help; if (!h || h.map !== S.map || S.dead) return; const m = getMap(h.map);
    if (h.kind === 'lostitem' && !h.found && !this.actorFor(S, h.id)) this.actors.push({ id: `ac:${this.actorSeq++}`, owner: S.id, req: h.id, map: h.map, kind: 'sack', name: `Lost ${h.label}`, x: h.x, y: h.y, d: 'd', mv: 0 });
    if (h.kind === 'lostpet' && !h.ready && !this.actorFor(S, h.id)) this.actors.push({ id: `ac:${this.actorSeq++}`, owner: S.id, req: h.id, map: h.map, kind: 'pet', species: h.species, name: h.pet, x: h.x, y: h.y, d: 'd', mv: 0 });
    if (h.kind === 'rescue' && !h.found) {
      if (!this.actorFor(S, h.id)) this.actors.push({ id: `ac:${this.actorSeq++}`, owner: S.id, req: h.id, map: h.map, kind: 'traveller', name: h.who, x: h.x, y: h.y, d: 'd', mv: 0 });
      const alive = this.mobs.filter((x) => x.hq === h.id && x.hqo === S.id && !x.deadUntil && x.hp > 0).length, z = ZONES[h.map];
      if (!h.cleared && !alive && z) for (let i = 0; i < h.guards - h.gk; i++) {
        for (let t = 0; t < 30; t++) { const a = this.rng.next() * Math.PI * 2, r = 2.4 + this.rng.next() * 2.6, x = h.x + Math.cos(a) * r, y = h.y + Math.sin(a) * r; if (blockedAt(m, x, y, 0.45)) continue;
          const mob = this.newMob(h.map, z, x, y, false, i === 0, { temp: true, forceLevel: Math.max(1, z.lvl) }); mob.hq = h.id; mob.hqo = S.id; mob.hx = h.x; mob.hy = h.y; mob.name = i === 0 ? 'Bandit Leader' : 'Bandit'; this.mobs.push(mob); break; }
      }
    }
  },
  interactActor(S, id) {
    const a = this.actors.find((x) => x.id === String(id).slice(3)); if (!a || a.owner !== S.id || a.map !== S.map || S.dead) return; if (dist(S.x, S.y, a.x, a.y) > 3) return this.toast(S, 'Move closer.');
    const h = S.P.help; if (!h || h.id !== a.req) return;
    if (a.kind === 'sack') { h.found = true; h.ready = true; this.actors = this.actors.filter((x) => x !== a); S.hqDirty = true; this.emit(S.map, { t: 'chest', id: a.id, x: a.x, y: a.y }); this.toast(S, `You pick up ${h.name}'s ${h.label}. Take it back to them.`, 'secret'); return this.afterChange(S); }
    if (a.kind === 'pet') { if (h.following) return this.toast(S, `${h.pet} is already trotting after you.`); h.following = true; S.hqDirty = true; this.helpSay(a, '*sniff* ...'); this.toast(S, `${h.pet} lets you pick it up and then trots at your heels. Walk it home.`, 'secret'); return; }
    if (a.kind === 'traveller') {
      const guards = this.mobs.filter((x) => x.hq === h.id && x.hqo === S.id && !x.deadUntil && x.hp > 0).length;
      if (guards) { this.helpSay(a, 'Behind you! Watch out!'); return this.toast(S, `${a.name} is pinned down. Deal with the bandits first!`, 'bad'); }
      h.found = h.ready = true; h.cleared = true; S.hqDirty = true; this.helpSay(a, 'Thank you! I will make my own way back.'); this.actors = this.actors.filter((x) => x !== a);
      this.toast(S, `${a.name} is safe. Tell ${h.name}.`, 'secret'); S.conn.send({ t: 'ui', panel: 'dialog', name: a.name, icon: '', lines: ['Thank the stars. They had me cornered since morning.', `Tell ${h.name} I am fine, and I am on my way. Go on — they will be worried.`] }); return this.afterChange(S);
    }
  },
  helpSay(a, text, ms = 4000) { a.bubble = text; a.bubbleUntil = this.now() + ms; },
  helpKill(S, mob) {                                                      // called for every kill (see livingKill)
    for (const T of this.sessions.values()) {
      const h = T.P.help; if (!h) continue;
      if (h.kind === 'pests' && !h.ready && T.map === h.map && mob.map === h.map && mob.key === h.mk && !mob.temp && (T === S || dist(T.x, T.y, mob.x, mob.y) < 14)) { h.prog = (h.prog ?? 0) + 1; T.hqDirty = true; this.toast(T, `Request: ${Math.min(h.prog, h.n)}/${h.n} ${ENEMIES[h.mk]?.name ?? 'beasts'}.`); if (h.prog === h.n) this.toast(T, `Request: enough! Go back to ${h.name}.`, 'secret'); }
      if (h.kind === 'rescue' && mob.hq === h.id && mob.hqo === T.id) { h.gk = (h.gk ?? 0) + 1; T.hqDirty = true; if (!this.mobs.some((x) => x !== mob && x.hq === h.id && !x.deadUntil && x.hp > 0)) { h.cleared = true; this.toast(T, `The bandits are down. Free ${h.who}!`, 'secret'); } }
    }
  },
  deliverHelp(S, f) {                                                     // handing a parcel over
    const h = S.P.help; if (h && h.kind === 'deliver' && !h.delivered && h.tgt === f.id) { h.delivered = true; h.ready = true; S.hqDirty = true; this.toast(S, `${f.name} takes the parcel with thanks. (Go back to ${h.name}.)`, 'secret'); this.afterChange(S); }
  },

  // ── upkeep ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  tickHelp(nw, dt = 0.05) {
    if (this.actors.length) { const live = new Set([...this.sessions.values()].map((S) => S.id)); const n = this.actors.length; this.actors = this.actors.filter((a) => live.has(a.owner)); if (this.actors.length !== n) this.mobs = this.mobs.filter((x) => !x.hq || live.has(x.hqo)); }
    for (const S of this.sessions.values()) {
      const h = S.P.help; if (!h) continue;
      if (nw > h.until) { this.endHelp(S, false, `${h.name}'s request has lapsed. They found another way.`); continue; }
      if (h.kind === 'gather') { const ok = R.count(S.P, h.item) >= h.n; if (ok !== !!h.have) { h.have = ok; S.hqDirty = true; if (ok) this.toast(S, `You have everything. Take it to ${h.name}.`, 'secret'); } }
      if (h.map !== S.map) continue; if (!(S.helpEnsured && nw - S.helpEnsured < 1500)) { S.helpEnsured = nw; this.ensureHelpActors(S); }
      if (h.kind === 'lostpet' && h.following && !h.ready) this.tickPet(S, h, nw, dt);
    }
  },
  tickPet(S, h, nw, dt) {                                                 // the animal follows in your footsteps (a trail of the places you stood), so it gets round whatever you got round
    const a = this.actorFor(S, h.id); if (!a || S.dead) return; const m = getMap(h.map), d = dist(a.x, a.y, S.x, S.y);
    if (d > 30) { h.following = false; a.mv = 0; S.hqDirty = true; return; }
    const trail = (a.trail ??= []), last = trail.at(-1); if (!last || dist(last[0], last[1], S.x, S.y) > 0.9) trail.push([S.x, S.y]); if (trail.length > 80) trail.shift();
    while (trail.length && dist(a.x, a.y, trail[0][0], trail[0][1]) < 0.7) trail.shift();
    if (d > 1.8) {
      const tg = trail.length ? trail[0] : [S.x, S.y], dd = dist(a.x, a.y, tg[0], tg[1]), sp = Math.min(dd, 3.6 * dt), nx = a.x + (tg[0] - a.x) / (dd || 1) * sp, ny = a.y + (tg[1] - a.y) / (dd || 1) * sp;
      const ox = a.x, oy = a.y;
      if (!blockedAt(m, nx, ny, 0.3)) { a.x = nx; a.y = ny; } else if (!blockedAt(m, nx, a.y, 0.3)) a.x = nx; else if (!blockedAt(m, a.x, ny, 0.3)) a.y = ny;
      if (Math.hypot(a.x - ox, a.y - oy) < sp * 0.5) { if ((a.stuck = (a.stuck ?? 0) + dt) > 1.2 && trail.length) { a.x = trail[0][0]; a.y = trail[0][1]; a.stuck = 0; } } else a.stuck = 0;   // wedged on a corner: hurries along to the next footstep
      a.d = dirOf(tg[0] - a.x, tg[1] - a.y); a.mv = 1;
    } else a.mv = 0;
    const f = folkById(h.folk), p = f ? folkPos(f, nw, null) : null, home = p && !p.hidden ? [p.x, p.y] : null;
    if (home && dist(a.x, a.y, home[0], home[1]) < 3.6) { this.helpSay(a, '*happy squeak*', 5000); h.ready = true; h.following = false; S.hqDirty = true; this.actors = this.actors.filter((x) => x !== a); this.toast(S, `${h.pet} is home! Tell ${h.name}.`, 'secret'); }
  },

  // ── what the client is told ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  helpSnap(S, nw) {
    const P = S.P, h = P.help, out = { ac: this.actors.filter((a) => a.owner === S.id && a.map === S.map).map((a) => ({ id: a.id, k: a.kind, sp: a.species ?? '', n: a.name ?? '', x: +a.x.toFixed(2), y: +a.y.toFixed(2), d: a.d, mv: a.mv ? 1 : 0, b: a.bubble && nw < a.bubbleUntil ? a.bubble : '' })) };
    const marks = []; if (h) { if (h.map === S.map && this.helpIsReady(P, h)) marks.push([h.folk, 'done']); } else { const slot = this.helpSlot(nw); for (const id of helperIds(S.map, slot)) { const f = folkById(id); if (f && !this.helpDone(P, f, slot)) marks.push([id, 'ask']); } }
    if (marks.length) out.hp = marks;
    if (S.hqDirty || nw - (S.hqAt ?? 0) > 800) {
      S.hqDirty = false; S.hqAt = nw;
      if (!h) { if (S.hqNull) { out.hq = null; S.hqNull = false; } }
      else { const hq = { ti: `Helping ${h.name}`, ob: this.helpGoal(P, h), map: h.map, left: Math.max(0, Math.round((h.until - nw) / 1000)) }; let tx = null;
        if (this.helpIsReady(P, h)) { const f = folkById(h.folk), p = f ? folkPos(f, nw, null) : null; if (p && !p.hidden) tx = [p.x, p.y]; }
        else if (h.kind === 'lostitem' || h.kind === 'rescue') tx = h.found ? null : [h.x, h.y];
        else if (h.kind === 'lostpet') tx = h.following ? null : [h.x, h.y];
        else if (h.kind === 'deliver' && !h.delivered) { const f = folkById(h.tgt), p = f ? folkPos(f, nw, null) : null; if (p && !p.hidden) tx = [p.x, p.y]; }
        if (tx) { hq.x = +tx[0].toFixed(1); hq.y = +tx[1].toFixed(1); } out.hq = hq; S.hqNull = true; }
    }
    return out;
  },
};
