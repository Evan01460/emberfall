// ─────────────────────────────────────────────────────────────────────────────
// WORLD GEOMETRY — deterministic tile maps shared by server and client.
// Coordinates are in tile units (floats). A tile (tx,ty) spans [tx,tx+1) × [ty,ty+1).
// Two realms: "main" (Lanternfall and its wilds) and "hollow" (the mirror realm).
// ─────────────────────────────────────────────────────────────────────────────
import { HAND_TOWNS } from './wares.js';
import { EXP_ZONES, SPIRE_ZONES, SPIRE_FLOORS, FAR_EDGES, FAR_POS, REALM_EDGES, REALM_POS, KINGDOM_EDGES, KINGDOM_POS } from './expansion.js';
import { RAIDS } from './raids.js';
import { Rng } from './rng.js';
import { regionSize } from './regionsize.js';
import { rockStyleFor } from './rockstyle.js';

export const TS = 32;
export const T = { GRASS: 0, PATH: 1, WATER: 2, TREE: 3, ROCK: 4, WALL: 5, FLOOR: 6, SAND: 7, HOLLOW: 8, CRYSTAL: 9, DOOR: 10, COBBLE: 11, BRIDGE: 12, SHELF: 13, RUG: 14, VOID: 15, CHASM: 16 };
const BLOCK = new Set([T.WATER, T.TREE, T.ROCK, T.WALL, T.CRYSTAL, T.SHELF, T.CHASM]);
export const PLAYER_R = 0.28;
export const PLAYER_SPEED = 4.4;      // tiles / second
// The hand-built maps (Lanternfall, the Quarry, Gloomwood, the two Shadow maps) are kept as the CORE of a much larger, naturally generated map: their
// buildings, roads, NPCs and quest spots keep their layout and sit at an offset (ox, oy) inside the new frame, their exits move out to the new edges, and
// the land between is generated like every other region. TW() turns an old in-core coordinate into the new frame.
export const REFRAME = { town: { W: 132, H: 96, ox: 40, oy: 30 }, quarry: { W: 128, H: 84, ox: 34, oy: 22 }, gloomwood: { W: 124, H: 80, ox: 30, oy: 20 }, hollow_reach: { W: 112, H: 80, ox: 24, oy: 18 }, hollow_depths: { W: 88, H: 64, ox: 20, oy: 14 } };
export const TW = (id, x, y) => ({ x: x + REFRAME[id].ox, y: y + REFRAME[id].oy });
// where you arrive when you come in through one of those maps' edge exits (along = the old exit's centre line)
export const edgeArrive = (id, side, along) => { const f = REFRAME[id]; return side === 'w' ? { x: 5.5, y: along + f.oy } : side === 'e' ? { x: f.W - 5.5, y: along + f.oy } : side === 'n' ? { x: along + f.ox, y: 5.5 } : { x: along + f.ox, y: f.H - 5.5 }; };
export const TOWN_HOME = TW('town', 26.5, 19.5);

// ── Builder helpers ─────────────────────────────────────────────────────────
function mk(id, name, w, h, fill, theme) {
  return { id, name, w, h, theme, tiles: new Uint8Array(w * h).fill(fill), solid: new Uint8Array(w * h), decor: [], portals: [], points: [], mobSpawns: [], safe: [], spawn: { x: 2, y: 2 } };
}
const inb = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;
const set = (m, x, y, t) => { if (inb(m, x, y)) m.tiles[y * m.w + x] = t; };
export const tileAt = (m, x, y) => (inb(m, x, y) ? m.tiles[y * m.w + x] : T.WALL);
export const isBlockedTile = (m, tx, ty) => BLOCK.has(tileAt(m, tx, ty)) || (inb(m, tx, ty) && m.solid[ty * m.w + tx] === 1);
function rect(m, x, y, w, h, t) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(m, i, j, t); }
function box(m, x, y, w, h, doorX) {
  rect(m, x, y, w, h, T.WALL); rect(m, x + 1, y + 1, w - 2, h - 2, T.FLOOR);
  const dx = doorX ?? x + Math.floor(w / 2); set(m, dx, y + h - 1, T.DOOR);
  return { x, y, w, h, door: { x: dx, y: y + h - 1 } };
}
function line(m, x1, y1, x2, y2, t, wd = 2, only = null) {
  let x = x1, y = y1;
  const step = () => { const x0 = Math.round(x - (wd - 1) / 2), y0 = Math.round(y - (wd - 1) / 2); if (only === null) rect(m, x0, y0, wd, wd, t); else for (let j = y0; j < y0 + wd; j++) for (let i = x0; i < x0 + wd; i++) if (tileAt(m, i, j) === only) set(m, i, j, t); };
  step();
  while (Math.round(x) !== x2 || Math.round(y) !== y2) {
    if (Math.round(x) !== x2 && (Math.abs(x2 - x) >= Math.abs(y2 - y) || Math.round(y) === y2)) x += Math.sign(x2 - x);
    else y += Math.sign(y2 - y);
    step();
  }
}
function polyline(m, pts, t, wd, only = null) { for (let i = 0; i < pts.length - 1; i++) line(m, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], t, wd, only); }
function scatter(m, t, density, rng, ok = () => true, only = null) {
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if ((only === null || m.tiles[y * m.w + x] === only) && ok(x, y) && rng.chance(density)) set(m, x, y, t);
  }
}
function blob(m, cx, cy, r, t, rng) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r * (0.7 + rng.next() * 0.5)) set(m, cx + x, cy + y, t);
}
function ring(m, t) { for (let i = 0; i < m.w; i++) { set(m, i, 0, t); set(m, i, m.h - 1, t); } for (let j = 0; j < m.h; j++) { set(m, 0, j, t); set(m, m.w - 1, j, t); } }
const near = (x, y, cx, cy, r) => Math.abs(x - cx) <= r && Math.abs(y - cy) <= r;
// Things you cannot walk through: stations, NPCs, chests, big props. Hidden/secret points stay walkable (they may not exist for you).
const SOLID_KINDS = new Set(['forge', 'cauldron', 'exchange', 'camp', 'bazaar', 'gate', 'chest', 'npc', 'waystone', 'sign', 'board']);
const solidAt = (m, x, y, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inb(m, x + i, y + j)) m.solid[(y + j) * m.w + x + i] = 1; };
const pt = (m, kind, id, x, y, extra = {}) => { m.points.push({ id: `${m.id}.${id}`, kind, x: x + 0.5, y: y + 0.5, ...extra }); if (SOLID_KINDS.has(kind) && !extra.hidden && !extra.secret) solidAt(m, x, y); };
// Decoration: purely visual unless solid. kind selects the sprite; (x,y) is the top-left tile, w×h tiles.
const deco = (m, kind, x, y, { solid = true, w = 1, h = 1 } = {}) => { m.decor.push({ kind, x, y, w, h, solid }); if (solid) solidAt(m, x, y, w, h); };
// A solid prop is only kept if every station, node, portal and spawn is still reachable afterwards.
function everythingReachable(m) {
  const seen = reach(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y));
  const ok = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy; return inb(m, tx, ty) && seen[ty * m.w + tx]; });
  return m.points.every((p) => p.hidden || ok(p.x, p.y)) && m.portals.every((p) => ok(p.x, p.y)) && m.mobSpawns.every((s) => ok(s.x, s.y)) && (!m.bossSpawn || ok(m.bossSpawn.x, m.bossSpawn.y));
}
function chests(m, rng, n, opts, name) {
  for (const [x, y] of place(m, rng, n, opts)) {
    pt(m, 'chest', `chest${x}_${y}`, x, y, { name });
    if (!everythingReachable(m)) { m.points.pop(); m.solid[y * m.w + x] = 0; }
  }
}
const decoScatter = (m, rng, kind, n, opts = {}, placeOpts = {}) => {
  const done = [];
  for (const [x, y] of place(m, rng, n, { gap: 4, ...placeOpts })) {
    deco(m, kind, x, y, opts);
    if (opts.solid !== false && !everythingReachable(m)) { m.decor.pop(); m.solid[y * m.w + x] = 0; } else done.push([x, y]);
  }
  return done;
};
// helpers for composing a scene: what is around a tile
const countNear = (m, x, y, r, pred) => { let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (pred(tileAt(m, x + i, y + j))) n++; return n; };
const isWater = (t) => t === T.WATER, isTreeT = (t) => t === T.TREE, isRoadT = (t) => t === T.PATH || t === T.COBBLE || t === T.BRIDGE;
const villageHubs = (m) => m.points.filter((p) => p.kind === 'npc' && (p.role === 'vendor' || p.role === 'tavern')).map((p) => [p.x, p.y]);
const nearHub = (hubs, x, y, r) => hubs.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < r);
const softFree = (m, x, y) => (tileAt(m, x, y) === T.GRASS || tileAt(m, x, y) === T.SAND) && !isBlockedTile(m, x, y) && !m.decor.some((d) => x >= d.x - 1 && x <= d.x + (d.w ?? 1) && y >= d.y - 1 && y <= d.y + (d.h ?? 1)) && !m.points.some((p) => Math.abs(Math.floor(p.x) - x) + Math.abs(Math.floor(p.y) - y) < 2);
// Loose stones: groups of one to three lying where stones do - at the foot of the mountains, along a shore - never on a road or in a village. A group is a rock with a couple of
// smaller ones beside it. Small ones can be walked over; clusters and boulders are solid.
const STONE_KINDS = [[0, 3, false], [1, 3, false], [2, 2, false], [3, 2, false], [4, 1, true], [5, 1, true]];   // [variant, weight, solid]: pebbles, small, medium, mossy, cluster, boulder
function stones(m, rng, n, placeOpts = {}) {
  const rd = rockDistance(m, 10), hubs = villageHubs(m), done = [];
  const anchors = place(m, rng, Math.ceil(n / 2), { gap: 8, foot: false, onlyOn: [T.GRASS, T.SAND], ...placeOpts, ok: (x, y) => {
    const d = rd[y * m.w + x]; if (d < 2 || countNear(m, x, y, 2, isRoadT) > 0 || nearHub(hubs, x, y, 14)) return false;
    const p = d <= 8 ? 0.85 : countNear(m, x, y, 3, isWater) > 0 ? 0.45 : 0.08; return hh(x, y, 77) < p;
  } });
  for (const [x, y] of anchors) {
    const big = hh(x, y, 78); let v = big < 0.18 ? 5 : big < 0.34 ? 4 : big < 0.6 ? 2 : big < 0.8 ? 3 : 1;
    const put = (px, py, vv) => { const solid = vv >= 4; deco(m, 'stone', px, py, { solid }); m.decor[m.decor.length - 1].v = vv; if (solid && !everythingReachable(m)) { m.decor.pop(); m.solid[py * m.w + px] = 0; return false; } done.push([px, py]); return true; };
    if (!put(x, y, v)) continue;
    const extra = Math.floor(hh(x, y, 79) * 3); const offs = [[1, 0], [-1, 1], [1, 1], [0, 1], [-1, 0]].sort((p, q) => hh(x + p[0], y + p[1], 80) - hh(x + q[0], y + q[1], 80));
    for (let k = 0, made = 0; k < offs.length && made < extra; k++) { const px = x + offs[k][0], py = y + offs[k][1]; if (softFree(m, px, py)) { put(px, py, hh(px, py, 81) < 0.6 ? 0 : 1); made++; } }
  }
  return done;
}
// SCENES out in the wild you can use (see progress.js interactDecor). Each is composed like a place, not scattered like litter: berry bushes in a patch along the edge of a wood, fairy
// rings in a glade in the trees, an apiary of hives in a row near the trees, a travellers' camp (a cooking fire with seats) beside the road, a signpost where each road leaves the
// region, fishing spots on open water that has a bank. Nothing goes in a village, on a road, or against a tree that would hide it.
const LIFE = {
  main: { berrybush: 8, mushroomring: 2, beehive: 3, cookfire: 2, fishspot: 4 }, snow: { berrybush: 3, mushroomring: 1, cookfire: 2, fishspot: 2 },
  desert: { cookfire: 1, fishspot: 2 }, swamp: { berrybush: 4, mushroomring: 4, beehive: 2, cookfire: 1, fishspot: 4 }, volcano: { cookfire: 1 },
  fungal: { berrybush: 3, mushroomring: 5, cookfire: 1, fishspot: 2 }, coral: { berrybush: 4, beehive: 2, cookfire: 1, fishspot: 5 },
  bonewaste: { cookfire: 1 }, brass: { cookfire: 1, fishspot: 1 }, astral: { cookfire: 1, mushroomring: 2 },
};
function lifeProps(m, rng, K, theme, avoid) {
  const list = LIFE[theme] ?? LIFE.main, done = [], hubs = villageHubs(m), road = (_m, x, y, r = 2) => countNear(m, x, y, r, isRoadT) > 0;
  const add = (kind, x, y, o = {}) => { deco(m, kind, x, y, { solid: kind !== 'mushroomring' && kind !== 'stump', ...o }); if (o.solid !== false && kind !== 'mushroomring' && kind !== 'stump' && !everythingReachable(m)) { m.decor.pop(); m.solid[y * m.w + x] = 0; return false; } done.push([x, y, 1]); return true; };
  const anchors = (n, gap, ok) => place(m, rng, Math.max(0, Math.round(n * K)), { gap, avoid, onlyOn: [T.GRASS, T.SAND], ok: (x, y) => !nearHub(hubs, x, y, 13) && ok(x, y) });
  const cluster = (kind, x, y, offs, maxN) => { add(kind, x, y); let made = 1; for (const [dx, dy] of offs) { if (made >= maxN) break; if (softFree(m, x + dx, y + dy) && !road(m, x + dx, y + dy, 1)) { if (add(kind, x + dx, y + dy)) made++; } } };
  // berry bushes: a patch of two or three on the edge of a wood
  if (list.berrybush) for (const [x, y] of anchors(list.berrybush / 2.5, 12, (x, y) => { const t = countNear(m, x, y, 2, isTreeT); return t >= 2 && t <= 9 && !road(m, x, y, 2); })) cluster('berrybush', x, y, [[2, 0], [1, 1], [-2, 1], [0, 2]], 2 + Math.floor(hh(x, y, 91) * 2));
  // fairy rings: in a glade with trees all round
  if (list.mushroomring) for (const [x, y] of anchors(list.mushroomring, 16, (x, y) => countNear(m, x, y, 4, isTreeT) >= 9 && countNear(m, x, y, 2, isTreeT) <= 2 && !road(m, x, y, 3))) add('mushroomring', x, y, { solid: false });
  // an apiary: hives in a row near the trees
  if (list.beehive) for (const [x, y] of anchors(list.beehive / 3, 20, (x, y) => countNear(m, x, y, 3, isTreeT) >= 3 && !road(m, x, y, 2))) cluster('beehive', x, y, [[2, 0], [4, 0], [-2, 0]], 2 + Math.floor(hh(x, y, 92) * 2));
  // a travellers' camp: a cooking fire with a seat either side, near a road but away from the village and the region's exits
  if (list.cookfire) for (const [x, y] of anchors(list.cookfire / 2, 24, (x, y) => road(m, x, y, 3) && !road(m, x, y, 1) && !m.portals.some((p) => Math.hypot(p.x - x, p.y - y) < 16))) {
    if (add('cookfire', x, y)) for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2]].slice(0, 2 + (hh(x, y, 93) < 0.4 ? 1 : 0))) if (softFree(m, x + dx, y + dy) && !road(m, x + dx, y + dy, 0)) add('stump', x + dx, y + dy, { solid: false });
  }
  // a signpost where each road leaves the region: beside the road a few steps in from the exit
  for (const p of m.portals.slice(0, 4)) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2; let best = null, bd = 1e9;
    for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) { const x = Math.floor(cx) + i, y = Math.floor(cy) + j, d = Math.hypot(i, j); if (d < 6 || d >= bd || !road(m, x, y, 2) || road(m, x, y, 0) || !softFree(m, x, y) || avoid.some(([ax, ay, ar]) => near(x, y, ax, ay, ar))) continue; best = [x, y]; bd = d; }
    if (best && !m.decor.some((d) => d.kind === 'signpost' && Math.hypot(d.x - best[0], d.y - best[1]) < 14)) add('signpost', best[0], best[1]);
  }
  // fishing spots on open water with a bank
  if (list.fishspot) {
    const reachS = reach(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y)), want = Math.max(0, Math.round(list.fishspot * K)), spots = [];
    for (let tries = 0; tries < 3000 && spots.length < want; tries++) {
      const x = rng.int(6, m.w - 7), y = rng.int(6, m.h - 7); if (tileAt(m, x, y) !== T.WATER) continue;
      if (!(tileAt(m, x - 1, y) === T.WATER && tileAt(m, x + 1, y) === T.WATER && tileAt(m, x, y - 1) === T.WATER && tileAt(m, x, y + 1) === T.WATER)) continue;
      const bank = [[0, -2], [0, 2], [-2, 0], [2, 0]].find(([dx, dy]) => { const bx = x + dx, by = y + dy; return inb(m, bx, by) && reachS[by * m.w + bx] && !isBlockedTile(m, bx, by) && !road(m, bx, by, 0); });
      if (!bank || nearHub(hubs, x, y, 12) || spots.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) < 18) || avoid.some(([ax, ay, ar]) => near(x, y, ax, ay, ar + 1)) || m.decor.some((d) => Math.abs(d.x - x) <= 1 && Math.abs(d.y - y) <= 1)) continue;
      spots.push([x, y]); deco(m, 'fishspot', x, y, { solid: false });
    }
  }
  return done;
}
const portal = (m, x, y, w, h, to, label, extra = {}) => { m.portals.push({ x, y, w, h, to, label, ...extra }); };

const BLOCK_LUT = (() => { const l = new Uint8Array(64); for (const t of BLOCK) l[t] = 1; return l; })();
function reach(m, sx, sy) {                                                           // flood fill over walkable tiles (typed arrays: this runs hundreds of times per map built)
  const w = m.w, h = m.h, tiles = m.tiles, solid = m.solid, seen = new Uint8Array(w * h), q = new Int32Array(w * h); let head = 0, tail = 0;
  const s0 = sy * w + sx; seen[s0] = 1; q[tail++] = s0;
  while (head < tail) {
    const i = q[head++], x = i % w, y = (i - x) / w;
    if (x + 1 < w) { const j = i + 1; if (!seen[j] && !BLOCK_LUT[tiles[j]] && solid[j] !== 1) { seen[j] = 1; q[tail++] = j; } }
    if (x > 0) { const j = i - 1; if (!seen[j] && !BLOCK_LUT[tiles[j]] && solid[j] !== 1) { seen[j] = 1; q[tail++] = j; } }
    if (y + 1 < h) { const j = i + w; if (!seen[j] && !BLOCK_LUT[tiles[j]] && solid[j] !== 1) { seen[j] = 1; q[tail++] = j; } }
    if (y > 0) { const j = i - w; if (!seen[j] && !BLOCK_LUT[tiles[j]] && solid[j] !== 1) { seen[j] = 1; q[tail++] = j; } }
  }
  return seen;
}
export const reachableFrom = reach;

// Place `n` items on free, reachable tiles (away from entrance + each other).
function place(m, rng, n, { minX = 0, maxX = m.w - 1, minY = 0, maxY = m.h - 1, gap = 3, avoid = [], onlyOn = null, ok = null, foot = true } = {}) {
  const base = reach(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y)), out = [], mouths = Object.keys(m).filter((k) => k.startsWith('mouth_') || k === 'stairs' || k === 'exit').map((k) => m[k]).filter((q) => q && typeof q.x === 'number'), rd = foot && m.shape && !m.cave ? (RD.get(m) ?? (RD.set(m, rockDistance(m, 3)), RD.get(m))) : null;
  let tries = 0;
  while (out.length < n && tries++ < 4000) {
    const x = rng.int(minX, maxX), y = rng.int(minY, maxY);
    if (!base[y * m.w + x] || isBlockedTile(m, x, y)) continue;
    if (onlyOn && !onlyOn.includes(tileAt(m, x, y))) continue;
    if (avoid.some(([ax, ay, ar]) => near(x, y, ax, ay, ar))) continue;
    if (out.some(([ox, oy]) => Math.abs(ox - x) + Math.abs(oy - y) < gap)) continue;
    if (rd ? m.points.some((p) => Math.abs(Math.floor(p.x) - x) + Math.abs(Math.floor(p.y) - y) < 3) : m.points.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 2)) continue;   // outdoors: at least a tile of air between two things, on every side
    if (rd && rd[y * m.w + x] <= 2) continue;                                                              // nothing stands on a mountain's foot
    if (rd && (tileAt(m, x - 1, y + 1) === T.TREE || tileAt(m, x, y + 1) === T.TREE || tileAt(m, x + 1, y + 1) === T.TREE)) continue;   // a tree in front would hide it
    if (m.decor.some((d) => x >= d.x - 1 && x <= d.x + (d.w ?? 1) && y >= d.y - 1 && y <= d.y + (d.h ?? 1))) continue;   // nothing is put on or against another prop
    if (mouths.some((q) => Math.abs(q.x - x - 0.5) <= 2 && Math.abs(q.y - y - 0.5) <= 2)) continue;   // never on a dungeon mouth or stair
    if (ok && !ok(x, y)) continue;
    out.push([x, y]);
  }
  return out;
}
function carve(m, x, y, r, t) { rect(m, x - r, y - r, r * 2 + 1, r * 2 + 1, t); }

// ── Maps ────────────────────────────────────────────────────────────────────
function buildTown() {
  const m = mk('town', 'Lanternfall', 52, 36, T.GRASS, 'main'), rng = new Rng(101);
  m.safe.push({ x: 0, y: 0, w: m.w, h: m.h });
  m.spawn = { x: 26, y: 19 };
  rect(m, 15, 10, 22, 15, T.COBBLE);                                    // plaza
  polyline(m, [[37, 18], [51, 18]], T.PATH, 3, T.GRASS); polyline(m, [[0, 18], [15, 18]], T.PATH, 3, T.GRASS); polyline(m, [[26, 25], [26, 35]], T.PATH, 3, T.GRASS);
  polyline(m, [[10, 24], [10, 18]], T.PATH, 2, T.GRASS);
  // buildings (doors face the plaza/roads)
  const bs = [box(m, 5, 4, 11, 7, 10), box(m, 36, 4, 10, 7, 41), box(m, 20, 3, 12, 8, 26), box(m, 4, 22, 12, 9, 10)];
  polyline(m, [[10, 11], [10, 18]], T.PATH, 2, T.GRASS); polyline(m, [[41, 11], [41, 18]], T.PATH, 2, T.GRASS);   // door paths: only over grass, never across the plaza
  // trees only on untouched grass, away from buildings, plaza and exits
  const keep = (x, y) => !bs.some((b) => x >= b.x - 2 && x < b.x + b.w + 2 && y >= b.y - 2 && y < b.y + b.h + 2) && !(x >= 13 && x < 39 && y >= 8 && y < 27) && !(y >= 15 && y <= 21 && (x < 6 || x > 45)) && !(x >= 22 && x <= 30 && y > 25);
  scatter(m, T.TREE, 0.2, rng, keep, T.GRASS);
  rect(m, 25, 17, 2, 2, T.COBBLE);
  deco(m, 'fountain', 25, 17, { w: 2, h: 2 });
  furnishTown(m);
  pt(m, 'forge', 'forge', 8, 7, { name: 'Forge & Anvil', icon: '' });
  pt(m, 'cauldron', 'cauldron', 39, 7, { name: 'Alchemist\'s Cauldron', icon: '' });
  pt(m, 'exchange', 'board', 24, 6, { name: 'Exchange Board', icon: '' });
  pt(m, 'npc', 'vendor', 22, 14, { name: 'Pell the Vendor', icon: '', role: 'vendor', ware: 'town', town: 'Lanternfall', lines: ['Raw goods at honest prices! Ore, coal, hide, herbs, ink, parchment — I sell high and buy low, so check the Exchange first.'] });
  pt(m, 'npc', 'warden', 29, 21, { name: 'Warden Hale', icon: '', role: 'lore', lines: ['Welcome to Lanternfall. Fighters bring back what the wilds hide; smiths and brewers turn it into gear; merchants move it. Nobody here thrives alone.', 'East: the Whispering Quarry. West: Gloomwood. South: the Drowned Archive — and rumour says it sits on a sealed gate to somewhere else.'] });
  pt(m, 'npc', 'innkeeper', 9, 26, { name: 'Marta the Innkeeper', icon: '', role: 'tavern' });
  pt(m, 'npc', 'trainer', 36, 25, { name: 'Drillmaster Korvan', icon: '', role: 'trainer', lines: ['Levels are what the world gives you. Strength is what you take from it.'] });
  pt(m, 'npc', 'broker_figure', 29, 6, { name: 'The Veiled Broker', icon: '', role: 'hidden', hidden: 'broker' });
  pt(m, 'npc', 'brewmaster', 43, 7, { name: 'Old Brewmaster', icon: '', role: 'hidden', hidden: 'transmuter' });
  pt(m, 'npc', 'stranger', 13, 28, { name: 'Corner-Table Stranger', icon: '', role: 'hidden', hidden: 'desperado' });
  pt(m, 'npc', 'sign_gloom', 6, 16, { name: 'Signpost', icon: '', role: 'lore', lines: ['GLOOMWOOD < (Lv 3+). Thorn stags, wisps, witches. Bring herbs back for the Alchemists.'] });
  pt(m, 'npc', 'sign_quarry', 46, 16, { name: 'Signpost', icon: '', role: 'lore', lines: ['> QUARRY (Lv 1+)  Hounds, imps, brutes. Ore, coal and hides. Start here.'] });
  pt(m, 'npc', 'sign_arch', 28, 31, { name: 'Signpost', icon: '', role: 'lore', lines: ['DROWNED ARCHIVE (south) (Lv 5+). Mind the wet pages. Mind the dry ones more.'] });
  portal(m, 51, 16, 1, 5, { map: 'quarry', ...edgeArrive('quarry', 'w', 20.5) }, 'To Whispering Quarry >');
  portal(m, 0, 16, 1, 5, { map: 'gloomwood', ...edgeArrive('gloomwood', 'e', 20.5) }, '< To Gloomwood');
  portal(m, 24, 35, 5, 1, { map: 'archive', x: 28.5, y: 2.5 }, 'To Drowned Archive');
  return m;
}

