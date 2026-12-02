// THE WORLD MAP (N) and ROUTE TRACKING.
// A map of every region as a graph, with fog of war (a region appears once you have been next to it), the level each region expects,
// what it offers, and a "Track" button: the chosen destination puts an arrow on the screen edge pointing at the exit you should take next.
import { G } from './state.js';
import { ZONES, ENEMIES } from '../data.js';
import { WORLD_POS, worldGraph, routeTo, regionFeatures, getMap, regionOf } from '../world.js';
import { h } from '../ui-lib.js';
import { openWindow, closeWindow } from './panels.js';

const TRACK_KEY = 'emberfall.track';
const THEME = { main: '#4f8a3e', desert: '#c4a65a', snow: '#c9dae8', volcano: '#8a4a38', swamp: '#4a7a62', cave: '#6a5f86', hollow: '#5a3a8a', coral: '#3aa8a0', brass: '#a8843c', fungal: '#7a4a98', bonewaste: '#c8bc9c', astral: '#3a3a8a' };
export { regionOf };
export function getTrack() { if (G.track === undefined) { try { G.track = localStorage.getItem(TRACK_KEY) || null; } catch { G.track = null; } } return G.track; }
export function setTrack(id) { G.track = id || null; try { id ? localStorage.setItem(TRACK_KEY, id) : localStorage.removeItem(TRACK_KEY); } catch { /* private mode */ } G.nav = null; }
const lvlOf = (id) => ZONES[id]?.lvl ?? 0;
// The next region to walk to, and the exit portal of the current map that leads there.
export function navTarget() {
  const tr = getTrack(); if (!tr) return null; const here = regionOf(G.map); if (!here) return null;
  const key = `${G.map}|${tr}|${G.me?.level ?? 1}`; if (G.nav?.key === key) return G.nav.val;
  const L = G.me?.level ?? 1, path = routeTo(here, tr, (id) => 1 + Math.max(0, lvlOf(id) - L - 4) / 6);
  let val = null;
  if (path && path.length > 1) { const next = path[1], m = getMap(G.map), p = m.portals.find((q) => q.to.map === next) ?? (G.map !== here ? m.portals.find((q) => q.to.map === here || regionOf(q.to.map) === here) : null); val = p ? { next, portal: p, path } : { next, portal: null, path }; }
  else if (path && path.length === 1) val = { arrived: true, path };
  G.nav = { key, val }; return val;
}
const seenSet = () => new Set(Object.keys(G.me?.seen ?? {}));
function knownRegions() {
  const seen = seenSet(), g = worldGraph(), known = new Set(), fog = new Set();
  for (const id of Object.keys(WORLD_POS)) if (seen.has(id)) known.add(id);
  known.add('town'); const here = regionOf(G.map); if (here) known.add(here);
  for (const id of known) for (const n of g[id] ?? []) if (!known.has(n)) fog.add(n);
  return { known, fog };
}
const nm = (id) => getMap(id)?.name ?? id;

