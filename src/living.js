// FOLK — the people who live in the world's villages and walk its roads. Everything here is a pure function of the map and the clock, so the server and every client
// agree on where every person is without a single message: a villager's day (wander about, go indoors at dusk, come out at dawn), a guard's patrol, a child
// at play, a peddler walking in from the road, a bard who sits by the fountain at night, and how they all behave when an event is on (flee a raid, dance at the festival).
// The server uses the same functions to check that you are really standing next to someone before it lets you talk to them.
import { getMap, T, TS, CYCLE_MS, dayPhase, blockedAt, reachableFrom } from './world.js';

const mix = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const strSeed = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const FIRST = ['Marta', 'Odo', 'Wren', 'Tilda', 'Bram', 'Sela', 'Corin', 'Nell', 'Harl', 'Ysolde', 'Pim', 'Garrick', 'Linnet', 'Dunstan', 'Rosamund', 'Fenn', 'Aldis', 'Perrin', 'Isolt', 'Hob', 'Maren', 'Tobias', 'Edda', 'Cob', 'Sorrel', 'Willem', 'Brynn', 'Jasper', 'Ottoline', 'Rafe'];
const LOOKS = [['merchant', '#caa24a'], ['blacksmith', '#d98a3a'], ['alchemist', '#6a9a5a'], ['archivist', '#7a6ab0'], ['broker', '#b06a4a'], ['warrior', '#8a6a5a'], ['archer', '#5a8a6a'], ['mage', '#6a7ab8']];

// what each kind of person says when you walk up to them (client-side bubbles), and how they move
export const FOLK_KINDS = {
  elder:   { name: 'Elder',   special: true,  speed: 0.45, pause: [14000, 32000], hides: true,  say: ['The road remembers everyone who walks it.', 'Young folk rush. The wise ones notice.', 'Sit a while, traveller. The hills are not going anywhere.'] },
  peddler: { name: 'Peddler', special: true,  speed: 0.9, pause: [40000, 70000], hides: false, say: ['Fresh from the road! Mind the potholes.', 'Everything has a price. Mine are fair.', 'I have walked a long way for this stall.'] },
  bard:    { name: 'Bard',    special: true,  speed: 0.55,  pause: [20000, 40000], hides: false, say: ['Fa-la-la... oh, hello!', 'A song for a coin, a coin for a song.', 'I know a tune about every region. Ask me.'] },
  guard:   { name: 'Guard',   special: true,  speed: 0.6,  pause: [9000, 18000],  hides: false, say: ['Keep your blade sheathed in town.', 'All quiet. For now.', 'Report anything strange. Anything.'] },
  child:   { name: 'Child',   special: false, speed: 1.1,  pause: [6000, 14000],   hides: true,  say: ['Wanna see a frog?', 'Tag! You are it!', 'Mama says do not talk to adventurers.', 'Bet you cannot catch me!'] },
  villager:{ name: 'Villager',special: false, speed: 0.6, pause: [9000, 22000], hides: true,  say: ['Fine weather.', 'Mind the wolves after dark.', 'Have you tried the berries by the old road?', 'My knees say rain.', 'Welcome, stranger.', 'The harvest was good this year.'] },
};
export const ROLE_TITLE = { elder: 'Village Elder', peddler: 'Travelling Peddler', bard: 'Wandering Bard', guard: 'Town Guard', child: 'Child', villager: 'Villager' };

