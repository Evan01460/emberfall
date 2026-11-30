// LIFE VIEW — the client side of the living world: the villagers and travellers going about their day (positions come from src/living.js, a pure function of the
// clock, so there is nothing to send), the actors of the world events, and the little animals that wander the land on their own and bolt when you come close.
import { G } from './state.js';
import { TS, T, getMap, blockedAt, dayPhase } from '../world.js';
import { folkNow, sayFor } from '../living.js';
import { blit, drawTag, drawText, cellAt, C, hash, q } from './px.js';
import { personSprite, shadowSprite, prop } from './sprites.js';
import { critterSprite, lifeProp } from './life.js';
import { uiIcon } from './icons.js';

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
let fcKey = -1, fcMap = '', fcList = [];                      // the folk of a map are worked out once per frame, not once for drawing and again for every interaction check
export function folkFrame(mapId, now, ctx) { const k = Math.floor(now / 33); if (k !== fcKey || mapId !== fcMap) { fcKey = k; fcMap = mapId; fcList = folkNow(mapId, now, ctx); } return fcList; }
export const srvTime = () => (G.snapNow != null ? G.snapNow + (performance.now() - (G.snapAt ?? 0)) : Date.now());
export const eventCtx = () => { let c = null; for (const e of G.evs ?? []) { if (e.map !== G.map) continue; if (e.k === 'raid') (c ??= {}).raid = { t0: e.t0 }; if (e.k === 'festival') (c ??= {}).festival = { t0: e.t0 }; } return c; };

// which animals live where
const FAUNA = { main: ['sparrow', 'sparrow', 'butterfly', 'butterfly', 'rabbit', 'rabbit', 'deer', 'frog'], snow: ['rabbit', 'sparrow', 'deer'], desert: ['sparrow', 'frog'], swamp: ['frog', 'frog', 'frog', 'sparrow', 'butterfly'], fungal: ['butterfly', 'butterfly', 'frog'], coral: ['sparrow', 'sparrow', 'butterfly', 'frog'], volcano: ['crow'], bonewaste: ['crow', 'crow'], brass: ['sparrow'], astral: ['butterfly'] };

