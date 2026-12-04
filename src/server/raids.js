// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// RAID ENGINE — the multi-boss raids described in src/raids.js. Mixed into GameServer.
//
// A raid is entered from an NPC in the Far Reaches by a party standing together (a solo world lets one player try). The party is carried
// through the raid's wings one after another: each wing is a walled arena holding one encounter. Phases trigger as a boss's health falls;
// when every boss of a wing is dead the survivors are rewarded, healed and carried to the next wing. A raider who dies is returned to
// town (as everywhere in Emberfall); when nobody is left standing the raid resets and has to be started again.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { GOLD_RATE } from '../economy.js';
import { RAIDS } from '../raids.js';
import { ENEMIES, ZONES, ITEMS, AFFIXES, TOMES, TIERS, tierOf, fitsOf, MAX_LEVEL } from '../data.js';
import { RAID_LOOT, RAID_SETS } from '../raidsets.js';
import { eligibleTomes } from '../loadout.js';
import { GEAR_FX } from '../custom.js';
import { xpForLevel, xpSlowActivity } from '../units.js';
import { UNIQUE_DROPS } from '../uniques.js';
import { getMap, dist } from '../world.js';
import * as R from '../rules.js';
import { SEG_SHAPES } from './serpent.js';

const RAID_LIFE = 40 * 60000, INTERMISSION = 9000;