function furnishTown(m) {
  // Smithy (interior x6..14, y5..9, door at x=10)
  deco(m, 'furnace', 7, 5); deco(m, 'rack', 12, 5); deco(m, 'barrel', 14, 5); deco(m, 'crates', 14, 8); deco(m, 'grindstone', 12, 8); deco(m, 'coalbin', 6, 8);
  // Alchemy hut (interior x37..44, y5..9, door at x=41)
  deco(m, 'potions', 38, 5); deco(m, 'potions', 40, 5); deco(m, 'bookshelf', 37, 8); deco(m, 'table', 43, 5); deco(m, 'barrel', 44, 9); deco(m, 'herbs', 42, 5, { solid: false });
  // Exchange hall (interior x21..30, y4..9, door at x=26)
  deco(m, 'counter', 27, 5, { w: 3 }); deco(m, 'bench', 22, 9); deco(m, 'bench', 30, 9); deco(m, 'plant', 21, 4); deco(m, 'plant', 30, 4); deco(m, 'scale', 28, 5, { solid: false });
  // Tavern (interior x5..14, y23..29, door at x=10)
  deco(m, 'counter', 6, 26, { w: 3 }); deco(m, 'table', 6, 28); deco(m, 'table', 12, 25); deco(m, 'stool', 7, 28, { solid: false }); deco(m, 'stool', 11, 25, { solid: false }); deco(m, 'barrel', 5, 23); deco(m, 'barrel', 14, 23); deco(m, 'fireplace', 14, 26);
  // Windows glow in the front walls
  for (const [x, y] of [[7, 4], [13, 4], [38, 4], [43, 4], [22, 3], [29, 3], [6, 22], [13, 22]]) deco(m, 'window', x, y, { solid: false });
  // Plaza
  deco(m, 'stall', 21, 13, { w: 2 }); deco(m, 'crates', 24, 13); deco(m, 'bench', 19, 19); deco(m, 'bench', 33, 19); deco(m, 'well', 33, 14);
  for (const [x, y] of [[16, 11], [35, 11], [16, 23], [35, 23], [25, 15], [27, 15]]) deco(m, 'lamp', x, y);
  for (const [x, y] of [[18, 16], [34, 17], [20, 22], [31, 12], [17, 14]]) deco(m, 'flowers', x, y, { solid: false });
  for (const [x, y] of [[3, 17], [48, 17], [24, 28], [28, 28]]) deco(m, 'lamp', x, y);
}

function buildQuarry() {
  const m = mk('quarry', 'Whispering Quarry', 64, 40, T.SAND, 'main'), rng = new Rng(202);
  m.spawn = { x: 3, y: 20 };
  scatter(m, T.GRASS, 0.35, rng, () => true, T.SAND);
  for (let i = 0; i < 38; i++) blob(m, rng.int(6, 62), rng.int(2, 38), rng.int(1, 3), T.ROCK, rng);
  ring(m, T.ROCK);
  polyline(m, [[0, 20], [14, 20], [22, 14], [34, 18], [46, 12], [58, 8]], T.PATH, 3);
  polyline(m, [[22, 14], [24, 28], [38, 32], [50, 28]], T.PATH, 3);
  rect(m, 0, 18, 6, 5, T.PATH);
  portal(m, 0, 18, 1, 5, { map: 'town', ...edgeArrive('town', 'e', 18.5) }, '< To Lanternfall');
  // cold-forge nook in the NE corner
  carve(m, 58, 6, 2, T.PATH); rect(m, 54, 5, 3, 3, T.PATH);
  for (const [x, y] of [[56, 3], [57, 3], [58, 3], [59, 3], [60, 3], [56, 9], [57, 9], [58, 9], [59, 9], [60, 9], [61, 4], [61, 5], [61, 6], [61, 7], [61, 8]]) set(m, x, y, T.ROCK);
  pt(m, 'secret', 'coldforge', 58, 6, { name: 'Cold Forge', icon: '', secret: 'coldforge' });
  pt(m, 'secret', 'starfall', 59, 8, { name: 'Fallen Starmetal', icon: '', secret: 'starfall' });
  for (const [x, y] of place(m, rng, 9, { minX: 8, gap: 5, avoid: [[58, 6, 6]] })) pt(m, 'node', `ore${x}_${y}`, x, y, { node: 'ore' });
  for (const [x, y] of place(m, rng, 6, { minX: 8, gap: 5, avoid: [[58, 6, 6]] })) pt(m, 'node', `coal${x}_${y}`, x, y, { node: 'coal' });
  for (const [x, y] of place(m, rng, 12, { minX: 14, gap: 6, avoid: [[58, 6, 5]] })) m.mobSpawns.push({ x, y });
  chests(m, rng, 2, { minX: 16, gap: 14, avoid: [[58, 6, 5]] }, 'Old Chest');
  decoScatter(m, rng, 'cart', 3, {}, { minX: 8 }); decoScatter(m, rng, 'bones', 6, { solid: false }, { minX: 6 });
  return m;
}

function buildGloomwood() {
  const m = mk('gloomwood', 'Gloomwood', 64, 40, T.GRASS, 'main'), rng = new Rng(303);
  m.spawn = { x: 61, y: 20 };
  scatter(m, T.TREE, 0.3, rng);
  for (let i = 0; i < 6; i++) blob(m, rng.int(6, 58), rng.int(4, 36), rng.int(2, 3), T.WATER, rng);
  ring(m, T.TREE);
  polyline(m, [[63, 20], [50, 20], [42, 12], [30, 14], [20, 24], [10, 22], [4, 10]], T.PATH, 3);
  polyline(m, [[42, 12], [44, 30], [30, 34]], T.PATH, 3); polyline(m, [[20, 24], [26, 34]], T.PATH, 3);
  rect(m, 58, 18, 6, 5, T.PATH);
  for (const [x, y] of [[40, 8], [18, 12], [34, 30], [8, 28]]) carve(m, x, y, 3, T.GRASS);
  portal(m, 63, 18, 1, 5, { map: 'town', ...edgeArrive('town', 'w', 18.5) }, 'To Lanternfall >');
  for (const [x, y] of place(m, rng, 11, { maxX: 55, gap: 5 })) pt(m, 'node', `herb${x}_${y}`, x, y, { node: 'herb' });
  for (const [x, y] of place(m, rng, 4, { maxX: 55, gap: 8 })) pt(m, 'node', `hide${x}_${y}`, x, y, { node: 'hide' });
  for (const [x, y] of place(m, rng, 12, { maxX: 52, gap: 6 })) m.mobSpawns.push({ x, y });
  chests(m, rng, 2, { maxX: 52, gap: 14 }, 'Mossy Chest');
  decoScatter(m, rng, 'stump', 5, {}, { maxX: 55 }); decoScatter(m, rng, 'mushrooms', 8, { solid: false }, { maxX: 55 }); decoScatter(m, rng, 'grave', 3, {}, { maxX: 50 });
  return m;
}

function buildArchive() {
  const m = mk('archive', 'Drowned Archive', 56, 40, T.FLOOR, 'main'), rng = new Rng(404);
  m.spawn = { x: 28, y: 2 };
  ring(m, T.WALL);
  for (let i = 0; i < 9; i++) blob(m, rng.int(4, 52), rng.int(5, 36), rng.int(2, 4), T.WATER, rng);
  for (let row = 8; row < 34; row += 5) for (let x = 6; x < 50; x++) if (x % 9 !== 0 && x % 9 !== 1) set(m, x, row, T.SHELF);
  carve(m, 28, 2, 2, T.FLOOR); polyline(m, [[28, 1], [28, 38]], T.FLOOR, 3);
  for (let row = 5; row < 36; row += 5) { polyline(m, [[8, row], [48, row]], T.FLOOR, 1); }
  rect(m, 26, 19, 5, 5, T.RUG);
  rect(m, 23, 33, 11, 6, T.FLOOR); rect(m, 25, 35, 7, 3, T.RUG);
  rect(m, 26, 1, 5, 2, T.FLOOR);
  portal(m, 26, 0, 5, 1, { map: 'town', ...edgeArrive('town', 's', 26.5) }, 'To Lanternfall');
  pt(m, 'secret', 'lectern', 28, 36, { name: 'Cracked Lectern', icon: '', hidden: 'archivist', secret: 'lectern' });
  pt(m, 'gate', 'gate', 28, 38, { name: 'The Sealed Gate', icon: '' });
  for (const [x, y] of place(m, rng, 9, { minY: 6, maxY: 31, gap: 4 })) pt(m, 'node', `shelf${x}_${y}`, x, y, { node: 'shelf' });
  for (const [x, y] of place(m, rng, 9, { minY: 8, maxY: 31, gap: 6, avoid: [[28, 21, 4]] })) m.mobSpawns.push({ x, y });
  m.bossSpawn = { x: 28, y: 21 };
  chests(m, rng, 2, { minY: 6, maxY: 32, gap: 14, avoid: [[28, 21, 5]] }, 'Sealed Chest');
  decoScatter(m, rng, 'table', 3, {}, { minY: 6, maxY: 32, avoid: [[28, 21, 5]] }); decoScatter(m, rng, 'pillar', 4, {}, { minY: 6, maxY: 32, avoid: [[28, 21, 5]] });
  decoScatter(m, rng, 'bones', 8, { solid: false }, { minY: 6, maxY: 33, gap: 3, avoid: [[28, 21, 3]] }); decoScatter(m, rng, 'crates', 4, {}, { minY: 6, maxY: 33, gap: 5, avoid: [[28, 21, 4]] }); decoScatter(m, rng, 'mushrooms', 10, { solid: false }, { minY: 6, maxY: 33, gap: 3, avoid: [[28, 21, 3]] });
  return m;
}

function buildShadowReach() {
  const m = mk('hollow_reach', 'Shadow Reach', 64, 44, T.HOLLOW, 'hollow'), rng = new Rng(505);
  m.spawn = { x: 32, y: 40 };
  scatter(m, T.VOID, 0.2, rng, () => true, T.HOLLOW);
  for (let i = 0; i < 30; i++) blob(m, rng.int(4, 60), rng.int(4, 34), rng.int(1, 3), T.CRYSTAL, rng);
  for (let i = 0; i < 5; i++) blob(m, rng.int(6, 58), rng.int(6, 30), rng.int(2, 4), T.CHASM, rng);
  ring(m, T.CRYSTAL);
  polyline(m, [[32, 42], [32, 30], [18, 24], [30, 14], [44, 22], [32, 6], [32, 1]], T.PATH, 3);
  polyline(m, [[18, 24], [8, 12]], T.PATH, 3); polyline(m, [[44, 22], [56, 12]], T.PATH, 3);
  carve(m, 32, 40, 4, T.HOLLOW); rect(m, 29, 38, 7, 5, T.RUG);
  m.safe.push({ x: 27, y: 36, w: 11, h: 8 });
  portal(m, 29, 43, 7, 1, { map: 'archive', x: 28.5, y: 36.5 }, 'To The Sealed Gate');
  portal(m, 30, 0, 5, 1, { map: 'hollow_depths', ...edgeArrive('hollow_depths', 's', 24.5) }, 'To The Depths');
  pt(m, 'camp', 'camp', 31, 40, { name: 'Camp Fire', icon: '' });
  pt(m, 'bazaar', 'bazaar', 34, 40, { name: 'Shadow Bazaar', icon: '' });
  pt(m, 'npc', 'keeper', 33, 38, { name: 'The Ledger Keeper', icon: '', role: 'lore', lines: ['Everything here is a reflection. Prices too — mundane goods fetch a fortune; Shadow goods go cheap. A clever merchant would carry both ways.', 'Rest at the fire to wash off Dread. Stay too long outside and your Sanity frays. Dice-minded Archivists are the only ones the Shadowfell cannot nibble.'] });
  for (const [x, y] of place(m, rng, 9, { maxY: 33, gap: 5, avoid: [[32, 40, 6]] })) pt(m, 'node', `hore${x}_${y}`, x, y, { node: 'hollow_ore' });
  for (const [x, y] of place(m, rng, 9, { maxY: 33, gap: 5, avoid: [[32, 40, 6]] })) pt(m, 'node', `gb${x}_${y}`, x, y, { node: 'ghostbloom' });
  for (const [x, y] of place(m, rng, 14, { maxY: 33, gap: 5, avoid: [[32, 40, 7]] })) m.mobSpawns.push({ x, y });
  chests(m, rng, 2, { maxY: 33, gap: 14, avoid: [[32, 40, 8]] }, 'Shadow Chest');
  decoScatter(m, rng, 'obelisk', 4, {}, { maxY: 33, avoid: [[32, 40, 7]] }); decoScatter(m, rng, 'bones', 8, { solid: false }, { maxY: 33 });
  return m;
}

function buildShadowDepths() {
  const m = mk('hollow_depths', 'The Depths', 48, 36, T.HOLLOW, 'hollow'), rng = new Rng(606);
  m.spawn = { x: 24, y: 33 };
  scatter(m, T.VOID, 0.25, rng, () => true, T.HOLLOW);
  for (let i = 0; i < 16; i++) blob(m, rng.int(3, 45), rng.int(3, 28), rng.int(1, 3), T.CRYSTAL, rng);
  ring(m, T.CRYSTAL);
  polyline(m, [[24, 35], [24, 12]], T.PATH, 3); polyline(m, [[8, 26], [40, 26]], T.PATH, 3);
  carve(m, 24, 10, 5, T.RUG);
  portal(m, 22, 35, 5, 1, { map: 'hollow_reach', ...edgeArrive('hollow_reach', 'n', 32.5) }, 'To Shadow Reach');
  for (const [x, y] of place(m, rng, 5, { minY: 14, maxY: 30, gap: 5 })) pt(m, 'node', `hore${x}_${y}`, x, y, { node: 'hollow_ore' });
  for (const [x, y] of place(m, rng, 5, { minY: 14, maxY: 30, gap: 5 })) pt(m, 'node', `gb${x}_${y}`, x, y, { node: 'ghostbloom' });
  for (const [x, y] of place(m, rng, 8, { minY: 14, maxY: 30, gap: 5, avoid: [[24, 33, 5]] })) m.mobSpawns.push({ x, y });
  m.bossSpawn = { x: 24, y: 10 };
  chests(m, rng, 1, { minY: 14, maxY: 30, gap: 10, avoid: [[24, 33, 5]] }, 'Shadow Chest');
  decoScatter(m, rng, 'obelisk', 3, {}, { minY: 14, maxY: 30, avoid: [[24, 12, 6]] });
  return m;
}


// ── Day / night: a full cycle every 8 minutes of server time ────────────────────────
export const CYCLE_MS = 8 * 60000;
export const dayPhase = (now) => ((now % CYCLE_MS) + CYCLE_MS) % CYCLE_MS / CYCLE_MS;        // 0 dawn · .25 noon · .5 dusk · .75 midnight
export const isNight = (now) => { const p = dayPhase(now); return p >= 0.5 && p < 0.95; };


// ═════════════════════════════════════════════════════════════════════════════════════════════════════
// PROCEDURAL OVERWORLD — large, deterministic biome zones (same on server and client).
// Terrain from value-noise, roads that wind between landmarks, bridges over water, villages, camps, ruins…
// ═════════════════════════════════════════════════════════════════════════════════════════════════════
const hh = (x, y, sd) => { let v = (x * 374761393 + y * 668265263 + sd * 2147483647) | 0; v = (v ^ (v >>> 13)) * 1274126177 | 0; return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
function noiseField(w, h, seed, scale, oct = 3, warp = 0) {
  const out = new Float32Array(w * h); let amp = 1, tot = 0, sc = scale;
  // domain warping: shifting every sample by a slow second noise bends straight value-noise blobs into the winding, organic shapes real coasts,
  // forests and ridges have
  const wx = warp ? noiseField(w, h, seed + 501, scale * 1.6, 2) : null, wy = warp ? noiseField(w, h, seed + 977, scale * 1.6, 2) : null;
  for (let o = 0; o < oct; o++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i0 = y * w + x, fx = (x + (wx ? (wx[i0] - 0.5) * 2 * warp : 0)) / sc, fy = (y + (wy ? (wy[i0] - 0.5) * 2 * warp : 0)) / sc, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = hh(ix, iy, seed + o), b = hh(ix + 1, iy, seed + o), c = hh(ix, iy + 1, seed + o), d = hh(ix + 1, iy + 1, seed + o), top = a + (b - a) * sx;
      out[i0] += amp * (top + (c + (d - c) * sx - top) * sy);
    }
    tot += amp; amp *= 0.5; sc = Math.max(2, sc / 2);
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const SOLIDISH = new Set([T.WALL, T.FLOOR, T.DOOR, T.COBBLE, T.RUG, T.SHELF]);
// A road finds its own way: A* over the terrain, so it swings round lakes, slips through gaps in a forest, climbs no rock it can avoid, reuses roads that
// already exist (junctions form naturally) and crosses a river where it is narrowest (a bridge). A little noise in the cost makes it meander like a
// cart track instead of a ruler line. It is then carved with a brush whose width wobbles, so the verge is ragged. Never overwrites buildings.
const ROAD_COST = (t) => (t === T.PATH || t === T.BRIDGE || t === T.COBBLE ? 0.3 : t === T.WATER || t === T.CHASM ? 6 : t === T.TREE ? 3.2 : t === T.ROCK || t === T.CRYSTAL ? 9 : SOLIDISH.has(t) ? Infinity : 1);
function road(m, rng, a, b, wd = 3) {
  const w = m.w, h = m.h, N = w * h, sx = clamp(Math.round(a.x), 1, w - 2), sy = clamp(Math.round(a.y), 1, h - 2), gx = clamp(Math.round(b.x), 1, w - 2), gy = clamp(Math.round(b.y), 1, h - 2);
  const g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let l = 2 * k + 1, r = l + 1, m2 = k; if (l < heap.length && heap[l][0] < heap[m2][0]) m2 = l; if (r < heap.length && heap[r][0] < heap[m2][0]) m2 = r; if (m2 === k) break; [heap[m2], heap[k]] = [heap[k], heap[m2]]; k = m2; } } return top; };
  const seed = (rng.int(1, 1e6)) | 0, wob = (x, y) => hh(x >> 2, y >> 2, seed) * 0.7 + hh(x >> 1, y >> 1, seed + 3) * 0.3;
  const goal = gy * w + gx, start = sy * w + sx; g[start] = 0; push(0, start);
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false;
  while (heap.length) {
    const [, i] = pop(); if (closed[i]) continue; closed[i] = 1; if (i === goal) { found = true; break; }
    const x = i % w, y = (i / w) | 0, tc = m.tiles[i];
    for (const [dx, dy, dc] of DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue; const j = ny * w + nx; if (closed[j]) continue;
      const t = m.tiles[j]; let c = ROAD_COST(t); if (c === Infinity && j !== goal && j !== start) continue; if (c === Infinity) c = 1;
      if (dc > 1 && (t === T.WATER || tc === T.WATER || t === T.CHASM || tc === T.CHASM)) continue;                      // bridges run straight
      const edgeD = Math.min(nx, ny, w - 1 - nx, h - 1 - ny), nearEnd = Math.hypot(nx - sx, ny - sy) < 9 || Math.hypot(nx - gx, ny - gy) < 9, pen = edgeD < 5 && !nearEnd ? 25 : 0;
      const ng = g[i] + dc * (c + pen + (c > 0.5 ? wob(nx, ny) * 0.9 : 0)); if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + Math.hypot(gx - nx, gy - ny) * 0.9, j); }
    }
  }
  const path = []; if (found) for (let i = goal; i !== -1; i = from[i]) path.push(i);
  if (!found) { let x = sx, y = sy; path.push(y * w + x); while (x !== gx || y !== gy) { if (x !== gx) x += Math.sign(gx - x); else y += Math.sign(gy - y); path.push(y * w + x); } }
  const brush = (cx, cy, r) => { for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) { if ((i - cx) * (i - cx) + (j - cy) * (j - cy) > r * r + 0.25 || !inb(m, i, j)) continue; const c = tileAt(m, i, j); if (!SOLIDISH.has(c)) set(m, i, j, c === T.WATER || c === T.CHASM ? T.BRIDGE : T.PATH); } };
  const base = wd / 2 + 0.15;
  for (const i of path) { const x = i % w, y = (i / w) | 0, onWater = tileAt(m, x, y) === T.WATER || tileAt(m, x, y) === T.CHASM || tileAt(m, x, y) === T.BRIDGE; brush(x, y, onWater ? base : base - 0.35 + wob(x + 7, y + 3) * 0.7); }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── landmarks: each returns its approach node {x,y}, a walkable tile roads should reach ──────────────────
