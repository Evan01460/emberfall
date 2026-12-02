// GEAR PLATE — point at any player (you included) and a small plate names every piece they wear: the item, its metal (in that metal's own colour) and where it goes.
// One DOM element, rewritten only when the hovered player or their outfit changes, so it costs nothing per frame.
import { ITEMS, TIERS, tierOf } from '../data.js';
import { parseLook, LOOK_SLOTS } from '../look.js';
import { THEMES } from './geardesign.js';
import { itemIcon, dataUrl } from './icons.js';

const SLOT_NAME = { head: 'Helm', chest: 'Chest', legs: 'Legs', feet: 'Boots', weapon: 'Weapon', ring: 'Ring', charm: 'Charm' };
let el = null, lastKey = '';
const ensure = () => {
  if (el) return el;
  el = document.createElement('div'); el.id = 'gearplate'; el.style.display = 'none'; document.body.appendChild(el); return el;
};
export function hideGearPlate() { if (el && el.style.display !== 'none') { el.style.display = 'none'; lastKey = ''; } }
// p: the hovered player ({ id, nm?, name?, lk }), sx/sy: pointer position in window pixels
export function showGearPlate(p, sx, sy) {
  const d = ensure(); const key = `${p.id}|${p.lk ?? ''}`;
  if (key !== lastKey) {
    lastKey = key; const look = parseLook(p.lk); let html = `<b class="gp-name">${esc(p.n ?? p.nm ?? 'Adventurer')}</b>`; let n = 0;
    for (const slot of LOOK_SLOTS) {
      const pc = look[slot]; if (!pc) continue; n++;
      const it = ITEMS[pc.id], tk = tierOf(pc.id) ?? 'iron', T = THEMES[tk] ?? THEMES.iron, tn = TIERS.find((x) => x.id === tk)?.name ?? '';
      html += `<div class="gp-row"><img src="${dataUrl(itemIcon(pc.id))}" width="24" height="24" alt=""><span class="gp-sl">${SLOT_NAME[slot]}</span><span class="gp-nm" style="color:${T.acc}">${esc(it?.n ?? pc.id)}</span>${tn && (it?.n ?? "").includes(tn) ? `<span class="gp-t">${esc(tn)}</span>` : ''}</div>`;
    }
    if (!n) html += '<div class="gp-row dim">Nothing equipped</div>';
    d.innerHTML = html;
  }
  d.style.display = 'block';
  const w = d.offsetWidth, h = d.offsetHeight, x = Math.min(innerWidth - w - 8, sx + 18), y = Math.max(8, Math.min(innerHeight - h - 8, sy - h / 2));
  d.style.transform = `translate(${Math.max(8, x)}px,${y}px)`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