export const raidMethods = {
  initRaids() { this.raids = {}; },

  // what the gate shows
  raid2Status(S, id) {
    const R0 = RAIDS[id]; if (!R0) return null; const run = this.raids[id], pt = this.parties.get(S.partyId), solo = this.sessions.size === 1;
    return { id, name: R0.name, blurb: R0.blurb, color: R0.color, minLevel: R0.minLevel, heroic: S.P.level >= MAX_LEVEL, size: R0.size, solo, need: solo ? 1 : 2, partySize: pt ? pt.members.length : 1, busy: !!run && !run.over, by: run?.byName ?? null, wing: run ? run.wing + 1 : 0, title: R0.title,
      set: RAID_SETS[R0.id] ? { name: RAID_SETS[R0.id].name, pieces: RAID_SETS[R0.id].items.length } : null, essence: RAID_LOOT[R0.id] ? ITEMS[RAID_LOOT[R0.id].essence].n : null,
      wings: R0.wings.map((w) => ({ name: w.name, bosses: w.bosses.map((b) => ENEMIES[b.key].name), cores: w.bosses.map((b) => ITEMS[RAID_LOOT[b.key]?.core]?.n).filter(Boolean), link: w.link ?? null, lvl: w.lvl })) };
  },
  raidCrew(run) { const R0 = run.raid, arenas = new Set(R0.wings.map((w) => w.id)); return [...run.members].map((id) => this.sessions.get(id)).filter((o) => o && arenas.has(o.map)); },
  raidSay(crew, title, text) { for (const o of crew) o.conn.send({ t: 'announce', title, text }); },

  on_raid2_enter(S, m) {
    const R0 = RAIDS[m?.raid]; if (!R0 || S.dead) return;
    const heroic = !!m.heroic; if (heroic && S.P.level < MAX_LEVEL) return this.toast(S, 'Heroic raids are for level 100 heroes.', 'bad');
    const npc = getMap(S.map).points.find((p) => p.role === 'raid2' && p.raid === R0.id);
    if (!npc || dist(S.x, S.y, npc.x, npc.y) > 5) return this.toast(S, `Find the ${R0.entry.npc}.`, 'bad');
    if (S.P.level < R0.minLevel) return this.toast(S, `${R0.name} is for level ${R0.minLevel}+.`, 'bad');
    const cur = this.raids[R0.id]; if (cur && !cur.over) return this.toast(S, `${R0.name} is occupied by ${cur.byName}'s raid. Wait for them to finish.`, 'bad');
    const pt = this.parties.get(S.partyId), solo = this.sessions.size === 1;
    const crew = pt ? pt.members.map((id) => this.sessions.get(id)).filter((o) => o && o.map === S.map && !o.dead && dist(o.x, o.y, S.x, S.y) < 12 && o.P.level >= R0.minLevel && (!heroic || o.P.level >= MAX_LEVEL)) : [S];
    if (!solo && crew.length < 2) return this.toast(S, 'A raid needs at least 2 players in a party, standing close together.', 'bad');
    if (crew.length > R0.size) return this.toast(S, `${R0.name} takes at most ${R0.size} raiders.`, 'bad');
    const run = { raid: R0, byName: S.P.name, members: new Set(crew.map((o) => o.id)), start: this.now(), wing: -1, heroic, k: Math.min(3.5, 1 + 0.5 * (crew.length - 1)) * (heroic ? 2.6 : 1), over: false, exit: [getMap(R0.entry.map).raidExit?.x ?? npc.x, getMap(R0.entry.map).raidExit?.y ?? npc.y + 1.5], cleared: 0 };
    this.raids[R0.id] = run; this.startWing(run, 0, crew);
  },

  startWing(run, idx, crew) {
    const R0 = run.raid, W = R0.wings[idx], arena = W.id, nw = this.now();
    this.mobs = this.mobs.filter((x) => !(x.map === arena && x.temp));
    Object.assign(run, { wing: idx, wingStart: nw, intermission: false, bossIds: [], triggered: new Set(), spawners: [], meteorSpecs: [], soakSpecs: [], castSpecs: [], pulseSpecs: [], bombSpecs: [], bombs: [], cast: null, pending: [], twinEnraged: false, softEnraged: false, shieldOn: false, shielded: false });
    const n = W.bosses.length, bs = getMap(arena).bossSpawn;
    W.bosses.forEach((b, i) => {
      const x = bs.x + (i - (n - 1) / 2) * 9, y = bs.y, mob = this.newMob(arena, ZONES[arena], x, y, true, false, { forceKey: b.key, forceLevel: W.lvl, temp: true, raidBoss: true });
      if (run.heroic) mob.atk = Math.round(mob.atk * 1.45);   // Heroic: tougher and harder-hitting
      mob.maxHp = mob.hp = Math.round(mob.maxHp * run.k * (b.hpMult ?? 1)); mob.fresh = true; mob.big = ENEMIES[b.key]?.big ?? 1; mob.radius = (mob.radius ?? 0.5) * (1 + (mob.big - 1) * 0.35); if (SEG_SHAPES.has(ENEMIES[b.key]?.shape)) this.makeSerpent(mob); this.mobs.push(mob); run.bossIds.push(mob.id);
    });
    const sp = getMap(arena).spawn;
    for (const o of crew) { this.travel(o, arena, sp.x + (Math.random() - 0.5) * 4, sp.y); o.hp = o.rt.maxHp; o.mp = o.rt.maxMp; o.shield = 0; this.touch(o); }
    this.raidSay(crew, W.intro[0], W.intro[1]); for (const id of run.bossIds) { const bm = this.mobs.find((x) => x.id === id); if (bm) this.emit(arena, { t: 'bossfx', k: 'intro', x: bm.x, y: bm.y, id: bm.id }); }
  },

  tickRaids2(nw) { for (const id of Object.keys(this.raids)) { const run = this.raids[id]; if (run) this.tickRaid2(run, nw); } },
  clearRaid(run, crew, exit = true) {
    const R0 = run.raid; this.mobs = this.mobs.filter((x) => !(R0.wings.some((w) => w.id === x.map) && x.temp)); delete this.raids[R0.id];
    if (exit) for (const o of crew) if (!o.dead) { this.travel(o, R0.entry.map, run.exit[0], run.exit[1]); o.hp = o.rt.maxHp; }
  },
  tickRaid2(run, nw) {
    const R0 = run.raid, crew = this.raidCrew(run), alive = crew.filter((o) => !o.dead);
    if (run.over) { if (nw > run.endAt) this.clearRaid(run, crew); return; }
    if (!crew.length || nw - run.start > RAID_LIFE) { this.raidSay(crew, `${R0.name.toUpperCase()}`, 'The raid has ended.'); return this.clearRaid(run, crew); }
    if (run.intermission) { if (nw >= run.nextAt) this.startWing(run, run.wing + 1, alive); return; }
    if (!alive.length && nw - run.wingStart > 4000) return this.clearRaid(run, crew, false);
    const W = R0.wings[run.wing], arena = W.id, bosses = run.bossIds.map((id) => this.mobs.find((x) => x.id === id)), live = bosses.filter((b) => b && !b.deadUntil && b.hp > 0);

    // the encounter is won
    if (!live.length) {
      run.cleared++; for (const o of alive) this.raidLoot2(o, run, run.wing, run.wing === R0.wings.length - 1);
      this.mobs = this.mobs.filter((x) => !(x.map === arena && x.temp && !x.raidBoss)); for (const x of this.mobs) if (x.map === arena && x.temp) x.hp = 0;
      if (run.wing === R0.wings.length - 1) { run.over = true; run.endAt = nw + 60000; this.announceAll(`${R0.name} has fallen!`, `${run.byName}'s raid cleared ${R0.name}.`); for (const o of alive) this.raidFinal(o, run); }
      else { run.intermission = true; run.nextAt = nw + INTERMISSION; this.raidSay(alive, `WING ${run.wing + 1} CLEARED`, `Catch your breath. The next wing opens in ${Math.round(INTERMISSION / 1000)} seconds.`); }
      return;
    }
    // linked bosses: when one falls the other is driven wild and heals
    if (W.link === 'twin' && bosses.length > 1 && live.length === 1 && !run.twinEnraged) { run.twinEnraged = true; const b = live[0]; b.speed *= 1.35; b.atk = Math.round(b.atk * 1.25); b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.25); this.emit(arena, { t: 'aura', x: b.x, y: b.y, r: 4, c: 'rage' }); this.raidSay(alive, 'THE SURVIVOR AVENGES ITS KIN', 'It heals and fights twice as hard. End it quickly!'); }
    // a soft enrage so a fight cannot be stalled forever
    if (!run.softEnraged && nw - run.wingStart > 8 * 60000) { run.softEnraged = true; for (const b of live) { b.speed *= 1.3; b.atk = Math.round(b.atk * 1.3); } this.raidSay(alive, 'ENRAGE', 'The bosses have lost patience.'); }
    this.tickGimmicks(run, W, live, alive, nw, arena);
    // phases
    for (const b of live) {
      const ratio = b.hp / b.maxHp;
      W.phases.forEach((p, pi) => {
        const key = `${b.id}:${pi}`; if (run.triggered.has(key) || ratio > p.at) return; run.triggered.add(key);
        if (p.say) this.raidSay(alive, p.say[0], p.say[1]);
        this.emit(arena, { t: 'bossfx', k: 'phase', x: b.x, y: b.y, id: b.id, c: null });
        if (p.enrage) { b.speed *= p.enrage.speed ?? 1; b.atk = Math.round(b.atk * (p.enrage.atk ?? 1)); this.emit(arena, { t: 'aura', x: b.x, y: b.y, r: 4, c: 'rage' }); }
        if (p.heal) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * p.heal);
        if (p.adds) run.spawners.push({ ...p.adds, next: nw + 1500, boss: b.id });
        if (p.meteors) run.meteorSpecs.push({ ...p.meteors, next: nw + 2500 });
        if (p.shield) run.shieldOn = true;
        if (p.soak) run.soakSpecs.push({ ...p.soak, next: nw + 2500 });
        if (p.interrupt) run.castSpecs.push({ ...p.interrupt, next: nw + 4000, boss: b.id });
        if (p.pulse) run.pulseSpecs.push({ ...p.pulse, next: nw + p.pulse.every });
        if (p.bomb) run.bombSpecs.push({ ...p.bomb, next: nw + 3500 });
      });
    }
    // adds
    const liveAdds = this.mobs.filter((x) => x.map === arena && x.raidAdd && !x.deadUntil && x.hp > 0).length;
    for (const sp of run.spawners) {
      if (nw < sp.next) continue; sp.next = nw + sp.every; const owner = bosses.find((x) => x && x.id === sp.boss && !x.deadUntil) ?? live[0]; let have = liveAdds;
      for (let i = 0; i < sp.n && have < sp.cap; i++, have++) { const a = (i / sp.n) * Math.PI * 2 + Math.random(), add = this.newMob(arena, ZONES[arena], owner.x + Math.cos(a) * 3, owner.y + Math.sin(a) * 3, false, false, { forceKey: sp.key, forceLevel: W.lvl, temp: true, raidAdd: true }); add.target = alive[i % alive.length]?.id ?? null; this.mobs.push(add); }
    }
    // a shield that holds while the boss's servants live
    if (run.shieldOn) { const now2 = this.mobs.some((x) => x.map === arena && x.raidAdd && !x.deadUntil && x.hp > 0); for (const b of live) b.immune = now2; if (now2 !== run.shielded) { run.shielded = now2; this.raidSay(alive, now2 ? 'SHIELDED' : 'THE SHIELD FALLS', now2 ? 'Kill the servants — the boss takes almost no damage.' : 'It is exposed. Burn it down!'); } }
    // meteors: a red ring where a raider stands, detonating 1.5 s later
    for (const mt of run.meteorSpecs) if (nw >= mt.next && alive.length) { mt.next = nw + mt.every; const n = Math.min(alive.length, 1 + Math.floor(alive.length / 3)); for (let i = 0; i < n; i++) { const t = alive[Math.floor(Math.random() * alive.length)]; run.pending.push({ at: nw + 1500, x: t.x, y: t.y, r: mt.radius, pct: mt.pct }); this.emit(arena, { t: 'aura', x: t.x, y: t.y, r: mt.radius, c: 'rage' }); } }
    // soak: a huge ring under a raider, 2.2 s later: its damage is SHARED by everyone inside it
    for (const sk of run.soakSpecs) if (nw >= sk.next && alive.length) { sk.next = nw + sk.every; const t = alive[Math.floor(Math.random() * alive.length)]; run.pending.push({ at: nw + 2200, x: t.x, y: t.y, r: sk.r, pct: sk.pct, soak: true }); this.emit(arena, { t: 'aura', x: t.x, y: t.y, r: sk.r, c: 'rage' }); this.raidSay(alive, 'STACK', 'A ring lands under a raider - stand in it together.'); }
    // interrupt: a long cast - stunning the boss stops it, otherwise the whole raid pays
    if (run.cast) { const c = run.cast, bb = this.mobs.find((x) => x.id === c.boss);
      if (!bb || bb.deadUntil || bb.hp <= 0) run.cast = null; else if (bb.stunUntil > nw) { this.raidSay(alive, 'INTERRUPTED', `${c.name} is broken. It is EXPOSED!`); bb.vulnUntil = nw + 6000; this.emit(arena, { t: 'bossfx', k: 'exposed', x: bb.x, y: bb.y, c: '#ff9ad5', id: bb.id }); run.cast = null; }
      else if (nw >= c.until) { this.raidSay(alive, c.name.toUpperCase(), 'It lands.'); this.emit(arena, { t: 'boom', x: bb.x, y: bb.y, r: 14, ty: 'blunt', who: 'm0', g: 'flame' }); for (const o of alive) if (!o.dead) this.hurtPlayer(o, Math.round(o.rt.maxHp * c.pct), { hpUnits: true }); run.cast = null; } }
    else for (const cs of run.castSpecs) if (nw >= cs.next) { const bb = this.mobs.find((x) => x.id === cs.boss && !x.deadUntil && x.hp > 0); cs.next = nw + cs.every; if (!bb) continue; run.cast = { name: cs.name, until: nw + cs.ms, pct: cs.pct, boss: bb.id }; this.raidSay(alive, `CASTING: ${cs.name.toUpperCase()}`, 'STUN THE BOSS before the cast ends!'); this.emit(arena, { t: 'aura', x: bb.x, y: bb.y, r: 3, c: 'rage' }); break; }
    // pulse: the whole raid takes a little at every beat; the healers earn their keep
    for (const pu of run.pulseSpecs) if (nw >= pu.next && alive.length) { pu.next = nw + pu.every; const bb = live[0]; if (bb) this.emit(arena, { t: 'aura', x: bb.x, y: bb.y, r: 13, c: 'rage' }); for (const o of alive) if (!o.dead) this.hurtPlayer(o, Math.round(o.rt.maxHp * pu.pct), { hpUnits: true }); }
    // bomb: one raider is marked; when it goes off everyone near them is hurt, them included. Spread out, the marked one runs away from the others.
    for (const bs of run.bombSpecs) if (nw >= bs.next && alive.length) {
      bs.next = nw + bs.every; const t = alive[Math.floor(Math.random() * alive.length)]; run.bombs.push({ id: t.id, at: nw + bs.ms, r: bs.r, pct: bs.pct, name: bs.name, fx: 0 });
      this.raidSay(alive, `${bs.name.toUpperCase()}`, `${t.P.name} is marked - everyone else, GET AWAY from them! (${(bs.ms / 1000).toFixed(1)} s)`);
    }
    run.bombs = run.bombs.filter((bm) => {
      const t = this.sessions.get(bm.id); if (!t || t.dead || t.map !== arena) return false;
      if (nw < bm.at) { if (nw >= bm.fx) { bm.fx = nw + 500; this.emit(arena, { t: 'aura', x: t.x, y: t.y, r: bm.r, c: 'rage' }); } return true; }
      this.emit(arena, { t: 'boom', x: t.x, y: t.y, r: bm.r, ty: 'blunt', who: 'm0', g: 'flame' });
      for (const o of alive) if (!o.dead && dist(o.x, o.y, t.x, t.y) <= bm.r) this.hurtPlayer(o, Math.round(o.rt.maxHp * bm.pct), { hpUnits: true });
      return false;
    });
    run.pending = run.pending.filter((mt) => { if (nw < mt.at) return true; this.emit(arena, { t: 'boom', x: mt.x, y: mt.y, r: mt.r, ty: 'blunt', who: 'm0', g: 'flame' }); { const inside = alive.filter((o) => !o.dead && dist(o.x, o.y, mt.x, mt.y) < mt.r + 0.4); for (const o of inside) this.hurtPlayer(o, Math.round(o.rt.maxHp * mt.pct / (mt.soak ? inside.length : 1)), { hpUnits: true }); } return false; });
  },

  // rewards: gilt, XP, usually a piece of raid-forged gear with a powerful effect, sometimes a tome or starmetal
  raidLoot2(S, run, idx, final) {
    const R0 = run.raid, P = S.P, got = [], L = R0.lootLevel, mult = final ? 2.4 : 1 + idx * 0.25;
    const gilt = Math.round(L * 40 * mult * GOLD_RATE * 1.5 * (run.heroic ? 2.5 : 1)); P.gilt += gilt; got.push(`${gilt}g`);
    const xp = Math.round(xpForLevel(Math.max(1, Math.min(P.level, L))) * xpSlowActivity(Math.min(P.level, L)) * 0.12 * mult); if (run.heroic) R.gainXp(P, Math.round(xpForLevel(99) * 0.04 * mult));   // Heroic: the haul fills your Paragon bar
    if (xp > 0) { const ups = R.gainXp(P, xp); if (ups.length) this.toast(S, `* Level ${ups.at(-1)}!`, 'good'); }
    if (final || this.rng.chance(0.5)) {
      const tiers = final || run.heroic ? R0.tier.slice(-2) : R0.tier;
      const pool = Object.keys(ITEMS).filter((id) => ITEMS[id].k === 'gear' && tiers.includes(tierOf(id))), mine = pool.filter((id) => fitsOf(id).includes(P.classId)), gearId = this.rng.pick(mine.length && this.rng.chance(0.7) ? mine : pool);
      if (gearId) {
        const slot = ITEMS[gearId].slot, fxTier = final ? 4 : 3, ok = Object.entries(GEAR_FX).filter(([, f]) => f.tier === fxTier && f.slots.includes(slot)).map(([id]) => id);
        const g = R.addGear(P, { id: gearId, q: this.rng.range(final ? 0.88 : 0.8, 0.99), affix: this.rng.pick(AFFIXES).id, fx: ok.length ? [{ id: this.rng.pick(ok), k: final ? 1.25 : 1.12 }] : [], cname: `${R0.short.replace(/^the /i, '')}-forged ${ITEMS[gearId].n}` }); got.push(R.gearName(g));
      }
    }
    for (const b of R0.wings[idx].bosses) for (const d of UNIQUE_DROPS[b.key] ?? []) if (d.rarity === 'raid' && this.rng.chance((final ? 0.4 : 0.2) * (run.heroic ? 1.5 : 1)) && !P.gear.some((g) => g.id === d.id)) { R.addGear(P, { id: d.id, q: ITEMS[d.id].q0 ?? 0.97 }); got.push(`UNIQUE: ${ITEMS[d.id].n}`); this.toast(S, `* RAID UNIQUE: ${ITEMS[d.id].n}!`, 'secret'); }
    // the spoils the raid's armoury is forged from (src/raidsets.js): every boss leaves a core and shards, every wing leaves essence and raid-metal
    const nTier = TIERS.find((t) => t.id === R0.tier.at(-1)), spoils = [];
    for (const b of R0.wings[idx].bosses) {
      const L2 = RAID_LOOT[b.key]; if (!L2) continue; const cores = (final ? 2 : 1) + (this.rng.chance(0.3) ? 1 : 0), shards = this.rng.int(final ? 4 : 2, final ? 7 : 4);
      R.addItem(P, L2.core, cores); R.addItem(P, L2.shard, shards); spoils.push(`${cores}x ${ITEMS[L2.core].n}`, `${shards}x ${ITEMS[L2.shard].n}`);
    }
    if (RAID_LOOT[R0.id]) { const e = this.rng.int(1, 2) + (final ? 2 : 0); R.addItem(P, RAID_LOOT[R0.id].essence, e); spoils.push(`${e}x ${ITEMS[RAID_LOOT[R0.id].essence].n}`); }
    if (nTier?.ing && ITEMS[nTier.ing]) { const n = this.rng.int(2, 4) * (final ? 2 : 1); R.addItem(P, nTier.ing, n); spoils.push(`${n}x ${ITEMS[nTier.ing].n}`); }
    got.push(...spoils);
    if (this.rng.chance(final ? 0.9 : 0.35)) { R.addItem(P, 'starmetal', 1); got.push('Starmetal Shard'); }
    const tm = eligibleTomes(P, TOMES).filter((id) => !R.count(P, `tome_${id}`)); if (tm.length && this.rng.chance(final ? 0.8 : 0.3)) { const id = this.rng.pick(tm); R.addItem(P, `tome_${id}`, 1); got.push(ITEMS[`tome_${id}`].n); }
    P.stats.raidBosses = (P.stats.raidBosses ?? 0) + 1;
    S.conn.send({ t: 'secret.done', name: `${R0.wings[idx].name}: cleared`, msg: `Spoils: ${got.join(' · ')}` }); this.afterChange(S);
  },
  raidFinal(S, run) { const R0 = run.raid, P = S.P; (P.stats.rc ??= {})[R0.id] = (P.stats.rc[R0.id] ?? 0) + 1; this.toast(S, `* ${R0.name} cleared!`, 'secret'); this.afterChange(S); },
};
