// THE ATLAS — one poster of the whole world, drawn from the game's real maps (every region's tiles are sampled), with its real roads and mountain walls, and the places that
// matter marked with pixel icons in the game's own style (icons.js). Rendered in a browser by tools/atlas.mjs.
import { ZONES } from '../../src/data.js';
import { WORLD_POS, worldGraph, getMap, T } from '../../src/world.js';
import { HAND_TOWNS, WARES } from '../../src/wares.js';
import { VILLAGES, KINGDOM_TOWNS } from '../../src/expansion.js';
import { drawText, textWidth } from '../../src/client/px.js';
import { ICONS } from './icons.js';

const CW = 76, CH = 52, MX = 24, TOP = 124, LEG = 96, SEA = 40, S = 2;                 // a cell in art pixels; margins; 1 art pixel = 2 screen pixels (the game's own grid)
const ids = Object.keys(WORLD_POS), xs = ids.map((i) => WORLD_POS[i][0]), ys = ids.map((i) => WORLD_POS[i][1]), minx = Math.min(...xs), miny = Math.min(...ys), nc = Math.max(...xs) - minx + 1, nr = Math.max(...ys) - miny + 1;
const W = MX * 2 + nc * CW, H = TOP + nr * CH + SEA + LEG, graph = worldGraph();
const cellX = (id) => MX + (WORLD_POS[id][0] - minx) * CW, cellY = (id) => TOP + (WORLD_POS[id][1] - miny) * CH, at = new Map(ids.map((i) => [WORLD_POS[i].join(','), i]));
const nb = (id, dx, dy) => at.get(`${WORLD_POS[id][0] + dx},${WORLD_POS[id][1] + dy}`);
const hsh = (a, b, c) => { let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const idNum = (id) => { let n = 7; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) | 0; return n; };
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const dark = (c, k) => c.map((v) => Math.max(0, Math.round(v * k))), light = (c, k) => mix(c, [255, 255, 255], k);

// ── ground colours of each climate ─────────────────────────────────────────────────────────────────────────────────────
const PAL = {
  main: { ground: '#5a9a48', tree: '#2f6a2f', rock: '#7a7a86', sand: '#d8c27a' }, snow: { ground: '#dfe9f1', tree: '#5a8a7a', rock: '#a8b8cc', sand: '#c9dae8' }, desert: { ground: '#d8bd78', tree: '#7a8a3a', rock: '#a8805a', sand: '#e0cc8a' },
  volcano: { ground: '#5a3a34', tree: '#2a1a1a', rock: '#3a2a2e', sand: '#6a4a40' }, swamp: { ground: '#5a7a62', tree: '#2a4a3a', rock: '#5a6a5e', sand: '#8a8a5a' }, coral: { ground: '#8ad0c4', tree: '#2a8a6a', rock: '#4a8a98', sand: '#e8dcb0' },
  brass: { ground: '#b89a54', tree: '#6a5a2a', rock: '#7a6a4a', sand: '#c8aa64' }, fungal: { ground: '#8a5aa8', tree: '#b84ab8', rock: '#5a3a78', sand: '#a88ac0' }, bonewaste: { ground: '#d8cfb0', tree: '#8a8a6a', rock: '#a89e86', sand: '#e8dfc0' },
  astral: { ground: '#3a3a8a', tree: '#5a5ab0', rock: '#2a2a60', sand: '#4a4a9a' }, cave: { ground: '#4a4458', tree: '#3a3a4a', rock: '#2a2638', sand: '#5a5468' }, hollow: { ground: '#3a2a5a', tree: '#2a1a4a', rock: '#241a3a', sand: '#4a3a6a' },
};
const FIXED = { water: '#2f72b4', path: '#caa86a', cobble: '#a8a0a8', wall: '#8a4a3a', floor: '#c8b890', door: '#6a4020', bridge: '#9a7a4a', chasm: '#1a1424', crystal: '#7ad0ff', void: '#120c1c', lava: '#e0561e' };
const WEIGHT = new Map([[T.WATER, 1.2], [T.ROCK, 1.1], [T.WALL, 1.7], [T.FLOOR, 1.4], [T.DOOR, 1.5], [T.PATH, 1.5], [T.COBBLE, 1.4], [T.BRIDGE, 2.2], [T.CRYSTAL, 1.2]]);
const KIND = new Map([[T.GRASS, 'ground'], [T.TREE, 'tree'], [T.WATER, 'water'], [T.ROCK, 'rock'], [T.SAND, 'sand'], [T.PATH, 'path'], [T.COBBLE, 'cobble'], [T.WALL, 'wall'], [T.FLOOR, 'floor'], [T.DOOR, 'door'], [T.BRIDGE, 'bridge'], [T.CHASM, 'chasm'], [T.CRYSTAL, 'crystal'], [T.HOLLOW, 'ground'], [T.VOID, 'void'], [T.RUG, 'floor'], [T.SHELF, 'wall']]);