const LM = {
  // A village has a STYLE (src/culture.js: market, harbor, fort, hamlet, monastery, mining, grove, oasis): its own houses, ground and furnishings, a named
  // vendor with wares of its own, an inn, an elder and a traveller with news - so no two towns look or sound alike.
  village(m, rng, x, y, L) {
    const W = 30, H = 20, x0 = x - 15, y0 = y - 8, style = L.style ?? 'market';
    // the village green follows the land (grass on grass, sand on sand) and has a rounded, ragged edge - not a ruled rectangle
    let nS = 0, nG = 0; for (let j = y0 - 3; j < y0 + H + 1; j++) for (let i = x0 - 1; i < x0 + W + 1; i++) { const c = tileAt(m, i, j); if (c === T.SAND) nS++; else if (c === T.GRASS) nG++; }
    const gnd = style === 'oasis' || style === 'harbor' ? T.SAND : style === 'mining' ? T.ROCK : nS > nG ? T.SAND : T.GRASS;
    for (let j = y0 - 3; j < y0 + H + 1; j++) for (let i = x0 - 1; i < x0 + W + 1; i++) { const nx = (i - (x0 - 1 + (W + 2) / 2)) / ((W + 2) / 2 + 1), ny = (j - (y0 - 3 + (H + 4) / 2)) / ((H + 4) / 2 + 1); if (nx ** 4 + ny ** 4 < 1 + (hh(i, j, 77) - 0.5) * 0.5) set(m, i, j, gnd); }
    rect(m, x0 + 2, y0 + 7, W - 4, 8, style === 'oasis' || style === 'harbor' ? T.SAND : style === 'grove' ? T.PATH : T.COBBLE);
    polyline(m, [[x, y0 + 7], [x, y0 + 17]], T.PATH, 3);
    // the houses: (x offset, width, height) per style
    const plan = { market: [[1, 8, 6], [11, 9, 6], [21, 8, 6]], harbor: [[1, 7, 6], [9, 7, 6], [17, 7, 6], [24, 5, 6]], fort: [[1, 12, 6], [17, 12, 6]], hamlet: [[2, 7, 6], [20, 7, 6]], monastery: [[8, 14, 6]],
      mining: [[0, 6, 6], [7, 6, 6], [14, 6, 6], [21, 8, 6]], grove: [[2, 6, 6], [11, 8, 6], [22, 6, 6]], oasis: [[2, 8, 6], [20, 8, 6]] }[style] ?? [[1, 8, 6], [11, 9, 6], [21, 8, 6]];
    const hs = plan.map(([dx, w, hh]) => box(m, x0 + dx, y0, w, hh, x0 + dx + Math.floor(w / 2)));
    for (const b of hs) { set(m, b.door.x, b.door.y + 1, T.PATH); rect(m, b.door.x - 1, b.door.y + 1, 3, 1, T.PATH); }
    for (const [dx, dy] of [[-8, 12], [8, 12]]) deco(m, 'lamp', x + dx, y0 + dy);
    deco(m, 'well', x - 2, y0 + 9, { w: 1, h: 1 }); deco(m, 'bench', x + 4, y0 + 9); deco(m, 'bench', x - 9, y0 + 9); deco(m, 'flowers', x + 7, y0 + 13, { solid: false }); deco(m, 'flowers', x - 7, y0 + 13, { solid: false });
    const FURN = { market: [['crates', -10, 13], ['barrel', 10, 13], ['banner', -4, 7, false], ['banner', 5, 7, false]], harbor: [['barrel', -11, 13], ['barrel', -10, 14], ['crates', 11, 13], ['crates', 10, 14], ['bones', 12, 9, false]],
      fort: [['pillar', -10, 8], ['pillar', 10, 8], ['banner', -5, 7, false], ['banner', 6, 7, false], ['pillar', -10, 15], ['pillar', 10, 15]], hamlet: [['haystack', -11, 13], ['stump', 11, 13], ['flowers', 3, 14, false]],
      monastery: [['pillar', -6, 8], ['pillar', 7, 8], ['bench', -6, 14], ['bench', 7, 14], ['flowers', 0, 8, false], ['fountain', 0, 12]], mining: [['crates', -10, 13], ['crates', 10, 13], ['barrel', -11, 14], ['bones', 9, 10, false], ['campfire', 0, 14, false]],
      grove: [['stump', -11, 13], ['stump', 11, 12], ['mushrooms', -8, 9, false], ['mushrooms', 9, 14, false], ['flowers', 5, 13, false]], oasis: [['flowers', -6, 13, false], ['flowers', 6, 9, false], ['barrel', 11, 13], ['crates', -11, 13], ['banner', 0, 7, false]] }[style] ?? [];
    for (const [kind, dx, dy, solid] of FURN) if (!isBlockedTile(m, x + dx, y0 + dy)) deco(m, kind, x + dx, y0 + dy, solid === false ? { solid: false } : {});
    // life around the edge: haystacks, stumps and flower beds just outside the green
    for (let k = 0; k < 16; k++) { const a = rng.range(0, Math.PI * 2), rx = x + Math.cos(a) * (W / 2 + 3 + rng.range(0, 4)), ry = y0 + 8 + Math.sin(a) * (H / 2 + 3 + rng.range(0, 3)), tx = Math.round(rx), ty = Math.round(ry), c = tileAt(m, tx, ty); if ((c === T.GRASS || c === T.SAND) && !isBlockedTile(m, tx, ty) && !m.decor.some((d) => d.x === tx && d.y === ty)) { const kd = ['haystack', 'flowers', 'stump', 'flowers', 'mushrooms'][k % 5]; deco(m, kd, tx, ty, kd === 'flowers' || kd === 'mushrooms' ? { solid: false } : {}); } }
    if (style === 'grove') for (let k = 0; k < 14; k++) { const tx = x0 + rng.int(0, W - 1), ty = y0 + rng.int(8, 16); if (Math.abs(tx - x) > 3 && Math.abs(ty - (y0 + 11)) > 2 && tileAt(m, tx, ty) === T.GRASS && !m.decor.some((d) => d.x === tx && d.y === ty)) set(m, tx, ty, T.TREE); }
    pt(m, 'waystone', 'waystone', x + 1, y0 + 12, { name: 'Waystone' });
    pt(m, 'npc', 'vendor', x - 5, y0 + 11, { name: L.vendor ?? 'Village Vendor', role: 'vendor', ware: L.ware ?? null, town: L.town ?? null, lines: ['Fair prices. Fairer than the city, some say.'] });
    pt(m, 'npc', 'trainer', x - 2, y0 + 10, { name: L.trainer ?? 'Veteran Trainer', role: 'trainer', lines: ['Coin well spent here stays with you for life.'] });
    pt(m, 'npc', 'inn', x + 6, y0 + 11, { name: L.inn ?? 'Innkeeper', role: 'tavern', inn: L.innName ?? null });
    pt(m, 'npc', 'elder', x + 11, y0 + 11, { name: L.elder ?? 'Village Elder', role: 'lore', lines: L.lines ?? ['Travellers are always welcome. The roads are getting worse.'] });
    if (L.rumor) pt(m, 'npc', 'traveller', x - 11, y0 + 11, { name: L.traveller ?? 'Traveller', role: 'lore', lines: [L.rumor] });
    for (const b of hs) pt(m, 'chest', `hchest${b.x}`, b.x + 2, b.y + 2, { name: 'Cupboard' });
    m.safe.push({ x: x0 - 1, y: y0 - 3, w: W + 2, h: H + 4 });
    return { x, y: y0 + 11, village: { x: x0, y: y0, w: W, h: H } };
  },
  // The capital: a castle with a throne room, a cathedral, barracks, an inn, an armourer and an apothecary around a great cobbled square. Everything here is safe ground.
  castle(m, rng, x, y, L) {
    const W = 44, H = 34, x0 = x - 22, y0 = y - 17;
    rect(m, x0 - 1, y0 - 2, W + 2, H + 3, T.GRASS); rect(m, x0 + 3, y0 + 14, W - 6, 16, T.COBBLE); rect(m, x0 + 20, y0 + 13, 5, 3, T.COBBLE); polyline(m, [[x, y0 + 29], [x, y0 + 36]], T.PATH, 3);
    const keep = box(m, x0 + 10, y0 + 1, 24, 13, x0 + 22), cath = box(m, x0 + 1, y0 + 2, 8, 8, x0 + 5), barr = box(m, x0 + 35, y0 + 2, 8, 8, x0 + 39), inn = box(m, x0 + 2, y0 + 16, 11, 7, x0 + 7), shop = box(m, x0 + 31, y0 + 16, 11, 7, x0 + 36);
    for (const b of [keep, cath, barr, inn, shop]) { set(m, b.door.x, b.door.y + 1, T.PATH); rect(m, b.door.x - 1, b.door.y + 1, 3, 1, T.COBBLE); }
    rect(m, x0 + 21, y0 + 14, 3, 1, T.COBBLE);
    // the throne room: a dais, pillars and banners
    for (const [dx, dy] of [[12, 3], [12, 9], [31, 3], [31, 9], [18, 6], [26, 6]]) deco(m, 'pillar', x0 + dx, y0 + dy);
    deco(m, 'table', x0 + 21, y0 + 2, { w: 2, h: 1 }); for (const dx of [14, 17, 28, 31]) deco(m, 'banner', x0 + dx, y0 + 2, { solid: false });
    deco(m, 'fountain', x0 + 20, y0 + 22, { w: 2, h: 2 }); for (const [dx, dy] of [[8, 14], [35, 14], [8, 28], [35, 28], [15, 20], [28, 20]]) deco(m, 'lamp', x0 + dx, y0 + dy);
    for (const [dx, dy] of [[14, 25], [29, 25], [6, 25], [37, 25]]) deco(m, 'banner', x0 + dx, y0 + dy, { solid: false });
    for (const [kind, dx, dy] of [['crates', 15, 26], ['barrel', 16, 26], ['crates', 27, 26], ['barrel', 28, 26], ['bench', 12, 24], ['bench', 31, 24], ['flowers', 5, 30], ['flowers', 38, 30], ['flowers', 10, 12], ['flowers', 33, 12]]) if (!isBlockedTile(m, x0 + dx, y0 + dy)) deco(m, kind, x0 + dx, y0 + dy, kind === 'flowers' ? { solid: false } : {});
    pt(m, 'waystone', 'waystone', x0 + 22, y0 + 30, { name: 'Waystone' });
    const N = (id, dx, dy, name, lines, extra = {}) => pt(m, 'npc', id, x0 + dx, y0 + dy, { name, role: 'lore', lines, ...extra });
    N('king', 22, 4, L.king.name, L.king.lines); N('chancellor', 17, 7, L.chancellor.name, L.chancellor.lines); N('captain', 27, 7, L.captain.name, L.captain.lines);
    N('mage', 6, 5, L.mage.name, L.mage.lines); N('crier', 22, 27, L.crier.name, L.crier.lines); N('guard1', 20, 15, 'Royal Guard', ['Move along, citizen. Or stay. The king likes a crowd.']); N('guard2', 24, 15, 'Royal Guard', ['The gate is always open. The king says it is good for morale.']);
    pt(m, 'npc', 'armourer', x0 + 33, y0 + 24, { name: 'Master Brennick, Royal Armourer', role: 'vendor', ware: L.ware, town: 'Aurelion', lines: ['Royal steel, royal prices.'] });
    pt(m, 'npc', 'apothecary', x0 + 38, y0 + 24, { name: 'Sister Maren, Court Apothecary', role: 'vendor', ware: L.apoth, town: 'Aurelion Court', lines: ['Everything is brewed within the hour.'] });
    pt(m, 'npc', 'innkeeper', x0 + 7, y0 + 24, { name: 'Gilda of the Crown Inn', role: 'tavern', inn: 'The Gilded Crown' });
    pt(m, 'npc', 'trainer', x0 + 18, y0 + 22, { name: 'Royal Drillmaster Aldric', role: 'trainer', lines: ['The crown pays for the finest instruction. You pay for the rest.'] });
    for (const b of [cath, barr, inn, shop]) pt(m, 'chest', `cchest${b.x}`, b.x + 2, b.y + 2, { name: 'Cupboard' });
    m.safe.push({ x: x0 - 1, y: y0 - 2, w: W + 2, h: H + 3 });
    return { x, y: y0 + 31, village: { x: x - 15, y: y - 8, w: 30, h: 20 } };
  },
  camp(m, rng, x, y, L) {
    blob(m, x, y, 6, T.SAND, rng); rect(m, x - 1, y - 1, 3, 3, T.PATH);
    deco(m, 'campfire', x, y, { solid: false }); deco(m, 'tent', x - 4, y - 3); deco(m, 'tent', x + 3, y - 3); deco(m, 'crates', x + 4, y + 2); deco(m, 'barrel', x - 4, y + 2); deco(m, 'bones', x + 1, y + 3, { solid: false });
    pt(m, 'chest', `campchest${x}`, x - 1, y + 4, { name: L.chest ?? 'Camp Chest' });
    for (const [dx, dy] of [[-3, 0], [3, 1], [0, -4], [0, 4]]) m.mobSpawns.push({ x: x + dx, y: y + dy });
    if (L.elite !== false) m.eliteSpawns.push({ x: x + 1, y: y - 1 });
    return { x, y: y + 2 };
  },
  ruin(m, rng, x, y, L) {
    const w = L.w ?? 15, h = L.h ?? 10, x0 = x - Math.floor(w / 2), y0 = y - Math.floor(h / 2);
    rect(m, x0, y0, w, h, T.WALL); rect(m, x0 + 1, y0 + 1, w - 2, h - 2, T.FLOOR);
    for (const [gx, gy] of [[x0 + Math.floor(w / 2), y0 + h - 1], [x0, y0 + 4], [x0 + w - 1, y0 + 5], [x0 + 4, y0], [x0 + w - 4, y0]]) { set(m, gx, gy, T.FLOOR); }
    for (let i = 0; i < 6; i++) set(m, x0 + 1 + rng.int(0, w - 3), y0 + (rng.chance(0.5) ? 0 : h - 1), T.FLOOR);   // crumbled sections
    rect(m, x0 + Math.floor(w / 2) - 1, y0 + h, 3, 2, T.PATH);
    deco(m, 'pillar', x0 + 3, y0 + 3); deco(m, 'pillar', x0 + w - 4, y0 + 3); deco(m, 'table', x0 + Math.floor(w / 2), y0 + 2); deco(m, 'bones', x0 + 2, y0 + h - 3, { solid: false });
    pt(m, 'chest', `ruinchest${x}a`, x0 + 2, y0 + 2, { name: L.chest ?? 'Ruin Chest' }); pt(m, 'chest', `ruinchest${x}b`, x0 + w - 3, y0 + h - 3, { name: L.chest ?? 'Ruin Chest' });
    for (const [dx, dy] of [[2, 3], [w - 3, 2], [Math.floor(w / 2), h - 3]]) m.mobSpawns.push({ x: x0 + dx, y: y0 + dy });
    if (L.elite !== false) m.eliteSpawns.push({ x: x0 + Math.floor(w / 2), y: y0 + Math.floor(h / 2) });
    return { x, y: y0 + h + 2 };
  },
  tower(m, rng, x, y, L) {
    const b = box(m, x - 4, y - 4, 9, 8, x); rect(m, x - 1, y + 4, 3, 2, T.PATH);
    pt(m, 'chest', `towerchest${x}`, x - 2, y - 2, { name: L.chest ?? 'Watchtower Chest' }); pt(m, 'sign', `towersign${x}`, x + 2, y - 2, { name: L.name ?? 'A Scrawled Note', lines: L.lines ?? ['Whoever finds this: do not trust the quiet. It is never quiet for long.'] });
    m.eliteSpawns.push({ x: x + 1, y }); m.mobSpawns.push({ x: x - 2, y: y + 1 });
    return { x, y: y + 5 };
  },
  shrine(m, rng, x, y, L) {
    blob(m, x, y, 5, T.PATH, rng); for (const [dx, dy] of [[-3, -2], [3, -2], [-3, 2], [3, 2], [0, -4], [0, 4]]) { set(m, x + dx, y + dy, T.ROCK); }
    pt(m, 'sign', `shrine${x}_${y}`, x, y, { name: L.name ?? 'Weathered Shrine', lines: L.lines ?? ['A weathered shrine. Offerings of coin and wheat lie at its feet, fresher than they should be.'] });
    pt(m, 'chest', `shrinechest${x}`, x + 2, y + 1, { name: 'Offering Box' });
    return { x, y: y + 3 };
  },
  lair(m, rng, x, y, L) {
    blob(m, x, y, 8, T.PATH, rng); for (let a = 0; a < 14; a++) { const t = (a / 14) * Math.PI * 2; set(m, Math.round(x + Math.cos(t) * 9), Math.round(y + Math.sin(t) * 9), T.ROCK); }
    set(m, x, y + 9, T.PATH); set(m, x + 1, y + 9, T.PATH);
    pt(m, 'chest', `lairchest${x}`, x, y - 6, { name: L.chest ?? 'Hoard' });
    m.bossSpawn = { x, y }; for (const [dx, dy] of [[-5, 3], [5, 3], [0, 6]]) m.mobSpawns.push({ x: x + dx, y: y + dy });
    return { x, y: y + 8 };
  },
  oasis(m, rng, x, y, L) {
    blob(m, x, y, 8, T.SAND, rng); blob(m, x, y, 5, T.WATER, rng); for (const [dx, dy] of [[-7, -2], [7, 3], [-2, 7], [4, -7]]) set(m, x + dx, y + dy, T.TREE);
    pt(m, 'waystone', 'waystone', x - 9, y + 2, { name: 'Waystone' });
    return { x: x - 9, y: y + 4 };
  },
  pier(m, rng, x, y, L) {
    rect(m, x, y, 3, 14, T.BRIDGE); rect(m, x - 4, y + 10, 11, 3, T.BRIDGE); deco(m, 'boat', x + 5, y + 11, { w: 1, h: 1 }); deco(m, 'barrel', x - 3, y + 11); deco(m, 'crates', x + 2, y + 6, {});
    pt(m, 'chest', `pierchest${x}`, x - 3, y + 12, { name: 'Smuggler\'s Crate' });
    return { x: x + 1, y: y - 1 };
  },
  dungeon(m, rng, x, y, L) {                                   // a cave mouth that leads down into a dungeon
    blob(m, x, y, 5, T.PATH, rng); for (let i = -3; i <= 3; i++) { set(m, x + i, y - 3, T.ROCK); } for (const [dx, dy] of [[-4, -2], [4, -2], [-4, -1], [4, -1], [-3, -3], [3, -3]]) set(m, x + dx, y + dy, T.ROCK);
    rect(m, x - 2, y - 2, 5, 2, T.ROCK); rect(m, x - 1, y - 2, 3, 2, T.PATH);
    portal(m, x - 1, y - 2, 3, 1, { map: L.to, x: 0, y: 0 }, L.label, { toKey: 'spawn' });
    m[`mouth_${L.to}`] = { x: x + 0.5, y: y + 2.5 };
    pt(m, 'sign', `dungeonsign${x}`, x + 3, y + 1, { name: L.signName ?? 'Warning Sign', lines: L.lines ?? ['DANGER. Turn back. (Someone has added: "Or bring friends. The loot is good.")'] });
    return { x, y: y + 2 };
  },
  pyramid(m, rng, x, y, L) {
    const w = 21, h = 15, x0 = x - 10, y0 = y - 7;
    rect(m, x0, y0, w, h, T.WALL); rect(m, x0 + 1, y0 + 1, w - 2, h - 2, T.FLOOR); rect(m, x0 + 7, y0 + 5, 7, 5, T.RUG);
    set(m, x, y0 + h - 1, T.FLOOR); rect(m, x - 1, y0 + h, 3, 2, T.PATH); for (const [dx, dy] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) deco(m, 'pillar', x0 + dx, y0 + dy);
    deco(m, 'coffin', x - 1, y0 + 6); pt(m, 'chest', `pyr${x}a`, x0 + 2, y0 + 7, { name: 'Sealed Sarcophagus' }); pt(m, 'chest', `pyr${x}b`, x0 + w - 3, y0 + 7, { name: 'Sealed Sarcophagus' });
    m.bossSpawn = { x, y }; for (const [dx, dy] of [[4, 3], [w - 5, 3], [4, h - 4], [w - 5, h - 4]]) m.mobSpawns.push({ x: x0 + dx, y: y0 + dy });
    return { x, y: y0 + h + 2 };
  },
  citadel(m, rng, x, y, L) {                                   // courtyard + keep with a lord inside
    const w = 28, h = 20, x0 = x - 14, y0 = y - 10;
    rect(m, x0, y0, w, h, T.WALL); rect(m, x0 + 1, y0 + 1, w - 2, h - 2, T.COBBLE); rect(m, x0 + 9, y0 + 1, 10, 8, T.WALL); rect(m, x0 + 10, y0 + 2, 8, 6, T.FLOOR); rect(m, x0 + 12, y0 + 3, 4, 3, T.RUG);
    set(m, x0 + 13, y0 + 8, T.FLOOR); set(m, x0 + 14, y0 + 8, T.FLOOR); rect(m, x0 + 13, y0 + h - 1, 2, 1, T.FLOOR); rect(m, x0 + 12, y0 + h, 4, 2, T.PATH);
    for (const [dx, dy] of [[4, 4], [4, 14], [23, 4], [23, 14], [8, 10], [19, 10]]) deco(m, 'pillar', x0 + dx, y0 + dy);
    deco(m, 'banner', x0 + 11, y0 + 2, { solid: false }); deco(m, 'banner', x0 + 16, y0 + 2, { solid: false });
    pt(m, 'chest', `cit${x}a`, x0 + 11, y0 + 6, { name: 'Lord\'s Chest' }); pt(m, 'chest', `cit${x}b`, x0 + 5, y0 + 17, { name: 'Armoury' });
    m.bossSpawn = { x: x0 + 14, y: y0 + 5 }; for (const [dx, dy] of [[5, 9], [22, 9], [8, 15], [20, 15], [14, 12]]) m.mobSpawns.push({ x: x0 + dx, y: y0 + dy });
    return { x, y: y0 + h + 2 };
  },
};

// Spec → outdoor zone.
// ═════════════════════════════════════════════════════════════════════════════════════════════════════
// TERRAIN ENGINE v2. Every outdoor region is built the way land is built:
//   1. an ELEVATION field (warped fractal noise) bent by the region's ARCHETYPE - a coastline, a valley between ridges, a highland massif, a basin with a
//      lake, an archipelago, a flat marsh, or open meadow - so no two regions share a silhouette;
//   2. the sea / lakes are the low ground; a priority-flood drains the whole map to the sea and the edges, and the flow it accumulates IS the river
//      network (tributaries join, rivers widen downstream, depressions fill into lakes);
//   3. climate paints it: beaches along water, rock on the heights, forest where it is wet (thin at the fringe, dense in the heart, with glades);
//   4. landmarks are then placed on the best ground near their intended spot, roads route round the terrain, and the archetype adds a set piece of its own
//      (standing stones on the summit, a ruined islet in the lake, a lighthouse on the coast).
// ═════════════════════════════════════════════════════════════════════════════════════════════════════
const smooth01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function quantile(vals, mask, frac) {                                    // the value that `frac` of the masked cells lie above
  const a = []; for (let i = 0; i < vals.length; i++) if (!mask || mask[i]) a.push(vals[i]);
  if (!a.length) return Infinity; a.sort((p, q) => p - q); return a[Math.max(0, Math.min(a.length - 1, Math.floor((1 - frac) * a.length)))];
}
const SHAPE_BY_BIOME = { ashen: ['highland', 'basin', 'valley'], ruin: ['meadow', 'valley', 'highland'], sylvan: ['meadow', 'basin', 'valley', 'coast'], dune: ['highland', 'valley', 'meadow'], storm: ['coast', 'archipelago', 'highland'],
  marsh: ['swamp', 'basin'], bone: ['valley', 'highland'], frost: ['highland', 'valley', 'basin', 'coast'], sky: ['highland', 'archipelago'], void: ['archipelago', 'basin', 'valley'], reef: ['archipelago', 'coast'],
  gear: ['valley', 'meadow', 'basin'], spore: ['swamp', 'basin', 'meadow'], wyrm: ['highland', 'valley'], star: ['archipelago', 'basin', 'meadow'], kingdom: ['meadow', 'coast', 'valley', 'basin'] };
