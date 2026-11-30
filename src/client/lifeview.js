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

// which animals live where: a few, in the open country, never in or near a village or a building
const FAUNA = { main: ['sparrow', 'butterfly', 'rabbit', 'rabbit', 'deer', 'frog'], snow: ['rabbit', 'sparrow', 'deer'], desert: ['sparrow', 'frog'], swamp: ['frog', 'frog', 'sparrow', 'butterfly'], fungal: ['butterfly', 'frog'], coral: ['sparrow', 'butterfly', 'frog'], volcano: ['crow'], bonewaste: ['crow'], brass: ['sparrow'], astral: ['butterfly'] };
const WALK = new Set([T.GRASS, T.SAND]);

export class LifeView {
  constructor() { this.critters = []; this.mapId = null; this.barkAt = new Map(); this.seed = 1; this.last = 0; this.bld = null; this.hubs = []; this.nextSpawn = 0; }
  setMap(id) {
    this.mapId = id; this.critters = []; this.barkAt.clear(); this.seed = 1; this.last = performance.now(); this.nextSpawn = 0; const m = getMap(id);
    this.hubs = m.points.filter((p) => p.kind === 'npc' && (p.role === 'vendor' || p.role === 'tavern')).map((p) => [p.x, p.y]);
    // every tile within two of a building or a paved place is off limits to the animals
    const w = m.w, h = m.h, mark = new Uint8Array(w * h); this.bld = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { const t = m.tiles[i]; if (t === T.WALL || t === T.FLOOR || t === T.DOOR || t === T.COBBLE || t === T.RUG || t === T.SHELF || m.solid[i]) mark[i] = 1; }
    for (let pass = 0; pass < 2; pass++) { const nm = mark.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (mark[i - 1] || mark[i + 1] || mark[i - w] || mark[i + w]) nm[i] = 1; } mark.set(nm); }
    this.bld = mark;
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return ((this.seed >>> 0) % 100000) / 100000; }
  calm(m, x, y) { const tx = Math.floor(x), ty = Math.floor(y); if (tx < 2 || ty < 2 || tx >= m.w - 2 || ty >= m.h - 2) return false; const i = ty * m.w + tx; return WALK.has(m.tiles[i]) && !this.bld[i] && !blockedAt(m, x, y, 0.3); }
  // ── the animals: few, slow, and keeping to themselves ───────────────────────
  updateCritters(dt, m, now) {
    if (!m.shape || m.cave) return; const px = G.pos.x, py = G.pos.y, night = (() => { const p = dayPhase(srvTime()); return p >= 0.5 && p < 0.95; })(), kinds = FAUNA[m.theme] ?? FAUNA.main, want = night ? 4 : 7;
    this.critters = this.critters.filter((c) => dist(c.x, c.y, px, py) < 26 && !c.gone && !(night && c.kind !== 'firefly' && c.kind !== 'frog') && !(!night && c.kind === 'firefly'));
    if (this.critters.length < want && now > this.nextSpawn) {                                                                  // at most one new animal every couple of seconds, out of sight
      this.nextSpawn = now + 2200 + this.rnd() * 2500;
      const a = this.rnd() * Math.PI * 2, r = 12 + this.rnd() * 10, x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
      let kind = night ? (this.rnd() < 0.7 ? 'firefly' : 'frog') : kinds[Math.floor(this.rnd() * kinds.length)];
      if (this.calm(m, x, y) && !this.hubs.some(([hx, hy]) => dist(hx, hy, x, y) < 16) && !this.critters.some((c) => dist(c.x, c.y, x, y) < 5) && (kind !== 'frog' || this.nearWater(m, x, y)) && (kind !== 'firefly' || this.nearWater(m, x, y))) {
        this.critters.push({ kind, x, y, hx: x, hy: y, tx: x, ty: y, t: now + this.rnd() * 4000, z: kind === 'butterfly' || kind === 'firefly' ? 12 + this.rnd() * 10 : 0, fl: 0, flee: 0, ph: this.rnd() * 6.28, d: 1 });
      }
    }
    for (const c of this.critters) {
      const d = dist(c.x, c.y, px, py), fly = c.kind === 'butterfly' || c.kind === 'firefly', bird = c.kind === 'sparrow' || c.kind === 'crow';
      const spd = fly ? 0.35 : c.kind === 'deer' ? 1.3 : c.kind === 'rabbit' ? 1.1 : bird ? 0.6 : 0.5, scare = bird ? 2.6 : c.kind === 'deer' ? 4 : c.kind === 'rabbit' ? 2.4 : c.kind === 'frog' ? 1.6 : 0;
      if (scare && d < scare && !c.flee) { c.flee = now + 1800; const a = Math.atan2(c.y - py, c.x - px); c.tx = c.x + Math.cos(a) * 5; c.ty = c.y + Math.sin(a) * 5; if (bird) c.fl = 1; }
      if (c.flee && now > c.flee) { c.flee = 0; c.fl = 0; c.t = now + 4000; }
      if (!c.flee && now > c.t) { c.t = now + 4500 + this.rnd() * 8000; if (this.rnd() < 0.6) { const a = this.rnd() * 6.28, r = 0.8 + this.rnd() * (fly ? 3 : 2); c.tx = c.hx + Math.cos(a) * r; c.ty = c.hy + Math.sin(a) * r; } else { c.tx = c.x; c.ty = c.y; } }
      const dx = c.tx - c.x, dy = c.ty - c.y, dd = Math.hypot(dx, dy);
      if (dd > 0.08) { const sp = (c.flee ? spd * (bird ? 3 : 2) : spd) * dt, nx = c.x + dx / dd * Math.min(sp, dd), ny = c.y + dy / dd * Math.min(sp, dd); if (fly || (bird && c.flee) || this.calm(m, nx, ny)) { c.x = nx; c.y = ny; } else { c.tx = c.x; c.ty = c.y; } if (Math.abs(dx) > 0.02) c.d = dx > 0 ? 1 : -1; c.moving = true; } else c.moving = false;
      if (bird && c.flee) c.z = Math.min(46, c.z + 50 * dt); else if (bird) c.z = Math.max(0, c.z - 40 * dt);
      if (bird && c.flee && c.z >= 44) c.gone = true;
      if (fly && !this.calm(m, c.x, c.y) && !this.nearWater(m, c.x, c.y)) { c.tx = c.hx; c.ty = c.hy; }                      // butterflies and fireflies stay over open ground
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
    const spr = personSprite(f.cls, dir, fr, f.seed, f.color, { noGear: true, small: f.small }); if (p.mood === 'camp') blit(g, prop('crates', 0), X + 30, Y); this.personAt(g, spr, X, Y, hop);
    const top = Y - spr.height * C - 4 - hop;
    // only the person you are closest to is labelled (and may speak); the rest just go about their day. Markers: an elder who may have work for you, a peddler with wares.
    if (dd < 3.8) this.view.poiTag(dd, () => {
      if (f.special) drawTag(g, f.title.toUpperCase(), X, top, '#9ad0ff', { bg: '#14222e', border: '#2a4a64' });
      drawTag(g, f.name, X, top, f.special ? '#ffe9a8' : '#dcd6e8');                                              // tags stack themselves upward (drawTag), name above title, speech above both
      const slot = Math.floor(now / 15000 + f.seed * 0.37); if ((now % 15000) < 3400 && p.mood !== 'afraid' && !p.moving) drawTag(g, sayFor(f, slot), X, top, '#fff', { bg: '#241a34', border: '#6a4a8a' });
    });
    else if (f.kind === 'elder') drawText(g, '!', X - 3, top - 6 - (Math.floor(t / 400) % 2) * C, '#ffd84a', { scale: 2 });
    else if (f.kind === 'peddler') blit(g, uiIcon('coin'), X, top - 4 - (Math.floor(t / 400) % 2) * C);
    if (p.mood === 'afraid') drawText(g, '!', X - 3, top - 10, '#ff4a3a', { scale: 2 });
    if (p.mood === 'sing' && dd < 14) for (let i = 0; i < 2; i++) { const k = ((t / 1600 + i / 2) % 1); cellAt(g, X + 8 + Math.sin(k * 6 + i) * 4, top + 6 - k * 22, k < 0.8 ? '#ffe9a8' : '#a08a60'); }
    
  }
  collect(list, g, t, m, view) {
    const now = srvTime(), ctx = eventCtx(), px = G.pos.x, py = G.pos.y; this.view = view;
    // decor/critters need no list entry order beyond y
    for (const { f, p } of folkFrame(m.id, now, ctx)) { if (p.hidden || Math.abs(p.x - px) > 28 || Math.abs(p.y - py) > 18) continue; list.push({ y: p.y * TS + 8, fn: () => this.drawFolkOne(g, f, p, t, now) }); }
    for (const a of G.actors ?? []) {
      if (a.k === 'lantern') { list.push({ y: a.y * TS + 6, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 6); if (a.lit) { g.fillStyle = 'rgba(255,170,60,.16)'; g.fillRect(X - 22, Y - 40, 44, 44); g.fillStyle = 'rgba(255,200,90,.2)'; g.fillRect(X - 12, Y - 30, 24, 24); } blit(g, shadowSprite(8), X, Y); blit(g, lifeProp('lantern', a.lit ? 1 : 0), X, Y - 12 - Math.sin(t / 500 + a.x) * 2); { const dd = dist(px, py, a.x, a.y); if (dd < 3.2) view.poiTag(dd, () => drawTag(g, a.lit ? 'Lit lantern' : 'Festival Lantern', X, Y - 40, a.lit ? '#ffd890' : '#ffffff')); } } }); continue; }
      if (a.k === 'wagon') { list.push({ y: a.y * TS + 10, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 10), spr = lifeProp('wagon', a.mv ? Math.floor(t / 160) % 4 : 0); blit(g, shadowSprite(26), X, Y); if (a.d === 'l') { g.save(); g.translate(X, 0); g.scale(-1, 1); blit(g, spr, 0, Y - 2); g.restore(); } else blit(g, spr, X, Y - 2); { const dd = dist(px, py, a.x, a.y); if (dd < 4) view.poiTag(dd, () => drawTag(g, a.n, X, Y - 54, '#ffe9a8')); } } }); continue; }
      list.push({ y: a.y * TS + 8, fn: () => { const X = q(a.x * TS), Y = q(a.y * TS + 8), spr = personSprite(a.k === 'guard' ? 'warrior' : 'merchant', a.d || 'd', a.mv ? Math.floor(t / 150) % 4 : 0, a.k === 'child' ? 11 : 5, a.c ?? '#caa24a', { noGear: true, small: a.k === 'child' }); this.personAt(g, spr, X, Y); const top = Y - spr.height * C - 6; { const dd = dist(px, py, a.x, a.y); if (dd < 4 || (a.k === 'child' && dd < 12)) view.poiTag(dd, () => drawTag(g, a.n, X, top, a.k === 'child' ? '#ffd890' : '#ffe9a8')); if (a.b && dd < 14) drawTag(g, a.b.length > 34 ? a.b.slice(0, 33) + '.' : a.b, X, top - 14, '#fff', { bg: '#241a34', border: '#6a4a8a' }); } if (a.k === 'child' && !a.mv) drawText(g, '?', X - 3, top - 24, '#ffd84a', { scale: 2 }); } });
    }
    for (const c of this.critters) list.push({ y: c.y * TS + (c.z > 0 ? 4 : 2), fn: () => this.drawCritter(g, c, t) });
  }
}
void hash;