// ── the land: every region's real tiles, sampled down to one cell ──────────────────────────────────────────────────────
const land = document.createElement('canvas'); land.width = W; land.height = H; const lg = land.getContext('2d'), img = lg.createImageData(W, H), px32 = new Uint32Array(img.data.buffer), mask = new Uint8Array(W * H);
const put = (x, y, c) => { if (!c || x < 0 || y < 0 || x >= W || y >= H) return; px32[y * W + x] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; };
const rectPx = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c); };
const info = {};
function paintCell(id) {
  const m = getMap(id), pal = PAL[m.theme] ?? PAL.main, X0 = cellX(id), Y0 = cellY(id), grid = new Array(CW * CH);
  const lavaTheme = m.theme === 'volcano', colour = { ground: rgb(pal.ground), tree: rgb(pal.tree), rock: rgb(pal.rock), sand: rgb(pal.sand), water: rgb(lavaTheme ? FIXED.lava : m.theme === 'swamp' ? '#3a6a6a' : FIXED.water) };
  for (const k of Object.keys(FIXED)) if (!colour[k]) colour[k] = rgb(FIXED[k]);
  const counts = new Map();
  for (let oy = 0; oy < CH; oy++) for (let ox = 0; ox < CW; ox++) {
    const x0 = Math.floor((ox * m.w) / CW), x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * m.w) / CW)), y0 = Math.floor((oy * m.h) / CH), y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * m.h) / CH)); counts.clear();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const t = m.tiles[y * m.w + x]; counts.set(t, (counts.get(t) ?? 0) + (WEIGHT.get(t) ?? 1)); }
    let best = T.GRASS, bv = -1; for (const [t, v] of counts) if (v > bv) { bv = v; best = t; } grid[oy * CW + ox] = KIND.get(best) ?? 'ground';
  }
  const kind = (x, y) => (x < 0 || y < 0 || x >= CW || y >= CH ? null : grid[y * CW + x]), n0 = idNum(id);
  for (let oy = 0; oy < CH; oy++) for (let ox = 0; ox < CW; ox++) {
    const k = grid[oy * CW + ox], r = hsh(n0 + ox, oy, 5); let c = colour[k];
    if (k === 'ground') c = r < 0.12 ? dark(c, 0.9) : r > 0.9 ? light(c, 0.1) : c;
    else if (k === 'tree') { const dot = (ox + oy) % 2 === 0; c = dot ? light(c, 0.2) : dark(c, 0.8); if (kind(ox, oy - 1) !== 'tree') c = light(c, 0.12); }
    else if (k === 'rock') { const up = kind(ox, oy - 1) !== 'rock', left = kind(ox - 1, oy) !== 'rock', dn = kind(ox, oy + 1) !== 'rock', rt = kind(ox + 1, oy) !== 'rock'; c = up || left ? light(c, 0.35) : dn || rt ? dark(c, 0.62) : r < 0.25 ? dark(c, 0.86) : c; }
    else if (k === 'water') { c = (ox + oy * 2) % 9 === 0 && r < 0.6 ? light(c, 0.35) : c; if (lavaTheme) c = r < 0.3 ? light(c, 0.25) : c; }
    else if (k === 'sand') c = r < 0.15 ? dark(c, 0.92) : c;
    else if (k === 'wall') { c = kind(ox, oy - 1) !== 'wall' ? light(c, 0.3) : c; }
    put(X0 + ox, Y0 + oy, c); mask[(Y0 + oy) * W + X0 + ox] = 1;
  }
  info[id] = { m, grid };
}
const t0 = performance.now(); for (const id of ids) paintCell(id); console.log('maps built in', Math.round(performance.now() - t0), 'ms');