const SHAPE_BY_THEME = { swamp: ['swamp', 'basin'], desert: ['highland', 'valley', 'meadow'], snow: ['highland', 'valley', 'coast'], volcano: ['highland', 'basin'], coral: ['archipelago', 'coast'], main: ['meadow', 'valley', 'coast', 'basin', 'highland'] };
function pickShape(S) {
  const sides = new Set((S.portals ?? []).map((p) => p.side)), free = ['n', 's', 'e', 'w'].filter((d) => !sides.has(d));
  const list = S.shape ? [S.shape] : SHAPE_BY_BIOME[S.biome] ?? SHAPE_BY_THEME[S.theme] ?? ['meadow', 'valley', 'highland', 'basin', 'coast'];
  let shape = list[Math.floor(hh(S.seed, 5, 9) * list.length)];
  let side = null; if (shape === 'coast') { if (free.length) side = free[Math.floor(hh(S.seed, 6, 9) * free.length)]; else shape = 'basin'; }
  return { shape, side };
}
function waterDistance(m, maxd, wt = T.WATER) {                                         // tiles to the nearest water (4-neighbour BFS), capped
  const w = m.w, h = m.h, d = new Uint8Array(w * h).fill(255), q = []; for (let i = 0; i < w * h; i++) if (m.tiles[i] === wt) { d[i] = 0; q.push(i); }
  for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= maxd) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (d[j] === 255) { d[j] = d[i] + 1; q.push(j); } } }
  return d;
}
// Mountains are drawn as terrain with a foot that spreads a little onto the ground around them, and trees are tall: a tree standing against a mountain overlaps it.
// So trees keep their distance: none within two tiles of rock (three where the rock lies to their north, since a tree is drawn upwards).
const RD = new WeakMap();   // tiles-to-rock fields, one per map (computed once the terrain is final)
function clearTreesNearRock(m, ground, skip = null) {
  const { w, h, tiles } = m, out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (tiles[y * w + x] !== T.TREE || (skip && skip[y * w + x])) continue; let bad = false;
    for (let j = -2; j <= 2 && !bad; j++) for (let i = -2; i <= 2; i++) { const nx = x + i, ny = y + j; if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === T.ROCK) { bad = true; break; } }
    for (let k = 3; k <= 3 && !bad; k++) if (y - k >= 0 && tiles[(y - k) * w + x] === T.ROCK) bad = true;
    if (bad) out.push(y * w + x);
  }
  for (const i of out) tiles[i] = ground;
  return out.length;
}
// tiles to the nearest rock (4-neighbour BFS), capped
function rockDistance(m, maxd) {
  const w = m.w, h = m.h, d = new Uint8Array(w * h).fill(255), q = []; for (let i = 0; i < w * h; i++) if (m.tiles[i] === T.ROCK) { d[i] = 0; q.push(i); }
  for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; if (d[i] >= maxd) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (d[j] === 255) { d[j] = d[i] + 1; q.push(j); } } }
  return d;
}
function paintTerrain(S, m) {
  const { w, h, seed } = S, N = w * h, g = S.ground, { shape, side } = pickShape(S); m.shape = shape; m.rock = rockStyleFor(S.theme ?? m.theme, seed); m.seed = seed; const WT = S.waterTile ?? T.WATER, RT = S.rockTile ?? T.ROCK;
  const base = noiseField(w, h, seed + 3, S.fs ?? 18, 4, 9), det = noiseField(w, h, seed + 19, 6, 2, 2), moist0 = noiseField(w, h, seed + 23, 20, 3, 8), tex = noiseField(w, h, seed + 41, 9, 3, 3);
  const cx = 0.35 + hh(seed, 1, 1) * 0.3, cy = 0.35 + hh(seed, 2, 1) * 0.3, axis = hh(seed, 3, 1) < 0.5 ? 0 : 1, e = new Float32Array(N), interior = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, nx = x / (w - 1), ny = y / (h - 1); let v = base[i] * 0.78 + det[i] * 0.22;
    if (shape === 'coast') { const d = side === 'n' ? ny : side === 's' ? 1 - ny : side === 'w' ? nx : 1 - nx; v -= 0.58 * smooth01(1 - d / 0.3); }
    else if (shape === 'valley') { const t = axis ? Math.abs(nx - 0.5) * 2 : Math.abs(ny - 0.5) * 2; v += 0.52 * Math.pow(t, 1.8) - 0.15; }
    else if (shape === 'highland') v += 0.56 * Math.exp(-(((nx - cx) / 0.3) ** 2 + ((ny - cy) / 0.32) ** 2)) - 0.06;
    else if (shape === 'basin') v -= 0.52 * Math.exp(-(((nx - cx) / 0.24) ** 2 + ((ny - cy) / 0.26) ** 2));
    else if (shape === 'archipelago') v = 0.5 + (v - 0.5) * 1.55;
    else if (shape === 'swamp') v = 0.5 + (v - 0.5) * 0.4;
    e[i] = v; interior[i] = Math.min(x, y, w - 1 - x, h - 1 - y) >= 10 ? 1 : 0;
  }
  const wb = S.water != null ? 0.02 + (1 - S.water) * 0.32 : 0.015;
  const waterFrac = { coast: Math.max(0.2, wb * 1.1), valley: wb * 0.6, highland: wb * 0.5, basin: Math.max(0.14, wb), archipelago: Math.max(0.32, wb * 1.5), swamp: Math.max(0.16, wb), meadow: wb }[shape];
  const sea = quantile(e, interior, 1 - waterFrac), water0 = new Uint8Array(N); for (let i = 0; i < N; i++) if (e[i] < sea) water0[i] = 1;
  // ── drainage: priority-flood from the sea and the map edge; parents form the drainage tree, accumulated flow is the river network ──
  const fe = new Float32Array(N), par = new Int32Array(N).fill(-1), seen = new Uint8Array(N), order = [], heap = [];
  const hpush = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let t = k; if (l < heap.length && heap[l][0] < heap[t][0]) t = l; if (r < heap.length && heap[r][0] < heap[t][0]) t = r; if (t === k) break; [heap[t], heap[k]] = [heap[k], heap[t]]; k = t; } } return top; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (water0[i] || x === 0 || y === 0 || x === w - 1 || y === h - 1) { seen[i] = 1; fe[i] = e[i]; hpush(e[i], i); } }
  while (heap.length) {
    const [f, i] = hpop(); order.push(i); const x = i % w, y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (seen[j]) continue; seen[j] = 1; fe[j] = Math.max(e[j], f + 1e-5); par[j] = i; hpush(fe[j], j); }
  }
  const acc = new Float32Array(N); for (let i = 0; i < N; i++) acc[i] = 0.6 + moist0[i] * 0.9;
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (par[i] >= 0) acc[par[i]] += acc[i]; }
  const land = new Uint8Array(N); for (let i = 0; i < N; i++) land[i] = interior[i] && !water0[i] ? 1 : 0;
  const riverFrac = ({ meadow: 0.012, coast: 0.013, valley: 0.018, highland: 0.008, basin: 0.012, archipelago: 0.004, swamp: 0.014 }[shape]) * (0.75 + hh(seed, 8, 2) * 0.5) * (S.river === false ? 0 : 1);
  const thr = quantile(acc, land, riverFrac), wet = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (water0[i]) { wet[i] = 1; continue; }
    if (fe[i] - e[i] > 0.045 && interior[i]) wet[i] = 1;                    // a depression: a lake
    if (riverFrac > 0 && acc[i] > thr && interior[i]) {
      wet[i] = 1; const x = i % w, y = (i / w) | 0, wid = acc[i] > thr * 7 ? 3 : acc[i] > thr * 2.6 ? 2 : 1;
      if (wid >= 2) { wet[Math.min(N - 1, i + 1)] = 1; wet[Math.min(N - 1, i + w)] = 1; } if (wid >= 3) { wet[i - 1] = 1; wet[i - w] = 1; wet[Math.min(N - 1, i + w + 1)] = 1; }
      void x; void y;
    }
  }
  // no puddles: a pond smaller than ~30 tiles that is not part of the sea or a river is dried up
  { const lab = new Int32Array(N).fill(-1); for (let i = 0; i < N; i++) { if (!wet[i] || lab[i] >= 0) continue; const comp = [i]; lab[i] = i; let touch = false; for (let k = 0; k < comp.length; k++) { const c = comp[k], x = c % w, y = (c / w) | 0; if (x < 12 || y < 12 || x >= w - 12 || y >= h - 12 || water0[c]) touch = true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (wet[j] && lab[j] < 0) { lab[j] = i; comp.push(j); } } } if (!touch && comp.length < 30) for (const c of comp) wet[c] = 0; } }
  // ── ground painting ──
  for (let i = 0; i < N; i++) m.tiles[i] = g;
  if (S.patch) { const q = quantile(tex, interior, Math.max(0.05, Math.min(0.6, 1 - S.patch[0]))); for (let i = 0; i < N; i++) if (tex[i] > q) m.tiles[i] = S.patch[1]; }
  const rockFrac = Math.min(0.26, (S.rocks != null ? (1 - S.rocks) * 0.9 : 0.015) * { highland: 1.5, valley: 1.3, swamp: 0.25, archipelago: 0.5, coast: 0.8, basin: 0.8, meadow: 1 }[shape]);
  const ev = new Float32Array(N); for (let i = 0; i < N; i++) ev[i] = e[i] + (tex[i] - 0.5) * 0.08;
  const rockMask = new Uint8Array(N); for (let i = 0; i < N; i++) rockMask[i] = land[i] && !wet[i] ? 1 : 0;
  const qr = quantile(ev, rockMask, rockFrac), rock = new Uint8Array(N); for (let i = 0; i < N; i++) if (!wet[i] && ev[i] > qr && g !== T.ROCK) rock[i] = 1;
  // a mountain is a mass, not a scatter: smooth the ragged mask (majority of the 3x3 neighbourhood, twice) and drop any lump smaller than ~30 tiles
  if (rockFrac > 0.004) {
    for (let it = 0; it < 2; it++) { const nr = new Uint8Array(N); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += rock[i + dy * w + dx]; nr[i] = c >= 5 && !wet[i] ? 1 : 0; } rock.set(nr); }
    const lab = new Uint8Array(N); for (let i = 0; i < N; i++) { if (!rock[i] || lab[i]) continue; const comp = [i]; lab[i] = 1; for (let k = 0; k < comp.length; k++) { const c = comp[k], x = c % w, y = (c / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (rock[j] && !lab[j]) { lab[j] = 1; comp.push(j); } } } if (comp.length < 30) for (const c of comp) rock[c] = 0; }
  }   // (the threshold is measured inland, but rock runs right to the map edge)
  for (let i = 0; i < N; i++) if (wet[i]) m.tiles[i] = WT; else if (rock[i]) m.tiles[i] = RT;
  // beaches along the water (not in bogs, snow or fungal ground)
  const wd = waterDistance(m, 3, WT);
  if (g !== T.SAND && g !== T.ROCK && !S.noBeach && !['swamp', 'snow', 'fungal', 'hollow'].includes(S.theme)) for (let i = 0; i < N; i++) if (m.tiles[i] !== WT && m.tiles[i] !== RT && (wd[i] <= 1 || (wd[i] === 2 && tex[i] > 0.5))) m.tiles[i] = T.SAND;
  // forest: where it is wet - sparse at the fringe, dense in the heart, with glades
  if (S.trees != null) {
    const moist = new Float32Array(N); for (let i = 0; i < N; i++) moist[i] = moist0[i] + (wd[i] <= 6 ? (6 - wd[i]) * 0.025 : 0) - Math.max(0, e[i] - 0.62) * 0.4;
    const tm = new Uint8Array(N); for (let i = 0; i < N; i++) tm[i] = land[i] && m.tiles[i] !== WT && m.tiles[i] !== RT && wd[i] > 1 ? 1 : 0;
    const q = quantile(moist, tm, Math.max(0.03, Math.min(0.62, (1 - S.trees) * 1.15))), thin = S.thin ?? 0.12;
    for (let i = 0; i < N; i++) if (tm[i]) {
      const d = moist[i] - q; if (d > 0) { if (rng_(seed, i) < Math.min(1, 0.25 + d * 7) * (1 - thin) * (tex[i] > 0.68 ? 0.3 : 1)) m.tiles[i] = T.TREE; }
      else if (d > -0.04 && rng_(seed, i + 7) < 0.14) m.tiles[i] = T.TREE;
    }
  }
  // the border: a ragged band of trees/rock, thicker in places
  const edgeT = S.edge ?? T.TREE;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.min(x, y, w - 1 - x, h - 1 - y), i = y * w + x; if (d < 3 || (d < 10 && tex[i] > 0.36 + (d - 3) * 0.06 && !(edgeT === T.TREE && rng_(seed, i + 13) < 0.12))) m.tiles[i] = edgeT; }
  if (RT === T.ROCK) clearTreesNearRock(m, g === T.ROCK ? T.SAND : g);
  return { shape, side, e, wd, land };
}
const rng_ = (seed, i) => hh(i & 0xffff, i >>> 16, seed + 99);
// footprint of each landmark (w, h) used to find good ground for it
const FOOT = { village: [34, 24], castle: [48, 40], camp: [15, 13], ruin: [18, 12], tower: [12, 11], shrine: [12, 11], lair: [22, 22], oasis: [20, 20], pier: [16, 20], dungeon: [13, 11], pyramid: [24, 18], citadel: [32, 24], standing: [15, 15], islet: [22, 22] };
function snapSpot(m, kind, tx, ty, placed, R0) {
  let r = null; for (const k of [1, 2.2, 4, 9]) { r = snapOnce(m, kind, tx, ty, placed, Math.round(R0 * k)); if (r.sc < 400) break; }   // widen the search while the spot still collides with another landmark
  return r.at;
}
function snapOnce(m, kind, tx, ty, placed, R) {
  const [fw, fh] = FOOT[kind] ?? [14, 12]; let best = null, bs = 1e9;
  for (let dy = -R; dy <= R; dy += 3) for (let dx = -R; dx <= R; dx += 3) {
    const x = clamp(tx + dx, 12, m.w - 13), y = clamp(ty + dy, 10, m.h - 14); let bad = 0, n = 0;
    for (let j = y - (fh >> 1); j <= y + (fh >> 1); j += 2) for (let i = x - (fw >> 1); i <= x + (fw >> 1); i += 2) { const t = tileAt(m, i, j); n++; bad += t === T.WATER ? 3 : t === T.ROCK ? 2.5 : t === T.TREE ? 0.6 : 0; }
    let sc = bad / n * 12 + Math.hypot(x - tx, y - ty) * 0.12;
    for (const p of placed) if (Math.hypot(x - p.x, y - p.y) < p.r + Math.max(fw, fh) * 0.5 + 4) sc += 500;
    if (sc < bs) { bs = sc; best = [x, y]; }
  }
  return { at: best ?? [clamp(tx, 12, m.w - 13), clamp(ty, 10, m.h - 14)], sc: bs };
}
// the archetype's own set piece
LM.standing = function (m, rng, x, y, L) {
  blob(m, x, y, 7, L.ground ?? T.GRASS, rng); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; deco(m, 'pillar', x + Math.round(Math.cos(a) * 5), y + Math.round(Math.sin(a) * 5)); }
  pt(m, 'sign', `stones${x}`, x, y + 1, { name: 'The Standing Stones', lines: L.lines ?? ['Eight stones, older than the road and older than the kingdoms that built it. The grass inside the ring never grows long.'] }); pt(m, 'chest', `stoneschest${x}`, x, y - 1, { name: 'Cairn Offering' });
  m.eliteSpawns.push({ x: x + 3, y: y + 3 }); return { x, y: y + 8 };
};
LM.islet = function (m, rng, x, y, L) {
  blob(m, x, y, 10, T.SAND, rng); return LM.ruin(m, rng, x, y, { w: 11, h: 8, chest: L.chest ?? 'Drowned Reliquary' });
};

// A dungeon's way back up lands you just below its cave mouth. Whatever else was built nearby (a ruin, a camp), that landing must be open ground you can walk away from:
// if it is not, it moves to the nearest tile that is.
function settleMouths(m) {
  const keys = Object.keys(m).filter((k) => k.startsWith('mouth_')); if (!keys.length) return m;
  const ok = reach(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y));
  for (const k of keys) {
    const v = m[k], tx = Math.floor(v.x), ty = Math.floor(v.y); if (inb(m, tx, ty) && ok[ty * m.w + tx] && !blockedAt(m, v.x, v.y, 0.3)) continue;
    let best = null, bd = 1e9; for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const x = tx + i, y = ty + j; if (!inb(m, x, y) || !ok[y * m.w + x] || blockedAt(m, x + 0.5, y + 0.5, 0.3)) continue; const d = i * i + j * j + (j < 0 ? 8 : 0); if (d < bd) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; } }
    if (best) m[k] = best;
  }
  return m;
}
function genOutdoor(S) {
  const { id, name, w, h, theme, seed } = S, m = mk(id, name, w, h, S.ground, theme), rng = new Rng(seed);
  m.eliteSpawns = [];
  const K = clamp((w * h) / (144 * 104), 0.55, 2.1);                 // regions differ in size now: spawns, nodes and chests scale with the area
  const TER = paintTerrain(S, m);
  const nodes = [];
  const at = (f, n) => Math.round(f * (n - 1));
  for (const p of S.portals) {                                         // edge exits
    const along = p.at ?? 0.5; let rx, ry, rw, rh, ax, ay;
    if (p.side === 's') { rx = at(along, w) - 2; ry = h - 1; rw = 5; rh = 1; ax = rx + 2; ay = h - 6; } else if (p.side === 'n') { rx = at(along, w) - 2; ry = 0; rw = 5; rh = 1; ax = rx + 2; ay = 5; }
    else if (p.side === 'w') { rx = 0; ry = at(along, h) - 2; rw = 1; rh = 5; ax = 5; ay = ry + 2; } else { rx = w - 1; ry = at(along, h) - 2; rw = 1; rh = 5; ax = w - 6; ay = ry + 2; }
    rect(m, Math.min(rx, ax) - (rw > 1 ? 0 : 0), Math.min(ry, ay), Math.abs(ax - rx) + rw, Math.abs(ay - ry) + rh, T.PATH); rect(m, ax - 3, ay - 3, 7, 7, S.clear ?? T.PATH);
    portal(m, rx, ry, rw, rh, p.to, p.label); nodes.push({ x: ax, y: ay, hub: true });
    for (let j = -9; j <= 9; j++) for (let i = -10; i <= 10; i++) { const d = (i / 10) ** 2 + (j / 9) ** 2; if (d < 1 + (hh(ax + i, ay + j, 41) - 0.5) * 0.5 && inb(m, ax + i, ay + j) && !SOLIDISH.has(tileAt(m, ax + i, ay + j))) set(m, ax + i, ay + j, tileAt(m, ax + i, ay + j) === T.PATH ? T.PATH : S.ground); }   // an open glade where you arrive
  }
  m.spawn = { x: nodes[0].x + 0.5, y: nodes[0].y + 0.5 };
  // the archetype's own set piece, on the right ground: standing stones on the summit, a ruined islet in the lake, a lighthouse on the coast
  const lms = [...S.landmarks], placed = nodes.filter((n) => n.hub).map((n) => ({ x: n.x, y: n.y, r: 12 }));
  if (TER.shape === 'highland') { let bi = -1, bv = -1; for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; if (TER.land[i] && x > 24 && y > 20 && x < w - 24 && y < h - 24 && TER.e[i] > bv && m.tiles[i] !== T.WATER) { bv = TER.e[i]; bi = i; } } if (bi >= 0) lms.push({ t: 'standing', abs: [bi % w, (bi / w) | 0] }); }
  if (TER.shape === 'basin') { const q = []; const d = new Int16Array(w * h).fill(-1); for (let i = 0; i < w * h; i++) if (m.tiles[i] !== T.WATER) { d[i] = 0; q.push(i); } for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (d[j] < 0) { d[j] = d[i] + 1; q.push(j); } } } let bi = -1, bv = 0; for (let i = 0; i < w * h; i++) if (d[i] > bv && (i % w) > 20 && (i % w) < w - 20 && ((i / w) | 0) > 18 && ((i / w) | 0) < h - 22) { bv = d[i]; bi = i; } if (bi >= 0 && bv >= 7) lms.push({ t: 'islet', abs: [bi % w, (bi / w) | 0] }); }
  if (TER.shape === 'coast') { const c = []; for (let y = 16; y < h - 16; y++) for (let x = 16; x < w - 16; x++) { const i = y * w + x; if (TER.land[i] && TER.wd[i] === 3 && m.tiles[i] !== T.ROCK && m.tiles[i] !== T.TREE) c.push([x, y]); } if (c.length) { const [x, y] = c[Math.floor(rng.range(0, c.length - 0.001))]; lms.push({ t: 'tower', abs: [x, y], name: 'Lighthouse Log', lines: ['The lamp has been lit every night for ninety years. The keeper went out to trim the wick one evening and the light has burned on its own since.'] }); } }
  const R = Math.round(0.14 * Math.min(w, h));
  for (const L of lms) {
    let x, y; if (L.abs) [x, y] = L.abs; else { const tx = clamp(Math.round(L.at[0] * w), 12, w - 13), ty = clamp(Math.round(L.at[1] * h), 10, h - 14); [x, y] = snapSpot(m, L.t, tx, ty, placed, R); }
    const n = LM[L.t](m, rng, x, y, L.t === 'standing' ? { ...L, ground: S.ground } : L); placed.push({ x, y, r: Math.max(...(FOOT[L.t] ?? [14, 12])) / 2 }); if (n) nodes.push(n);
  }
  // Prim: connect every node to the nearest already-connected one, so everything is reachable.
  const conn = [nodes[0]], rest = nodes.slice(1);
  while (rest.length) {
    let bi = 0, bj = 0, bd = 1e9;
    rest.forEach((r, i) => conn.forEach((c, j) => { const d = Math.hypot(r.x - c.x, r.y - c.y); if (d < bd) { bd = d; bi = i; bj = j; } }));
    road(m, rng, conn[bj], rest[bi], 3); conn.push(rest.splice(bi, 1)[0]);
  }
  // after roads: put the village/safe-zone and landmark interiors back in order (roads never overwrite them)
  m.spawn = { x: nodes[0].x + 0.5, y: nodes[0].y + 0.5 };
  const vill = nodes.find((n) => n.village)?.village;
  const keep = [[m.spawn.x, m.spawn.y, 6]]; if (vill) keep.push([vill.x + 15, vill.y + 8, 22]);
  for (const n of nodes) if (n.hub) keep.push([n.x, n.y, 5]);        // every arrival point stays clear of props
  clearTreesNearRock(m, S.ground === T.ROCK ? T.SAND : S.ground);   // roads and landmarks are down: make sure no tree still leans on a mountain
  const resNodes = S.nodes ?? {}, occ = [];                          // everything placed from here on is remembered, so nothing is put on or against anything else
  for (const [type, n] of Object.entries(resNodes)) for (const [x, y] of place(m, rng, Math.round(n * K), { gap: 6, avoid: [...keep, ...occ] })) { pt(m, 'node', `${type}${x}_${y}`, x, y, { node: type }); occ.push([x, y, 1]); }
  const mobAvoid = [...keep, ...(vill ? [[vill.x + 15, vill.y + 8, 24]] : [])];
  m.mobSpawns = m.mobSpawns.filter((s) => !(vill && s.x > vill.x - 3 && s.x < vill.x + 33 && s.y > vill.y - 5 && s.y < vill.y + 22));
  for (const [x, y] of place(m, rng, Math.round((S.mobs ?? 30) * K), { gap: 6, avoid: [...mobAvoid, ...occ] })) m.mobSpawns.push({ x, y });
  { const before = m.points.length; chests(m, rng, Math.round((S.chests ?? 6) * Math.pow(K, 0.8)), { gap: 16, avoid: [...mobAvoid, ...occ] }, S.chestName ?? 'Chest'); for (const p of m.points.slice(before)) occ.push([Math.floor(p.x), Math.floor(p.y), 1]); }
  for (const [kind, n, opts] of S.deco ?? []) for (const [x, y] of decoScatter(m, rng, kind, Math.round(n * K), opts ?? {}, { gap: 3, avoid: [...mobAvoid, ...occ] })) occ.push([x, y, 1]);
  for (const [x, y] of place(m, rng, Math.max(S.waystones ?? 0, K > 1.5 ? 2 : 0), { gap: 30, avoid: [...mobAvoid, ...occ] })) { pt(m, 'waystone', `waystone${x}`, x, y, { name: 'Waystone' }); if (!everythingReachable(m)) { m.points.pop(); m.solid[y * m.w + x] = 0; } else occ.push([x, y, 1]); }
  for (const o of lifeProps(m, rng, K, theme, [...mobAvoid, ...occ])) occ.push(o);
  stones(m, rng, Math.round(K * 26 * (['desert', 'volcano', 'bonewaste', 'brass'].includes(theme) ? 1.3 : 1)), { avoid: [...mobAvoid, ...occ] });
  ensureReach(m, rng);
  return settleMouths(m);
}

// Everything the player is meant to reach must be reachable from the arrival point: carve a road from any pocket that is cut off.
function ensureReach(m, rng) {
  for (let pass = 0; pass < 5; pass++) {
    const seen = new Uint8Array(m.w * m.h), st = [[Math.floor(m.spawn.x), Math.floor(m.spawn.y)]]; seen[st[0][1] * m.w + st[0][0]] = 1;
    while (st.length) { const [x, y] = st.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || seen[ny * m.w + nx] || blockedAt(m, nx + 0.5, ny + 0.5)) continue; seen[ny * m.w + nx] = 1; st.push([nx, ny]); } }
    const targets = [...m.points.map((p) => [p.x, p.y]), ...m.mobSpawns.map((q) => [q.x + 0.5, q.y + 0.5]), ...(m.eliteSpawns ?? []).map((q) => [q.x + 0.5, q.y + 0.5]), ...(m.bossSpawn ? [[m.bossSpawn.x, m.bossSpawn.y]] : []), ...m.portals.map((p) => [p.x + p.w / 2, p.y + p.h / 2])];
    let fixed = 0;
    for (const [tx, ty] of targets) {
      const ix = Math.floor(tx), iy = Math.floor(ty); if (ix < 0 || iy < 0 || ix >= m.w || iy >= m.h || seen[iy * m.w + ix]) continue;
      let best = null; for (let r = 1; r < 90 && !best; r++) { let bd = 1e9; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = ix + dx, y = iy + dy; if (x < 0 || y < 0 || x >= m.w || y >= m.h || !seen[y * m.w + x]) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { x, y }; } } }
      if (best) { road(m, rng, { x: ix, y: iy }, best, 3); fixed++; }
    }
    if (!fixed) break;
  }
  joinPockets(m, rng);
}
// Anything still cut off after that (a walled tower whose door opens onto a path that ends at the water) is joined by a road from the pocket it is trapped in: flood out of it,
// find where it comes closest to the part of the map you can walk, and lay the road there.
const crossesWall = (m, x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 1; i < n; i++) { const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n); const t = m.tiles[y * m.w + x]; if (t === T.WALL || t === T.SHELF) return true; } return false; };   // (a road does not go through the wall of a building)
function joinPockets(m, rng) {
  const W = m.w, H = m.h, N = W * H;
  for (let pass = 0; pass < 4; pass++) {
    const main = reach(m, Math.floor(m.spawn.x), Math.floor(m.spawn.y)), done = new Uint8Array(N);
    const targets = [...m.points.map((p) => [p.x, p.y]), ...m.mobSpawns.map((q) => [q.x + 0.5, q.y + 0.5]), ...(m.eliteSpawns ?? []).map((q) => [q.x + 0.5, q.y + 0.5]), ...(m.bossSpawn ? [[m.bossSpawn.x, m.bossSpawn.y]] : []), ...m.portals.map((p) => [p.x + p.w / 2, p.y + p.h / 2])];
    let fixed = 0;
    for (const [tx, ty] of targets) {
      const ix = Math.floor(tx), iy = Math.floor(ty); if (ix < 0 || iy < 0 || ix >= W || iy >= H || done[iy * W + ix]) continue;
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ix + dx >= 0 && iy + dy >= 0 && ix + dx < W && iy + dy < H && main[(iy + dy) * W + ix + dx])) continue;   // (a solid chest or sign stands on a tile you reach from beside it)
      let from = null; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (!from && ix + dx >= 0 && iy + dy >= 0 && ix + dx < W && iy + dy < H && !blockedAt(m, ix + dx + 0.5, iy + dy + 0.5)) from = [ix + dx, iy + dy];
      if (!from) continue; const flood = reach(m, from[0], from[1]), pocket = []; for (let i = 0; i < N; i++) if (flood[i]) pocket.push([i % W, (i / W) | 0]);   // (reach() lets you through doors, as you can in the game)
      if (!pocket.length) continue; for (const [x, y] of pocket) done[y * W + x] = 1; done[iy * W + ix] = 1;
      let best = null, bd = 1e9; const stride = Math.max(1, Math.floor(pocket.length / 500));
      for (let k = 0; k < pocket.length; k += stride) { const [x, y] = pocket[k]; for (let r = 1; r < 70 && r * r <= bd; r++) { let hit = false; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || !main[ny * W + nx]) continue; const d = dx * dx + dy * dy; if (d < bd && !crossesWall(m, x, y, nx, ny)) { bd = d; best = { a: { x, y }, b: { x: nx, y: ny } }; hit = true; } } if (hit) break; } }
      if (best) { road(m, rng, best.a, best.b, 3); fixed++; }
    }
    if (!fixed) break;
  }
}