// ── geometry helpers ─────────────────────────────────────────────────────────────────────
const clearLine = (m, a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4); for (let i = 0; i <= n; i++) { const t = i / n; if (blockedAt(m, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.3)) return false; } return true; };
// the cheapest walk between two tiles (roads are cheap), as a list of waypoints straightened where the way is clear
export function route(m, a, b) {
  const w = m.w, h = m.h, N = w * h, dist = new Float64Array(N).fill(1e9), from = new Int32Array(N).fill(-1), start = a[1] * w + a[0], goal = b[1] * w + b[0], heap = [[0, start]]; dist[start] = 0;
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let t = k; if (l < heap.length && heap[l][0] < heap[t][0]) t = l; if (r < heap.length && heap[r][0] < heap[t][0]) t = r; if (t === k) break; [heap[t], heap[k]] = [heap[k], heap[t]]; k = t; } } return top; };
  for (let guard = 0; heap.length && guard < N * 12; guard++) {   // (a cap: a search must never be able to freeze the game)
    const [f, i] = pop(); if (f > dist[i]) continue; if (i === goal) break; const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || blockedAt(m, nx + 0.5, ny + 0.5, 0.2)) continue; const j = ny * w + nx, c = f + (m.tiles[j] === T.PATH || m.tiles[j] === T.COBBLE || m.tiles[j] === T.BRIDGE ? 1 : 1.7); if (c < dist[j]) { dist[j] = c; from[j] = i; push(c, j); } }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const tiles = []; for (let i = goal; i >= 0; i = from[i]) { tiles.push([(i % w) + 0.5, ((i / w) | 0) + 0.5]); if (i === start) break; } tiles.reverse();
  const out = [tiles[0]]; let anchor = 0;
  for (let k = 2; k < tiles.length; k++) if (!clearLine(m, tiles[anchor], tiles[k])) { out.push(tiles[k - 1]); anchor = k - 1; }
  out.push(tiles[tiles.length - 1]); return out;
}
// a back-and-forth walk along waypoints with pauses at each, as a timeline: position(t) for t in ms
function timeline(pts, speed, pause, seed, homeAt = 0) {
  const segs = [], seq = [...pts, ...pts.slice(0, -1).reverse()]; let T0 = 0;
  for (let i = 0; i < seq.length - 1; i++) { const a = seq[i], b = seq[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), tr = len / speed * 1000, ps = pause[0] + mix(seed, i, 3) * (pause[1] - pause[0]); segs.push({ a, b, t0: T0, tr, ps }); T0 += tr + ps; }
  // a person who goes home for the night is back at the door at one exact moment of the evening: the round is stretched (its last pause at home) to fit a whole number of times into the day
  if (homeAt && T0 < homeAt) { const n = Math.max(1, Math.floor(homeAt / T0)), pad = homeAt / n - T0; segs[segs.length - 1].ps += pad; T0 += pad; }
  return { segs, total: Math.max(1000, T0) };
}
function walkAt(tl, t, off) {
  const u = ((t + off) % tl.total + tl.total) % tl.total;
  for (const s of tl.segs) { if (u < s.t0 + s.tr) { const k = (u - s.t0) / s.tr; return { x: s.a[0] + (s.b[0] - s.a[0]) * k, y: s.a[1] + (s.b[1] - s.a[1]) * k, mv: true, dx: s.b[0] - s.a[0], dy: s.b[1] - s.a[1] }; } if (u < s.t0 + s.tr + s.ps) return { x: s.b[0], y: s.b[1], mv: false, dx: s.b[0] - s.a[0], dy: s.b[1] - s.a[1] }; }
  const s = tl.segs[tl.segs.length - 1]; return { x: s.b[0], y: s.b[1], mv: false, dx: 0, dy: 1 };
}
const dirOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'd' : 'u');