// the thin edge of every cell, then the roads and walls between neighbours
for (const id of ids) { const X0 = cellX(id), Y0 = cellY(id); for (let i = 0; i < CW; i++) { put(X0 + i, Y0, [12, 8, 20]); } for (let j = 0; j < CH; j++) put(X0, Y0 + j, [12, 8, 20]); }
for (const id of ids) for (const [dx, dy] of [[1, 0], [0, 1]]) {
  const o = nb(id, dx, dy); if (!o) continue; const X0 = cellX(id), Y0 = cellY(id), linked = graph[id]?.has(o);
  const cx = dx ? X0 + CW : X0 + Math.floor(CW / 2), cy = dx ? Y0 + Math.floor(CH / 2) : Y0 + CH;
  if (linked) { // a road: a paved crossing with a lighter middle and dark edges
    for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) { const x = dx ? cx + j : cx + i, y = dx ? cy + i : cy + j; put(x, y, Math.abs(i) === 4 ? [92, 64, 28] : Math.abs(j) === 3 ? [150, 108, 52] : j === 0 ? [236, 206, 140] : [214, 176, 104]); }
  } else { // a mountain wall: a ridge of peaks along the border
    const len = dx ? CH : CW; for (let i = 0; i < len; i++) { const peak = (i % 6) < 3 ? (i % 6) : 5 - (i % 6); for (let j = -2; j <= 2; j++) { const x = dx ? cx + j : X0 + i, y = dx ? Y0 + i : cy + j, d = Math.abs(j) - (2 - peak); put(x, y, d > 0 ? null : j < 0 ? [190, 188, 204] : j === 0 ? [124, 122, 140] : [74, 70, 90]); } }
    for (let i = 0; i < len; i++) { for (let j = -3; j <= 3; j += 6) put(dx ? cx + j : X0 + i, dx ? Y0 + i : cy + j, [38, 34, 52]); }
  }
}
// sea: deep water with wave dashes, shallows and foam round the coast
const sea = [14, 40, 72];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!mask[y * W + x]) { const r = hsh(x >> 1, y >> 1, 9); put(x, y, (x + 2 * y) % 14 === 0 && r < 0.7 ? [24, 62, 104] : sea); }
const dist = new Uint8Array(W * H).fill(9); for (let i = 0; i < W * H; i++) if (mask[i]) dist[i] = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (y > 0) dist[i] = Math.min(dist[i], dist[i - W] + 1); }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (y < H - 1) dist[i] = Math.min(dist[i], dist[i + W] + 1); }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = dist[y * W + x]; if (d === 0) continue; if (d === 1) put(x, y, [214, 238, 244]); else if (d === 2) put(x, y, [92, 168, 204]); else if (d <= 4) put(x, y, [44, 110, 164]); else if (d <= 6 && (x + y) % 3 === 0) put(x, y, [28, 78, 128]); }
lg.putImageData(img, 0, 0);

// ── the canvas: sea and land scaled to the game's grid, then icons, labels and the frame ───────────────────────────────
const cv = document.getElementById('atlas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(land, 0, 0, W * S, H * S);
const T2 = (s, x, y, col, o = {}) => drawText(g, s, x * S, y * S, col, o), Tw = (s, sc = 1) => textWidth(s, sc) / S;
const fillR = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * S, y * S, w * S, h * S); };
const lvlCol = (l) => (l <= 15 ? '#9aff9a' : l <= 40 ? '#ffe36b' : l <= 70 ? '#ffa04a' : l <= 90 ? '#ff6a5a' : '#d890ff');
const blit = (name, x, y) => { const ic = ICONS[name](); g.drawImage(ic, Math.round(x) * S, Math.round(y) * S, ic.width * S, ic.height * S); return ic.width; };
const wrap = (name, per) => { const words = String(name).toUpperCase().split(' '), lines = []; let cur = ''; for (const w of words) { if ((cur + ' ' + w).trim().length <= per) cur = (cur + ' ' + w).trim(); else { if (cur) lines.push(cur); cur = w; } } if (cur) lines.push(cur); return lines.slice(0, 2).map((l) => (l.length > per ? l.slice(0, per - 1) + '.' : l)); };
const styleOf = (id) => HAND_TOWNS[id]?.style ?? VILLAGES[id]?.style ?? KINGDOM_TOWNS[id]?.style ?? '';