// Spec → cave / dungeon zone (cellular automata).
function genCave(S) {
  const { id, name, w, h, theme, seed } = S, m = mk(id, name, w, h, T.ROCK, theme), rng = new Rng(seed);
  m.eliteSpawns = [];
  // CAVE ENGINE v2. Each cave has its own archetype: a WARREN (many small chambers), a CAVERN (great halls hung with pillars) or a GORGE (one long
  // winding canyon with side alcoves). Then it gets an underground river (or a lava fissure in volcanic rock), pillars where it is open, crystal clusters
  // growing on the walls beside the floor, and pools.
  const shape = S.cave ?? ['warren', 'cavern', 'gorge'][Math.floor(hh(seed, 4, 4) * 3)]; m.shape = shape; m.cave = true;
  const smooth = (cells0, iters, thr = 5) => { let c0 = cells0; for (let it = 0; it < iters; it++) { const n = new Uint8Array(w * h); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += c0[(y + dy) * w + x + dx]; n[y * w + x] = c >= thr ? 1 : 0; } c0 = n; } return c0; };
  const mkCells = (attempt) => {
    let cells = new Uint8Array(w * h);
    if (shape === 'gorge') {
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) cells[y * w + x] = rng.chance(0.3) ? 1 : 0;           // side alcoves
      const horiz = w >= h; let px = horiz ? 6 : rng.int(10, w - 10), py = horiz ? rng.int(10, h - 10) : 6, wid = rng.int(4, 6);
      for (let step = 0; step < (horiz ? w : h) * 3; step++) {
        for (let j = -wid; j <= wid; j++) for (let i = -wid; i <= wid; i++) if (i * i + j * j <= wid * wid && px + i > 2 && py + j > 2 && px + i < w - 3 && py + j < h - 3) cells[(py + j) * w + px + i] = 1;
        if (horiz) { px += 1; py += rng.int(-1, 1); if (rng.chance(0.04)) wid = clamp(wid + rng.int(-1, 1), 3, 8); } else { py += 1; px += rng.int(-1, 1); if (rng.chance(0.04)) wid = clamp(wid + rng.int(-1, 1), 3, 8); }
        px = clamp(px, 6, w - 7); py = clamp(py, 6, h - 7); if ((horiz && px >= w - 6) || (!horiz && py >= h - 6)) break;
      }
      return smooth(cells, 2, 4);
    }
    const fill = shape === 'cavern' ? 0.45 + attempt * 0.01 : (S.fill ?? 0.5) + 0.03 + attempt * 0.01;
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) cells[y * w + x] = rng.chance(fill) ? 1 : 0;
    cells = smooth(cells, shape === 'cavern' ? 6 : 4);
    if (shape === 'cavern') for (let k = 0; k < 4; k++) { const cx = rng.int(14, w - 15), cy = rng.int(12, h - 13), rx = rng.int(7, 13), ry = rng.int(6, 10); for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1 + (hh(cx + x, cy + y, 17) - 0.5) * 0.4 && cx + x > 2 && cx + x < w - 3 && cy + y > 2 && cy + y < h - 3) cells[(cy + y) * w + cx + x] = 1; }
    return cells;
  };
  let cells, lab = new Int32Array(w * h), main = 0;
  for (let attempt = 0; attempt < 8; attempt++) {
    cells = mkCells(attempt); lab = new Int32Array(w * h).fill(-1); const sizes = []; let id2 = 0;
    for (let i = 0; i < w * h; i++) if (cells[i] && lab[i] < 0) { let n = 0; const st = [i]; lab[i] = id2; while (st.length) { const c = st.pop(); n++; const x = c % w, y = (c / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && cells[ny * w + nx] && lab[ny * w + nx] < 0) { lab[ny * w + nx] = id2; st.push(ny * w + nx); } } } sizes.push(n); id2++; }
    main = sizes.indexOf(Math.max(...sizes)); if (Math.max(...sizes) > w * h * 0.2) break;
  }
  for (let i = 0; i < w * h; i++) m.tiles[i] = lab[i] === main ? S.ground : T.ROCK;
  // a river, or a lava fissure in volcanic rock: the zero-contour of a warped noise field, over the cave floor
  if (shape === 'gorge' || hh(seed, 6, 6) < 0.55) {
    const fr = noiseField(w, h, seed + 31, 30, 2, 12), hazard = theme === 'volcano' ? T.CHASM : T.WATER, rw = 0.016 + hh(seed, 7, 7) * 0.012;
    for (let i = 0; i < w * h; i++) if (m.tiles[i] === S.ground && Math.abs(fr[i] - 0.5) < rw) m.tiles[i] = hazard;
  }
  const f2 = noiseField(w, h, seed + 5, 12);
  for (let i = 0; i < w * h; i++) if (m.tiles[i] === S.ground && f2[i] > (S.pool ?? 0.7)) m.tiles[i] = theme === 'volcano' ? T.CHASM : T.WATER;
  // pillars where the cave is open; crystals growing on the walls beside the floor
  if (shape !== 'gorge') for (let k = 0, made = 0; k < 600 && made < Math.round((w * h) / 520); k++) { const x = rng.int(6, w - 8), y = rng.int(6, h - 8); let open = true; for (let j = -3; j <= 4 && open; j++) for (let i = -3; i <= 4; i++) if (m.tiles[(y + j) * w + x + i] !== S.ground) { open = false; break; } if (open) { rect(m, x, y, 2, 2, T.ROCK); made++; } }
  const cr = Math.max(S.crystal ?? 0.03, shape === 'cavern' ? 0.06 : 0.03) * 3;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (m.tiles[y * w + x] === T.ROCK && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => m.tiles[(y + dy) * w + x + dx] === S.ground) && rng.chance(cr)) m.tiles[y * w + x] = T.CRYSTAL;
  const nodes = [];
  for (const p of S.portals) {
    const tx = p.side === 'w' ? 5 : p.side === 'e' ? w - 6 : Math.round((p.at ?? 0.5) * (w - 1)), ty = p.side === 'n' ? 5 : p.side === 's' ? h - 6 : Math.round((p.at ?? 0.5) * (h - 1));
    // tunnel from the edge toward the nearest cave floor
    const okTile = nodes.length ? reach(m, Math.floor(nodes[0].x), Math.floor(nodes[0].y)) : null;
    let best = null, bd = 1e9; for (let i = 0; i < w * h; i++) if (lab[i] === main && m.tiles[i] === S.ground && (!okTile || okTile[i])) { const x = i % w, y = (i / w) | 0, d = Math.abs(x - tx) + Math.abs(y - ty); if (d < bd) { bd = d; best = { x, y }; } }
    if (!best) for (let i = 0; i < w * h; i++) if (lab[i] === main && m.tiles[i] === S.ground) { best = { x: i % w, y: (i / w) | 0 }; break; }
    rect(m, tx - 2, ty - 2, 5, 5, S.ground); road(m, rng, { x: tx, y: ty }, best, 3); for (const [dx, dy] of [[0, 0]]) set(m, tx, ty, S.ground);
    const rx = p.side === 'w' ? 0 : p.side === 'e' ? w - 1 : tx - 2, ry = p.side === 'n' ? 0 : p.side === 's' ? h - 1 : ty - 2, rw = p.side === 'w' || p.side === 'e' ? 1 : 5, rh = p.side === 'w' || p.side === 'e' ? 5 : 1;
    rect(m, Math.min(rx, tx - 2), Math.min(ry, ty - 2), Math.abs(rx - (tx - 2)) + 5, Math.abs(ry - (ty - 2)) + 5, S.ground); portal(m, rx, ry, rw, rh, p.to, p.label); nodes.push({ x: tx, y: ty });
  }
  m.spawn = { x: nodes[0].x + 0.5, y: nodes[0].y + 0.5 };
  const keep = [[m.spawn.x, m.spawn.y, 7]];
  for (const [type, n] of Object.entries(S.nodes ?? {})) for (const [x, y] of place(m, rng, n, { gap: 5, avoid: keep })) pt(m, 'node', `${type}${x}_${y}`, x, y, { node: type });
  for (const [x, y] of place(m, rng, S.mobs ?? 36, { gap: 5, avoid: keep })) m.mobSpawns.push({ x, y });
  for (const [x, y] of place(m, rng, S.elites ?? 4, { gap: 22, avoid: keep })) m.eliteSpawns.push({ x, y });
  const far = place(m, rng, 1, { gap: 2, avoid: [[nodes[0].x, nodes[0].y, Math.round(Math.min(w, h) * 0.45)], ...nodes.slice(1).map((n) => [n.x, n.y, Math.round(Math.min(w, h) * 0.3)])] })[0]; if (far) { m.bossSpawn = { x: far[0], y: far[1] }; blob(m, far[0], far[1], 3, S.ground, rng); }
  chests(m, rng, S.chests ?? 6, { gap: 14, avoid: keep }, S.chestName ?? 'Chest');
  for (const [kind, n, opts] of S.deco ?? []) decoScatter(m, rng, kind, n, opts ?? {}, { gap: 3, avoid: keep });
  for (const [x, y] of place(m, rng, S.waystones ?? 1, { gap: 30, avoid: [[far?.[0] ?? 0, far?.[1] ?? 0, 18], ...nodes.map((n) => [n.x, n.y, 7])] })) pt(m, 'waystone', `waystone${x}`, x, y, { name: 'Waystone' });
  return m;
}


// ── DUNGEONS: rooms joined by corridors, dark, with a stairwell down and (on the last floor) a boss ──────────────
function genDungeon(S) {
  const { id, name, w, h, theme, seed } = S, m = mk(id, name, w, h, T.WALL, theme), rng = new Rng(seed); m.dark = true; m.dungeon = true; m.eliteSpawns = [];
  const rooms = [], want = S.rooms ?? 9, big = w * h > 84 * 60 * 1.3;
  for (let tries = 0; tries < 900 && rooms.length < want; tries++) {
    const rw = rng.int(8, big ? 17 : 14), rh = rng.int(7, big ? 12 : 11), rx = rng.int(3, w - rw - 4), ry = rng.int(3, h - rh - 4);
    if (rooms.some((r) => rx < r.x + r.w + 3 && rx + rw + 3 > r.x && ry < r.y + r.h + 3 && ry + rh + 3 > r.y)) continue;
    rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2), shape: 'rect' });
  }
  rooms.sort((a, b) => a.cx - b.cx);
  // every chamber has its own character: ovals, crosses, chamfered halls and pillared halls instead of identical boxes (the entry and the boss room stay square)
  const floorT = theme === 'snow' ? T.COBBLE : T.FLOOR;
  const entry0 = rooms[0], far0 = rooms.slice(1).sort((a, b) => Math.hypot(b.cx - entry0.cx, b.cy - entry0.cy) - Math.hypot(a.cx - entry0.cx, a.cy - entry0.cy))[0];
  rooms.forEach((r) => { if (r !== entry0 && r !== far0) r.shape = ['rect', 'oval', 'cross', 'chamfer', 'oval', 'hall'][rng.int(0, 5)]; });
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const nx = (x - (r.x + (r.w - 1) / 2)) / (r.w / 2), ny = (y - (r.y + (r.h - 1) / 2)) / (r.h / 2), ax = Math.abs(nx), ay = Math.abs(ny);
      const inside = r.shape === 'oval' ? ax ** 3 + ay ** 3 <= 1.02 : r.shape === 'cross' ? (ax <= 0.42 || ay <= 0.42) : r.shape === 'chamfer' ? ax + ay <= 1.55 : true;
      if (inside) set(m, x, y, floorT);
    }
  }
  // corridors wind: a Z-shaped dogleg with a random elbow, two or three wide
  const corridor = (a, b, wd = 2) => {
    const mx = Math.round(a.cx + (b.cx - a.cx) * rng.range(0.25, 0.75)), my = Math.round(a.cy + (b.cy - a.cy) * rng.range(0.25, 0.75)), horiz = rng.chance(0.5);
    const seg = (x1, y1, x2, y2) => rect(m, Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1) + wd, Math.abs(y2 - y1) + wd, floorT);
    if (horiz) { seg(a.cx, a.cy, mx, a.cy); seg(mx, a.cy, mx, b.cy); seg(mx, b.cy, b.cx, b.cy); } else { seg(a.cx, a.cy, a.cx, my); seg(a.cx, my, b.cx, my); seg(b.cx, my, b.cx, b.cy); }
  };
  for (let i = 0; i < rooms.length - 1; i++) corridor(rooms[i], rooms[i + 1], rng.chance(0.3) ? 3 : 2);
  for (let i = 0; i < Math.max(3, Math.round(rooms.length / 3)); i++) { const a = rooms[rng.int(0, rooms.length - 1)], b = rooms[rng.int(0, rooms.length - 1)]; if (a !== b) corridor(a, b); }
  const entry = rooms[0], far = rooms.slice(1).sort((a, b) => Math.hypot(b.cx - entry.cx, b.cy - entry.cy) - Math.hypot(a.cx - entry.cx, a.cy - entry.cy))[0];
  m.spawn = { x: entry.cx + 0.5, y: entry.cy + 1.5 };
  const upTo = S.up.to;
  portal(m, entry.cx - 1, entry.y, 3, 1, upTo, S.up.label, S.up.toKey ? { toKey: S.up.toKey } : {});
  if (S.down) { portal(m, far.cx - 1, far.y, 3, 1, S.down.to, S.down.label, { toKey: 'spawn' }); m.stairs = { x: far.cx + 0.5, y: far.y + 1.8 }; }
  if (S.exitKey) m.exit = { x: entry.cx + 0.5, y: entry.y + 1.8 };
  pt(m, 'waystone', 'waystone', entry.x + 2, entry.y + 2, { name: 'Waystone' });
  for (const r of rooms) { deco(m, 'lamp', r.x + 1, r.y + 1); deco(m, 'lamp', r.x + r.w - 2, r.y + 1); if (r.w > 10) { deco(m, 'pillar', r.x + 2, r.y + r.h - 3); deco(m, 'pillar', r.x + r.w - 3, r.y + r.h - 3); } }
  const avoid = [[entry.cx, entry.cy, 6], [far.cx, far.y + 2, 3]];
  for (const [kind, n, o] of S.deco ?? []) decoScatter(m, rng, kind, n, o ?? {}, { gap: 3, avoid });
  for (const r of rooms) if (r !== entry) for (let k = 0; k < rng.int(2, 4); k++) { const x = rng.int(r.x + 2, r.x + r.w - 3), y = rng.int(r.y + 2, r.y + r.h - 3); if (!isBlockedTile(m, x, y) && !m.points.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 2)) m.mobSpawns.push({ x, y }); }
  if (S.boss) { const bx = far.cx, by = far.cy; m.bossSpawn = { x: bx, y: by }; m.mobSpawns = m.mobSpawns.filter((q) => !(q.x > far.x - 1 && q.x < far.x + far.w + 1 && q.y > far.y - 1 && q.y < far.y + far.h + 1 && Math.hypot(q.x - bx, q.y - by) < 3)); pt(m, 'chest', 'bosschest', far.x + 1, far.y + far.h - 2, { name: S.bossChest ?? 'Boss Hoard' }); pt(m, 'chest', 'bosschest2', far.x + far.w - 2, far.y + far.h - 2, { name: S.bossChest ?? 'Boss Hoard' }); }
  const mids = rooms.filter((r) => r !== entry && r !== far); for (let i = 0; i < (S.elites ?? 2) && mids.length; i++) { const r = mids.splice(rng.int(0, mids.length - 1), 1)[0]; m.eliteSpawns.push({ x: r.cx, y: r.cy }); }
  // dressing: pillared halls, a hazard (a pit or a pool) in the heart of some chambers, an altar in the round ones - all clear of the walkable ring - and
  // treasure alcoves cut into the walls
  for (const r of rooms) {
    if (r === entry || r === far) continue;
    if (r.shape === 'hall') for (let y = r.y + 2; y < r.y + r.h - 2; y += 3) for (let x = r.x + 2; x < r.x + r.w - 2; x += 3) if (!isBlockedTile(m, x, y) && !m.points.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 2)) { deco(m, 'pillar', x, y); if (!everythingReachable(m)) { m.decor.pop(); m.solid[y * m.w + x] = 0; } }
    else if (r.w >= 10 && r.h >= 9 && rng.chance(0.4)) { const hz = theme === 'volcano' || theme === 'cave' ? T.CHASM : T.WATER; rect(m, r.cx - 1, r.cy - 1, 3, 2, hz); if (!everythingReachable(m)) rect(m, r.cx - 1, r.cy - 1, 3, 2, floorT); }
    else if (r.shape === 'oval' && rng.chance(0.5)) { deco(m, 'table', r.cx, r.cy, { w: 1, h: 1 }); if (!everythingReachable(m)) { m.decor.pop(); m.solid[r.cy * m.w + r.cx] = 0; } }
  }
  for (let k = 0, made = 0; k < 40 && made < Math.max(2, Math.round(rooms.length / 3)); k++) {
    const r = rooms[rng.int(1, rooms.length - 1)], ax = r.cx + rng.int(-2, 2), ay = r.y - 4; if (r === far || ay < 2 || tileAt(m, ax, r.y) !== floorT) continue;
    let free = true; for (let y = ay - 1; y <= r.y; y++) for (let x = ax - 2; x <= ax + 2; x++) if (tileAt(m, x, y) !== T.WALL && y < r.y) free = false;
    if (!free) continue; rect(m, ax - 1, ay, 3, r.y - ay, floorT); pt(m, 'chest', `alcove${ax}_${ay}`, ax, ay, { name: 'Hidden Alcove' }); deco(m, 'lamp', ax - 1, ay); made++;
  }
  chests(m, rng, S.chests ?? 4, { gap: 10, avoid }, S.chestName ?? 'Dungeon Chest');
  return m;
}
const DUN = {};
// dungeons differ in size too: a cramped tomb, a sprawling mine; boss floors run broader. More chambers for more floor.
const dungeon = (key, name, theme, seed, lvlNote, extra) => {
  const r1 = hh(seed, 11, 5), r2 = hh(seed, 12, 5); let w = 64 + Math.floor(r1 * 7) * 8; if (extra?.boss) w += 8; const h = Math.max(48, Math.min(84, Math.round((w * (0.62 + r2 * 0.2)) / 2) * 2));
  DUN[key] = { kind: 'dun', id: key, name, w, h, theme, seed, ...extra, rooms: Math.max(6, Math.min(18, Math.round((extra?.rooms ?? 9) * (w * h) / (84 * 60)))) };
};
// entrances live in the overworld as 'dungeon' landmarks; each dungeon has 2 floors
dungeon('goblin_warrens_1', 'Goblin Warrens — Upper', 'swamp', 3101, 0, { rooms: 9, elites: 2, deco: [['barrel', 8], ['crates', 8], ['bones', 12, { solid: false }]], chestName: 'Goblin Stash', up: { label: 'Out to Greenmeadow', to: { map: 'greenmeadow', x: 0, y: 0 } }, exitKey: 1, down: { label: 'Down into the Warrens', to: { map: 'goblin_warrens_2' } } });
dungeon('goblin_warrens_2', 'Goblin Warrens — Throne', 'swamp', 3102, 0, { rooms: 8, elites: 2, boss: true, bossChest: 'Goblin King\'s Hoard', deco: [['barrel', 6], ['bones', 10, { solid: false }]], up: { label: 'Up the stairs', to: { map: 'goblin_warrens_1' }, toKey: 'stairs' } });
dungeon('sunken_crypt_1', 'Sunken Crypt — Nave', 'cave', 3201, 0, { rooms: 10, elites: 2, deco: [['coffin', 6], ['bones', 12, { solid: false }], ['pillar', 6]], chestName: 'Burial Chest', up: { label: 'Out to Mistfen', to: { map: 'mistfen', x: 0, y: 0 } }, down: { label: 'Down to the Ossuary', to: { map: 'sunken_crypt_2' } } });
dungeon('sunken_crypt_2', 'Sunken Crypt — Ossuary', 'cave', 3202, 0, { rooms: 9, elites: 2, boss: true, bossChest: 'Crypt Lord\'s Tomb', deco: [['coffin', 8], ['bones', 14, { solid: false }]], up: { label: 'Up the stairs', to: { map: 'sunken_crypt_1' }, toKey: 'stairs' } });
dungeon('frozen_catacombs_1', 'Frozen Catacombs — Halls', 'snow', 3301, 0, { rooms: 10, elites: 2, deco: [['coffin', 5], ['bones', 10, { solid: false }], ['pillar', 8]], chestName: 'Frostbitten Chest', up: { label: 'Out to Frostpeak', to: { map: 'frostpeak', x: 0, y: 0 } }, down: { label: 'Down to the Ice Throne', to: { map: 'frozen_catacombs_2' } } });
dungeon('frozen_catacombs_2', 'Frozen Catacombs — Ice Throne', 'snow', 3302, 0, { rooms: 9, elites: 3, boss: true, bossChest: 'Lich King\'s Phylactery', deco: [['coffin', 6], ['pillar', 8]], up: { label: 'Up the stairs', to: { map: 'frozen_catacombs_1' }, toKey: 'stairs' } });
dungeon('magma_depths_1', 'Magma Depths — Forges', 'volcano', 3401, 0, { rooms: 10, elites: 3, deco: [['crates', 8], ['bones', 10, { solid: false }], ['pillar', 6]], chestName: 'Slag Chest', up: { label: 'Out to the Emberwaste', to: { map: 'emberwaste', x: 0, y: 0 } }, down: { label: 'Down to the Furnace', to: { map: 'magma_depths_2' } } });
dungeon('magma_depths_2', 'Magma Depths — Furnace', 'volcano', 3402, 0, { rooms: 9, elites: 3, boss: true, bossChest: 'Infernal Cache', deco: [['pillar', 8], ['bones', 8, { solid: false }]], up: { label: 'Up the stairs', to: { map: 'magma_depths_1' }, toKey: 'stairs' } });

// ── The wider world: zone specs and how they connect ───────────────────────────────────────────────────
const Z = {
  greenmeadow: { kind: 'out', id: 'greenmeadow', name: 'Greenmeadow', w: 144, h: 104, theme: 'main', seed: 1101, ground: T.GRASS, trees: 0.6, thin: 0.3, water: 0.7, rocks: 0.78, fs: 16, portals: [],
    landmarks: [{ t: 'village', at: [0.5, 0.78], vendor: 'Hob the Peddler', inn: 'Wren the Innkeeper', elder: 'Elder Maren', lines: ['Hollowbrook has stood since before the Quarry opened. Bandits have been bold lately. The camps to the north-west and north-east are the worst.', 'Boar King\'s lair is up north, in the oak ring. Bring friends, or bring a lot of potions.'] },
      { t: 'dungeon', at: [0.12, 0.55], to: 'goblin_warrens_1', label: 'Goblin Warrens (Lv 3-6)', signName: 'Goblin Warrens', lines: ['THE WARRENS. Goblins, spiders, and a king who stole a throne from a better race. (Lv 3-6)'] },
      { t: 'camp', at: [0.22, 0.3], chest: 'Bandit Stash' }, { t: 'camp', at: [0.78, 0.28] }, { t: 'ruin', at: [0.64, 0.55], chest: 'Watchtower Ruin' }, { t: 'tower', at: [0.3, 0.6] }, { t: 'tower', at: [0.86, 0.62], name: 'Old Beacon', lines: ['The beacon has not been lit in years. Someone has scratched: "THE LEFT HAND KNOWS WHAT THE RIGHT HAND OWES."'] },
      { t: 'shrine', at: [0.84, 0.82] }, { t: 'shrine', at: [0.12, 0.84], name: 'Moss-Covered Stone', lines: ['A stone older than the town. Faint carvings suggest the Shadowfell was once reached from this side of the world.'] }, { t: 'lair', at: [0.5, 0.14] }],
    nodes: { herb: 16, hide: 10, ore: 8, coal: 6 }, mobs: 44, chests: 8, deco: [['flowers', 60, { solid: false }], ['stump', 14], ['haystack', 8], ['mushrooms', 12, { solid: false }]], waystones: 1 },
  saltmere: { kind: 'out', id: 'saltmere', name: 'Saltmere Coast', w: 112, h: 88, theme: 'main', seed: 1202, ground: T.SAND, patch: [0.62, T.GRASS], trees: 0.66, thin: 0.3, water: 0.64, rocks: 0.76, fs: 14, ws: 30, edge: T.WATER, portals: [],
    landmarks: [{ t: 'village', at: [0.55, 0.45], vendor: 'Brine the Chandler', inn: 'Old Pearl', elder: 'Harbourmaster Quill', lines: ['Saltmere Harbor takes in what the sea gives and gives back what it can spare. Drowned sailors have been walking the shore. Do not ask where they were sailing.', 'Smugglers hold the western cove. Captain does not like visitors.'] },
      { t: 'pier', at: [0.2, 0.55] }, { t: 'ruin', at: [0.28, 0.2], chest: 'Shipwreck Hold' }, { t: 'camp', at: [0.8, 0.8], chest: 'Smuggler Cache' }, { t: 'tower', at: [0.82, 0.22], name: 'Lighthouse Log', lines: ['The lamp went out on the night the fog came in. It has been dark since. Something sings from the water.'] }, { t: 'shrine', at: [0.35, 0.82] }, { t: 'lair', at: [0.12, 0.2] }],
    nodes: { herb: 10, hide: 6, ore: 6 }, mobs: 34, chests: 7, deco: [['barrel', 10], ['crates', 8], ['bones', 14, { solid: false }], ['boat', 3]], waystones: 1 },
  mistfen: { kind: 'out', id: 'mistfen', name: 'Mistfen Marsh', w: 128, h: 96, theme: 'swamp', seed: 1303, ground: T.GRASS, trees: 0.62, thin: 0.35, water: 0.6, rocks: 0.82, fs: 12, ws: 12, portals: [],
    landmarks: [{ t: 'dungeon', at: [0.88, 0.5], to: 'sunken_crypt_1', label: 'Sunken Crypt (Lv 8-12)', signName: 'Sunken Crypt', lines: ['THE SUNKEN CRYPT. The dead here are not at rest and have not been for a long time. (Lv 8-12)'] },
    { t: 'camp', at: [0.3, 0.3], chest: 'Hunter\'s Stash' }, { t: 'camp', at: [0.7, 0.7] }, { t: 'ruin', at: [0.5, 0.45], chest: 'Sunken Chapel' }, { t: 'tower', at: [0.2, 0.72], name: 'Hermit\'s Note', lines: ['The mist lies. Follow the croaking. It lies less.'] }, { t: 'shrine', at: [0.78, 0.25], name: 'Bog Idol', lines: ['A crude idol of reeds, wearing a necklace of teeth. Somebody refreshes the teeth.'] }, { t: 'lair', at: [0.2, 0.2] }],
    nodes: { herb: 24, hide: 10, ghostbloom: 4 }, mobs: 42, chests: 7, deco: [['stump', 12], ['mushrooms', 24, { solid: false }], ['bones', 12, { solid: false }]], waystones: 1 },
  sunscorch: { kind: 'out', id: 'sunscorch', name: 'Sunscorch Dunes', w: 144, h: 104, theme: 'desert', seed: 1404, ground: T.GRASS, patch: [0.6, T.SAND], trees: 0.72, thin: 0.7, water: 0.78, rocks: 0.74, fs: 18, portals: [], edge: T.ROCK,
    landmarks: [{ t: 'oasis', at: [0.5, 0.35] }, { t: 'pyramid', at: [0.72, 0.62] }, { t: 'camp', at: [0.25, 0.25], chest: 'Caravan Wreck' }, { t: 'camp', at: [0.2, 0.75] }, { t: 'ruin', at: [0.42, 0.78], chest: 'Buried Temple' }, { t: 'tower', at: [0.85, 0.2], name: 'Sun Dial', lines: ['The shadow points to a door that is not there. At the right hour, it is.'] }, { t: 'shrine', at: [0.12, 0.5] }, { t: 'lair', at: [0.58, 0.9] }],
    nodes: { sunsteel: 14, herb: 5, ore: 6, coal: 4 }, mobs: 50, chests: 8, deco: [['bones', 20, { solid: false }], ['rock', 0]], waystones: 1 },
  frostpeak: { kind: 'out', id: 'frostpeak', name: 'Frostpeak Highlands', w: 144, h: 104, theme: 'snow', seed: 1505, ground: T.GRASS, trees: 0.6, thin: 0.3, water: 0.78, rocks: 0.7, fs: 16, portals: [], edge: T.ROCK,
    landmarks: [{ t: 'village', at: [0.45, 0.8], vendor: 'Ulf the Trader', inn: 'Frida the Innkeeper', elder: 'Warden Skade', lines: ['Highfrost Hold lives on stubbornness and soup. The giant in the north comes down every winter. We are overdue.', 'There are tunnels under the mountain that join the old mines. Few come back through them in the right order.'] },
      { t: 'dungeon', at: [0.88, 0.2], to: 'frozen_catacombs_1', label: 'Frozen Catacombs (Lv 13-17)', signName: 'Frozen Catacombs', lines: ['THE FROZEN CATACOMBS. A king who refused to die and a court that refused to leave. (Lv 13-17)'] },
      { t: 'camp', at: [0.2, 0.4], chest: 'Frozen Camp' }, { t: 'camp', at: [0.78, 0.4] }, { t: 'ruin', at: [0.6, 0.6], chest: 'Frost Temple' }, { t: 'tower', at: [0.3, 0.68], name: 'Watch Cairn', lines: ['Names of those who went north, cut into the stone. The newest is only a week old.'] }, { t: 'shrine', at: [0.85, 0.75] }, { t: 'lair', at: [0.5, 0.12] }],
    nodes: { frostbloom: 16, ore: 8, hide: 8, coal: 6 }, mobs: 52, chests: 8, deco: [['bones', 14, { solid: false }], ['stump', 8]], waystones: 1 },
  emberwaste: { kind: 'out', id: 'emberwaste', name: 'The Emberwaste', w: 144, h: 104, theme: 'volcano', seed: 1606, ground: T.GRASS, patch: [0.62, T.SAND], trees: 0.74, thin: 0.6, water: 0.7, rocks: 0.72, fs: 16, ws: 14, portals: [], edge: T.ROCK,
    landmarks: [{ t: 'dungeon', at: [0.2, 0.55], to: 'magma_depths_1', label: 'Magma Depths (Lv 17-21)', signName: 'Magma Depths', lines: ['THE MAGMA DEPTHS. The old forges run on something that is still burning. (Lv 17-21)'] },
      { t: 'camp', at: [0.3, 0.7], chest: 'Scorched Camp' }, { t: 'ruin', at: [0.5, 0.45], chest: 'Fallen Forge' }, { t: 'ruin', at: [0.75, 0.7], chest: 'Cinderhold Gatehouse' }, { t: 'tower', at: [0.2, 0.3], name: 'Slag Tablet', lines: ['The forge below is not dead. It is waiting for someone with a hammer large enough.'] }, { t: 'shrine', at: [0.82, 0.25] }, { t: 'lair', at: [0.5, 0.12] }],
    nodes: { sunsteel: 14, coal: 14, ore: 10 }, mobs: 52, chests: 8, deco: [['bones', 12, { solid: false }]], waystones: 1 },
  ruined_citadel: { kind: 'out', id: 'ruined_citadel', name: 'The Ruined Citadel', w: 128, h: 96, theme: 'main', seed: 1707, ground: T.SAND, patch: [0.55, T.COBBLE], trees: 0.78, thin: 0.5, water: 0.8, rocks: 0.66, fs: 14, portals: [], edge: T.ROCK, clear: T.COBBLE,
    landmarks: [{ t: 'citadel', at: [0.5, 0.3] }, { t: 'ruin', at: [0.22, 0.6], chest: 'Collapsed Chapel' }, { t: 'ruin', at: [0.78, 0.6], chest: 'Collapsed Barracks' }, { t: 'camp', at: [0.2, 0.25], chest: 'Knight\'s Last Stand' }, { t: 'camp', at: [0.8, 0.25] }, { t: 'tower', at: [0.5, 0.78], name: 'Broken Herald', lines: ['"THE LORD STILL SITS. THE LORD STILL WAITS. THE LORD DOES NOT KNOW THE KING IS DEAD."'] }, { t: 'shrine', at: [0.12, 0.82] }],
    nodes: { ore: 10, coal: 8, sunsteel: 6 }, mobs: 46, chests: 8, deco: [['pillar', 14], ['bones', 12, { solid: false }], ['banner', 6, { solid: false }]], waystones: 1 },
  ironhold: { kind: 'cave', id: 'ironhold', name: 'Ironhold Mines', w: 136, h: 84, theme: 'cave', seed: 1808, ground: T.GRASS, fill: 0.5, pool: 0.74, crystal: 0.02, portals: [],
    nodes: { ore: 22, coal: 16 }, mobs: 44, elites: 4, chests: 7, deco: [['crates', 10], ['barrel', 8], ['bones', 10, { solid: false }]], waystones: 1 },
  crystal_caverns: { kind: 'cave', id: 'crystal_caverns', name: 'Crystal Caverns', w: 100, h: 104, theme: 'cave', seed: 1909, ground: T.GRASS, fill: 0.54, pool: 0.72, crystal: 0.06, portals: [],
    nodes: { echo: 18, ore: 8 }, mobs: 46, elites: 4, chests: 7, deco: [['bones', 8, { solid: false }]], waystones: 1 },
};
// ── Endgame regions (see src/content2.js) ──────────────────────────────────────────────────────────────────────────────────────
Z.moonspire = { kind: 'out', id: 'moonspire', name: 'Moonspire Heights', w: 144, h: 104, theme: 'snow', seed: 2101, ground: T.GRASS, trees: 0.5, thin: 0.25, water: 0.8, rocks: 0.66, fs: 16, portals: [], edge: T.ROCK,
  landmarks: [{ t: 'village', at: [0.5, 0.78], vendor: 'Silvia the Moonwright', inn: 'Old Bram of the Spire', elder: 'Warden Illyra', lines: ['Silverhold keeps a lamp lit for every traveller who went up the Spire and a second one for those who came down changed.', 'The Moon Queen was a mortal once. She asked the Barrow for a longer night. The Barrow was generous.'] },
    { t: 'dungeon', at: [0.82, 0.3], to: 'moonlit_barrow_1', label: 'Moonlit Barrow (Lv 23-27)', signName: 'Moonlit Barrow', lines: ['THE MOONLIT BARROW. A king buried with his whole court and all their silver. (Lv 23-27)'] },
    { t: 'camp', at: [0.18, 0.4], chest: 'Frozen Pilgrims' }, { t: 'camp', at: [0.7, 0.55], chest: 'Silverwatch Post' }, { t: 'ruin', at: [0.3, 0.65], chest: 'Fallen Observatory' }, { t: 'tower', at: [0.35, 0.3], name: 'Moon Dial', lines: ['Cut into the stone: THE SILVER IS NOT A METAL. IT IS A PROMISE THE MOON MADE AND DID NOT KEEP.'] }, { t: 'shrine', at: [0.12, 0.8] }, { t: 'lair', at: [0.5, 0.12] }],
  nodes: { moonsilver: 18, frostbloom: 10, ore: 6, coal: 4 }, mobs: 54, chests: 9, deco: [['bones', 12, { solid: false }], ['stump', 6]], waystones: 1 };