// ── who lives where ──────────────────────────────────────────────────────────────────────
const cache = new Map();
export function folkFor(mapId) {
  if (cache.has(mapId)) return cache.get(mapId);
  const out = []; cache.set(mapId, out); const m = getMap(mapId);
  if (m.dungeon || m.cave || m.raidArena || !m.points) return out;
  const hubs = m.points.filter((p) => p.kind === 'npc' && (p.role === 'vendor' || p.role === 'tavern'));
  if (!hubs.length) return out;
  const cx = hubs.reduce((a, p) => a + p.x, 0) / hubs.length, cy = hubs.reduce((a, p) => a + p.y, 0) / hubs.length, isTown = mapId === 'town';
  const R = isTown ? 17 : Math.max(9, Math.min(14, 6 + hubs.length * 2)), seed = strSeed(mapId), reach = reachableFrom(m, Math.floor(hubs[0].x), Math.floor(hubs[0].y));
  const open = (x, y) => x > 1 && y > 1 && x < m.w - 2 && y < m.h - 2 && reach[Math.floor(y) * m.w + Math.floor(x)] && !blockedAt(m, x, y, 0.4);
  const things = [...m.points.filter((p) => p.kind !== 'node').map((p) => [p.x, p.y]), ...m.decor.filter((d) => d.solid || ['stall', 'counter', 'table'].includes(d.kind)).map((d) => [d.x + (d.w ?? 1) / 2, d.y + (d.h ?? 1) / 2])];   // walkers keep a little way from every shopkeeper, station and prop, so nobody stands on anybody
  const spots = []; for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R && open(x + 0.5, y + 0.5) && m.tiles[y * m.w + x] !== T.WATER && !things.some(([tx, ty]) => Math.abs(tx - x - 0.5) < 1.9 && Math.abs(ty - y - 0.5) < 1.9)) spots.push([x + 0.5, y + 0.5]);
  if (spots.length < 12) return out;
  // doors to go indoors through: the tile outside each door in the village
  const doors = []; for (let y = Math.floor(cy - R - 4); y <= cy + R + 4; y++) for (let x = Math.floor(cx - R - 4); x <= cx + R + 4; x++) if (m.tiles[y * m.w + x] === T.DOOR) { const o = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => [x + dx + 0.5, y + dy + 0.5]).find(([ox, oy]) => open(ox, oy) && m.tiles[Math.floor(oy) * m.w + Math.floor(ox)] !== T.DOOR); if (o) doors.push({ door: [x + 0.5, y + 0.5], out: o }); }
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const ring = []; for (let r = 3; r <= 6; r += 1) for (let k = 0; k < 6 + r * 3; k++) { const a = (k / (6 + r * 3)) * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.85; if (open(x, y) && !ring.some((q) => near(q, [x, y]) < 1.3)) ring.push([x, y]); }
  const pickWps = (k, sd, rad, from = null) => { const pts = []; let cur = from ?? spots[Math.floor(mix(seed, sd, 1) * spots.length)]; pts.push(cur); for (let i = 0; i < k * 12 && pts.length < k; i++) { const c = spots[Math.floor(mix(seed, sd * 31 + i, 2) * spots.length)]; if (near(c, pts[0]) > rad || near(c, cur) < 3 || !clearLine(m, cur, c)) continue; pts.push(c); cur = c; } return pts; };
  const kinds = ['elder']; if (isTown) kinds.push('bard', 'guard', 'child'); else kinds.push('guard'); const nv = isTown ? 2 : hubs.length >= 3 ? 2 : 1; for (let i = 0; i < nv; i++) kinds.push('villager'); if (!isTown && hubs.length >= 3) kinds.push('child');   // a handful of people, not a crowd
  kinds.forEach((kind, i) => {
    const K = FOLK_KINDS[kind], sd = seed * 7 + i * 101, d = K.hides && doors.length ? doors[Math.floor(mix(sd, 4, 4) * doors.length)] : null, look = LOOKS[Math.floor(mix(sd, 5, 5) * LOOKS.length)];
    const pts = pickWps(kind === 'child' ? 5 : kind === 'guard' ? 4 : kind === 'elder' ? 3 : 6, sd, kind === 'guard' ? R : R * 0.85, d ? d.out : null);   // a person with a door starts and ends the day at it
    if (pts.length < 2) return;
    out.push({ id: `folk:${mapId}:${i}`, map: mapId, kind, special: K.special, name: kind === 'guard' ? `Guard ${FIRST[Math.floor(mix(sd, 6, 6) * FIRST.length)]}` : FIRST[Math.floor(mix(sd, 6, 6) * FIRST.length)], title: ROLE_TITLE[kind],
      cls: kind === 'guard' ? 'warrior' : kind === 'bard' ? 'archer' : kind === 'elder' ? 'archivist' : look[0], color: kind === 'guard' ? '#6a7a9a' : kind === 'elder' ? '#8a7aa8' : kind === 'bard' ? '#b8503a' : look[1], seed: Math.floor(mix(sd, 7, 7) * 1000), small: kind === 'child',
      homeAt: d ? Math.round((0.46 + 0.03 + mix(sd, 11, 11) * 0.06) * CYCLE_MS) : 0, tl: timeline(pts, K.speed, K.pause, sd, d ? Math.round((0.46 + 0.03 + mix(sd, 11, 11) * 0.06) * CYCLE_MS) : 0), off: d ? 0 : Math.floor(mix(sd, 8, 8) * 600000), door: d ? d.out : null, center: [cx, cy], ring });
  });
  // the travelling peddler: walks in along the road from the nearest way out of the region and back, stopping at each end to sell
  const por = m.portals.map((p) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2, p })).sort((a, b) => near([a.x, a.y], [cx, cy]) - near([b.x, b.y], [cx, cy]))[0];
  if (por) {
    const a = [Math.floor(cx), Math.floor(cy)], arrive = [Math.max(2, Math.min(m.w - 3, Math.floor(por.x + (por.x < 3 ? 6 : por.x > m.w - 3 ? -6 : 0)))), Math.max(2, Math.min(m.h - 3, Math.floor(por.y + (por.y < 3 ? 6 : por.y > m.h - 3 ? -6 : 0))))];
    let startTile = a; if (blockedAt(m, a[0] + 0.5, a[1] + 0.5, 0.3)) startTile = spots.reduce((best, s) => (near(s, [cx, cy]) < near(best, [cx, cy]) ? s : best), spots[0]).map(Math.floor);
    const rt = route(m, startTile, arrive);
    if (rt && rt.length >= 2) { const sd = seed * 13 + 5; out.push({ id: `folk:${mapId}:peddler`, map: mapId, kind: 'peddler', special: true, name: 'Old ' + FIRST[Math.floor(mix(sd, 6, 6) * FIRST.length)], title: ROLE_TITLE.peddler, cls: 'merchant', color: '#caa24a', seed: 77, small: false, tl: timeline(rt, FOLK_KINDS.peddler.speed, FOLK_KINDS.peddler.pause, sd), off: Math.floor(mix(sd, 8, 8) * 300000), door: null, center: [cx, cy], ring, ware: mapId }); }
  }
  return out;
}

