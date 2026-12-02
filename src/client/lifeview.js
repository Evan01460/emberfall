// LIFE VIEW — the client side of the living world: the villagers and travellers going about their day (positions come from src/living.js, a pure function of the
// clock, so there is nothing to send), the actors of the world events, and the little animals that wander the land on their own and bolt when you come close.
import { G } from './state.js';
import { TS, T, getMap, blockedAt, dayPhase } from '../world.js';
import { folkNow, sayFor } from '../living.js';
import { blit, drawTag, drawText, cellAt, C, hash, q } from './px.js';
import { personSprite, shadowSprite, prop } from './sprites.js';
import { critterSprite, lifeProp } from './life.js';
import { uiIcon } from './icons.js';
import { attireFor } from './attire.js';
import { WARES } from '../wares.js';
import { regionKey, FAUNA, CRIT, WATER, GLOW } from './fauna.js';

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
let fcKey = -1, fcMap = '', fcList = [];                      // the folk of a map are worked out once per frame, not once for drawing and again for every interaction check
export function folkFrame(mapId, now, ctx) { const k = Math.floor(now / 33); if (k !== fcKey || mapId !== fcMap) { fcKey = k; fcMap = mapId; fcList = folkNow(mapId, now, ctx); } return fcList; }
export const srvTime = () => (G.snapNow != null ? G.snapNow + (performance.now() - (G.snapAt ?? 0)) : Date.now());
export const eventCtx = () => null;                                                                    // (the world-wide events are gone; villagers keep to their own day)

// which animals live where: a few, in the open country, never in or near a village or a building
const WALK = new Set([T.GRASS, T.SAND]);