// what each region holds, at its real position
const counts = { village: 0, castle: 0, dungeon: 0, spire: 0, raid: 0, waystone: 0, lair: 0, camp: 0, ruin: 0 };
function features(id) {
  const m = getMap(id), z = ZONES[id], out = [], tile = (x, y) => ({ fx: x / m.w, fy: y / m.h });
  const vend = m.points.filter((p) => p.kind === 'npc' && (p.role === 'vendor' || p.role === 'tavern'));
  if (vend.length) { const cx = vend.reduce((a, p) => a + p.x, 0) / vend.length, cy = vend.reduce((a, p) => a + p.y, 0) / vend.length; out.push({ k: id === 'town' ? 'star' : /castle|fort|keep|citadel|monastery|temple|cathedral/.test(styleOf(id)) ? 'castle' : 'house', pr: 0, ...tile(cx, cy), v: 1 }); }
  for (const p of m.portals) { const to = p.to?.map; if (!to || to in WORLD_POS) continue; const dz = ZONES[to]; if (to.startsWith('spire')) out.push({ k: 'spire', pr: 1, ...tile(p.x + p.w / 2, p.y + p.h / 2) }); else if (dz?.dungeon || /dungeon|_d\d|_d_|crypt|warren|catacomb|barrow|vault|depths/.test(to)) out.push({ k: 'dungeon', pr: 1, ...tile(p.x + p.w / 2, p.y + p.h / 2) }); }
  for (const p of m.points) if (p.role === 'raid2' || p.role === 'raid' || p.role === 'graid') out.push({ k: 'raid', pr: 0, ...tile(p.x, p.y) });
  if (z?.boss && m.bossSpawn) out.push({ k: 'lair', pr: 2, ...tile(m.bossSpawn.x, m.bossSpawn.y) });
  const ws = m.points.filter((p) => p.kind === 'waystone').slice(0, 2); for (const p of ws) out.push({ k: 'waystone', pr: 3, ...tile(p.x, p.y) });
  for (const [kind, n, icon] of [['tent', 2, 'camp'], ['pillar', 4, 'ruin']]) { const cl = new Map(); for (const d of m.decor) if (d.kind === kind) { const key = `${Math.floor(d.x / 14)},${Math.floor(d.y / 14)}`; const a = cl.get(key) ?? { n: 0, x: 0, y: 0 }; a.n++; a.x += d.x; a.y += d.y; cl.set(key, a); } [...cl.values()].filter((a) => a.n >= n).sort((a, b) => b.n - a.n).slice(0, 1).forEach((a) => out.push({ k: icon, pr: 4, ...tile(a.x / a.n, a.y / a.n) })); }
  return out;
}
for (const id of ids) {
  const X0 = cellX(id), Y0 = cellY(id), placed = []; const list = features(id).sort((a, b) => a.pr - b.pr);
  for (const f of list) {
    let x = X0 + 4 + f.fx * (CW - 22), y = Y0 + 16 + f.fy * (CH - 34); const free = (a, b) => placed.every((p) => Math.abs(p.x - a) >= 13 || Math.abs(p.y - b) >= 13);
    if (!free(x, y)) { let ok = false; for (let r = 4; r < 40 && !ok; r += 3) for (let a = 0; a < 6.28 && !ok; a += 0.7) { const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r * 0.7; if (nx > X0 + 2 && nx < X0 + CW - 16 && ny > Y0 + 14 && ny < Y0 + CH - 16 && free(nx, ny)) { x = nx; y = ny; ok = true; } } if (!ok) continue; }
    placed.push({ x, y }); blit(f.k, x, y); counts[f.k === 'star' || f.k === 'house' ? 'village' : f.k === 'castle' ? 'castle' : f.k]++;
  }
}
// names and levels
for (const id of ids) {
  const m = getMap(id), z = ZONES[id], X0 = cellX(id), Y0 = cellY(id), lines = wrap(m.name ?? id, 17);
  lines.forEach((l, i) => T2(l, X0 + 3, Y0 + 3 + i * 7, '#ffffff'));
  const lv = z?.lvl ? `LV ${z.lvl}` : 'HUB'; T2(lv, X0 + 3, Y0 + CH - 9, z?.lvl ? lvlCol(z.lvl) : '#9aff9a');
}