Z.cinder_foundry = { kind: 'out', id: 'cinder_foundry', name: 'The Cinder Foundry', w: 144, h: 104, theme: 'volcano', seed: 2202, ground: T.GRASS, patch: [0.55, T.SAND], trees: 0.78, thin: 0.55, water: 0.72, rocks: 0.64, fs: 16, ws: 16, portals: [], edge: T.ROCK,
  landmarks: [{ t: 'village', at: [0.28, 0.78], vendor: 'Brannoch the Slagwright', inn: 'Matron Ash', elder: 'Foreman Dessa', lines: ['The Foundry never stopped. It only lost the people who ran it. Something else runs it now.', 'Cinderforged steel takes a heat that melts lesser smiths. Bring a good hammer — and a better apprentice.'] },
    { t: 'camp', at: [0.7, 0.7], chest: 'Smelters\' Camp' }, { t: 'camp', at: [0.25, 0.3], chest: 'Collapsed Barracks' }, { t: 'ruin', at: [0.5, 0.45], chest: 'The Great Crucible' }, { t: 'ruin', at: [0.8, 0.25], chest: 'Overseer\'s Office' }, { t: 'tower', at: [0.6, 0.85], name: 'Slag Ledger', lines: ['Tallies of ingots poured, in a hand that grows more careless every page. The last entry: ONE MORE POUR.'] }, { t: 'shrine', at: [0.15, 0.55] }, { t: 'lair', at: [0.5, 0.1] }],
  nodes: { cinder: 18, coal: 14, ore: 8 }, mobs: 56, chests: 9, deco: [['bones', 10, { solid: false }], ['crates', 6]], waystones: 1 };
Z.aether_reach = { kind: 'out', id: 'aether_reach', name: 'Aether Reach', w: 144, h: 104, theme: 'main', seed: 2303, ground: T.SAND, patch: [0.5, T.COBBLE], trees: 0.84, thin: 0.45, water: 0.7, rocks: 0.6, fs: 14, portals: [], edge: T.ROCK, clear: T.COBBLE,
  landmarks: [{ t: 'village', at: [0.5, 0.8], vendor: 'Veyra the Star-Broker', inn: 'Quiet Orrin', elder: 'Archon Teliss', lines: ['Aether Reach is where the sky wears thin. Things fall through. Most are only stones.', 'The Sovereign is not hungry. It is curious. That is worse.'] },
    { t: 'dungeon', at: [0.2, 0.3], to: 'aether_vault_1', label: 'Aether Vault (Lv 29-33)', signName: 'Aether Vault', lines: ['THE AETHER VAULT. Something was locked away here before the sky had a name. (Lv 29-33)'] },
    { t: 'camp', at: [0.78, 0.7], chest: 'Starfall Camp' }, { t: 'ruin', at: [0.3, 0.6], chest: 'Broken Orrery' }, { t: 'ruin', at: [0.75, 0.3], chest: 'Sunken Observatory' }, { t: 'tower', at: [0.52, 0.45], name: 'Star Plinth', lines: ['The inscription is a map of a sky nobody here has seen. One star is circled. It has not yet risen.'] }, { t: 'shrine', at: [0.88, 0.8] }, { t: 'lair', at: [0.5, 0.12] }],
  nodes: { aether: 16, echo: 10, ore: 6 }, mobs: 56, chests: 9, deco: [['pillar', 14], ['bones', 10, { solid: false }], ['banner', 6, { solid: false }]], waystones: 1 };
dungeon('moonlit_barrow_1', 'Moonlit Barrow — Cairn', 'snow', 3501, 0, { rooms: 10, elites: 3, deco: [['coffin', 6], ['bones', 12, { solid: false }], ['pillar', 8]], chestName: 'Silver Cairn Chest', up: { label: 'Out to Moonspire Heights', to: { map: 'moonspire', x: 0, y: 0 } }, down: { label: 'Down to the Crown Vault', to: { map: 'moonlit_barrow_2' } } });
dungeon('moonlit_barrow_2', 'Moonlit Barrow — Crown Vault', 'snow', 3502, 0, { rooms: 9, elites: 3, boss: true, bossChest: 'The Barrow King\'s Silver Crown', deco: [['coffin', 8], ['pillar', 8]], up: { label: 'Up the stairs', to: { map: 'moonlit_barrow_1' }, toKey: 'stairs' } });
dungeon('aether_vault_1', 'Aether Vault — Antechamber', 'cave', 3601, 0, { rooms: 10, elites: 3, deco: [['pillar', 10], ['bones', 8, { solid: false }]], chestName: 'Sealed Reliquary', up: { label: 'Out to Aether Reach', to: { map: 'aether_reach', x: 0, y: 0 } }, down: { label: 'Down to the Heart', to: { map: 'aether_vault_2' } } });
dungeon('aether_vault_2', 'Aether Vault — Heart', 'cave', 3602, 0, { rooms: 9, elites: 4, boss: true, bossChest: 'The Warden\'s Aether Cache', deco: [['pillar', 10]], up: { label: 'Up the stairs', to: { map: 'aether_vault_1' }, toKey: 'stairs' } });


// ── THE FAR REACHES and the ENDLESS SPIRE (specs generated in src/expansion.js) ─────────────────────────────────────────────────────────
const TG = { grass: T.GRASS, sand: T.SAND, cobble: T.COBBLE, rock: T.ROCK, water: T.WATER };
for (const e of EXP_ZONES) {
  if (e.dungeon === true) {
    const first = e.floor === 1, nm = e.name, zn = e.parentZone;
    dungeon(e.id, nm, e.theme, e.seed, 0, first
      ? { rooms: 10, elites: 3, deco: [['pillar', 8], ['bones', 12, { solid: false }], ['crates', 5]], chestName: `${nm.split(' — ')[0]} Chest`, up: { label: `Out to ${EXP_ZONES.find((z) => z.id === zn).name}`, to: { map: zn, x: 0, y: 0 } }, down: { label: 'Down into the Heart', to: { map: `${e.dk}_2` } } }
      : { rooms: 9, elites: 4, boss: true, bossChest: `${nm.split(' — ')[0]} Hoard`, deco: [['pillar', 8], ['bones', 10, { solid: false }]], up: { label: 'Up the stairs', to: { map: `${e.dk}_1` }, toKey: 'stairs' } });
  } else if (e.kind) {
    Z[e.id] = { kind: e.kind, id: e.id, name: e.name, ...(e.kind === 'out' || e.kind === 'cave' ? regionSize(e) : { w: e.w, h: e.h }), biome: e.biome, role: e.role, theme: e.theme, seed: e.seed, ground: TG[e.ground], patch: e.patch ? [e.patch[0], TG[e.patch[1]]] : undefined, edge: e.edge ? TG[e.edge] : undefined, clear: e.clear ? TG[e.clear] : undefined,
      trees: e.trees, thin: e.thin, water: e.water, rocks: e.rocks, fs: e.fs, fill: e.fill, pool: e.pool, crystal: e.crystal, portals: [], landmarks: e.landmarks, nodes: e.nodes, mobs: e.mobs, elites: e.elites, chests: e.chests, deco: e.deco, waystones: e.waystones };
  }
}
// The Endless Spire: its first floor is entered from Greenmeadow; every floor has a waystone, a stairwell down, and a guardian every tenth floor.
for (const f of SPIRE_ZONES) {
  const n = f.spire;
  dungeon(f.id, f.name, f.theme, f.seed, 0, { rooms: f.rooms, elites: f.elites, boss: f.bossFloor, bossChest: 'Spire Guardian\'s Hoard', chestName: 'Spire Chest', deco: [['pillar', 8], ['bones', 10, { solid: false }], ['crates', 4]],
    up: n === 1 ? { label: 'Out to Greenmeadow', to: { map: 'greenmeadow', x: 0, y: 0 } } : { label: 'Up the stairs', to: { map: `spire_${n - 1}` }, toKey: 'stairs' },
    ...(n < SPIRE_FLOORS ? { down: { label: `Down to floor ${n + 1}`, to: { map: `spire_${n + 1}` } } } : {}) });
}
Z.greenmeadow.landmarks.push({ t: 'dungeon', at: [0.92, 0.42], to: 'spire_1', label: 'The Endless Spire (Lv 4+)', signName: 'The Endless Spire', lines: ['THE ENDLESS SPIRE. Nobody has found the top. Each floor is harder than the last, and the stairs only go down. (Lv 4 and up)'] });

// Return coordinates for dungeon entrances: just below the cave mouth that leads in.
for (const dkey of Object.keys(DUN)) { const S = DUN[dkey]; if (S.up.to.x === 0) { S.up.toKey = `mouth_${dkey}`;   // the region records where its cave mouth ended up (landmarks are placed on the best ground, not at a fixed spot)
     const zone = Z[S.up.to.map], L = zone.landmarks.find((l) => l.to === dkey); S.up.to = { map: S.up.to.map, x: Math.max(12, Math.min(zone.w - 13, Math.round(L.at[0] * zone.w))) + 0.5, y: Math.max(10, Math.min(zone.h - 14, Math.round(L.at[1] * zone.h))) + 2.5 }; } }
const approach = (id, side, at) => { const S = Z[id], a = at ?? 0.5; return side === 's' ? { x: Math.round(a * (S.w - 1)) + 0.5, y: S.h - 5.5 } : side === 'n' ? { x: Math.round(a * (S.w - 1)) + 0.5, y: 5.5 } : side === 'w' ? { x: 5.5, y: Math.round(a * (S.h - 1)) + 0.5 } : { x: S.w - 5.5, y: Math.round(a * (S.h - 1)) + 0.5 }; };
const link = (a, sa, aa, b, sb, ab, la, lb) => { Z[a].portals.push({ side: sa, at: aa, label: la, to: { map: b, ...approach(b, sb, ab) } }); Z[b].portals.push({ side: sb, at: ab, label: lb, to: { map: a, ...approach(a, sa, aa) } }); };
// The first portal of each zone is its spawn ("arrival") point.
Z.greenmeadow.portals.push({ side: 's', at: 0.5, label: 'To Lanternfall v', to: { map: 'town', ...edgeArrive('town', 'n', 18) } });
Z.ironhold.portals.push({ side: 'w', at: 0.5, label: '< To the Quarry', to: { map: 'quarry', ...edgeArrive('quarry', 'e', 28.5) } });
Z.mistfen.portals.push({ side: 'e', at: 0.5, label: 'To Gloomwood >', to: { map: 'gloomwood', ...edgeArrive('gloomwood', 'w', 10.5) } });
link('greenmeadow', 'n', 0.5, 'frostpeak', 's', 0.5, 'To Frostpeak ^', 'To Greenmeadow v');
link('greenmeadow', 'e', 0.45, 'sunscorch', 'w', 0.5, 'To Sunscorch Dunes >', '< To Greenmeadow');
link('greenmeadow', 'w', 0.55, 'saltmere', 'e', 0.5, '< To Saltmere Coast', 'To Greenmeadow >');
link('sunscorch', 'e', 0.5, 'emberwaste', 'w', 0.5, 'To the Emberwaste >', '< To Sunscorch Dunes');
link('emberwaste', 'n', 0.5, 'ruined_citadel', 's', 0.5, 'To the Ruined Citadel ^', 'To the Emberwaste v');
link('frostpeak', 'n', 0.5, 'crystal_caverns', 's', 0.5, 'To the Crystal Caverns ^', 'To Frostpeak v');
link('crystal_caverns', 'n', 0.5, 'moonspire', 's', 0.5, 'To Moonspire Heights ^', 'To the Crystal Caverns v');
link('emberwaste', 'e', 0.5, 'cinder_foundry', 'w', 0.5, 'To the Cinder Foundry >', '< To the Emberwaste');
link('ruined_citadel', 'n', 0.5, 'aether_reach', 's', 0.5, 'To Aether Reach ^', 'To the Ruined Citadel v');
// The Far Reaches: a ring continent (layout and levels in src/expansion.js). Aether Reach leads to the Crossing; every other link comes from FAR_EDGES.
{
  const E = new Map(EXP_ZONES.map((e) => [e.id, e])), ARROW = { n: '^', s: 'v', e: '>', w: '<' }, BACK = { n: 's', s: 'n', e: 'w', w: 'e' };
  const lab = (to, d) => { const e = E.get(to), nm = e ? `${e.name} (Lv ${e.lvl})` : to; return d === 'w' ? `< To ${nm}` : d === 'e' ? `To ${nm} >` : `To ${nm} ${ARROW[d]}`; };
  link('aether_reach', 'n', 0.5, FAR_EDGES[0][0], 's', 0.5, `To ${E.get(FAR_EDGES[0][0]).name} (Lv ${E.get(FAR_EDGES[0][0]).lvl}) ^`, 'To Aether Reach v');
  for (const [a, b, d] of FAR_EDGES) link(a, d, 0.5, b, BACK[d], 0.5, lab(b, d), lab(a, BACK[d]));
  for (const [a, b, d] of REALM_EDGES) link(a, d, 0.5, b, BACK[d], 0.5, lab(b, d), lab(a, BACK[d]));   // the five new realms
  // the Kingdom of Aurelia, west of Saltmere Coast (src/expansion.js)
  for (const [a, b, d] of KINGDOM_EDGES) { if (a === 'saltmere') link('saltmere', 'w', 0.5, b, 'e', 0.5, `< To ${E.get(b).name} (Lv ${E.get(b).lvl})`, 'To Saltmere Coast >'); else link(a, d, 0.5, b, BACK[d], 0.5, lab(b, d), lab(a, BACK[d])); }
  // SEAMS. The world map lays the regions out on a grid, so two regions that sit side by side must really touch: wherever neighbours are close enough in level to walk between, a road joins
  // them (the rest are divided by a mountain wall, which the map draws). Every link above already points the way the map says; these are the neighbours that had no road.
  const nameOf = (id) => E.get(id)?.name ?? Z[id]?.name ?? id, lvlOf = (id) => E.get(id) ? ` (Lv ${E.get(id).lvl})` : '';
  const SEAMS = [['emberwaste', 's', 'ironhold'], ['aurelia_vinewatch', 's', 'mistfen'], ['aurelia_hearthmoor', 'e', 'aurelia_highmarch'],
    ['far_p02', 's', 'far_s00'], ['far_p03', 's', 'far_s01'], ['far_p05', 's', 'far_s02'], ['far_p07', 's', 'far_s03'], ['far_s05', 's', 'far_s04'], ['far_p27', 'e', 'far_p29'], ['far_p28', 'e', 'far_p27'],
    ['rlm_reef_08', 'e', 'rlm_reef_06'], ['rlm_gear_01', 's', 'rlm_spore_07'], ['rlm_gear_07', 's', 'rlm_spore_03'], ['rlm_spore_06', 'e', 'rlm_spore_08'], ['rlm_spore_07', 'e', 'rlm_gear_07']];
  for (const [a, d, b] of SEAMS) { if (!Z[a] || !Z[b]) throw new Error(`SEAM ${a} / ${b}: no such region`); const ar = ARROW[d], back = ARROW[BACK[d]]; link(a, d, 0.5, b, BACK[d], 0.5, d === 'w' ? `< To ${nameOf(b)}${lvlOf(b)}` : d === 'e' ? `To ${nameOf(b)}${lvlOf(b)} >` : `To ${nameOf(b)}${lvlOf(b)} ${ar}`, BACK[d] === 'w' ? `< To ${nameOf(a)}${lvlOf(a)}` : BACK[d] === 'e' ? `To ${nameOf(a)}${lvlOf(a)} >` : `To ${nameOf(a)}${lvlOf(a)} ${back}`); }
  // the two hand-built neighbours (Whispering Quarry, Gloomwood) get their northern gates in openNewExits(); this is the road down to them
  Z.sunscorch.portals.push({ side: 's', at: 0.5, label: 'To Whispering Quarry v', to: { map: 'quarry', ...edgeArrive('quarry', 'n', 36.5) } });
  Z.saltmere.portals.push({ side: 's', at: 0.5, label: 'To Gloomwood v', to: { map: 'gloomwood', ...edgeArrive('gloomwood', 'n', 30.5) } });
  // a dangerous shortcut: from Moonspire Heights over the mountains straight into the western ring
  const wm = [...E.values()].find((e) => e.gx === 0 && e.gy === -5);
  link('moonspire', 'n', 0.5, wm.id, 's', 0.5, `Moonlit Pass: ${wm.name} (Lv ${wm.lvl}) ^`, 'To Moonspire Heights v');
}
// The hand-made villages get the same identity fields as the generated ones: a town name, a style, a way of life, wares of their own and a traveller with news.
for (const [id, T] of Object.entries(HAND_TOWNS)) { const L = Z[id]?.landmarks?.find((l) => l.t === 'village'); if (L) Object.assign(L, { ware: id, town: T.town, style: T.style, culture: T.culture, rumor: T.rumor, traveller: 'Passing Peddler' }); }
// ── the world as a graph (for the world map, route finding and "where do I go next?") ───────────────────────────────────────────────────────
export const WORLD_POS = { town: [0, 0], quarry: [1, 0], ironhold: [2, 0], gloomwood: [-1, 0], mistfen: [-2, 0], archive: [0, 1], greenmeadow: [0, -1], saltmere: [-1, -1], sunscorch: [1, -1], emberwaste: [2, -1], cinder_foundry: [3, -1],
  frostpeak: [0, -2], crystal_caverns: [0, -3], moonspire: [0, -4], ruined_citadel: [2, -2], aether_reach: [2, -3], ...FAR_POS, ...REALM_POS, ...KINGDOM_POS };
let _graph = null;
export function worldGraph() {
  if (_graph) return _graph; const g = {}, add = (a, b) => { (g[a] ??= new Set()).add(b); (g[b] ??= new Set()).add(a); };
  for (const [a, b] of [['town', 'greenmeadow'], ['town', 'quarry'], ['town', 'gloomwood'], ['town', 'archive'], ['quarry', 'ironhold'], ['gloomwood', 'mistfen']]) add(a, b);
  for (const [id, S] of Object.entries(Z)) for (const p of S.portals ?? []) if (id in WORLD_POS && p.to?.map in WORLD_POS) add(id, p.to.map);
  return (_graph = g);
}
// The regions to walk through from `from` to `to` (inclusive), or null. `cost(id)` makes dangerous regions "longer" so the route prefers safe roads.
export function routeTo(from, to, cost = () => 1) {
  const g = worldGraph(); if (!(from in g) || !(to in g)) return null; if (from === to) return [from];
  const dist = { [from]: 0 }, prev = {}, todo = new Set([from]);
  while (todo.size) {
    let u = null; for (const n of todo) if (u === null || dist[n] < dist[u]) u = n; todo.delete(u); if (u === to) break;
    for (const n of g[u]) { const d = dist[u] + cost(n); if (!(n in dist) || d < dist[n]) { dist[n] = d; prev[n] = u; todo.add(n); } }
  }
  if (!(to in prev)) return null; const out = [to]; for (let c = prev[to]; c !== undefined; c = prev[c]) out.push(c); return out.reverse();
}
// The overland region a map belongs to: the map itself, or (for a dungeon floor) the region its entrance is in.
export function regionOf(mapId) {
  let id = mapId;
  for (let i = 0; i < 5 && id && !(id in WORLD_POS); i++) { const m = getMap(id), next = m?.portals.map((p) => p.to.map).find((t) => t in WORLD_POS) ?? m?.portals.map((p) => p.to.map).find((t) => t !== id) ?? null; id = next; }
  return id in WORLD_POS ? id : null;
}
// What a region offers, from its landmark list (no map generation needed).
export function regionFeatures(id) {
  const S = Z[id], out = { theme: S?.theme ?? 'main', village: false, dungeons: [], camps: 0, ruins: 0, lair: false, shrines: 0, waystones: S?.waystones ?? 0 };
  if (id === 'town') { out.village = true; }
  for (const L of S?.landmarks ?? []) { if (L.t === 'village') out.village = true; else if (L.t === 'dungeon') out.dungeons.push(L.label); else if (L.t === 'camp') out.camps++; else if (L.t === 'ruin') out.ruins++; else if (L.t === 'lair') out.lair = true; else if (L.t === 'shrine') out.shrines++; }
  return out;
}

