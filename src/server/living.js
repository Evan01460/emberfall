// LIVING WORLD (server side): the things out in the wild you can use (berry bushes, fairy rings, beehives, fishing spots, scarecrows, signposts, cooking fires),
// the people of the villages (talk to the elder for errands, the bard for a song, the guard for news, the peddler for wares) and the little errands they give.
// Where every villager stands is a pure function of the clock (src/living.js), so a conversation is only allowed if you are really beside them *right now*.
import { getMap, dist } from '../world.js';
import { ZONES, ENEMIES, ITEMS, NODE_TYPES } from '../data.js';
import { GOLD_RATE } from '../economy.js';
import { folkById, folkPos, sayFor, ROLE_TITLE } from '../living.js';
import * as R from '../rules.js';

const DAY_MS = 86400000, mixh = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const strSeed = (s) => { let h = 7; for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) | 0; return Math.abs(h); };
export const LIFE_KINDS = new Set(['berrybush', 'mushroomring', 'beehive', 'fishspot', 'scarecrow', 'signpost', 'cookfire']);
const GATHER_ITEMS = ['herb', 'hide', 'berries', 'fish', 'honey', 'coal', 'ore'];

// today's errand for a village: deterministic from the map and the date, so every player of that village sees the same offer
export function errandFor(mapId, day) {
  const r = (k) => mixh(strSeed(mapId), day, k), z = ZONES[mapId] ?? { lvl: 1 }, L = Math.max(1, z.lvl), kind = ['gather', 'slay', 'deliver'][Math.floor(r(1) * 3)];
  const e = { kind, day, L, gold: Math.round((50 + L * 16) * GOLD_RATE), xp: Math.round(70 + L * 30) };
  if (kind === 'gather') { const nodes = [...new Set(getMap(mapId).points.filter((p) => p.kind === 'node').map((p) => NODE_TYPES[p.node]?.item).filter(Boolean))]; const pool = nodes.length ? nodes : GATHER_ITEMS; e.item = pool[Math.floor(r(2) * pool.length)]; e.n = 4 + Math.floor(r(3) * 5); }
  else if (kind === 'slay') e.n = 5 + Math.floor(r(2) * 6);
  else { e.n = 1; e.tgtKind = ['peddler', 'bard', 'guard'][Math.floor(r(2) * 3)]; }
  return e;
}
export const errandText = (mapId, e, who = null) => e.kind === 'gather' ? `Bring me ${e.n} ${ITEMS[e.item]?.n ?? e.item}. The whole village is short of it.` : e.kind === 'slay' ? `Something has been stalking the roads. Thin out ${e.n} of the beasts around here — I will make it worth your while.` : `I have a message that cannot wait. Carry it to ${who ?? 'my friend'} and come back to tell me it is done.`;