export class LifeView {
  constructor() { this.critters = []; this.attire = null; this.theme = null; this.culture = null; this.region = 'main'; this.mapId = null; this.barkAt = new Map(); this.seed = 1; this.last = 0; this.bld = null; this.hubs = []; this.nextSpawn = 0; }
  setMap(id) {
    this.mapId = id; this.critters = []; this.barkAt.clear(); this.seed = 1; this.last = performance.now(); this.nextSpawn = 0; const m = getMap(id);
    this.attire = attireFor(m.theme, WARES[id]?.culture ?? null);                       // what the people of this region wear (attire.js)
    this.theme = m.theme; this.culture = WARES[id]?.culture ?? null; this.region = regionKey(id, m.theme);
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
    if (!m.shape || m.cave) return; const px = G.pos.x, py = G.pos.y, night = (() => { const p = dayPhase(srvTime()); return p >= 0.5 && p < 0.95; })(), F = FAUNA[this.region] ?? FAUNA.main, kinds = night ? F.night : F.day, want = night ? 4 : 7;
    this.critters = this.critters.filter((c) => dist(c.x, c.y, px, py) < 26 && !c.gone && (night ? F.night : F.day).includes(c.kind));
    if (this.critters.length < want && now > this.nextSpawn) {                                                                  // at most one new animal every couple of seconds, out of sight
      this.nextSpawn = now + 2200 + this.rnd() * 2500;
      const a = this.rnd() * Math.PI * 2, r = 12 + this.rnd() * 10, x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
      const kind = kinds[Math.floor(this.rnd() * kinds.length)];
      if (this.calm(m, x, y) && !this.hubs.some(([hx, hy]) => dist(hx, hy, x, y) < 16) && !this.critters.some((c) => dist(c.x, c.y, x, y) < 5) && (!WATER.has(kind) || this.nearWater(m, x, y))) {
        this.critters.push({ kind, x, y, hx: x, hy: y, tx: x, ty: y, t: now + this.rnd() * 4000, z: CRIT[kind]?.[0] === 'fly' ? 12 + this.rnd() * 10 : 0, fl: 0, flee: 0, ph: this.rnd() * 6.28, d: 1 });
      }
    }
    for (const c of this.critters) {
      const d = dist(c.x, c.y, px, py), [type, spd, scare] = CRIT[c.kind] ?? ['walk', 0.5, 0], fly = type === 'fly', bird = type === 'bird';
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
    const type = CRIT[c.kind]?.[0] ?? 'walk', fly = type === 'fly', X = c.x * TS, Y = c.y * TS + (fly ? Math.sin(t / 900 + c.ph) * 4 : 0), z = c.z, glow = GLOW[c.kind];
    if (fly || z > 0) blit(g, shadowSprite(6), X, Y + 4);
    let f = 0;
    if (c.kind === 'butterfly') f = Math.floor(t / 130 + c.ph) % 4; else if (fly) f = Math.floor(t / 120 + c.ph) % 2; else if (type === 'bird') f = c.fl ? Math.floor(t / 90) % 2 : 0; else f = c.moving ? Math.floor(t / (c.kind === 'deer' || c.kind === 'reindeer' ? 180 : 130)) % 2 : 0;
    if (c.kind === 'firefly') { const on = Math.sin(t / 650 + c.ph * 3) > -0.2; if (!on) return; f = Math.floor(t / 300) % 2; }
    // lights glow in crisp pixels (a dim cross round the body), never a translucent smear
    if (glow && (c.kind !== 'firefly' || f >= 0) && (c.kind !== 'salamander' || (Math.floor(t / 400) % 2))) { const gx = q(X), gy = q(Y - z - (c.kind === 'firefly' ? 0 : 6)); g.fillStyle = glow[1]; for (const [dx, dy] of [[-C * 2, 0], [C * 2, 0], [0, -C * 2], [0, C * 2]]) g.fillRect(gx + dx, gy + dy, C, C); }
    const spr = critterSprite(c.kind, f); if (c.d < 0) { g.save(); g.translate(q(X), 0); g.scale(-1, 1); blit(g, spr, 0, Y - z); g.restore(); } else blit(g, spr, X, Y - z);
  }

  // ── people ────────────────────────────────────────────────────────────────
  personAt(g, spr, X, Y, hop = 0) { blit(g, shadowSprite(12), X, Y); blit(g, spr, X, Y - hop); }
  drawFolkOne(g, f, p, t, now) {
    const X = q(p.x * TS), hop = p.mood === 'cheer' ? Math.abs(Math.sin(t / 240 + f.seed)) * 6 : 0, Y = q(p.y * TS + 8), moving = p.moving, fr = moving ? Math.floor(t / (p.mood === 'afraid' ? 90 : 160)) % 4 : 0;
    let dir = p.dir; const dd = dist(G.pos.x, G.pos.y, p.x, p.y); if (!moving && dd < 4 && p.mood !== 'sing') dir = Math.abs(G.pos.x - p.x) > Math.abs(G.pos.y - p.y) ? (G.pos.x > p.x ? 'r' : 'l') : G.pos.y > p.y ? 'd' : 'u';       // turns to look at you
    const spr = personSprite(f.cls, dir, fr, f.seed, f.color, { noGear: true, small: f.small, attire: this.attire ?? undefined }); if (p.mood === 'camp') blit(g, prop('crates', 0), X + 30, Y); this.personAt(g, spr, X, Y, hop);
    const top = Y - spr.height * C - 4 - hop;
    // only the person you are closest to is labelled (and may speak); the rest just go about their day. Markers: an elder who may have work for you, a peddler with wares.
    if (dd < 3.8) this.view.poiTag(dd, () => {
      if (f.special) drawTag(g, f.title.toUpperCase(), X, top, '#9ad0ff', { bg: '#14222e', border: '#2a4a64' });
      drawTag(g, f.name, X, top, f.special ? '#ffe9a8' : '#dcd6e8');                                              // tags stack themselves upward (drawTag), name above title, speech above both
      const slot = Math.floor(now / 15000 + f.seed * 0.37); if ((now % 15000) < 3400 && p.mood !== 'afraid' && !p.moving) drawTag(g, sayFor(f, slot), X, top, '#fff', { bg: '#241a34', border: '#6a4a8a' });
    });
    else if (f.kind === 'elder') drawText(g, '!', X - 3, top - 6 - (Math.floor(t / 400) % 2) * C, '#ffd84a', { scale: 2 });
    else if (f.kind === 'peddler') blit(g, uiIcon('coin'), X, top - 4 - (Math.floor(t / 400) % 2) * C);
    { const mk = G.hmarks?.get(f.id); if (mk) drawText(g, mk === 'done' ? '?' : '!', X - 3, top - (dd < 3.8 ? (f.special ? 52 : 34) : 6) - (Math.floor(t / 400) % 2) * C, mk === 'done' ? '#6af08a' : '#ffd84a', { scale: 2 }); }
    if (p.mood === 'afraid') drawText(g, '!', X - 3, top - 10, '#ff4a3a', { scale: 2 });
    if (p.mood === 'sing' && dd < 14) for (let i = 0; i < 2; i++) { const k = ((t / 1600 + i / 2) % 1); cellAt(g, X + 8 + Math.sin(k * 6 + i) * 4, top + 6 - k * 22, k < 0.8 ? '#ffe9a8' : '#a08a60'); }
    
  }
  collect(list, g, t, m, view) {
    const now = srvTime(), ctx = eventCtx(), px = G.pos.x, py = G.pos.y; this.view = view;
    // decor/critters need no list entry order beyond y
    for (const { f, p } of folkFrame(m.id, now, ctx)) { if (p.hidden || Math.abs(p.x - px) > 28 || Math.abs(p.y - py) > 18) continue; list.push({ y: p.y * TS + 8, fn: () => this.drawFolkOne(g, f, p, t, now) }); }
    for (const a of G.actors ?? []) {                                                                         // the things YOUR help request has put out in the world (only you see them)
      list.push({ y: a.y * TS + 8, fn: () => {
        const X = q(a.x * TS), Y = q(a.y * TS + 8), dd = dist(px, py, a.x, a.y);
        if (a.k === 'sack') { const pulse = Math.floor(t / 420) % 2; blit(g, shadowSprite(10), X, Y); blit(g, lifeProp('satchel', pulse), X, Y); if (pulse) cellAt(g, X + 6, Y - 18, '#fff2b0'); else cellAt(g, X - 8, Y - 14, '#ffe36b'); if (dd < 3.6) view.poiTag(dd, () => drawTag(g, a.n, X, Y - 26, '#ffe9a8')); }
        else if (a.k === 'pet') { const spr = critterSprite(a.sp === 'deer' ? 'deer' : 'rabbit', a.mv ? Math.floor(t / 160) % 2 : 0); blit(g, shadowSprite(8), X, Y); if (a.d === 'l') { g.save(); g.translate(X, 0); g.scale(-1, 1); blit(g, spr, 0, Y); g.restore(); } else blit(g, spr, X, Y); if (dd < 4) view.poiTag(dd, () => drawTag(g, a.n, X, Y - spr.height * C - 6, '#ffd8a8')); if (a.b) drawTag(g, a.b, X, Y - spr.height * C - 20, '#fff', { bg: '#241a34', border: '#6a4a8a' }); }
        else { const spr = personSprite('merchant', a.d || 'd', a.mv ? Math.floor(t / 150) % 4 : 0, 9, '#c8a060', { noGear: true }); this.personAt(g, spr, X, Y); const top = Y - spr.height * C - 6; if (dd < 4) view.poiTag(dd, () => drawTag(g, a.n, X, top, '#ffe9a8')); if (a.b) drawTag(g, a.b, X, top - 20, '#fff', { bg: '#241a34', border: '#6a4a8a' }); if (!a.b) drawText(g, '!', X - 3, top - 4 - (Math.floor(t / 400) % 2) * C, '#ff6a5a', { scale: 2 }); }
      } });
    }
    for (const c of this.critters) list.push({ y: c.y * TS + (c.z > 0 ? 4 : 2), fn: () => this.drawCritter(g, c, t) });
  }
}
void hash;