// Existing hand-made maps get their new exits here.
function openNewExits(m) {
  if (m.id === 'town') { rect(m, 16, 0, 4, 10, T.PATH); portal(m, 16, 0, 4, 1, { map: 'greenmeadow', ...approach('greenmeadow', 's', 0.5) }, 'To Greenmeadow ^'); }
  if (m.id === 'quarry') { rect(m, 50, 26, 14, 5, T.PATH); portal(m, 63, 26, 1, 5, { map: 'ironhold', ...approach('ironhold', 'w', 0.5) }, 'To Ironhold Mines >'); }
  if (m.id === 'gloomwood') { rect(m, 0, 8, 8, 5, T.PATH); portal(m, 0, 8, 1, 5, { map: 'mistfen', ...approach('mistfen', 'e', 0.5) }, '< To Mistfen Marsh'); }
  if (m.id === 'quarry') { rect(m, 34, 0, 5, 18, T.PATH); portal(m, 34, 0, 5, 1, { map: 'sunscorch', ...approach('sunscorch', 's', 0.5) }, 'To Sunscorch Dunes ^'); }   // north to the dunes
  if (m.id === 'gloomwood') { rect(m, 28, 0, 5, 14, T.PATH); portal(m, 28, 0, 5, 1, { map: 'saltmere', ...approach('saltmere', 's', 0.5) }, 'To Saltmere Coast ^'); }   // north to the coast
}

// ── HIDDEN PLACES ────────────────────────────────────────────────────────────────────
// Search spots (kind 'search') are invisible: press E where nothing is shown and, if you stand on one, something may happen.
const search = (m, id, x, y, extra = {}) => { m.points.push({ id: `${m.id}.${id}`, kind: 'search', x: x + 0.5, y: y + 0.5, hidden: true, ...extra }); };

function buildRootCellar() {
  const m = mk('root_cellar', 'The Root Cellar', 40, 32, T.ROCK, 'main'), rng = new Rng(707);
  m.spawn = { x: 20.5, y: 29.5 };
  rect(m, 6, 8, 28, 19, T.FLOOR); rect(m, 18, 26, 5, 5, T.FLOOR); polyline(m, [[20, 31], [20, 26]], T.PATH, 3);
  rect(m, 13, 1, 14, 6, T.FLOOR); rect(m, 17, 6, 6, 2, T.WALL);                                    // inner chamber, walled off
  for (const [x, y, w, h] of [[16, 14, 8, 1], [16, 20, 8, 1], [16, 15, 1, 5], [23, 15, 1, 5]]) rect(m, x, y, w, h, T.ROCK);   // central root-knot
  rect(m, 19, 14, 2, 1, T.FLOOR);
  for (const [x, y] of [[9, 11], [9, 23], [31, 11], [31, 23], [12, 18], [28, 18]]) set(m, x, y, T.ROCK);
  portal(m, 19, 31, 3, 1, { map: 'town', ...TW('town', 33.5, 16.5) }, 'Up to Lanternfall');
  pt(m, 'secret', 'inscription', 20, 24, { name: 'Root-Carved Inscription', secret: 'q', q: 'apostle', qs: 'inscription' });
  pt(m, 'secret', 'stone_e', 30, 17, { name: 'Root-Stone', secret: 'q', q: 'apostle', qs: 'stone', dir: 'e' });
  pt(m, 'secret', 'stone_s', 20, 22, { name: 'Root-Stone', secret: 'q', q: 'apostle', qs: 'stone', dir: 's' });
  pt(m, 'secret', 'stone_w', 10, 17, { name: 'Root-Stone', secret: 'q', q: 'apostle', qs: 'stone', dir: 'w' });
  pt(m, 'secret', 'stone_n', 20, 10, { name: 'Root-Stone', secret: 'q', q: 'apostle', qs: 'stone', dir: 'n' });
  pt(m, 'secret', 'inner_gate', 20, 7, { name: 'The Living Gate', secret: 'q', q: 'apostle', qs: 'gate' });
  for (const [x, y] of place(m, rng, 8, { minY: 9, maxY: 25, gap: 5, avoid: [[20, 28, 4], [20, 17, 4]] })) m.mobSpawns.push({ x, y });
  m.bossSpawn = { x: 20, y: 3 }; m.sealedBoss = true;       // reached only through the Living Gate (a teleport)
  decoScatter(m, rng, 'pillar', 4, {}, { minY: 9, maxY: 25, avoid: [[20, 17, 5], [20, 28, 4]] });
  // living roots: glowing fungus, root-wrapped stumps, a seep of water and old bones along the walls
  { const av = [[20, 28, 3], [20, 17, 3], [20, 7, 2]]; decoScatter(m, rng, 'mushrooms', 18, { solid: false }, { gap: 3, avoid: av }); decoScatter(m, rng, 'stump', 6, {}, { gap: 4, avoid: av }); decoScatter(m, rng, 'bones', 6, { solid: false }, { gap: 4, avoid: av }); for (const [x, y] of [[8, 25], [32, 25], [8, 9]]) blob(m, x, y, 1, T.WATER, rng); if (!everythingReachable(m)) for (const [x, y] of [[8, 25], [32, 25], [8, 9]]) set(m, x, y, T.FLOOR); }
  return m;
}

function buildWorldTree() {
  const m = mk('world_tree', "Yggdrasil's Crown", 44, 36, T.GRASS, 'main'), rng = new Rng(808);
  m.spawn = { x: 22.5, y: 32.5 };
  scatter(m, T.TREE, 0.18, rng); ring(m, T.TREE);
  rect(m, 14, 2, 16, 33, T.GRASS); blob(m, 22, 18, 5, T.ROCK, rng); blob(m, 22, 18, 3, T.WATER, rng);
  polyline(m, [[22, 34], [22, 24]], T.PATH, 3); rect(m, 17, 4, 10, 9, T.PATH);
  portal(m, 20, 35, 5, 1, { map: 'gloomwood', ...TW('gloomwood', 8.5, 13.5) }, 'Down to Gloomwood');
  pt(m, 'secret', 'altar', 22, 3, { name: 'The Heartwood Altar', secret: 'q', q: 'apostle', qs: 'altar' });
  for (const [x, y] of place(m, rng, 10, { minY: 14, maxY: 30, gap: 5, avoid: [[22, 32, 4]] })) m.mobSpawns.push({ x, y });
  m.bossSpawn = { x: 22, y: 9 };
  { const av = [[22, 32, 3], [22, 3, 3], [22, 9, 4]]; decoScatter(m, rng, 'flowers', 40, { solid: false }, { gap: 2, avoid: av }); decoScatter(m, rng, 'mushrooms', 14, { solid: false }, { gap: 3, avoid: av }); decoScatter(m, rng, 'stump', 8, {}, { gap: 4, avoid: av }); decoScatter(m, rng, 'haystack', 3, {}, { gap: 6, avoid: av }); }
  return m;
}

function buildSunkenVault() {
  const m = mk('sunken_vault', 'The Sunken Vault', 30, 24, T.ROCK, 'main'), rng = new Rng(909);
  m.spawn = { x: 15.5, y: 21.5 };
  rect(m, 4, 8, 22, 9, T.FLOOR); rect(m, 12, 16, 6, 7, T.FLOOR); rect(m, 11, 2, 8, 6, T.FLOOR); rect(m, 14, 7, 2, 2, T.FLOOR);
  for (const [x, y] of [[7, 10], [22, 10], [7, 15], [22, 15]]) set(m, x, y, T.ROCK);
  blob(m, 15, 13, 1, T.WATER, rng);
  portal(m, 13, 23, 4, 1, { map: 'quarry', ...TW('quarry', 12.5, 33.5) }, 'Up to the Quarry');
  pt(m, 'secret', 'inscription', 15, 19, { name: 'Weathered Inscription', secret: 'q', q: 'vault', qs: 'inscription' });
  pt(m, 'secret', 'plate1', 8, 12, { name: 'Pressure Plate (I)', secret: 'q', q: 'vault', qs: 'plate', n: 1 });
  pt(m, 'secret', 'plate2', 15, 15, { name: 'Pressure Plate (II)', secret: 'q', q: 'vault', qs: 'plate', n: 2 });
  pt(m, 'secret', 'plate3', 21, 12, { name: 'Pressure Plate (III)', secret: 'q', q: 'vault', qs: 'plate', n: 3 });
  pt(m, 'secret', 'treasure', 15, 4, { name: 'The Vault Chest', secret: 'q', q: 'vault', qs: 'treasure' });
  { const av = [[15, 21, 2], [15, 4, 2], [8, 12, 1], [15, 15, 1], [21, 12, 1]]; decoScatter(m, rng, 'bones', 8, { solid: false }, { gap: 3, avoid: av }); decoScatter(m, rng, 'coffin', 3, {}, { gap: 5, avoid: av }); decoScatter(m, rng, 'crates', 3, {}, { gap: 5, avoid: av }); for (const [x, y] of [[5, 9], [24, 9], [5, 16], [24, 16]]) if (!isBlockedTile(m, x, y)) deco(m, 'lamp', x, y); }
  return m;
}

function buildVoidRift() {
  const m = mk('void_rift', 'The Void Rift', 48, 36, T.CHASM, 'hollow'), rng = new Rng(1010);
  m.spawn = { x: 24.5, y: 32.5 };
  rect(m, 19, 28, 11, 7, T.HOLLOW); rect(m, 8, 16, 12, 8, T.HOLLOW); rect(m, 28, 14, 12, 8, T.HOLLOW); rect(m, 15, 2, 18, 9, T.HOLLOW);
  polyline(m, [[24, 29], [18, 22], [20, 14], [24, 10]], T.PATH, 3); polyline(m, [[24, 29], [32, 22], [30, 14], [26, 10]], T.PATH, 3);
  for (const [x, y] of [[12, 19], [34, 17], [18, 5], [30, 5]]) set(m, x, y, T.CRYSTAL);
  portal(m, 21, 35, 7, 1, { map: 'hollow_depths', ...TW('hollow_depths', 24.5, 28.5) }, 'Back to the Depths');
  pt(m, 'secret', 'throne', 24, 3, { name: 'The Empty Throne', secret: 'q', q: 'void', qs: 'throne' });
  for (const [x, y] of place(m, rng, 8, { minY: 12, maxY: 30, gap: 5, avoid: [[24, 32, 5]] })) m.mobSpawns.push({ x, y });
  m.bossSpawn = { x: 24, y: 7 };
  { const av = [[24, 32, 3], [24, 3, 2]]; decoScatter(m, rng, 'obelisk', 5, {}, { gap: 5, avoid: av, onlyOn: [T.HOLLOW] }); decoScatter(m, rng, 'bones', 8, { solid: false }, { gap: 3, avoid: av, onlyOn: [T.HOLLOW] }); }
  return m;
}


function buildRaid() {
  const m = mk('raid_bastion', 'Cinderhold Bastion', 60, 46, T.COBBLE, 'volcano'), rng = new Rng(2020);
  m.spawn = { x: 30.5, y: 42.5 }; ring(m, T.WALL);
  rect(m, 2, 2, 56, 42, T.COBBLE); ring(m, T.WALL); rect(m, 26, 44, 9, 2, T.FLOOR);
  rect(m, 24, 36, 13, 7, T.FLOOR); rect(m, 22, 5, 17, 24, T.RUG); rect(m, 25, 28, 11, 8, T.COBBLE);
  for (const [x, y, w, h] of [[4, 6, 7, 9], [49, 6, 7, 9], [4, 24, 7, 9], [49, 24, 7, 9]]) rect(m, x, y, w, h, T.WATER);          // lava pools
  for (const [x, y] of [[16, 10], [44, 10], [16, 20], [44, 20], [16, 30], [44, 30], [24, 14], [36, 14]]) deco(m, 'pillar', x, y);
  portal(m, 26, 45, 9, 1, { map: 'emberwaste', ...approach('emberwaste', 'w', 0.5) }, 'Leave the Bastion');
  for (const [x, y] of [[23, 6], [37, 6], [23, 26], [37, 26]]) deco(m, 'lamp', x, y, { solid: false });
  decoScatter(m, rng, 'banner', 6, { solid: false }, { gap: 4, avoid: [[30, 42, 5], [30, 12, 5]] }); decoScatter(m, rng, 'bones', 8, { solid: false }, { gap: 3, avoid: [[30, 42, 5]] });
  m.bossSpawn = { x: 30, y: 12 }; return m;
}

function buildGuildRaid() {
  const m = mk('guild_raid', "The Titan's Crucible", 64, 50, T.COBBLE, 'volcano');
  m.spawn = { x: 32.5, y: 46.5 }; ring(m, T.WALL); rect(m, 2, 2, 60, 46, T.COBBLE); ring(m, T.WALL); rect(m, 28, 48, 9, 2, T.FLOOR); rect(m, 20, 8, 25, 26, T.RUG);
  for (const [x, y, w, h] of [[4, 5, 8, 10], [52, 5, 8, 10], [4, 26, 8, 10], [52, 26, 8, 10], [26, 38, 12, 3]]) rect(m, x, y, w, h, T.WATER);
  for (const [x, y] of [[16, 10], [47, 10], [16, 22], [47, 22], [16, 32], [47, 32], [26, 16], [37, 16], [26, 28], [37, 28]]) deco(m, 'pillar', x, y);
  portal(m, 28, 49, 9, 1, { map: 'town', ...TW('town', 27.5, 24.5) }, 'Leave the Crucible'); m.bossSpawn = { x: 32, y: 14 };
  for (const [x, y] of [[20, 10], [43, 10], [20, 30], [43, 30]]) deco(m, 'lamp', x, y, { solid: false });
  decoScatter(m, new Rng(2121), 'banner', 6, { solid: false }, { gap: 4, avoid: [[32, 46, 5], [32, 14, 5]] }); decoScatter(m, new Rng(2122), 'bones', 8, { solid: false }, { gap: 3, avoid: [[32, 46, 5]] });
  return m;
}

// Add the quest points that live inside existing maps (invisible search spots + the doors they open).
function addHiddenSpots(m) {
  const way = (x, y) => pt(m, 'waystone', 'waystone', x, y, { name: 'Waystone' });
  if (m.id === 'town') { way(31, 21); pt(m, 'board', 'bounties', 21, 21, { name: 'Bounty Board' }); pt(m, 'npc', 'guildmaster', 29, 23, { name: 'Guildmaster Orren', role: 'graid', lines: ['Guilds that fight together, rise together.'] }); } if (m.id === 'quarry') way(6, 17); if (m.id === 'gloomwood') way(58, 16); if (m.id === 'archive') way(31, 3);
  for (const R of Object.values(RAIDS)) if (m.id === R.entry.map) {
    const sx = Math.floor(m.spawn.x), sy = Math.floor(m.spawn.y);
    for (const [dx, dy] of [[3, -3], [-3, -3], [4, -2], [-4, -2], [3, 3], [-3, 3], [5, 0], [-5, 0], [0, -4]]) { const x = sx + dx, y = sy + dy; if (!isBlockedTile(m, x, y) && !isBlockedTile(m, x + 1, y) && !isBlockedTile(m, x, y + 1) && !m.points.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 2)) { pt(m, 'npc', `raid_${R.id}`, x, y, { name: R.entry.npc, role: 'raid2', raid: R.id, lines: R.entry.say }); m.raidExit = { x: x + 0.5, y: y + 1.8 }; break; } }
  }
  if (m.id === 'emberwaste') { const sx = Math.floor(m.spawn.x), sy = Math.floor(m.spawn.y); for (const [dx, dy] of [[2, -2], [-2, -2], [2, 2], [-2, 2], [3, 0]]) { const x = sx + dx, y = sy + dy; if (!isBlockedTile(m, x, y) && !isBlockedTile(m, x + 1, y)) { pt(m, 'npc', 'raidwarden', x, y, { name: 'Cinderhold Gatekeeper', role: 'raid', lines: ['The Bastion is open to those who dare.'] }); break; } } }
  if (m.id === 'hollow_reach') way(35, 38);
  if (m.id === 'town') {
    search(m, 'search_well', 33, 15, { q: 'apostle', qs: 'well' });
    search(m, 'search_vault', 46, 7, { q: 'gilded', qs: 'vault' });
    search(m, 'search_altar', 41, 9, { q: 'philosopher', qs: 'altar' });
    pt(m, 'secret', 'rootwell_door', 33, 16, { name: 'The Well Shaft', secret: 'q', q: 'apostle', qs: 'door' });
    // the class trials (quests.js: desperado / broker / transmuter): the card table by the Tavern, a lamp in the Exchange hall, the Brewmaster's cold cauldron
    search(m, 'search_table', 14, 31, { q: 'desperado', qs: 'table' });
    search(m, 'search_ledger', 29, 11, { q: 'broker', qs: 'ledger' });
    pt(m, 'secret', 'broker_note', 25, 12, { name: 'Margin Note', secret: 'q', q: 'broker', qs: 'note' });
    for (const [n, x, y] of [[1, 21, 17], [2, 29, 15], [3, 26, 19]]) pt(m, 'secret', `scale_${n}`, x, y, { name: 'Brass Scale', secret: 'q', q: 'broker', qs: 'scale', n });
    search(m, 'search_cauldron', 44, 11, { q: 'transmuter', qs: 'cauldron' });
    pt(m, 'secret', 'vial_note', 38, 11, { name: 'Sooty Note', secret: 'q', q: 'transmuter', qs: 'note' });
    for (const [n, x, y] of [[1, 36, 15], [2, 41, 16], [3, 48, 18], [4, 49, 12]]) pt(m, 'secret', `vial_${n}`, x, y, { name: 'Stoppered Vial', secret: 'q', q: 'transmuter', qs: 'vial', n });
  }
  if (m.id === 'quarry') {
    search(m, 'search_scorch', 29, 16, { q: 'starquest', qs: 'scorch' });          // a ring of scorched stones: the star-glass (solo quest)
    search(m, 'search_wall', 7, 34, { q: 'vault', qs: 'wall' });
    pt(m, 'secret', 'vault_door', 8, 34, { name: 'Cracked Wall', secret: 'q', q: 'vault', qs: 'door' });
    // the Soulsmith trial (quests.js: soulsmith): warm cinders, a carved riddle, three bellows, an anvil that rings at dawn
    search(m, 'search_quench', 54, 6, { q: 'soulsmith', qs: 'quench' });
    pt(m, 'secret', 'forge_note', 50, 8, { name: 'Carved Inscription', secret: 'q', q: 'soulsmith', qs: 'note' });
    for (const [n, x, y] of [[1, 48, 12], [2, 52, 14], [3, 58, 12]]) pt(m, 'secret', `bellows_${n}`, x, y, { name: 'Old Bellows', secret: 'q', q: 'soulsmith', qs: 'bellows', n });
    search(m, 'search_anvil', 54, 11, { q: 'soulsmith', qs: 'anvil' });
  }
  if (m.id === 'archive') {                                                                    // the Archivist trial (quests.js: archivist): an inkwell, a note, four spines, a margin
    search(m, 'search_inkwell', 14, 11, { q: 'archivist', qs: 'inkwell' });
    pt(m, 'secret', 'spine_note', 28, 20, { name: 'Fluttering Note', secret: 'q', q: 'archivist', qs: 'note' });
    for (const [n, x, y] of [[1, 22, 14], [2, 37, 12], [3, 20, 29], [4, 38, 29]]) pt(m, 'secret', `spine_${n}`, x, y, { name: 'Chained Book', secret: 'q', q: 'archivist', qs: 'spine', n });
    search(m, 'search_margin', 28, 10, { q: 'archivist', qs: 'margin' });
  }
  if (m.id === 'saltmere') {                                                                   // the Desperado's buy-in and the Broker's commission
    search(m, 'search_deadmans', 56, 42, { q: 'desperado', qs: 'deadmans' });
    search(m, 'search_dock', 72, 43, { q: 'broker', qs: 'dock' });
  }
  if (m.id === 'gloomwood') search(m, 'search_dew', 29, 25, { q: 'transmuter', qs: 'dew' });   // (in the map's own frame: the Transmuter's dew)
  if (m.id === 'gloomwood') {
    search(m, 'search_graves', 52, 33, { q: 'bell', qs: 'grave' });
    search(m, 'search_seed', 8, 12, { q: 'apostle', qs: 'plant' });
    pt(m, 'secret', 'tree_portal', 9, 13, { name: 'The Sapling', secret: 'q', q: 'apostle', qs: 'treeportal' });
  }
  if (m.id === 'archive') {
    search(m, 'search_bell', 8, 34, { q: 'bell', qs: 'bell' });
    pt(m, 'secret', 'silent_bell', 9, 34, { name: 'The Silent Bell', secret: 'q', q: 'bell', qs: 'ring' });
  }
  if (m.id === 'hollow_depths') {
    search(m, 'search_obelisk', 24, 6, { q: 'void', qs: 'obelisk' });
    pt(m, 'secret', 'rift_gate', 24, 8, { name: 'A Wound In The Air', secret: 'q', q: 'void', qs: 'gate' });
  }
}