// ── realm names, on ribbons in the sea beside each region group ───────────────────────────────────────────────────────
const GROUPS = [['THE OLD CONTINENT', (id) => !/^(far_|rlm_|aurelia_)/.test(id)], ['KINGDOM OF AURELIA', (id) => id.startsWith('aurelia_')], ['THE FAR REACHES', (id) => id.startsWith('far_')], ['THE SPOREWILDS', (id) => id.startsWith('rlm_spore')],
  ['THE CLOCKWORK DOMINION', (id) => id.startsWith('rlm_gear')], ['THE SUNKEN ARCHIPELAGO', (id) => id.startsWith('rlm_reef')], ['THE DRAGONBONE WASTES', (id) => id.startsWith('rlm_wyrm')], ['THE STARFALL REACHES', (id) => id.startsWith('rlm_star')]];
const ribbon = (text, cx, cy) => { const w = Tw(text, 2) + 14, h = 18, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2); fillR(x - 2, y - 2, w + 4, h + 4, '#14101c'); fillR(x, y, w, h, '#3a2a14'); fillR(x + 1, y + 1, w - 2, 1, '#e0b24a'); fillR(x + 1, y + h - 2, w - 2, 1, '#8a6a20'); fillR(x + 1, y + 2, 1, h - 4, '#c89a30'); fillR(x + w - 2, y + 2, 1, h - 4, '#c89a30');
  T2(text, x + 7, y + 6, '#ffe9a8', { scale: 2, outline: '#1a1008' }); };
const taken = []; const clear = (x, y, w, h) => { if (x < 6 || y < TOP - 6 || x + w > W - 6 || y + h > H - LEG - 4) return false; for (let j = y - 4; j < y + h + 4; j++) for (let i = x - 4; i < x + w + 4; i++) if (mask[j * W + i]) return false; return !taken.some((r) => x < r.x + r.w + 6 && x + w + 6 > r.x && y < r.y + r.h + 6 && y + h + 6 > r.y); };
for (const [name, test] of GROUPS) {
  const mem = ids.filter(test); if (!mem.length) continue; const px = mem.map((i) => cellX(i) + CW / 2), py = mem.map((i) => cellY(i) + CH / 2), mx = px.reduce((a, b) => a + b) / px.length, my = py.reduce((a, b) => a + b) / py.length, w = Math.round(Tw(name, 2) + 14), h = 18;
  let best = null, bd = 1e12; for (let y = TOP - 4; y < H - LEG - h - 4; y += 3) for (let x = 6; x < W - w - 6; x += 3) { const d = (x + w / 2 - mx) ** 2 + 1.4 * (y + h / 2 - my) ** 2; if (d < bd && clear(x, y, w, h)) { bd = d; best = { x, y, w, h }; } }
  if (best) { taken.push(best); ribbon(name, best.x + best.w / 2, best.y + best.h / 2); }
}