const clearCache = new Map();
const lineOk = (f, a, b) => { const k = `${f.id}:${a[0].toFixed(1)},${a[1].toFixed(1)}:${b[0].toFixed(1)},${b[1].toFixed(1)}`; let v = clearCache.get(k); if (v === undefined) { v = clearLine(getMap(f.map), a, b); if (clearCache.size > 4000) clearCache.clear(); clearCache.set(k, v); } return v; };
// where a person is right now. ctx: { raid: {t0}, festival: {t0} } describes events active in the map.
// A villager's day: at dawn they step out of their door and walk their rounds; once the evening comes they finish the round they are on, walk in, and stay inside.
export function folkPos(f, now, ctx = null) {
  const K = FOLK_KINDS[f.kind], ph = dayPhase(now), C = CYCLE_MS, DUSK = 0.46, WAKE = 0.97;
  const tDay = f.door ? (ph >= WAKE ? (ph - WAKE) * C : (ph + 1 - WAKE) * C) : now + f.off;                 // time since this morning's step out of the door
  const base = (t) => walkAt(f.tl, t, 0), face = (w) => dirOf(w.dx, w.dy);
  if (ctx?.festival && f.kind !== 'guard' && f.kind !== 'peddler') {                                         // everyone gathers on the plaza and dances in a ring
    const sp = f.ring.length ? f.ring[(f.seed + (f.id.length * 7)) % f.ring.length] : f.center, dance = [sp[0] + Math.sin(now / 420 + f.seed) * 0.12, sp[1] + Math.cos(now / 380 + f.seed) * 0.08];
    const t0 = ctx.festival.t0, k = Math.max(0, Math.min(1, (now - t0) / 9000)), b = f.door ? base(tDay - (now - t0)) : base(t0 + f.off);
    if (k >= 1) return { x: dance[0], y: dance[1], dir: Math.sin(now / 260 + f.seed) > 0 ? 'd' : 'l', moving: true, hidden: false, mood: 'cheer' };
    if (lineOk(f, [b.x, b.y], dance)) return { x: b.x + (dance[0] - b.x) * k, y: b.y + (dance[1] - b.y) * k, dir: dirOf(dance[0] - b.x, dance[1] - b.y), moving: true, hidden: false, mood: null };
    return { x: b.x, y: b.y, dir: 'd', moving: false, hidden: k > 0.5 ? false : false, mood: null, fadeIn: k > 0.6 ? 1 : 0 };
  }
  if (ctx?.raid && K.hides && f.door) {                                                                      // an alarm: ducking into the nearest door, then staying inside until it is over
    const t0 = ctx.raid.t0, k = Math.max(0, Math.min(1, (now - t0) / 4500)), b = base(tDay - (now - t0));
    if (lineOk(f, [b.x, b.y], f.door)) return { x: b.x + (f.door[0] - b.x) * k, y: b.y + (f.door[1] - b.y) * k, dir: dirOf(f.door[0] - b.x, f.door[1] - b.y), moving: k < 1, hidden: k >= 1, mood: 'afraid' };
    return { x: b.x, y: b.y, dir: 'd', moving: false, hidden: k >= 0.35, mood: 'afraid' };
  }
  if (f.door) {
    if (ph >= DUSK && ph < WAKE) {                                                                           // finish the round, then home
      if (tDay >= f.homeAt) return { x: f.door[0], y: f.door[1], dir: 'd', moving: false, hidden: true };
    }
    if (ph >= DUSK || ph < 0.02) { /* fall through to the normal walk */ }
    const w = base(tDay % f.tl.total); return { x: w.x, y: w.y, dir: face(w), moving: w.mv, hidden: false };
  }
  if (f.kind === 'bard' && ph >= 0.5 && ph < 0.95) return { x: f.center[0] + 1.6, y: f.center[1] + 1.2, dir: 'l', moving: false, hidden: false, mood: 'sing' };       // sits by the fountain and plays
  if (f.kind === 'peddler' && ph >= 0.55 && ph < 0.93) { const s = f.tl.segs[0]; return { x: s.a[0], y: s.a[1], dir: 'd', moving: false, hidden: false, mood: 'camp' }; }   // camps in the village overnight
  const w = base(tDay % f.tl.total); return { x: w.x, y: w.y, dir: face(w), moving: w.mv, hidden: false };
}
// the folk list of a map with their positions at `now`
export const folkNow = (mapId, now, ctx = null) => folkFor(mapId).map((f) => ({ f, p: folkPos(f, now, ctx) }));
export const folkById = (id) => { const mapId = String(id).split(':')[1]; return mapId ? folkFor(mapId).find((f) => f.id === id) ?? null : null; };
export const sayFor = (f, n) => { const l = FOLK_KINDS[f.kind].say; return l[Math.abs(n | 0) % l.length]; };

// a point `s` tiles along a polyline, and which way it is heading
export function along(pts, s) {
  let acc = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= acc + len || i === pts.length - 2) { const k = len ? Math.max(0, Math.min(1, (s - acc) / len)) : 0; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: b[0] - a[0], dy: b[1] - a[1] }; } acc += len; }
  return { x: pts[0][0], y: pts[0][1], dx: 0, dy: 1 };
}
export const routeLength = (pts) => { let n = 0; for (let i = 0; i < pts.length - 1; i++) n += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); return n; };
export { dirOf };