export class LifeView {
  constructor() { this.critters = []; this.mapId = null; this.barkAt = new Map(); this.seed = 1; this.last = 0; }
  setMap(id) { this.mapId = id; this.critters = []; this.barkAt.clear(); this.seed = 1; this.last = performance.now(); }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return ((this.seed >>> 0) % 100000) / 100000; }
  // ── the animals ─────────────────────────────────────────────────────────────
  updateCritters(dt, m, now) {
    if (!m.shape || m.cave) return; const px = G.pos.x, py = G.pos.y, night = (() => { const p = dayPhase(srvTime()); return p >= 0.5 && p < 0.95; })(), kinds = FAUNA[m.theme] ?? FAUNA.main, want = 16;
    this.critters = this.critters.filter((c) => dist(c.x, c.y, px, py) < 30 && !(c.gone));
    for (let tries = 0; this.critters.length < want && tries < 4; tries++) {                                                  // fill the area around the player
      const a = this.rnd() * Math.PI * 2, r = 9 + this.rnd() * 13, x = px + Math.cos(a) * r, y = py + Math.sin(a) * r; if (x < 2 || y < 2 || x > m.w - 3 || y > m.h - 3) continue; const t = m.tiles[Math.floor(y) * m.w + Math.floor(x)];
      let kind = kinds[Math.floor(this.rnd() * kinds.length)]; if (night && (kind === 'butterfly' || kind === 'sparrow')) kind = this.rnd() < 0.7 ? 'firefly' : 'frog'; if (!night && kind === 'firefly') kind = 'sparrow';
      const wet = t === T.WATER; if (kind === 'frog' ? !(t === T.SAND || t === T.GRASS) : wet || t === T.TREE || t === T.ROCK || t === T.WALL || t === T.PATH && kind !== 'sparrow' || blockedAt(m, x, y, 0.4)) continue;
      if (kind === 'frog' && !this.nearWater(m, x, y)) continue;
      this.critters.push({ kind, x, y, hx: x, hy: y, tx: x, ty: y, t: now + this.rnd() * 3000, z: kind === 'butterfly' || kind === 'firefly' ? 14 + this.rnd() * 14 : 0, fl: 0, flee: 0, ph: this.rnd() * 6.28, d: 1 });
    }
    for (const c of this.critters) {
      const d = dist(c.x, c.y, px, py), fly = c.kind === 'butterfly' || c.kind === 'firefly', bird = c.kind === 'sparrow' || c.kind === 'crow', scared = !fly && d < (bird ? 3.2 : c.kind === 'deer' ? 5.5 : 3), spd = fly ? 0.7 : c.kind === 'deer' ? 3 : c.kind === 'rabbit' ? 2.8 : 1.6;
      if (scared && !c.flee) { c.flee = now + 2200; const a = Math.atan2(c.y - py, c.x - px); c.tx = c.x + Math.cos(a) * 8; c.ty = c.y + Math.sin(a) * 8; if (bird) c.fl = 1; }
      if (c.flee && now > c.flee) { c.flee = 0; c.fl = bird ? 0 : c.fl; }
      if (!c.flee && now > c.t) { c.t = now + 1500 + this.rnd() * 4500; if (c.kind !== 'deer' || this.rnd() < 0.7) { const a = this.rnd() * 6.28, r = (fly ? 2 : 1) + this.rnd() * (fly ? 5 : 3); c.tx = c.hx + Math.cos(a) * r; c.ty = c.hy + Math.sin(a) * r; if (bird) c.fl = 0; } else { c.tx = c.x; c.ty = c.y; } }
      const dx = c.tx - c.x, dy = c.ty - c.y, dd = Math.hypot(dx, dy);
      if (dd > 0.08) { const sp = (c.flee ? spd * (bird ? 3.4 : 2.2) : spd) * dt, nx = c.x + dx / dd * Math.min(sp, dd), ny = c.y + dy / dd * Math.min(sp, dd); if (fly || bird && c.flee || !blockedAt(m, nx, ny, 0.25)) { c.x = nx; c.y = ny; } else c.tt = 0; if (Math.abs(dx) > 0.02) c.d = dx > 0 ? 1 : -1; c.moving = true; } else c.moving = false;
      if (bird && c.flee) c.z = Math.min(46, c.z + 60 * dt); else if (bird) c.z = Math.max(0, c.z - 50 * dt);
      if (bird && c.flee && c.z >= 44) c.gone = true;
    }
  }
  nearWater(m, x, y) { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (m.tiles[(Math.floor(y) + j) * m.w + Math.floor(x) + i] === T.WATER) return true; return false; }
  drawCritter(g, c, t) {
    const fly = c.kind === 'butterfly' || c.kind === 'firefly', X = c.x * TS, Y = c.y * TS + (fly ? Math.sin(t / 900 + c.ph) * 4 : 0), z = c.z;
    if (c.kind === 'firefly') { const on = Math.sin(t / 650 + c.ph * 3) > -0.2; if (on) { g.fillStyle = 'rgba(255,240,140,.22)'; g.fillRect(q(X - 6), q(Y - z - 6), 12, 12); blit(g, critterSprite('firefly', Math.floor(t / 300) % 2), X, Y - z); } return; }
    if (fly || z > 0) blit(g, shadowSprite(6), X, Y + 4);
    let f = 0, spr; switch (c.kind) { case 'butterfly': f = Math.floor(t / 130 + c.ph) % 4; break; case 'sparrow': case 'crow': f = c.fl ? Math.floor(t / 90) % 2 : 0; break; case 'rabbit': f = c.moving ? Math.floor(t / 110) % 2 : 0; break; case 'deer': f = c.moving ? Math.floor(t / 180) % 2 : 0; break; case 'frog': f = c.moving ? 1 : 0; break; default: break; }
    spr = critterSprite(c.kind, f); if (c.d < 0) { g.save(); g.translate(q(X), 0); g.scale(-1, 1); blit(g, spr, 0, Y - z); g.restore(); } else blit(g, spr, X, Y - z);
  }

  // ── people ────────────────────────────────────────────────────────────────
  personAt(g, spr, X, Y, hop = 0) { blit(g, shadowSprite(12), X, Y); blit(g, spr, X, Y - hop); }
  drawFolkOne(g, f, p, t, now) {
    const X = q(p.x * TS), hop = p.mood === 'cheer' ? Math.abs(Math.sin(t / 240 + f.seed)) * 6 : 0, Y = q(p.y * TS + 8), moving = p.moving, fr = moving ? Math.floor(t / (p.mood === 'afraid' ? 90 : 160)) % 4 : 0;
    let dir = p.dir; const dd = dist(G.pos.x, G.pos.y, p.x, p.y); if (!moving && dd < 4 && p.mood !== 'sing') dir = Math.abs(G.pos.x - p.x) > Math.abs(G.pos.y - p.y) ? (G.pos.x > p.x ? 'r' : 'l') : G.pos.y > p.y ? 'd' : 'u';       // turns to look at you
    const spr = personSprite(f.cls, dir, fr, f.seed, f.color, { noGear: true, small: f.small }); this.personAt(g, spr, X, Y, hop);
    const top = Y - spr.height * C - 4 - hop;
    if (dd < 4.6) drawTag(g, f.name, X, top - (f.special ? 12 : 0), f.special ? '#ffe9a8' : '#dcd6e8', { scale: 1 }); if (f.special && dd < 3.4) drawTag(g, f.title.toUpperCase(), X, top, '#9ad0ff', { scale: 1, bg: '#14222e', border: '#2a4a64' });
    // markers: an elder who may have work for you, a peddler with wares
    if (f.kind === 'elder' && dd >= 4.6) drawText(g, '!', X - 3, top - 6 - (Math.floor(t / 400) % 2) * C, '#ffd84a', { scale: 2 });
    if (f.kind === 'peddler' && dd >= 4.6) blit(g, uiIcon('coin'), X, top - 4 - (Math.floor(t / 400) % 2) * C);
    if (p.mood === 'afraid') drawText(g, '!', X - 3, top - 10, '#ff4a3a', { scale: 2 });
    if (p.mood === 'sing') for (let i = 0; i < 3; i++) { const k = ((t / 1400 + i / 3) % 1); cellAt(g, X + 8 + Math.sin(k * 6 + i) * 5, top + 6 - k * 26, k < 0.8 ? '#ffe9a8' : '#a08a60'); }
    if (p.mood === 'camp') blit(g, prop('crates', 0), X + 22, Y);
    // a word to passers-by, now and then
    if (dd < 5 && p.mood !== 'afraid') { const slot = Math.floor(now / 16000 + f.seed * 0.37), within = (now % 16000) < 3600; const last = this.barkAt.get(f.id); if (within && last !== slot && (slot + f.seed) % 2 === 0) { this.barkAt.set(f.id, slot); } if (within && (slot + f.seed) % 2 === 0) drawTag(g, sayFor(f, slot), X, top - 22 - (f.special ? 12 : 0), '#fff', { bg: '#241a34', border: '#6a4a8a' }); }
    else if (p.mood === 'cheer' && dd < 9 && Math.floor(t / 2500 + f.seed) % 3 === 0) drawTag(g, ['Huzzah!', 'What a night!', 'Dance!'][f.seed % 3], X, top - 6, '#ffe9a8', { bg: '#34241a', border: '#8a6a3a' });
  }
  collect(list, g, t, m) {
    const now = srvTime(), ctx = eventCtx(), px = G.pos.x, py = G.pos.y;
    // decor/critters need no list entry order beyond y
    for (const { f, p } of folkFrame(m.id, now, ctx)) { if (p.hidden || Math.abs(p.x - px) > 28 || Math.abs(p.y - py) > 18) continue; list.push({ y: p.y * TS + 8, fn: () => this.drawFolkOne(g, f, p, t, now) }); }
    for (const a of G.actors ?? []) {
      if (a.k === 'lantern') { list.push({ y: a.y * TS + 6, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 6); if (a.lit) { g.fillStyle = 'rgba(255,170,60,.16)'; g.fillRect(X - 22, Y - 40, 44, 44); g.fillStyle = 'rgba(255,200,90,.2)'; g.fillRect(X - 12, Y - 30, 24, 24); } blit(g, shadowSprite(8), X, Y); blit(g, lifeProp('lantern', a.lit ? 1 : 0), X, Y - 12 - Math.sin(t / 500 + a.x) * 2); if (dist(px, py, a.x, a.y) < 3.6) drawTag(g, a.lit ? 'Lit lantern' : 'Festival Lantern', X, Y - 40, a.lit ? '#ffd890' : '#ffffff'); } }); continue; }
      if (a.k === 'wagon') { list.push({ y: a.y * TS + 10, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 10), spr = lifeProp('wagon', a.mv ? Math.floor(t / 160) % 4 : 0); blit(g, shadowSprite(26), X, Y); if (a.d === 'l') { g.save(); g.translate(X, 0); g.scale(-1, 1); blit(g, spr, 0, Y - 2); g.restore(); } else blit(g, spr, X, Y - 2); if (dist(px, py, a.x, a.y) < 5) drawTag(g, a.n, X, Y - 54, '#ffe9a8'); } }); continue; }
      list.push({ y: a.y * TS + 8, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 8), spr = personSprite(a.k === 'guard' ? 'warrior' : 'merchant', a.d || 'd', a.mv ? Math.floor(t / 150) % 4 : 0, a.k === 'child' ? 11 : 5, a.c ?? '#caa24a', { noGear: true, small: a.k === 'child' }); this.personAt(g, spr, X, Y); const top = Y - spr.height * C - 6; if (dist(px, py, a.x, a.y) < 5 || a.k === 'child') drawTag(g, a.n, X, top, a.k === 'child' ? '#ffd890' : '#ffe9a8'); if (a.b) drawTag(g, a.b.length > 34 ? a.b.slice(0, 33) + '.' : a.b, X, top - 14, '#fff', { bg: '#241a34', border: '#6a4a8a' }); if (a.k === 'child' && !a.mv) drawText(g, '?', X - 3, top - 24, '#ffd84a', { scale: 2 }); } });
    }
    for (const c of this.critters) list.push({ y: c.y * TS + (c.z > 0 ? 4 : 2), fn: () => this.drawCritter(g, c, t) });
  }
}
void hash;