export function openWorldMap() {
  let sel = regionOf(G.map) ?? 'town', canvas;
  const W = 860, H = 600, PAD = 22;
  // the map zooms to what you have discovered: few regions = big tiles. Neighbouring regions TOUCH (the land is one piece), and the whole world always fits.
  function layout() {
    const { known, fog } = knownRegions(), ids = Object.keys(WORLD_POS).filter((id) => known.has(id) || fog.has(id)), xs = ids.map((id) => WORLD_POS[id][0]), ys = ids.map((id) => WORLD_POS[id][1]);
    const minx = Math.min(...xs), miny = Math.min(...ys), nc = Math.max(...xs) - minx + 1, nr = Math.max(...ys) - miny + 1;
    const cw = Math.max(14, Math.min(120, Math.floor((W - PAD * 2) / nc))), ch = Math.max(10, Math.min(70, Math.floor((H - PAD * 2) / nr)));
    const ox = Math.round((W - nc * cw) / 2), oy = Math.round((H - nr * ch) / 2);
    return { known, fog, ids, cw, ch, boxOf: (id) => ({ x: ox + (WORLD_POS[id][0] - minx) * cw, y: oy + (WORLD_POS[id][1] - miny) * ch }) };
  }
  const detail = h('div', { class: 'wm-detail' });
  function paintDetail() {
    const id = sel, { known, fog } = knownRegions(), z = ZONES[id], f = regionFeatures(id), L = G.me?.level ?? 1;
    const setDetail = (...kids) => detail.replaceChildren(...kids.filter(Boolean));   // a null child would be printed as the word "null"
    if (!known.has(id)) { setDetail(h('h3', {}, 'Unexplored'), h('p', { class: 'dim' }, 'You have not been here yet. Walk to an exit of a neighbouring region to discover it.'), fog.has(id) ? h('p', {}, `Expected level: about ${z?.lvl ?? '?'}.`) : null, fog.has(id) ? h('div', { class: 'row' }, h('button', { class: 'btn small gold', onclick: () => { setTrack(id); draw(); paintDetail(); } }, 'Track route here')) : null); return; }
    const foes = [...new Set((z?.enemies ?? []).map((k) => ENEMIES[k]?.name).filter(Boolean))].slice(0, 4), boss = z?.boss ? ENEMIES[z.boss]?.name : null, tracked = getTrack() === id, here = regionOf(G.map) === id;
    const danger = z?.lvl ? (z.lvl > L + 6 ? 'r' : z.lvl > L + 2 ? '' : 'g') : 'g';
    setDetail(
      h('h3', {}, nm(id)), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '4px' } }, h('span', { class: `tag ${danger}` }, z?.lvl ? `Lv ${z.lvl}-${z.lvl + 2}` : 'Safe hub'), here ? h('span', { class: 'tag g' }, 'you are here') : null, tracked ? h('span', { class: 'tag v' }, 'tracked') : null),
      foes.length ? h('p', { style: { fontSize: '12px' } }, h('b', {}, 'Monsters: '), foes.join(', ')) : null, boss ? h('p', { style: { fontSize: '12px' } }, h('b', {}, 'Lair boss: '), boss) : null,
      h('p', { style: { fontSize: '12px' } }, h('b', {}, 'Here: '), [f.village ? 'village (shop + inn)' : null, ...f.dungeons.map((d) => `dungeon: ${d}`), f.camps ? `${f.camps} camp${f.camps > 1 ? 's' : ''}` : null, f.ruins ? `${f.ruins} ruin${f.ruins > 1 ? 's' : ''}` : null, f.shrines ? 'a shrine' : null, f.waystones ? 'a waystone' : null].filter(Boolean).join(' · ') || 'roads and wilderness'),
      h('div', { class: 'row', style: { marginTop: '8px' } }, tracked ? h('button', { class: 'btn small ghost', onclick: () => { setTrack(null); draw(); paintDetail(); } }, 'Stop tracking') : h('button', { class: 'btn small gold', onclick: () => { setTrack(id); draw(); paintDetail(); } }, 'Track route here')),
      h('p', { class: 'dim', style: { fontSize: '11px', marginTop: '8px' } }, 'A gold arrow at the edge of your screen then points to the next exit. Routes avoid regions far above your level when there is a safer road.'));
  }
  const hsh = (a, b, c) => { let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const idNum = (id) => { let n = 7; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) | 0; return n; };
  function draw() {
    const g = canvas.getContext('2d'), lay = layout(), { known, fog, ids, cw, ch, boxOf } = lay, here = regionOf(G.map), tr = getTrack(), graph = worldGraph(), L = G.me?.level ?? 1, shown = new Set(ids);
    g.imageSmoothingEnabled = false; g.fillStyle = '#0c1c30'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(90,140,200,.13)'; for (let i = 0; i < 260; i++) g.fillRect((i * 97) % W, (i * 53) % H, 6, 1);              // the sea
    const at = new Map(); for (const id of ids) at.set(WORLD_POS[id].join(','), id);
    const nb = (id, dx, dy) => at.get(`${WORLD_POS[id][0] + dx},${WORLD_POS[id][1] + dy}`);
    // shallows and shore round the whole landmass
    for (const id of ids) { const b = boxOf(id); for (const [dx, dy, x, y, w2, h2] of [[0, -1, b.x, b.y - 5, cw, 5], [0, 1, b.x, b.y + ch, cw, 5], [-1, 0, b.x - 5, b.y, 5, ch], [1, 0, b.x + cw, b.y, 5, ch]]) if (!nb(id, dx, dy)) { g.fillStyle = '#1b4468'; g.fillRect(x, y, w2, h2); } }
    for (const id of ids) { const b = boxOf(id); for (const [dx, dy, x, y, w2, h2] of [[0, -1, b.x, b.y - 2, cw, 2], [0, 1, b.x, b.y + ch, cw, 2], [-1, 0, b.x - 2, b.y, 2, ch], [1, 0, b.x + cw, b.y, 2, ch]]) if (!nb(id, dx, dy)) { g.fillStyle = '#d8d0a0'; g.fillRect(x, y, w2, h2); } }
    // the land: every region a tile of its own ground, with a scatter of ground detail
    const fs = Math.max(8, Math.min(13, Math.round(cw / 8.5))), per = Math.floor((cw - 8) / (fs * 0.66)), text = cw >= 56 && ch >= 34;
    for (const id of ids) {
      const b = boxOf(id), k = known.has(id), f = k ? regionFeatures(id) : null, base = k ? THEME[f?.theme ?? 'main'] ?? '#4f8a3e' : '#2a2438', n0 = idNum(id);
      g.fillStyle = base; g.fillRect(b.x, b.y, cw, ch);
      if (k) { const dots = Math.max(4, Math.round((cw * ch) / 120)); for (let i = 0; i < dots; i++) { g.fillStyle = hsh(n0, i, 1) < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.13)'; g.fillRect(b.x + 1 + Math.floor(hsh(n0, i, 2) * (cw - 4)), b.y + 1 + Math.floor(hsh(n0, i, 3) * (ch - 4)), 2, 2); } }
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(b.x, b.y, cw, 1); g.fillRect(b.x, b.y, 1, ch);
    }
    // between neighbours: a road where there is a gate, a mountain wall where there is not
    for (const id of ids) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = nb(id, dx, dy); if (!o) continue; const b = boxOf(id), linked = graph[id]?.has(o), both = known.has(id) && known.has(o), bx = dx ? b.x + cw : b.x + cw / 2, by = dx ? b.y + ch / 2 : b.y + ch;
      if (linked) { g.fillStyle = both ? '#d8b860' : '#7a6a3a'; if (dx) g.fillRect(bx - 3, by - 4, 6, 8); else g.fillRect(bx - 4, by - 3, 8, 6); }
      else { g.fillStyle = '#4a4458'; if (dx) g.fillRect(bx - 1, b.y, 3, ch); else g.fillRect(b.x, by - 1, cw, 3); g.fillStyle = '#9a92aa'; const steps = Math.max(2, Math.floor((dx ? ch : cw) / 8)); for (let i = 0; i < steps; i++) { const t = ((i + 0.5) / steps) * (dx ? ch : cw); if (dx) { g.fillRect(bx - 2, b.y + t - 2, 2, 4); g.fillRect(bx, b.y + t - 1, 2, 2); } else { g.fillRect(b.x + t - 2, by - 2, 4, 2); g.fillRect(b.x + t - 1, by, 2, 2); } } }
    }
    const path = tr && here ? routeTo(here, tr, (id) => 1 + Math.max(0, lvlOf(id) - L - 4) / 6) : null;
    if (path && path.length > 1) { g.strokeStyle = '#7fe0ff'; g.lineWidth = 3; g.setLineDash([7, 5]); g.beginPath(); let pen = false; for (const id of path) { if (!shown.has(id)) { pen = false; continue; } const B = boxOf(id); pen ? g.lineTo(B.x + cw / 2, B.y + ch / 2) : g.moveTo(B.x + cw / 2, B.y + ch / 2); pen = true; } g.stroke(); g.setLineDash([]); }
    for (const id of ids) {
      const b = boxOf(id), k = known.has(id), z = ZONES[id], f = k ? regionFeatures(id) : null;
      g.lineWidth = id === sel ? 3 : 1; g.strokeStyle = id === sel ? '#ffffff' : id === tr ? '#7fe0ff' : 'rgba(0,0,0,.35)'; g.strokeRect(b.x + 0.5, b.y + 0.5, cw - 1, ch - 1);
      if (text) {
        g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(b.x + 1, b.y + ch - fs - 6, cw - 2, fs + 5); g.font = `${fs}px Pixel, monospace`; g.textBaseline = 'top'; g.fillStyle = '#fff';
        if (k) { const lim = id === here ? Math.max(4, per - 4) : per, words = nm(id).toUpperCase().split(' '), lines = []; let cur = ''; for (const w of words) { if ((cur + ' ' + w).trim().length <= lim) cur = (cur + ' ' + w).trim(); else { if (cur) lines.push(cur); cur = w; } } if (cur) lines.push(cur); lines.slice(0, 2).forEach((t, i) => g.fillText(t.slice(0, id === here ? Math.max(4, per - 4) : per), b.x + 4, b.y + 4 + i * (fs + 2))); }
        else { g.fillStyle = '#8a7ab0'; g.fillText('???', b.x + 4, b.y + 4); }
        const lv = z?.lvl ? `Lv ${z.lvl}` : k ? 'HUB' : '', danger = z?.lvl > L + 6 ? '#ff7a7a' : z?.lvl > L + 2 ? '#ffd36a' : '#9aff9a'; g.fillStyle = danger; g.fillText(lv, b.x + 4, b.y + ch - fs - 3);
        if (k) { let ix = b.x + cw - 10; const iy = b.y + ch - fs - 2; if (f.village) { g.fillStyle = '#ffbe3c'; g.fillRect(ix, iy, 7, 7); ix -= 10; } if (f.dungeons.length) { g.fillStyle = '#ff5a5a'; g.fillRect(ix, iy, 7, 7); ix -= 10; } if (f.waystones) { g.fillStyle = '#fff'; g.fillRect(ix, iy, 6, 6); } }
      } else if (z?.lvl && k) { const danger = z.lvl > L + 6 ? '#ff7a7a' : z.lvl > L + 2 ? '#ffd36a' : '#9aff9a'; g.fillStyle = danger; g.fillRect(b.x + cw / 2 - 2, b.y + ch / 2 - 2, 4, 4); if (f?.village) { g.fillStyle = '#ffbe3c'; g.fillRect(b.x + 2, b.y + 2, 4, 4); } }
      if (id === here) { const pulse = 2 + Math.floor(performance.now() / 300) % 2; g.strokeStyle = '#ffe36b'; g.lineWidth = 2; g.strokeRect(b.x - pulse, b.y - pulse, cw + pulse * 2, ch + pulse * 2); if (text) { g.fillStyle = '#ffe36b'; g.font = `${fs}px Pixel, monospace`; g.fillText('YOU', b.x + cw - fs * 2.6, b.y + 4); } else { g.fillStyle = '#ffe36b'; g.fillRect(b.x + cw / 2 - 3, b.y + ch / 2 - 3, 6, 6); } }
    }
  }
  const legend = h('div', { class: 'dim', style: { fontSize: '11px', marginTop: '4px' } }, 'Level colours: green = fine, yellow = a stretch, red = dangerous. Squares: orange = village, red = dungeon, white = waystone. Gold gap = a road between regions, grey ridge = a mountain wall with no road. Dashed blue line = tracked route. The map grows as you explore; click a region for details.');
  canvas = h('canvas', { width: W, height: H, class: 'wm-canvas', style: { imageRendering: 'pixelated', cursor: 'pointer' } });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height, { ids, cw, ch, boxOf } = layout();
    for (const id of ids) { const b = boxOf(id); if (px >= b.x && px <= b.x + cw && py >= b.y && py <= b.y + ch) { sel = id; draw(); paintDetail(); return; } }
  });
  canvas.addEventListener('mousemove', (e) => { const r = canvas.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height, { ids, cw, ch, boxOf, known } = layout(); let t = ''; for (const id of ids) { const b = boxOf(id); if (px >= b.x && px <= b.x + cw && py >= b.y && py <= b.y + ch) { t = known.has(id) ? `${nm(id)}${ZONES[id]?.lvl ? ` (Lv ${ZONES[id].lvl})` : ''}` : 'Unexplored'; break; } } canvas.title = t; });
  let timer = 0;
  const w = openWindow('worldmap', 'World Map', () => h('div', { class: 'wm' }, h('div', { class: 'wm-main' }, canvas, legend), detail), { wide: true, icon: 'star', onClose: () => clearInterval(timer) });
  draw(); paintDetail(); timer = setInterval(() => { if (document.body.contains(canvas)) draw(); else clearInterval(timer); }, 400); return w;
}
export const closeWorldMap = () => closeWindow('worldmap');