// ── title, compass, legend and frame ─────────────────────────────────────────────────────────────────────────────────
fillR(0, 0, W, 76, '#120d1c'); fillR(0, 76, W, 2, '#e0b24a'); fillR(0, 79, W, 1, '#6a4a14');
const title = 'THE WORLD OF EMBERFALL', tw = Tw(title, 4); T2(title, (W - tw) / 2, 14, '#ffd36a', { scale: 4, outline: '#3a2008' });
const sub = `ATLAS OF ${ids.length} REGIONS  ·  LEVELS 1-100  ·  EVERY ROAD, WALL AND WAYSTONE`; T2(sub, (W - Tw(sub)) / 2, 50, '#d8cdbd');
for (const [x, y] of [[8, 8], [W - 20, 8], [8, 58], [W - 20, 58]]) { fillR(x, y, 12, 12, '#14101c'); fillR(x + 1, y + 1, 10, 10, '#e0b24a'); fillR(x + 3, y + 3, 6, 6, '#14101c'); fillR(x + 5, y + 5, 2, 2, '#ffd36a'); }
{ // compass rose, bottom-left of the sea above the legend
  const cx = 52, cy = H - LEG - 36; fillR(cx - 21, cy - 21, 42, 42, '#14101c'); fillR(cx - 20, cy - 20, 40, 40, '#10304f');
  for (let i = -16; i <= 16; i++) { fillR(cx + i, cy - Math.abs(i) / 4, 1, 1, '#2a6a9a'); }
  const pt = (dx, dy, c) => { for (let i = 1; i <= 14; i++) { const w = Math.max(0, 3 - Math.floor(i / 4)); for (let k = -w; k <= w; k++) fillR(cx + (dx ? dx * i : k), cy + (dy ? dy * i : k), 1, 1, i < 6 ? c[0] : c[1]); } };
  pt(0, -1, ['#fff0b0', '#e0b24a']); pt(0, 1, ['#c8a050', '#8a6a20']); pt(1, 0, ['#c8a050', '#8a6a20']); pt(-1, 0, ['#c8a050', '#8a6a20']); fillR(cx - 2, cy - 2, 5, 5, '#14101c'); fillR(cx - 1, cy - 1, 3, 3, '#ffd36a');
  T2('N', cx - 2, cy - 31, '#ffe9a8'); T2('S', cx - 2, cy + 23, '#d8cdbd'); T2('W', cx - 33, cy - 2, '#d8cdbd'); T2('E', cx + 28, cy - 2, '#d8cdbd');
}
// legend
const LY = H - LEG + 6; fillR(0, H - LEG, W, LEG, '#120d1c'); fillR(0, H - LEG, W, 2, '#e0b24a'); fillR(0, H - LEG + 3, W, 1, '#6a4a14');
T2('LEGEND', MX, LY + 2, '#ffd36a', { scale: 2, outline: '#3a2008' });
const items = [['star', 'LANTERNFALL, THE STARTING TOWN'], ['house', 'VILLAGE: SHOP, INN, PEDDLER'], ['castle', 'FORT, KEEP OR MONASTERY TOWN'], ['dungeon', 'DUNGEON ENTRANCE'], ['spire', 'THE ENDLESS SPIRE'], ['raid', 'RAID GATE (PARTY, HEROIC AT LV 100)'],
  ['waystone', 'WAYSTONE: FAST TRAVEL'], ['lair', 'LAIR OF THE REGION BOSS'], ['camp', 'CAMP'], ['ruin', 'RUINS']];
items.forEach(([k, text], i) => { const col = i % 5, row = Math.floor(i / 5), x = MX + col * 168, y = LY + 18 + row * 20; blit(k, x, y); T2(text, x + 18, y + 4, '#efe6d8'); });
{ const x = MX, y = LY + 62; fillR(x, y, 10, 8, '#d6b068'); fillR(x, y, 10, 1, '#5c401c'); fillR(x, y + 7, 10, 1, '#5c401c'); T2('ROAD BETWEEN REGIONS', x + 16, y + 2, '#efe6d8');
  const x2 = MX + 168; fillR(x2, y + 1, 10, 6, '#7c7a8c'); fillR(x2, y + 1, 10, 1, '#bebccc'); fillR(x2, y + 6, 10, 1, '#4a465a'); T2('MOUNTAIN WALL: NO ROAD', x2 + 16, y + 2, '#efe6d8');
  const x3 = MX + 336; fillR(x3, y, 3, 8, '#9aff9a'); fillR(x3 + 4, y, 3, 8, '#ffe36b'); fillR(x3 + 8, y, 3, 8, '#ffa04a'); fillR(x3 + 12, y, 3, 8, '#ff6a5a'); fillR(x3 + 16, y, 3, 8, '#d890ff'); T2('REGION LEVEL: 1-15  16-40  41-70  71-90  91+', x3 + 24, y + 2, '#efe6d8');
  const x4 = MX + 672; T2(`${ids.length} REGIONS  ·  ${counts.village + counts.castle} TOWNS  ·  ${counts.dungeon + counts.spire} DUNGEONS  ·  ${counts.raid} RAID GATES  ·  ${counts.waystone} WAYSTONES`, x4, y + 2, '#b9aed0'); }
T2('LAND COLOURS: GREEN MEADOW  WHITE SNOW  GOLD DESERT  RED ASH  GREY-GREEN MARSH  TEAL REEF  BRASS  VIOLET SPORE  PALE BONE  DEEP BLUE STARLIGHT', MX, LY + 80, '#8a7ab0');
// the frame
g.strokeStyle = '#e0b24a'; g.lineWidth = 2 * S; g.strokeRect(S, S, cv.width - 2 * S, cv.height - 2 * S); g.strokeStyle = '#14101c'; g.lineWidth = S; g.strokeRect(3 * S, 3 * S, cv.width - 6 * S, cv.height - 6 * S);
window.__stats = { regions: ids.length, counts, W: cv.width, H: cv.height }; window.__done = true;