export const livingMethods = {
  initLiving() { this.fishing = new Map(); },

  // ── out in the wild ───────────────────────────────────────────────────────
  interactLife(S, d, id, cx, cy) {
    const P = S.P, now = this.now(), rng = this.rng, L = Math.max(1, ZONES[S.map]?.lvl ?? 1), got = [];
    const cd = (ms) => { if (now < (P.cooldowns[id] ?? 0)) { this.toast(S, 'Nothing more here for now.'); return false; } P.cooldowns[id] = now + ms; return true; };
    const give = (item, a, b) => { const n = rng.int(a, b); R.addItem(P, item, n); got.push(`${n}× ${ITEMS[item].n}`); };
    const hurt = (pct, msg) => { this.hurtPlayer(S, Math.round(S.rt.maxHp * pct), { noPhase: true, hpUnits: true }); this.toast(S, msg, 'bad'); };
    switch (d.kind) {
      case 'berrybush': { if (!cd(420000)) return; give('berries', 2, 4); if (rng.chance(0.22)) give('herb', 1, 2); S.hp = Math.min(S.rt.maxHp, S.hp + S.rt.maxHp * 0.04); this.toast(S, `You pick the ripe ones: ${got.join(', ')}.`, 'good'); this.emit(S.map, { t: 'chest', id, x: cx, y: cy }); return this.afterChange(S); }
      case 'mushroomring': {
        if (!cd(900000)) return; const r = rng.next();
        if (r < 0.5) { give('glowcap', 1, 2); this.toast(S, `The ring shimmers as you step in. ${got.join(', ')}.`, 'secret'); }
        else if (r < 0.75) { const g = Math.max(1, Math.round(rng.int(15, 40) * (1 + L * 0.3) * GOLD_RATE)); P.gilt += g; this.toast(S, `Tiny lights dance around you and leave ${g}g in the grass.`, 'secret'); }
        else if (r < 0.9) { S.buff = { ...(this.buffOf(S) ?? {}), id: 'faerie', until: now + 90000, dmg: 0.06 }; S.conn.send({ t: 'buff', id: 'faerie', ms: 90000 }); this.toast(S, 'You feel light-footed and bold. (+6% damage for 90s)', 'secret'); }
        else { S.mp = Math.max(0, S.mp - S.rt.maxMp * 0.3); this.toast(S, 'Giddy spores cloud your head. Your mana drifts away.', 'bad'); }
        this.emit(S.map, { t: 'aura', x: cx, y: cy, r: 1.4, c: 'heal' }); return this.afterChange(S);
      }
      case 'beehive': { if (!cd(700000)) return; if (rng.chance(0.3)) hurt(0.04, 'The bees do not care for visitors. Ow!'); if (rng.chance(0.75)) give('honey', 1, 2); this.toast(S, got.length ? `Smoke, patience, honey: ${got.join(', ')}.` : 'The hive is angry and empty.', got.length ? 'good' : ''); this.emit(S.map, { t: 'chest', id, x: cx, y: cy }); return this.afterChange(S); }
      case 'scarecrow': {
        const z = ZONES[S.map], e = z?.enemies?.length ? ENEMIES[z.enemies[strSeed(id + Math.floor(now / 60000)) % z.enemies.length]]?.name : null;
        const lines = [e ? `A tatty sign pinned to the scarecrow reads: "Beware the ${e}s. They took Old Mabel's hat."` : 'Straw and patience. That is all there is to it.', z?.boss ? `Scratched on the post: "${ENEMIES[z.boss]?.name ?? 'something'} sleeps where the road forks. Do not wake it."` : 'The crows have given up on it.', 'It stares at you. You stare back. A crow lands on its hat and eyes you both.'];
        return S.conn.send({ t: 'ui', panel: 'dialog', name: 'Old Scarecrow', icon: '', lines });
      }
      case 'signpost': {
        const m = getMap(S.map), lines = []; for (const p of m.portals.slice(0, 5)) { const zt = ZONES[p.to.map]; const dir = p.x <= 2 ? 'West' : p.x >= m.w - 3 ? 'East' : p.y <= 2 ? 'North' : 'South'; lines.push(`${dir}: ${getMap(p.to.map).name}${zt?.lvl ? ` (Lv ${zt.lvl}+)` : ''} — ${Math.round(dist(cx, cy, p.x + p.w / 2, p.y + p.h / 2))} tiles.`); }
        const z = ZONES[S.map]; if (z?.boss) lines.push(`Wanted: ${ENEMIES[z.boss]?.name}. Lair boss of ${m.name}. Approach with friends.`); return S.conn.send({ t: 'ui', panel: 'dialog', name: 'Signpost', icon: '', lines: lines.length ? lines : ['The paint has peeled away. Only the post is left.'] });
      }
      case 'cookfire': return this.cookAt(S, id, cx, cy);
      default: return undefined;
    }
  },
  // a hot meal from what you carry: fish are best, then berries, then honey
  cookAt(S, id, cx, cy) {
    const P = S.P, now = this.now(); if (now < (S.cookAt ?? 0)) return this.toast(S, 'The pot is still bubbling.');
    S.cookAt = now + 6000; const mp = S.rt.maxMp;
    if (R.count(P, 'fish') > 0) { R.removeItem(P, 'fish'); this.healPlayer(S, S.rt.maxHp * 0.3); S.buff = { ...(this.buffOf(S) ?? {}), id: 'fed', until: now + 90000, regen: 0.012 }; S.conn.send({ t: 'buff', id: 'fed', ms: 90000 }); this.toast(S, 'You grill a trout over the coals. Warm and filling. (+30% HP, regeneration for 90s)', 'good'); }
    else if (R.count(P, 'berries') >= 2) { R.removeItem(P, 'berries', 2); this.healPlayer(S, S.rt.maxHp * 0.12); S.mp = Math.min(mp, S.mp + mp * 0.2); this.toast(S, 'Stewed berries. Sweet, simple, restoring.', 'good'); }
    else if (R.count(P, 'honey') > 0) { R.removeItem(P, 'honey'); S.mp = Math.min(mp, S.mp + mp * 0.4); S.buff = { ...(this.buffOf(S) ?? {}), id: 'sweet', until: now + 60000, mpRegen: 1.5 }; S.conn.send({ t: 'buff', id: 'sweet', ms: 60000 }); this.toast(S, 'Honey-glazed oatcakes! (+40% mana)', 'good'); }
    else { S.buff = { id: 'rest', until: now + 8000, regen: 0.03 }; S.conn.send({ t: 'buff', id: 'rest', ms: 8000 }); return this.toast(S, 'You warm your hands by the fire. (Bring fish, berries or honey to cook a meal.)'); }
    this.emit(S.map, { t: 'aura', x: cx, y: cy, r: 1.3, c: 'heal' }); this.afterChange(S);
  },
  // fishing: press E at a fishing spot to cast; a few seconds later there is a bite; press E again quickly to reel it in
  fishAt(S, d, id, cx, cy) {
    const now = this.now(), f = S.fish;
    if (f && f.id === id) {
      if (now < f.bite) { S.fish = null; return this.toast(S, 'Too eager: the fish spooks and darts away.', 'bad'); }
      if (now > f.bite + 1700) { S.fish = null; return this.toast(S, 'You were daydreaming. It got away with the bait.', 'bad'); }
      S.fish = null; return this.landFish(S, cx, cy);
    }
    if (now < (S.fishCd ?? 0)) return this.toast(S, 'Give the water a moment.');
    S.fish = { id, x: cx, y: cy, bite: now + 2200 + this.rng.int(0, 3200), told: false }; S.fishCd = now + 1500;
    this.emit(S.map, { t: 'aura', x: cx, y: cy, r: 0.9, c: 'heal' }); this.toast(S, 'You cast your line and wait... (press E again when you see the bobber dip)');
  },
  landFish(S, cx, cy) {
    const P = S.P, rng = this.rng, r = rng.next(), L = Math.max(1, ZONES[S.map]?.lvl ?? 1); let msg;
    if (r < 0.62) { const n = rng.int(1, 2); R.addItem(P, 'fish', n); msg = `You reel in ${n}× Silverscale Trout!`; }
    else if (r < 0.77) { R.addItem(P, 'herb', 2); msg = 'Just some tangled river-weed. Marrow herb, at least.'; }
    else if (r < 0.9) { const g = Math.max(1, Math.round(rng.int(8, 30) * (1 + L * 0.3) * GOLD_RATE)); P.gilt += g; msg = `Something glints on the hook: a sunken purse with ${g}g!`; }
    else if (r < 0.96) { R.addItem(P, 'echo_shard', 1); msg = 'A faintly humming shard comes up with the line. An Echo Shard!'; }
    else { msg = 'A boot. Of course.'; }
    this.emit(S.map, { t: 'chest', id: 'fish', x: cx, y: cy }); this.toast(S, msg, 'good'); P.stats.fished = (P.stats.fished ?? 0) + 1; this.afterChange(S);
  },
  tickLiving(nw) {
    for (const S of this.sessions.values()) {
      const f = S.fish; if (!f) continue;
      if (S.dead || S.map == null || dist(S.x, S.y, f.x, f.y) > 4.5) { S.fish = null; continue; }
      if (!f.told && nw >= f.bite) { f.told = true; this.toast(S, '!! A bite! Reel it in — press E now!', 'secret'); this.emit(S.map, { t: 'aura', x: f.x, y: f.y, r: 1.1, c: 'rage' }); }
      if (nw > f.bite + 1700) S.fish = null;
    }
  },

  // ── the people ────────────────────────────────────────────────────────────
  folkCtx(mapId) { return this.eventCtx?.(mapId) ?? null; },
  interactFolk(S, id) {
    const f = folkById(id); if (!f || f.map !== S.map || S.dead) return;
    const p = folkPos(f, this.now(), this.folkCtx(S.map)); if (p.hidden) return this.toast(S, 'Nobody there.');
    if (dist(S.x, S.y, p.x, p.y) > 3.4) return this.toast(S, 'Move closer.');
    const P = S.P, now = this.now(), z = ZONES[S.map], m = getMap(S.map), n = (S.talks = (S.talks ?? 0) + 1), nm = `${f.name} the ${ROLE_TITLE[f.kind].replace(/^(Village|Town|Travelling|Wandering) /, '')}`;
    this.deliverTo(S, f); if (this.folkEventTalk?.(S, f, p)) return;
    switch (f.kind) {
      case 'peddler': S.vendor = { x: p.x, y: p.y, ware: f.ware ?? S.map }; return S.conn.send({ t: 'ui', panel: 'vendor', name: `${f.name} (Peddler)`, town: m.name, ware: this.wareView(f.ware ?? S.map, S.P) });
      case 'elder': return this.elderTalk(S, f, nm);
      case 'bard': {
        const lines = [sayFor(f, n), z?.boss ? `They sing of ${ENEMIES[z.boss]?.name}, who sleeps in ${m.name}. Do not ask me how the song ends.` : 'I have a verse for every road in this land.', 'A song costs ten gilt, and the good ones last three minutes.'];
        return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines, actions: [{ label: 'A song (10g)', msg: { t: 'folk.act', id, op: 'song' } }] });
      }
      case 'guard': {
        const lines = [sayFor(f, n)]; for (const q of m.portals.slice(0, 3)) { const zt = ZONES[q.to.map]; lines.push(`${q.x <= 2 ? 'West' : q.x >= m.w - 3 ? 'East' : q.y <= 2 ? 'North' : 'South'} gate leads to ${getMap(q.to.map).name}${zt?.lvl ? `, level ${zt.lvl} and up` : ''}.`); }
        const ev = this.eventsIn?.(S.map)[0]; if (ev) lines.push(ev.guard); return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines });
      }
      default: { const lines = [sayFor(f, n + f.seed)]; if (z?.enemies?.length && mixh(f.seed, n, 9) < 0.6) lines.push(`They say ${ENEMIES[z.enemies[(f.seed + n) % z.enemies.length]]?.name}s are thick on the road this season.`); return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines }); }
    }
    void P; void now;
  },
  on_folk_act(S, m) {
    const f = folkById(m.id); if (!f || f.map !== S.map || S.dead) return; const p = folkPos(f, this.now(), this.folkCtx(S.map)); if (p.hidden || dist(S.x, S.y, p.x, p.y) > 3.6) return this.toast(S, 'Move closer.');
    if (m.op === 'song' && f.kind === 'bard') {
      if (S.P.gilt < 10) return this.toast(S, 'A song costs ten gilt.', 'bad'); S.P.gilt -= 10; const now = this.now();
      S.buff = { ...(this.buffOf(S) ?? {}), id: 'song', until: now + 180000, dmg: 0.05, regen: 0.004 }; S.conn.send({ t: 'buff', id: 'song', ms: 180000 }); this.emit(S.map, { t: 'aura', x: p.x, y: p.y, r: 2, c: 'heal' });
      this.toast(S, `${f.name} sings of old roads and bright blades. (+5% damage and light regeneration for 3 min)`, 'secret'); this.afterChange(S);
    }
  },

  // ── errands from the village elder ─────────────────────────────────────────
  errandState(S) { return (S.P.errands ??= {}); },
  elderTalk(S, f, nm) {
    const P = S.P, map = S.map, day = Math.floor(this.now() / DAY_MS), st = this.errandState(S), cur = st[map];
    const folks = this.folkList?.(map) ?? [];
    if (cur && cur.day === day && cur.done) return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines: ['You have done the village a good turn today. Come back tomorrow: there is always something.', sayFor(f, this.now() / 60000 | 0)] });
    const e = cur && cur.day === day ? cur : null, offer = e ?? errandFor(map, day);
    const tgt = offer.kind === 'deliver' ? (cur?.tgt ? folkById(cur.tgt) : folks.find((q) => q.kind === offer.tgtKind) ?? folks.find((q) => q.id !== f.id && q.special)) : null;
    if (!e) return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines: ['Ah, a traveller with sturdy boots. Might you help an old soul?', errandText(map, offer, tgt?.name), `Reward: ${offer.gold} gilt and ${offer.xp} experience.`], actions: [{ label: 'I will do it', msg: { t: 'errand', op: 'accept', id: f.id } }] });
    const prog = e.kind === 'gather' ? `${Math.min(e.n, R.count(P, e.item))}/${e.n}` : e.kind === 'slay' ? `${Math.min(e.n, e.prog ?? 0)}/${e.n}` : e.delivered ? 'delivered' : 'not yet delivered';
    const ready = e.kind === 'gather' ? R.count(P, e.item) >= e.n : e.kind === 'slay' ? (e.prog ?? 0) >= e.n : !!e.delivered;
    return S.conn.send({ t: 'ui', panel: 'dialog', name: nm, icon: '', lines: [ready ? 'You have done it. I knew I could count on you.' : `Still at it? ${errandText(map, offer, tgt?.name)} (${prog})`], actions: ready ? [{ label: 'Claim the reward', msg: { t: 'errand', op: 'claim', id: f.id } }] : [] });
  },
  on_errand(S, m) {
    const f = folkById(m.id); if (!f || f.kind !== 'elder' || f.map !== S.map || S.dead) return; const p = folkPos(f, this.now(), this.folkCtx(S.map)); if (p.hidden || dist(S.x, S.y, p.x, p.y) > 3.6) return this.toast(S, 'Move closer.');
    const P = S.P, map = S.map, day = Math.floor(this.now() / DAY_MS), st = this.errandState(S), cur = st[map];
    if (m.op === 'accept') {
      if (cur && cur.day === day) return; const offer = errandFor(map, day), folks = this.folkList?.(map) ?? [];
      if (offer.kind === 'deliver') { const t = folks.find((q) => q.kind === offer.tgtKind) ?? folks.find((q) => q.id !== f.id && q.special); if (!t) { offer.kind = 'slay'; offer.n = 6; } else offer.tgt = t.id; }
      st[map] = { ...offer, prog: 0, delivered: false, done: false }; this.toast(S, `Errand taken: ${errandText(map, offer, offer.tgt ? folkById(offer.tgt)?.name : null)}`, 'secret'); return this.afterChange(S);
    }
    if (m.op === 'claim' && cur && cur.day === day && !cur.done) {
      const ready = cur.kind === 'gather' ? R.count(P, cur.item) >= cur.n : cur.kind === 'slay' ? (cur.prog ?? 0) >= cur.n : !!cur.delivered; if (!ready) return this.toast(S, 'Not yet.', 'bad');
      if (cur.kind === 'gather') R.removeItem(P, cur.item, cur.n);
      cur.done = true; P.gilt += cur.gold; const ups = R.gainXp(P, cur.xp); const extra = this.rng.chance(0.35) ? (R.addItem(P, 'honey', 1), ' and a jar of honey') : '';
      P.stats.errands = (P.stats.errands ?? 0) + 1; this.toast(S, `Errand done! +${cur.gold}g, +${cur.xp} XP${extra}.${ups.length ? ` LEVEL ${ups.at(-1)}!` : ''}`, 'good'); this.afterChange(S);
    }
  },
  folkList(mapId) { return folkListFor(mapId); },
  // slaying errands count what you kill in the village's own region
  livingKill(S, mob) {
    const e = S.P.errands?.[S.map]; if (e && !e.done && e.kind === 'slay' && mob.map === S.map && !mob.temp) { e.prog = (e.prog ?? 0) + 1; if (e.prog <= e.n) this.toast(S, `Errand: ${Math.min(e.prog, e.n)}/${e.n} beasts.`); if (e.prog === e.n) this.toast(S, 'Errand: enough! Go back to the elder.', 'secret'); }
    this.evKill?.(S, mob);
  },
  // delivering a message: the person it was meant for hears it when you talk to them
  deliverTo(S, f) {
    const e = S.P.errands?.[S.map]; if (e && !e.done && e.kind === 'deliver' && e.tgt === f.id && !e.delivered) { e.delivered = true; this.toast(S, `${f.name} nods: "Understood. Tell the elder I will see to it." (Errand: return to the elder.)`, 'secret'); this.afterChange(S); }
  },
};
import { folkFor as folkListFor } from '../living.js';