// ── raid arenas: one walled hall per wing (see src/raids.js and src/server/raids.js) ─────────────────────────────────────────────────────
// Every raid wing has its own arena. The encounter needs only: the arrival at the south, an open dais in the north where the bosses stand in a row (y ~14),
// a central avenue between them, and the exit gate. Everything around that is the wing's own: a round colosseum, a moated hall, a cathedral cross, terraces,
// a ruined hall, a crystal grotto, a pit with a bridge, a chapel-flanked nave, or islands over a chasm.
const ARENA_STYLES = ['colosseum', 'moat', 'cross', 'terraces', 'ruins', 'grotto', 'pit', 'nave', 'islands'];
function raidLayout(style, m, rng, F, HZ, theme) {
  const w = m.w, h = m.h, oval = (cx, cy, rx, ry, t) => { for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && inb(m, x, y)) set(m, x, y, t); };
  const ring = (cx, cy, rx, ry, n, kind, skip) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry); if (!skip(x, y) && !isBlockedTile(m, x, y)) deco(m, kind, x, y); } };
  const inBand = (x, y) => x >= 9 && x < 55 && y >= 8 && y < 20, inAve = (x, y) => x >= 25 && x < 39 && y >= 19, hold = (x, y) => inBand(x, y) || inAve(x, y);
  if (style === 'colosseum') { oval(32, 24, 29, 22, F); rect(m, 11, 10, 42, 8, F); oval(32, 14, 7, 5, T.RUG); ring(32, 22, 22, 15, 12, 'pillar', hold); }
  else if (style === 'moat') { rect(m, 3, 3, 58, 42, F); rect(m, 6, 3, 52, 4, HZ); rect(m, 4, 7, 4, 18, HZ); rect(m, 56, 7, 4, 18, HZ); rect(m, 6, 26, 18, 3, HZ); rect(m, 40, 26, 18, 3, HZ); rect(m, 20, 10, 24, 7, T.RUG); for (const [x, y] of [[10, 9], [53, 9], [10, 31], [53, 31]]) deco(m, 'lamp', x, y, { solid: false }); }
  else if (style === 'cross') { rect(m, 25, 2, 14, 44, F); rect(m, 4, 9, 56, 11, F); rect(m, 4, 26, 13, 10, F); rect(m, 47, 26, 13, 10, F); rect(m, 17, 30, 8, 3, F); rect(m, 39, 30, 8, 3, F); rect(m, 27, 10, 10, 9, T.RUG); for (let y = 24; y < 44; y += 5) { deco(m, 'pillar', 27, y); deco(m, 'pillar', 36, y); } for (const [x, y] of [[6, 28], [14, 28], [49, 28], [57, 28]]) deco(m, 'lamp', x, y, { solid: false }); }
  else if (style === 'terraces') { rect(m, 3, 3, 58, 42, F); rect(m, 3, 25, 20, 2, T.WALL); rect(m, 41, 25, 20, 2, T.WALL); rect(m, 3, 32, 15, 2, T.WALL); rect(m, 46, 32, 15, 2, T.WALL); rect(m, 22, 8, 20, 11, T.RUG); for (const x of [8, 20, 44, 56]) deco(m, 'lamp', x, 24, { solid: false }); }
  else if (style === 'ruins') { rect(m, 3, 3, 58, 42, F); for (let k = 0; k < 16; k++) { const x = rng.int(4, 56), y = rng.int(4, 42), ww = rng.int(2, 4), hh2 = rng.int(1, 3); let ok = true; for (let j = -1; j <= hh2; j++) for (let i = -1; i <= ww; i++) if (hold(x + i, y + j)) ok = false; if (ok) rect(m, x, y, ww, hh2, T.WALL); } for (let k = 0; k < 4; k++) { const x = rng.int(6, 52), y = rng.int(24, 36); let ok = true; for (let i = -1; i < 9; i++) if (hold(x + i, y)) ok = false; if (ok) rect(m, x, y, rng.int(5, 8), 1, HZ); } for (let k = 0; k < 18; k++) { const x = rng.int(4, 58), y = rng.int(4, 43); if (!hold(x, y) && !isBlockedTile(m, x, y)) deco(m, k % 3 ? 'bones' : 'pillar', x, y, k % 3 ? { solid: false } : {}); } }
  else if (style === 'grotto') {
    let c = new Uint8Array(w * h); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) c[y * w + x] = rng.chance(0.52) ? 1 : 0;
    for (let it = 0; it < 4; it++) { const n = new Uint8Array(w * h); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let q = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) q += c[(y + dy) * w + x + dx]; n[y * w + x] = q >= 5 ? 1 : 0; } c = n; }
    for (let i = 0; i < w * h; i++) if (c[i]) m.tiles[i] = F; rect(m, 11, 10, 42, 8, F);
    for (let k = 0; k < 5; k++) { const x = rng.int(6, 56), y = rng.int(22, 36); if (!hold(x, y)) oval(x, y, rng.int(2, 4), rng.int(2, 3), HZ); }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (m.tiles[y * w + x] === T.WALL && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => m.tiles[(y + dy) * w + x + dx] === F) && rng.chance(0.14)) m.tiles[y * w + x] = T.CRYSTAL;
  }
  else if (style === 'pit') { rect(m, 3, 3, 58, 42, F); oval(32, 31, 17, 6, HZ); oval(11, 28, 5, 6, HZ); oval(53, 28, 5, 6, HZ); oval(32, 14, 8, 4, T.RUG); for (const [x, y] of [[8, 8], [55, 8], [8, 40], [55, 40]]) deco(m, 'lamp', x, y, { solid: false }); }
  else if (style === 'nave') { rect(m, 17, 2, 30, 44, F); rect(m, 5, 8, 54, 12, F); rect(m, 3, 24, 13, 11, F); rect(m, 48, 24, 13, 11, F); rect(m, 14, 28, 4, 3, F); rect(m, 46, 28, 4, 3, F); rect(m, 24, 8, 16, 12, T.RUG); for (let y = 22; y < 44; y += 4) { deco(m, 'pillar', 19, y); deco(m, 'pillar', 44, y); } for (const [x, y] of [[5, 26], [13, 26], [50, 26], [58, 26]]) deco(m, 'lamp', x, y, { solid: false }); }
  else { rect(m, 3, 3, 58, 42, F); rect(m, 3, 21, 58, 13, HZ); rect(m, 4, 22, 9, 9, F); rect(m, 51, 22, 9, 9, F); rect(m, 13, 25, 13, 2, F); rect(m, 38, 25, 13, 2, F); oval(32, 14, 7, 4, T.RUG); }
  rect(m, 24, 36, 16, 9, F); rect(m, 26, 19, 12, 18, F); rect(m, 11, 10, 42, 8, style === 'colosseum' || style === 'cross' || style === 'nave' ? T.COBBLE === F ? F : F : F);   // the encounter's own needs: avenue, arrival plaza, dais
  const RUG = { colosseum: () => oval(32, 14, 7, 5, T.RUG), moat: () => rect(m, 20, 10, 24, 7, T.RUG), cross: () => rect(m, 27, 10, 10, 8, T.RUG), terraces: () => rect(m, 22, 10, 20, 8, T.RUG), nave: () => rect(m, 24, 10, 16, 8, T.RUG), pit: () => oval(32, 14, 8, 4, T.RUG), islands: () => oval(32, 14, 7, 4, T.RUG) }[style];
  if (RUG) RUG();   // the dais carpet goes down last, over the cleared dais
  void theme;
}
function genRaidArena(R, W) {
  const w = 64, h = 48, floor = W.theme === 'snow' ? T.FLOOR : T.COBBLE, HZ = W.theme === 'volcano' || W.theme === 'snow' ? T.WATER : T.CHASM, rng0 = new Rng(W.seed);
  const idx = Object.values(RAIDS).flatMap((r) => r.wings).findIndex((x) => x.id === W.id), order = ARENA_STYLES.map((_, i) => i).sort((a, b) => hh(a, W.seed, 3) - hh(b, W.seed, 3));
  for (const style of [ARENA_STYLES[(idx >= 0 ? idx : order[0]) % ARENA_STYLES.length], 'colosseum']) {
    const m = mk(W.id, `${R.name} — ${W.name}`, w, h, T.WALL, W.theme), rng = new Rng(W.seed + 5);
    m.spawn = { x: 32.5, y: 43.5 }; raidLayout(style, m, rng, floor, HZ, W.theme); rect(m, 27, h - 3, 11, 3, T.FLOOR);
    for (const [x, y] of [[20, 40], [w - 21, 40]]) if (!isBlockedTile(m, x, y)) deco(m, 'lamp', x, y, { solid: false });
    portal(m, 27, h - 1, 11, 1, { map: R.entry.map }, 'Flee the raid', { toKey: 'raidExit' }); m.bossSpawn = { x: 32, y: 14 }; m.raidArena = { raid: R.id, wing: W.id, style };
    const seen = reach(m, 32, 43), open = (x, y) => seen[Math.floor(y) * w + Math.floor(x)];
    if ([[14, 14], [50, 14], [32, 14], [32, 40]].every(([x, y]) => open(x, y)) && m.portals.every((p) => open(p.x + p.w / 2, p.y - 1))) { void rng0; return m; }
  }
}
// ═════════════════════════════════════════════════════════════════════════════════════════════════════
// REFRAMING. A hand-built map is built exactly as before (its buildings, roads, NPCs, quest spots keep their layout - they are the CORE), then set into a
// larger map whose land is generated by the terrain engine. Only the "structure" of the old map (walls, floors, roads, plazas, shelves) and a small clear
// halo around every point, decoration, spawn and exit survive; the old random scatter of trees/ponds is replaced by real terrain. The exits move out to the
// new map edge and roads lead there. Then the new land is populated (nodes, monsters, chests, camps, ruins, shrines).
// ═════════════════════════════════════════════════════════════════════════════════════════════════════
const WILD = new Set([T.GRASS, T.TREE, T.WATER, T.ROCK, T.SAND, T.HOLLOW, T.VOID, T.CRYSTAL, T.CHASM]);
function edgeExit(m, rng, S, side, along, h2, to, label) {                                  // an exit on the new map edge + its arrival glade; returns the arrival node
  const W = m.w, H = m.h; let rx, ry, rw, rh, ax, ay;
  if (side === 'w') { rx = 0; ry = Math.round(along - h2 / 2); rw = 1; rh = h2; ax = 5; ay = ry + (h2 >> 1); } else if (side === 'e') { rx = W - 1; ry = Math.round(along - h2 / 2); rw = 1; rh = h2; ax = W - 6; ay = ry + (h2 >> 1); }
  else if (side === 'n') { rx = Math.round(along - h2 / 2); ry = 0; rw = h2; rh = 1; ax = rx + (h2 >> 1); ay = 5; } else { rx = Math.round(along - h2 / 2); ry = H - 1; rw = h2; rh = 1; ax = rx + (h2 >> 1); ay = H - 6; }
  for (let j = -9; j <= 9; j++) for (let i = -10; i <= 10; i++) { const d = (i / 10) ** 2 + (j / 9) ** 2; if (d < 1 + (hh(ax + i, ay + j, 41) - 0.5) * 0.5 && inb(m, ax + i, ay + j) && !SOLIDISH.has(tileAt(m, ax + i, ay + j))) set(m, ax + i, ay + j, S.ground); }
  rect(m, Math.min(rx, ax) - 0, Math.min(ry, ay), Math.abs(ax - rx) + rw, Math.abs(ay - ry) + rh, T.PATH); rect(m, ax - 3, ay - 3, 7, 7, T.PATH);
  portal(m, rx, ry, rw, rh, to, label); return { x: ax, y: ay };
}
function nearestRoad(m, x, y) { let best = null, bd = 1e9; for (let i = 0; i < m.w * m.h; i++) { const t = m.tiles[i]; if (t !== T.PATH && t !== T.COBBLE && t !== T.BRIDGE) continue; const tx = i % m.w, ty = (i / m.w) | 0, d = (tx - x) ** 2 + (ty - y) ** 2; if (d < bd && d > 4) { bd = d; best = { x: tx, y: ty }; } } return best; }
function reframe(old, cfg) {
  const { W, H, ox, oy } = REFRAME[old.id], ow = old.w, oh = old.h, spec = { id: old.id, name: old.name, w: W, h: H, portals: [], theme: old.theme, ...cfg.spec };
  const m = mk(old.id, old.name, W, H, spec.ground, old.theme), rng = new Rng(spec.seed + 7); m.eliteSpawns = []; m.dark = old.dark; m.reframe = { ox, oy, W, H, ow, oh };
  paintTerrain(spec, m);
  const prot = new Uint8Array(W * H), mark = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inb(m, x + i, y + j)) prot[(y + j) * W + x + i] = 1; };
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) if (!WILD.has(old.tiles[y * ow + x])) mark(x + ox, y + oy, 1);
  for (const p of old.points) mark(Math.floor(p.x) + ox, Math.floor(p.y) + oy, 2);
  for (const p of old.portals) for (let j = -2; j < p.h + 2; j++) for (let i = -2; i < p.w + 2; i++) mark(p.x + i + ox, p.y + j + oy, 0);
  for (const q of [...old.mobSpawns, ...(old.eliteSpawns ?? [])]) mark(Math.floor(q.x) + ox, Math.floor(q.y) + oy, 2);
  mark(Math.floor(old.spawn.x) + ox, Math.floor(old.spawn.y) + oy, 3); if (old.bossSpawn) mark(Math.floor(old.bossSpawn.x) + ox, Math.floor(old.bossSpawn.y) + oy, 4);
  for (const d of old.decor) for (let j = 0; j < (d.h ?? 1); j++) for (let i = 0; i < (d.w ?? 1); i++) mark(d.x + i + ox, d.y + j + oy, 1);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const i = (y + oy) * W + x + ox; if (prot[i]) m.tiles[i] = old.tiles[y * ow + x]; if (old.solid[y * ow + x]) m.solid[i] = 1; }
  for (const d of old.decor) m.decor.push({ ...d, x: d.x + ox, y: d.y + oy });
  for (const p of old.points) m.points.push({ ...p, x: p.x + ox, y: p.y + oy });
  m.mobSpawns = old.mobSpawns.map((q) => ({ ...q, x: q.x + ox, y: q.y + oy })); m.eliteSpawns = (old.eliteSpawns ?? []).map((q) => ({ ...q, x: q.x + ox, y: q.y + oy }));
  if (old.bossSpawn) m.bossSpawn = { x: old.bossSpawn.x + ox, y: old.bossSpawn.y + oy };
  m.safe = cfg.safeAll ? [{ x: 0, y: 0, w: W, h: H }] : old.safe.map((r) => ({ ...r, x: r.x + ox, y: r.y + oy }));
  m.spawn = { x: old.spawn.x + ox, y: old.spawn.y + oy };
  // exits: out to the new map edge, with a road from the old gate
  for (const p of old.portals) {
    const dW = p.x, dE = ow - (p.x + p.w), dN = p.y, dS = oh - (p.y + p.h), mn = Math.min(dW, dE, dN, dS), side = mn === dW ? 'w' : mn === dE ? 'e' : mn === dN ? 'n' : 's';
    const horiz = side === 'w' || side === 'e', along = horiz ? p.y + p.h / 2 + oy : p.x + p.w / 2 + ox, node = edgeExit(m, rng, spec, side, along, horiz ? p.h : p.w, p.to, p.label);
    const gate = { x: Math.floor(p.x + p.w / 2) + ox, y: Math.floor(p.y + p.h / 2) + oy }; road(m, rng, node, gate, 3);
    for (const k of ['toKey']) if (p[k]) m.portals[m.portals.length - 1][k] = p[k];
  }
  // populate the new land
  const box = { x: ox, y: oy, w: ow, h: oh }, cx = ox + ow / 2, cy = oy + oh / 2, avoid = [[cx, cy, Math.max(ow, oh) / 2 + 2], [m.spawn.x, m.spawn.y, 6]], c = cfg.fill ?? {}, placed = [{ x: cx, y: cy, r: Math.max(ow, oh) / 2 + 6 }];
  for (const L of c.landmarks ?? []) {
    const tx = clamp(Math.round(L.at[0] * W), 14, W - 15), ty = clamp(Math.round(L.at[1] * H), 12, H - 16), [x, y] = snapSpot(m, L.t, tx, ty, placed, Math.round(0.12 * Math.min(W, H)));
    if (Math.abs(x - cx) < ow / 2 + 6 && Math.abs(y - cy) < oh / 2 + 6) continue;                              // never on top of the core
    const n = LM[L.t](m, rng, x, y, L); placed.push({ x, y, r: Math.max(...(FOOT[L.t] ?? [14, 12])) / 2 }); if (n) { const r0 = nearestRoad(m, n.x, n.y); if (r0) road(m, rng, n, r0, 3); }
  }
  clearTreesNearRock(m, spec.ground === T.ROCK ? T.SAND : spec.ground, prot);   // (the hand-built core is left as it was drawn)
  ensureReach(m, rng);
  const wide = (n) => Math.round(n), occ = [];
  for (const [type, n] of Object.entries(c.nodes ?? {})) for (const [x, y] of place(m, rng, wide(n), { gap: 6, avoid: [...avoid, ...occ] })) { pt(m, 'node', `${type}${x}_${y}`, x, y, { node: type }); occ.push([x, y, 1]); }
  for (const [x, y] of place(m, rng, wide(c.mobs ?? 0), { gap: 6, avoid: [...avoid, ...occ] })) m.mobSpawns.push({ x, y });
  { const before = m.points.length; chests(m, rng, wide(c.chests ?? 0), { gap: 16, avoid: [...avoid, ...occ] }, c.chestName ?? 'Chest'); for (const p of m.points.slice(before)) occ.push([Math.floor(p.x), Math.floor(p.y), 1]); }
  for (const [kind, n, opts] of c.deco ?? []) for (const [x, y] of decoScatter(m, rng, kind, wide(n), opts ?? {}, { gap: 3, avoid: [...avoid, ...occ] })) occ.push([x, y, 1]);
  if (c.waystone) for (const [x, y] of place(m, rng, 1, { gap: 30, avoid: [...avoid, ...occ] })) { pt(m, 'waystone', `waystone${x}`, x, y, { name: 'Waystone' }); if (!everythingReachable(m)) { m.points.pop(); m.solid[y * m.w + x] = 0; } else occ.push([x, y, 1]); }
  for (const o of lifeProps(m, rng, (W * H) / 15000, m.theme, [...avoid, ...occ])) occ.push(o);
  stones(m, rng, Math.round((W * H) / 15000 * 26), { avoid: [...avoid, ...occ] });
  ensureReach(m, rng);
  return m;
}
const prep = (m) => { openNewExits(m); addHiddenSpots(m); return m; };
const REFRAME_CFG = {
  town: { safeAll: true, spec: { seed: 7101, ground: T.GRASS, trees: 0.6, thin: 0.25, water: 0.68, rocks: 0.95, fs: 22, shape: 'meadow' },
    fill: { nodes: { herb: 8 }, chests: 4, chestName: 'Orchard Chest', deco: [['flowers', 90, { solid: false }], ['haystack', 22], ['stump', 12], ['barrel', 8], ['crates', 8], ['boat', 3], ['mushrooms', 14, { solid: false }]], landmarks: [{ t: 'shrine', at: [0.15, 0.12], name: 'Roadside Shrine' }, { t: 'shrine', at: [0.86, 0.86], name: 'Pilgrims\' Cairn' }] } },
  quarry: { spec: { seed: 7202, ground: T.SAND, patch: [0.62, T.GRASS], trees: 0.86, thin: 0.3, water: 0.86, rocks: 0.6, fs: 16, shape: 'valley' },
    fill: { nodes: { ore: 14, coal: 10 }, mobs: 26, chests: 3, chestName: 'Old Chest', deco: [['cart', 5], ['bones', 10, { solid: false }], ['crates', 5]], waystone: false, landmarks: [{ t: 'camp', at: [0.12, 0.8], elite: false, chest: 'Miners\' Camp' }, { t: 'ruin', at: [0.8, 0.82], elite: false, chest: 'Collapsed Shaft' }, { t: 'shrine', at: [0.6, 0.1], name: 'Miners\' Shrine' }] } },
  gloomwood: { spec: { seed: 7303, ground: T.GRASS, trees: 0.42, thin: 0.1, water: 0.62, rocks: 0.9, fs: 14, shape: 'swamp' },
    fill: { nodes: { herb: 14, hide: 6 }, mobs: 26, chests: 3, chestName: 'Mossy Chest', deco: [['stump', 8], ['mushrooms', 16, { solid: false }], ['grave', 8]], landmarks: [{ t: 'camp', at: [0.22, 0.85], elite: false, chest: 'Poacher\'s Camp' }, { t: 'ruin', at: [0.78, 0.84], elite: false, chest: 'Witch\'s Chapel' }, { t: 'shrine', at: [0.55, 0.1], name: 'Hollow Shrine' }] } },
  hollow_reach: { spec: { seed: 7404, ground: T.HOLLOW, theme: 'hollow', waterTile: T.CHASM, rockTile: T.CRYSTAL, edge: T.CRYSTAL, patch: [0.7, T.VOID], trees: null, water: 0.66, rocks: 0.8, fs: 14, shape: 'valley' },
    fill: { nodes: { hollow_ore: 10, ghostbloom: 10 }, mobs: 24, chests: 3, chestName: 'Shadow Chest', deco: [['obelisk', 8], ['bones', 12, { solid: false }]] } },
  hollow_depths: { spec: { seed: 7505, ground: T.HOLLOW, theme: 'hollow', waterTile: T.CHASM, rockTile: T.CRYSTAL, edge: T.CRYSTAL, patch: [0.72, T.VOID], trees: null, water: 0.62, rocks: 0.78, fs: 12, shape: 'basin' },
    fill: { nodes: { hollow_ore: 6, ghostbloom: 6 }, mobs: 14, chests: 2, chestName: 'Shadow Chest', deco: [['obelisk', 5], ['bones', 8, { solid: false }]] } },
};
const framed = (id, legacy) => () => reframe(prep(legacy()), REFRAME_CFG[id]);
const RAID_BUILDERS = Object.fromEntries(Object.values(RAIDS).flatMap((R) => R.wings.map((W) => [W.id, () => genRaidArena(R, W)])));
const BUILDERS = { town: framed('town', buildTown), quarry: framed('quarry', buildQuarry), gloomwood: framed('gloomwood', buildGloomwood), archive: buildArchive, hollow_reach: framed('hollow_reach', buildShadowReach), hollow_depths: framed('hollow_depths', buildShadowDepths), ...Object.fromEntries(Object.entries(DUN).map(([id, S]) => [id, () => genDungeon(S)])), raid_bastion: buildRaid, guild_raid: buildGuildRaid, ...RAID_BUILDERS, root_cellar: buildRootCellar, world_tree: buildWorldTree, sunken_vault: buildSunkenVault, void_rift: buildVoidRift, ...Object.fromEntries(Object.entries(Z).map(([id, S]) => [id, () => (S.kind === 'cave' ? genCave(S) : genOutdoor(S))])) };
const cache = {};
// BUILDING DETAIL. A door in a bare wall looks wrong, so every door gets what it should have: a doormat, a lantern either side, flower pots, and - if it is a shop, a smithy,
// an inn - the hanging sign of its trade; the walls get windows (some with flower boxes); a house gets a woodpile and often a fenced vegetable garden. All placed from a hash of the
// position (never from the generator's random stream), so it is the same on the server and every client and nothing else in the world moves.
const TRADE_SIGN = { forge: 0, cauldron: 1, tavern: 2, vendor: 3, exchange: 4, bazaar: 4, board: 5, lectern: 5, shelf: 5 };
function dressBuildings(m) {
  if (m.dressed) return; m.dressed = true; if (m.dungeon || m.cave || m.raidArena || m.theme === 'hollow' || m.theme === 'cave' || m.id === 'archive') return;
  let sd = 3; for (const ch of m.id) sd = (sd * 31 + ch.charCodeAt(0)) | 0; sd = Math.abs(sd) % 9973;
  const W = m.w, t = (x, y) => tileAt(m, x, y), open = new Set(); for (const d of m.decor) for (let j = 0; j < (d.h ?? 1); j++) for (let i = 0; i < (d.w ?? 1); i++) open.add((d.y + j) * W + d.x + i);
  const free = (x, y) => !open.has(y * W + x), ground = (x, y) => t(x, y) === T.GRASS || t(x, y) === T.SAND || t(x, y) === T.PATH || t(x, y) === T.COBBLE, soft = (x, y) => t(x, y) === T.GRASS || t(x, y) === T.SAND;
  const facade = (x, y) => t(x, y) === T.WALL && ground(x, y + 1) && (t(x, y - 1) === T.FLOOR || t(x, y - 1) === T.WALL || t(x, y - 1) === T.RUG || t(x, y - 1) === T.SHELF);
  const put = (kind, x, y, o = {}) => { deco(m, kind, x, y, { solid: false, ...o }); if (o.v != null) m.decor[m.decor.length - 1].v = o.v; open.add(y * W + x); };
  const doors = []; for (let y = 2; y < m.h - 1; y++) for (let x = 1; x < W - 1; x++) if (t(x, y) === T.DOOR && ground(x, y + 1)) doors.push([x, y]);
  const wins = [...m.decor.filter((d) => d.kind === 'window').map((d) => [d.x, d.y])];
  for (const [x, y] of doors) {
    // which trade is inside? the nearest station or shopkeeper behind this door
    let best = null, bd = 99; for (const p of m.points) { const k = p.kind === 'npc' ? p.role : p.kind; if (TRADE_SIGN[k] == null) continue; if (p.y > y || p.y < y - 12 || Math.abs(p.x - x) > 9) continue; const d = Math.abs(p.x - x) + (y - p.y); if (d < bd) { bd = d; best = TRADE_SIGN[k]; } }
    if (soft(x, y + 1) || t(x, y + 1) === T.PATH || t(x, y + 1) === T.COBBLE) { if (free(x, y + 1) && !m.points.some((p) => Math.floor(p.x) === x && Math.floor(p.y) === y + 1)) put('doormat', x, y + 1); }
    for (const dx of [-2, 2]) if (facade(x + dx, y) && free(x + dx, y)) put('walllamp', x + dx, y);
    if (best != null && facade(x + 1, y) && free(x + 1, y)) put('shopsign', x + 1, y, { v: best });
    else if (best != null && facade(x - 1, y) && free(x - 1, y)) put('shopsign', x - 1, y, { v: best });
    for (const dx of [-1, 1]) if (soft(x + dx, y + 1) && free(x + dx, y + 1) && hh(x + dx, y, sd + 1) < 0.6 && !m.points.some((p) => Math.floor(p.x) === x + dx && Math.floor(p.y) === y + 1)) put('planter', x + dx, y + 1);
    if (best == null) {                                                                                                                        // a private house: woodpile and a vegetable garden
      const wx = x + (hh(x, y, sd + 2) < 0.5 ? 3 : -3);
      if (soft(wx, y + 1) && free(wx, y + 1) && hh(x, y, sd + 3) < 0.55 && !m.points.some((p) => Math.floor(p.x) === wx && Math.floor(p.y) === y + 1)) { deco(m, 'woodpile', wx, y + 1, { solid: true }); open.add((y + 1) * W + wx); if (!everythingReachable(m)) { m.decor.pop(); m.solid[(y + 1) * W + wx] = 0; open.delete((y + 1) * W + wx); } }
      const gx = x + (hh(x, y, sd + 4) < 0.5 ? 5 : -7), gy = y + 2; let ok = hh(x, y, sd + 5) < 0.5 && m.shape; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3; i++) if (!soft(gx + i, gy + j) || !free(gx + i, gy + j) || m.points.some((p) => Math.abs(p.x - gx - i) < 1.5 && Math.abs(p.y - gy - j) < 1.5)) { ok = false; break; }
      if (ok) {
        deco(m, 'garden', gx, gy, { solid: true, w: 3, h: 3 }); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) open.add((gy + j) * W + gx + i);
        if (!everythingReachable(m)) { m.decor.pop(); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.solid[(gy + j) * W + gx + i] = 0; }
        else { const sx = gx + (hh(x, y, sd + 8) < 0.5 ? -1 : 3), sy = gy + 1; if (soft(sx, sy) && free(sx, sy) && !m.points.some((p) => Math.abs(p.x - sx) < 1.5 && Math.abs(p.y - sy) < 1.5)) { deco(m, 'scarecrow', sx, sy, { solid: true }); open.add(sy * W + sx); if (!everythingReachable(m)) { m.decor.pop(); m.solid[sy * W + sx] = 0; open.delete(sy * W + sx); } } }   // a scarecrow minds the vegetable patch
      }
    }
  }
  // windows along the front walls, some with a flower box
  for (let y = 2; y < m.h - 1; y++) for (let x = 2; x < W - 2; x++) {
    if (!facade(x, y) || !free(x, y) || doors.some(([dx, dy]) => dy === y && Math.abs(dx - x) < 5)) continue; if (hh(x, y, sd + 6) > 0.3) continue;
    if (wins.some(([wx, wy]) => wy === y && Math.abs(wx - x) < 4)) continue; wins.push([x, y]); put(hh(x, y, sd + 7) < 0.5 ? 'windowbox' : 'window', x, y);
  }
}
// maps built elsewhere (the client builds the ones you are about to walk into on a background thread) are handed in finished; same code, same result
export const hasMap = (id) => !!cache[id];
export function injectMap(id, m) { if (!cache[id] && BUILDERS[id] && m && m.tiles) { m.dressed = true; cache[id] = m; return true; } return false; }
export function getMap(id) { if (!cache[id]) { cache[id] = BUILDERS[id](); if (!cache[id].reframe) { openNewExits(cache[id]); addHiddenSpots(cache[id]); } dressBuildings(cache[id]); } return cache[id]; }
export { FAR_POS };
export const MAP_IDS = Object.keys(BUILDERS);
export const realmOf = (mapId) => (getMap(mapId).theme === 'hollow' ? 'hollow' : 'main');

// ── Collision & helpers ─────────────────────────────────────────────────────
export function blockedAt(m, x, y, r = PLAYER_R) {
  return isBlockedTile(m, Math.floor(x - r), Math.floor(y - r)) || isBlockedTile(m, Math.floor(x + r), Math.floor(y - r)) ||
    isBlockedTile(m, Math.floor(x - r), Math.floor(y + r)) || isBlockedTile(m, Math.floor(x + r), Math.floor(y + r));
}
export function stepMove(m, x, y, dx, dy, r = PLAYER_R) {
  if (!blockedAt(m, x + dx, y, r)) x += dx;
  if (!blockedAt(m, x, y + dy, r)) y += dy;
  return { x, y };
}
export const inSafeZone = (m, x, y) => m.safe.some((s) => x >= s.x && y >= s.y && x < s.x + s.w && y < s.y + s.h);
// Where a portal leads — most are fixed, some resolve to the far map's spawn point or its stairwell.
export const portalDest = (p) => (p.toKey ? getMap(p.to.map)[p.toKey] ?? getMap(p.to.map).spawn : p.to);
export function portalAt(m, x, y) {
  return m.portals.find((p) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h) ?? null;
}
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
