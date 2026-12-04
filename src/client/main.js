// Entry point: login screen → connect (solo or online) → real-time game loop.
import { G } from './state.js';
import { connectPublic } from './p2p.js';
import { dedicatedServer, normalizeServer, pageUrlOf, publicHost } from './config.js';
import { answered } from './ask.js';
import { startTutorial } from './tutorial.js';
import { playCinematic, afterCinematic } from './cinematic.js';
import { HP_SCALE } from '../data.js';
import { prefetch, neighboursOf, START_MAPS } from './prefetch.js';
import { connectWs, connectLocal, soloCharacters, wipeSolo, warmUp, warmSecs } from './net.js';
import { WorldView } from './worldview.js';
import { buildHud, updateHud, updateHotbar, showDeath, hideDeath, setPrompt, minimapCanvas, addChat, showAnnounce, showBossMsg, topLane, showInvite, setPvp, setWar, playerMenu, showWho, openTrade, updateTrade, endTrade, dismissMenu } from './ui.js';
import { sfx, toggleMute, isMuted } from './sfx.js';
import { playTrack, trackFor, stopMusic } from './music.js';
import { startTitleScene } from './title.js';
import { dayPhase, isNight } from '../world.js';
import { openWorldMap } from './worldmap.js';
import { startUpgrade, showUpgradeResult } from './upgradeui.js';
import { openAdventure, onAdvList, onAdvCur, onRecall, paintTracker } from './adventureui.js';
import { openGrowth } from './growthui.js';
import { openCharacter, openWindow, closeWindow, closeAll, refreshWindow, isOpen, topWindow, showDialog, showSecret, showSecretDone, showLegends, showLoot, openWaystone, openRaid, openRaid2, openGraid, openBounty, showLeaderboard, openVendor, openTavern, openCraft, openExchange, updateExchange, startForge, startBrew, showCraftResult, startHaggle, openHelp } from './panels.js';
import { ingest, syncProjectiles, hooks as fxHooks } from './fx.js';
import { h, $, toast, modal } from '../ui-lib.js';
import * as I from './icons.js';
import { CLASSES, BASE_CLASSES, ITEMS, ZONES } from '../data.js';
import { getMap, blockedAt, inSafeZone } from '../world.js';
import { folkPos, folkById } from '../living.js';
import { listen, unlistenAll } from './listeners.js';

const app = $('#app');
let view = null, raf = 0, brewCtl = null, hagCtl = null, lastMini = 0, running = false;
const LS_URL = 'emberfall-server', LS_NAME = 'emberfall-name', LS_NAME_SOLO = 'emberfall-name-solo', LS_NAME_ONLINE = 'emberfall-name-online';   // (the solo world's name is remembered apart from the online account's: they are different accounts)
const lsGet = (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// ── login screen ────────────────────────────────────────────────────────────
function showLogin(notice = '') {
  stopGame(); startTitleScene(); playTrack('title');
  const fromFriend = /^https?:$/.test(location.protocol) && !!location.host && location.host !== 'null' && location.host !== publicHost();   // (this page was opened from a friend's address, so that world is the one to join)
  let mode = fromFriend ? 'server' : ['solo', 'public', 'server'].includes(lsGet('emberfall.mode', 'solo')) ? lsGet('emberfall.mode', 'solo') : 'solo', cls = 'warrior';
  const nameKey = (m) => (m === 'solo' ? LS_NAME_SOLO : LS_NAME_ONLINE);
  const name = h('input', { id: 'login-name', value: lsGet(nameKey(mode), lsGet(LS_NAME, '')), maxlength: 16, placeholder: 'Character name', autocomplete: 'off' });
  const pass = h('input', { id: 'login-pass', type: 'password', placeholder: 'Passphrase (4+ letters)', autocomplete: 'current-password' });
  const pageHosted = fromFriend;                                                       // (its address is already filled in)
  const url = h('input', { id: 'login-url', value: lsGet(LS_URL, pageHosted ? location.host : ''), placeholder: 'e.g. 192.168.1.23', style: { width: '210px' }, spellcheck: false, autocomplete: 'off' });
  const room = h('input', { id: 'login-room', value: lsGet('emberfall.room', 'public'), maxlength: 24, style: { width: '140px' } });
  const err = h('div', { class: 'login-err' }, notice);
  const clsBox = h('div', {}), modeBox = h('div', {}), saved = soloCharacters();
  const paint = () => {
    const card = (c) => { const d = CLASSES[c]; return h('button', { class: `choice ${cls === c ? 'on' : ''}`, onclick: () => { cls = c; paint(); } }, h('div', { class: 'big' }, I.cls(c, 40)), h('b', {}, d.name), h('p', {}, d.role ?? d.desc)); };
    clsBox.replaceChildren(h('h3', {}, 'Fighters — hunt, gather, level'), h('div', { class: 'choice-row' }, ['warrior', 'mage', 'archer'].map(card)), h('h3', {}, 'Trade classes — craft, brew, trade (they hire blades to fight)'), h('div', { class: 'choice-row' }, ['blacksmith', 'alchemist', 'merchant'].map(card)));
    const mb = (id, label) => h('button', { class: `btn ${mode === id ? 'gold' : ''}`, onclick: () => { const was = mode; if (was !== id) { lsSet(nameKey(was), name.value.trim()); mode = id; if (nameKey(was) !== nameKey(id)) name.value = lsGet(nameKey(id), lsGet(LS_NAME, '')); } lsSet('emberfall.mode', id); paint(); warmCurrent(); } }, label);
    pass.style.display = mode === 'solo' ? 'none' : ''; if (ui.row) ui.row.style.display = mode === 'server' ? 'none' : '';                                    // (the solo world has no passphrase: nothing to share)
    const note = (t) => h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '4px', maxWidth: '520px', marginInline: 'auto' } }, t);
    modeBox.replaceChildren(h('div', { class: 'row', style: { justifyContent: 'center', marginBottom: '8px' } }, mb('solo', 'Solo world'), mb('public', 'Online · Public world'), mb('server', 'Online · My own server')),
      mode === 'public' ? h('div', { style: { textAlign: 'center' } }, note('The big shared world, always open. Your name and passphrase are your account: they also work on friends\' servers.'))
      : mode === 'server' ? h('div', { style: { textAlign: 'center' } }, note('Play with friends on your Wi-Fi in a world of your own. Same account as the Public world, but a separate world and economy.'), lanPanel())
      : h('div', { style: { textAlign: 'center' } }, note('Play on your own, even offline. Saved on this device and separate from your online account.')));
  };
  // "My own server": one click to host and play, one click to join a world found on the network. (Typing the host's number still works.)
  const ui = {};                                                                         // (the log-in buttons, made further down: hidden on the server tab, where the panel has its own)
  let lan = null, busy = false, worldsKey = '', worldsTimer = null;                      // lan: { port, addresses } while this app is hosting a world
  const worldsBox = h('div', { style: { marginTop: '6px' } });
  const lanLine = (t) => h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '6px' } }, t);
  const creds = () => { err.textContent = ''; if (name.value.trim().length < 2) { err.textContent = 'Type a name first (2+ letters).'; return false; } if (pass.value.length < 4) { err.textContent = 'Type a passphrase first (4+ letters). It is your account on every online world.'; return false; } return true; };
  const refreshWorlds = async () => {
    const bridge = window.emberfallLan; if (!bridge?.find || lan) return;
    let list = []; try { list = (await bridge.find()) ?? []; } catch { /* none */ }
    const key = JSON.stringify(list); if (key === worldsKey) return; worldsKey = key;
    worldsBox.replaceChildren(...(list.length ? list.map((w) => h('div', { style: { marginTop: '6px' } }, h('button', { class: 'btn primary', style: { padding: '8px 18px' }, onclick: () => { if (busy || !creds()) return; url.value = `${w.host}:${w.port}`; go('auto'); } }, `Join ${w.name}`), h('span', { class: 'dim', style: { fontSize: '11px', marginLeft: '8px' } }, w.host)))
      : [lanLine('Looking for friends\' worlds on your network… (they appear here the moment a friend presses "Host a world & play")')]));
  };
  const startWorlds = () => { clearInterval(worldsTimer); worldsKey = ''; if (!window.emberfallLan?.find) return; refreshWorlds(); worldsTimer = setInterval(() => { if (!worldsBox.isConnected) { clearInterval(worldsTimer); return; } refreshWorlds(); }, 1500); };
  const lanPanel = () => {
    const bridge = window.emberfallLan, rows = [];
    const big = (label, fn, id) => h('button', { class: 'btn primary', id, style: { fontSize: '16px', padding: '10px 26px', marginTop: '8px' }, onclick: () => { if (!busy) fn(); } }, label);
    const addr = h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '8px' } }, h('span', { class: 'dim' }, bridge ? 'Or type a friend\'s address' : 'Friend\'s address'), url);
    if (fromFriend) {                                                                    // opened from a friend's address in a browser: just play
      rows.push(lanLine(`You are joining ${location.host}.`), big('Play', () => { if (creds()) go('auto'); }, 'play-lan'));
    } else if (bridge && lan) {
      const a = lan.addresses[0] ? `${lan.addresses[0]}${lan.port === 8080 ? '' : ':' + lan.port}` : '';
      rows.push(h('div', { class: 'row', style: { justifyContent: 'center', gap: '8px', marginTop: '8px' } }, h('span', { style: { color: '#7ed67e' } }, '● Your world is open.'), h('button', { class: 'btn small ghost', onclick: async () => { try { await bridge.stop(); } catch {} lan = null; url.value = ''; paint(); startWorlds(); } }, 'Stop hosting')),
        big('Play', () => { if (creds()) { url.value = `127.0.0.1:${lan.port}`; go('auto'); } }, 'play-lan'),
        a ? h('div', { style: { marginTop: '8px', textAlign: 'center' } }, h('div', { class: 'dim', style: { fontSize: '12px' } }, 'Your world\'s address (friends type this under "My own server"):'), h('div', { style: { fontSize: '20px', color: '#ffd36a', letterSpacing: '1px', marginTop: '2px', userSelect: 'all' } }, a)) : null,
        lanLine(a ? 'Friends on your network also see your world on their screen automatically. If Windows asks about the firewall, choose Allow.' : 'No network found: only this computer can join.'));
    } else if (bridge) {
      rows.push(big('Host a world & play', async () => {
        if (!creds()) return; busy = true; err.textContent = ''; const b = document.getElementById('host-lan'); if (b) { b.disabled = true; b.textContent = 'Opening your world…'; }
        try { const r = await bridge.start({ name: name.value.trim() }); if (!r?.ok) throw new Error(r?.error || 'Could not start'); lan = { port: r.port, addresses: r.addresses ?? [] }; url.value = `127.0.0.1:${r.port}`; busy = false; await go('auto'); }   // (a failed login leaves the world open and shows the reason)
        catch (er) { busy = false; err.textContent = `Could not host: ${er.message}`; paint(); }
      }, 'host-lan'), h('div', { style: { marginTop: '10px' } }, h('div', { class: 'dim', style: { fontSize: '12px' } }, 'Or join a friend:'), worldsBox), addr);
      startWorlds();
    } else {
      rows.push(addr, big('Join & play', () => { if (creds()) go('auto'); }, 'play-lan'), lanLine('To host a world, use the latest desktop app (or run `npm start` on a computer).'));
    }
    return h('div', {}, ...rows);
  };
  paint();
  // start waking the online server the moment the title screen shows, so it is usually awake by the time you have typed a name
  const status = h('div', { class: 'dim', style: { textAlign: 'center', fontSize: '12px', minHeight: '16px', margin: '2px 0' } });
  let statusTimer = null, lastWarmUrl = '';
  const paintStatus = (url) => {
    clearInterval(statusTimer); if (!url) { status.textContent = ''; return; }
    const say = () => {
      const w = warmUp(url);
      status.textContent = w.lan ? (w.state === 'ready' ? '● Found the world — log in below.' : w.state === 'failed' ? '○ Cannot find a world at that address. Check the numbers and that the host has started it.' : `◌ Looking for the world… ${warmSecs(w)}s`)
        : w.state === 'ready' ? '● Server awake — you can go in right away.' : w.state === 'failed' ? '○ The server is not answering. Solo world always works.' : `◌ Waking the server… ${warmSecs(w)}s — you can log in now and you will be let in as soon as it is up.`;
      status.style.color = w.state === 'ready' ? '#7ed67e' : w.state === 'failed' ? '#e07a7a' : '#e0c070';
    };
    say(); statusTimer = setInterval(() => { if (!status.isConnected) { clearInterval(statusTimer); return; } say(); }, 1000);
  };
  const blocked = (u) => location.protocol === 'https:' && /^ws:/i.test(u) && !/^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(u);   // an https page cannot talk to a plain ws:// address: the browser forbids it
  const warmCurrent = async () => {
    const ded = await dedicatedServer(); if (ded) warmUp(ded);   // always pre-warm the public server, whatever tab is showing
    const u = mode === 'public' ? ded : mode === 'server' ? (blocked(normalizeServer(url.value)) ? '' : normalizeServer(url.value)) : '';
    if (u === lastWarmUrl && statusTimer) return; lastWarmUrl = u; paintStatus(u);
  };
  const go = async (create) => {
    err.textContent = ''; const n = name.value.trim(); if (n.length < 2) { err.textContent = 'Pick a name (2+ letters).'; return; }
    if (mode !== 'solo' && pass.value.length < 4) { err.textContent = 'Passphrase needs at least 4 characters.'; return; }
    if (mode === 'server') {
      const wsUrl = normalizeServer(url.value); if (!wsUrl) { err.textContent = 'Type the host\'s address first (for example 192.168.1.23).'; return; }
      if (blocked(wsUrl)) { err.textContent = `This page is secure (https), so your browser blocks joining a home world from it. Open ${pageUrlOf(wsUrl)} in your browser instead — or use the desktop app.`; return; }
    }
    lsSet(nameKey(mode), n); if (!fromFriend) lsSet('emberfall.mode', mode); busy = true; btns.forEach((b) => (b.disabled = true)); const onStatus = (t) => { status.textContent = t; };
    try {
      let r;
      lastWs = null;
      if (mode === 'solo') r = await connectLocal({ name: n, create: create ? { classId: cls } : null });
      else if (mode === 'public') {
        const login = { name: n, pass: pass.value, create: create ? { classId: cls } : null }, ded = await dedicatedServer();
        r = ded ? await connectWs(ded, login, { onStatus }) : await connectPublic(login); lastWs = ded ? { url: ded, name: n, pass: pass.value } : null;
      }
      else {
        const wsUrl = normalizeServer(url.value); if (!/^127\.|^localhost/i.test(url.value.trim())) lsSet(LS_URL, url.value.trim());
        const attempt = (c) => connectWs(wsUrl, { name: n, pass: pass.value, create: c ? { classId: cls } : null }, { onStatus });
        if (create === 'auto') { try { r = await attempt(false); } catch (e) { if (/No such character|No character with this name/.test(e.message)) r = await attempt(true); else throw e; } }   // (log in if the character exists here, otherwise make it: nobody has to know which)
        else r = await attempt(!!create);
        lastWs = { url: wsUrl, name: n, pass: pass.value };
      }
      enter(r); G.invite = ''; if (lastWs && mode !== 'solo') shareAddress(lastWs.url, mode === 'public').then((a) => { if (G.net === r.net) { G.invite = a; updateHud(); if (a) addChat({ ch: 'system', from: '', text: `Friends join this world with the address ${a} (also shown under the minimap: click it to copy).`, ts: Date.now() }); } });
    } catch (e) { busy = false; err.textContent = e.message; btns.forEach((b) => (b.disabled = false)); warmCurrent(); if (mode === 'server') paint(); }
  };
  url.addEventListener('change', () => { if (mode === 'server') warmCurrent(); });
  window.emberfallLan?.status?.().then((r) => { if (r?.running && !lan) { lan = { port: r.port, addresses: r.addresses ?? [] }; url.value = `127.0.0.1:${r.port}`; paint(); } }).catch(() => {});
  const bNew = h('button', { class: 'btn primary', style: { fontSize: '16px', padding: '10px 26px' }, onclick: () => go(true) }, 'Create character & enter');
  const bLog = h('button', { class: 'btn', style: { padding: '10px 22px' }, onclick: () => go(false) }, 'Log in as existing');
  const btns = [bNew, bLog];
  ui.row = h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '8px', display: mode === 'server' ? 'none' : '' } }, bNew, bLog);
  app.replaceChildren(h('div', { class: 'title' },
    h('h1', {}, 'EMBERFALL'), h('div', { class: 'sub' }, 'A living world of steel, craft and trade — with another world folded inside it.'),
    modeBox, h('div', { class: 'row', style: { justifyContent: 'center', margin: '8px 0' } }, name, h('span', { class: 'dim' }, ''), pass), clsBox,
    status, ui.row, err,
    saved.length ? h('div', { class: 'dim', style: { marginTop: '14px' } }, 'Solo characters on this device: ', saved.map((s) => h('button', { class: 'btn small ghost', onclick: () => { name.value = s.name; mode = 'solo'; paint(); go(false); } }, `${s.name} Lv${s.level}`)), h('button', { class: 'btn small ghost', style: { marginLeft: '8px' }, onclick: () => { if (confirm_('Erase ALL solo characters on this device?')) { wipeSolo(); showLogin(); } } }, 'erase all')) : null));
  warmCurrent();
}
function confirm_(msg) { return window.confirm ? window.confirm(msg) || false : false; }

// ── game ─────────────────────────────────────────────────────────────────────
let lastWs = null, reconnecting = false;                    // the server and login of this session (kept in memory only) so a dropped connection can be restored by itself
// The address a friend types to join the world we are in. A world we joined by its address: that address. A world on this very computer: the number other computers reach it by (asked of the server itself,
// or of the desktop app that started it), since "127.0.0.1" means nothing to a friend.
async function shareAddress(wsUrl, onlyHome = false) {
  let host = '', port = 8080; try { const u = new URL(wsUrl); host = u.hostname; port = +u.port || (u.protocol === 'wss:' ? 443 : 8080); } catch { return ''; }
  if (onlyHome && !(/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || !host.includes('.') || /\.(local|lan|home|internal)$/i.test(host))) return '';   // (the real Public world needs no invitation)
  const fmt = (h, p) => `${h}${p === 8080 || p === 443 ? '' : ':' + p}`;
  if (!/^(127\.|localhost$|\[?::1\]?$|0\.0\.0\.0$)/i.test(host)) return fmt(host, port);
  let list = [], p = port;
  try { const st = await window.emberfallLan?.status?.(); if (st?.running) { list = st.addresses ?? []; p = st.port ?? p; } } catch { /* not the desktop app */ }
  if (!list.length) { try { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2000), r = await fetch(`${pageUrlOf(wsUrl)}/health`, { signal: ctl.signal }); clearTimeout(t); const j = await r.json(); list = j.lan ?? []; p = j.port ?? p; } catch { /* no answer */ } }
  return list[0] ? fmt(list[0], p) : '';
}
function enter({ net, welcome }) {
  document.getElementById('title-scene')?.remove();
  Object.assign(G, { cd: {}, cdMax: {}, zones: [], dead: false, net, mode: net.mode, id: welcome.id, me: welcome.me, map: welcome.map, pos: { x: welcome.x, y: welcome.y }, dir: 'd', moving: false, vis: new Set(welcome.vis), cds: new Set(), dayMs: welcome.dayMs, party: null, inBattle: false, uiBlock: 0, chatFocus: false, gather: null });
  G.players.clear(); G.mobs.clear(); G.cust.clear(); G.bubbles.clear();
  const canvas = h('canvas', { id: 'world' });
  app.replaceChildren(canvas); document.body.classList.add('ingame');
  view = new WorldView(canvas); view.setMap(G.map); setTimeout(() => prefetch(neighboursOf(G.map)), 600);
  view.onPrompt = setPrompt; view.onClickPlayer = (p, e) => playerMenu(p, e);
  buildHud(app, { character: () => openCharacter(), journal: () => openCharacter('journal'), help: openHelp, worldmap: () => openWorldMap(), adventure: () => openAdventure(), recall: () => G.net.send({ t: 'recall' }), leave: leave, escape: () => { const t = topWindow(); if (t) closeWindow(t); }, touchKey: (k, d) => { view.keys[k] = d; }, interact: () => view.interact(), touchAttack: (d) => { view.touchAtk = d; }, touchSkill: (i) => view.useSkill(i), touchDodge: () => view.dodge() });
  G.refresh = refreshWindow; G.openAscend = () => openCharacter('ascend'); G.openGrowth = (tab) => openGrowth({ tab }); G.openTrading = () => openCharacter('trading'); G.reqs = []; G.crafters = []; G.buffs = {}; G.guild = null; G.guildLoaded = false;
  listen(document, 'click', (e) => { if (e.target.closest?.('.btn, .choice, .chat-tab')) sfx('click', 30); });
  wire(net); updateHud(); setTimeout(() => { if (running) startTutorial(G.me); }, 1800);
  for (const m of welcome.mail ?? []) toast(m, 'good');
  toast(`Welcome to ${getMap(G.map).name}. ${G.mode === 'solo' ? '' : 'You are online.'}`);
  zoneBanner(getMap(G.map), ZONES[G.map]); fadeIn();
  running = true; let last = performance.now();
  const frame = (now) => {
    if (!running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    G.serverNow = Date.now(); view.update(dt, now); view.draw();
    if (now - (G.musicAt ?? 0) > 1500) { G.musicAt = now; let boss = false; for (const m of G.mobs.values()) if (m.bo && Math.hypot(m.x - G.pos.x, m.y - G.pos.y) < 14) boss = true; playTrack(trackFor(getMap(G.map), isNight(G.serverNow || Date.now()), boss)); }
    updateHotbar(now); if (now - lastMini > 120) { lastMini = now; view.drawMinimap(minimapCanvas()); updateHud(); }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
function fadeIn() { let f = document.getElementById('fade'); if (!f) { f = h('div', { id: 'fade' }); document.body.append(f); } f.style.transition = 'none'; f.style.opacity = '1'; void f.offsetWidth; f.style.transition = 'opacity .7s steps(7)'; f.style.opacity = '0'; }
function zoneBanner(z, zone) { document.querySelectorAll('.zone-banner').forEach((e) => e.remove()); if (zone?.raid) return; /* (a raid wing announces itself) */ const el = h('div', { class: 'zone-banner' }, h('div', { class: 'zone-banner-t' }, z.name), h('div', { class: 'zone-banner-s' }, zone?.safe ? 'A safe haven' : zone?.lvl ? `Recommended level ${zone.lvl}+` : '')); topLane().append(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3600); }
function stopGame() { unlistenAll(); running = false; cancelAnimationFrame(raf); closeAll(); document.body.classList.remove('ingame'); document.querySelectorAll('.battle,.ctx,#hud,.zone-banner,#fade').forEach((e) => e.remove()); playTrack('title'); G.net?.close?.(); G.net = null; }
function leave() { stopGame(); showLogin(); }

// the help-request tracker: whom you are helping, what to do next, how long is left and which way to go
function updateHelpTracker() {
  let el = document.getElementById('ev-tracker'); if (!G.hq) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'ev-tracker'; el.className = 'help-tracker'; }
  if (el.parentNode !== topLane()) topLane().append(el);
  const h = G.hq, dirTo = (x, y) => { const dx = x - G.pos.x, dy = y - G.pos.y, a = Math.atan2(dy, dx), names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']; return `${names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]}, ${Math.round(Math.hypot(dx, dy))} tiles`; };
  el.style.display = 'block'; el.innerHTML = ''; const mm = Math.floor(h.left / 60), ss = String(h.left % 60).padStart(2, '0'), t = document.createElement('div'), o = document.createElement('div');
  t.className = 'ht'; t.textContent = `${h.ti}  ${mm}:${ss}`; o.textContent = h.ob + (h.x != null && h.map === G.map ? `  [${dirTo(h.x, h.y)}]` : h.map !== G.map ? '  [in another region]' : ''); el.append(t, o);
}
function wire(net) {
  fxHooks.bossmsg = showBossMsg;
  net.on('ev', (m) => ingest(m.ev));   // combat effects arrive the moment they happen (not with the next snapshot)
  net.on('snap', (m) => {
    const seen = new Set();
    for (const p of m.players) { seen.add(p.id); const o = G.players.get(p.id); if (o) Object.assign(o, p); else G.players.set(p.id, { ...p }); }
    for (const id of [...G.players.keys()]) if (!seen.has(id)) G.players.delete(id);
    const ms = new Set();
    for (const p of m.mobs) { const o = G.mobs.get(p.id); if (o) { ms.add(p.id); /* what is only sometimes present is off unless it arrives again */ o.rr = o.fa = o.lp = o.lh = o.dh = o.lx = o.ly = undefined; Object.assign(o, p); } else if (p.k) { ms.add(p.id); G.mobs.set(p.id, { ...p }); } }          // (an entry that only carries what changes is useless until its first full one arrives: skipped)
    for (const id of [...G.mobs.keys()]) if (!ms.has(id)) G.mobs.delete(id);
    G.cust.clear(); for (const c of m.cust) G.cust.set(c.id, c); G.actors = m.ac ?? []; G.hmarks = new Map(m.hp ?? []); if (m.hq !== undefined) { G.hq = m.hq; updateHelpTracker(); }
    G.cds = new Set(m.cds); G.zones = m.zones ?? []; G.haz = m.hz ?? []; G.pz = m.pz ?? []; G.snapNow = m.now; G.snapAt = performance.now(); syncProjectiles(m.projs ?? []); ingest(m.ev); G.guarding = !!G.players.get(G.id)?.gd;
  });
  net.on('me', (m) => {
    G.me = m.me; updateHud();
    // re-render open windows with fresh inventory, but never while the player is typing in one
    const typing = document.activeElement?.closest?.('.win-body') && /INPUT|SELECT/.test(document.activeElement.tagName);
    if (!typing) for (const w of ['character', 'craft', 'vendor', 'trade', 'exchange', 'growth']) if (isOpen(w)) refreshWindow(w);
  });
  net.on('correct', (m) => { G.pos.x = m.x; G.pos.y = m.y; });
  net.on('map', (m) => {
    closeAll(); G.map = m.id; G.pos = { x: m.x, y: m.y }; G.vis = new Set(m.vis); G.players.clear(); G.mobs.clear(); G.cust.clear(); G.actors = []; G.hmarks = new Map(); G.hq = null; updateHelpTracker(); G.gather = null;
    G.haz = []; G.pz = []; view.setMap(m.id); setTimeout(() => prefetch(neighboursOf(m.id)), 400); fadeIn(); const z = getMap(m.id); zoneBanner(z, ZONES[m.id]); toast(`${z.name}${ZONES[m.id]?.lvl ? ` — recommended Lv ${ZONES[m.id].lvl}+` : ''}`, z.theme === 'hollow' ? 'secret' : '');
  });
  net.on('vis', (m) => { G.vis = new Set(m.vis); });
  net.on('toast', (m) => { toast(m.msg, m.kind); if (m.kind === 'secret') sfx('secret', 400); else if (m.kind === 'good') sfx('pickup', 200); });
  net.on('chat', addChat);
  net.on('invite', showInvite);
  net.on('party', (m) => { G.party = m.party; updateHud(); if (m.party) toast('Party updated.'); });
  net.on('who', showWho);
  net.on('trade.state', (m) => (isOpen('trade') ? updateTrade(m) : openTrade(m)));
  net.on('trade.end', endTrade);
  net.on('ui', (m) => {
    switch (m.panel) {
      case 'craft': return openCraft(m.family);
      case 'exchange': return openExchange(m.view);
      case 'vendor': return openVendor(m);
      case 'tavern': return openTavern();
      case 'waystone': return openWaystone(m);
      case 'raid': return openRaid(m);
      case 'raid2': return openRaid2(m);
      case 'graid': return openGraid(m);
      case 'bounty': return openBounty(m);
      case 'trainer': return openGrowth(m);
      case 'dialog': return showDialog(m);
      case 'secret': return showSecret(m);
      default: return undefined;
    }
  });
  net.on('market', (m) => updateExchange(m.view));
  net.on('cine', (m) => { closeAll(); playCinematic(m); });
  net.on('secret.done', (m) => afterCinematic(() => { sfx('secret', 400); showSecretDone(m); }));
  net.on('gather.begin', (m) => { G.gather = { id: m.id, start: performance.now(), ms: m.ms }; });
  net.on('gather.cancel', () => { G.gather = null; });
  net.on('gather.done', (m) => { sfx('pickup', 100); G.gather = null; toast(`+ ${Object.entries(m.found).map(([id, n]) => `${n}× ${ITEMS[id].n}`).join(', ')}`, 'good'); });
  net.on('craft.ticket', (m) => { if (m.kind === 'forge') startForge(m); else brewCtl = startBrew(m); });
  net.on('brew.state', (m) => brewCtl?.state(m.b));
  net.on('craft.result', (m) => { sfx(m.burst ? 'boom' : 'levelup', 200); showCraftResult(m, brewCtl); brewCtl = null; });
  net.on('haggle.state', (m) => { hagCtl = startHaggle(m); });
  net.on('haggle.round', (m) => hagCtl?.round(m));
  net.on('haggle.done', (m) => { if (hagCtl) hagCtl.done(m); else toast(m.msg); hagCtl = null; });
  net.on('dash', (m) => view.startDash(m.x, m.y, m.ms));
  net.on('hurt', (m) => { view.shake = Math.min(0.35, 0.1 + m.v / (150 * HP_SCALE)); view.hurtFlash = 0.35; });
  net.on('nomana', () => { G.flashMana = performance.now(); toast('Not enough mana.', 'bad'); });
  net.on('cd', (m) => { G.cd[m.k] = performance.now() + m.ms; G.cdMax[m.k] = m.ms; });
  net.on('died', (m) => { sfx('death'); showDeath(m); closeAll(); view.shake = 0.5; });
  net.on('respawned', () => { hideDeath(); toast('You wake in Lanternfall.'); });
  net.on('loot', (m) => { sfx(m.levelUps?.length ? 'levelup' : 'coin', 120); const parts = [`+${m.xp} XP`, `+${m.gold}g`, ...Object.entries(m.drops).map(([id, n]) => `${n}× ${ITEMS[id].n}`)]; toast(`${m.boss ? 'BOSS DOWN! ' : ''}${parts.join(' - ')}`, m.boss ? 'secret' : 'good'); if (m.levelUps.length) { toast(`* LEVEL UP → ${m.levelUps.at(-1)}! You are fully restored.`, 'good'); view.flash = 0.4; } });
  net.on('enchanted', () => sfx('anvil'));
  net.on('chest', (m) => showLoot(m));
  net.on('buff', (m) => { G.buffs ??= {}; G.buffs[m.id] = performance.now() + m.ms; });
  net.on('announce', (m) => { sfx('roar', 500); showAnnounce(m); });
  net.on('legends', (m) => { answered('legends'); try { showLegends(Array.isArray(m.list) ? m.list : []); } catch (e) { console.error(e); toast('Could not show the Hall of Legends.', 'bad'); } });
  net.on('leaderboard', (m) => {
    answered('leaderboard');
    try {   // a host running an older build sends {title: rows}; show it too instead of failing
      const boards = Array.isArray(m.boards) ? m.boards : Object.entries(m.boards ?? {}).map(([title, rows]) => ({ id: title, group: 'Deeds', title, unit: '', rows }));
      showLeaderboard(boards);
    } catch (e) { console.error(e); toast('Could not show the leaderboards.', 'bad'); }
  });
  net.on('guild', (m) => { G.guild = m.guild; setWar(m.guild); if (isOpen('character')) refreshWindow('character'); });
  net.on('pvp', (m) => { G.pvp = m.on; setPvp(m.on); });
  net.on('reqs', (m) => { G.reqs = m.list ?? []; if (isOpen('character')) refreshWindow('character'); });
  net.on('adv', onAdvList); net.on('adv.cur', onAdvCur); net.on('recall', onRecall);
  net.on('upgs', (m) => { G.upgs = m.list ?? []; if (isOpen('character')) refreshWindow('character'); });
  net.on('upgrade.info', (m) => { G.upInfo = { ...m.info, smith: m.smith, myLvl: m.myLvl, bonus: m.bonus, crit: m.crit, imbue: m.imbue }; G.upInfoCb?.(G.upInfo); if (isOpen('character')) refreshWindow('character'); });
  net.on('upgrade.ticket', (m) => startUpgrade(m));
  net.on('upgrade.result', (m) => { showUpgradeResult(m); updateHud(); });
  net.on('upgrade.cancelled', () => closeWindow('upgrade'));
  net.on('crafters', (m) => { G.crafters = m.list ?? []; if (isOpen('character')) refreshWindow('character'); });
  net.on('searching', () => { view.searchFx = performance.now(); });
  net.on('search', () => { toast('You search the area. Nothing here.'); });
  net.on('ascended', () => { view.flash = 0.6; });
  net.on('duel', (m) => { if (m.on) toast(`Duel with ${m.foe} - first to fall loses!`, 'secret'); else toast(m.won ? 'You won the duel!' : 'The duel is over.', m.won ? 'good' : ''); });
  net.on('kicked', (m) => { leaveWith(m.msg); });
  net.on('disconnected', (m) => { running = false; if (lastWs && !reconnecting) return autoReconnect(m.msg); modal([h('h2', {}, 'Connection lost'), h('p', { class: 'dim' }, m.msg ?? 'The server closed the connection. Your character is saved on the server.'), h('button', { class: 'btn gold', onclick: () => location.reload() }, 'Reconnect')], { closable: false }); });
}
// A dropped connection (a phone changing network, the free host restarting, a hiccup) is not the end of the session: keep trying to get back in, quietly, and land
// in the same place. The character lives on the server, so logging in again with the same name resumes it (and replaces the dead session).
async function autoReconnect(why) {
  reconnecting = true; const say = h('p', { class: 'dim' }, why ?? 'The connection dropped.'), box = modal([h('h2', {}, 'Reconnecting…'), say, h('div', { class: 'row', style: { justifyContent: 'center' } }, h('button', { class: 'btn ghost', onclick: () => { giveUp = true; location.reload(); } }, 'Give up'))], { closable: false });
  let giveUp = false; const t0 = Date.now();
  for (let i = 1; !giveUp && Date.now() - t0 < 5 * 60000; i++) {
    say.textContent = `Connection lost — trying to get back in (attempt ${i})…`;
    try { const r = await connectWs(lastWs.url, { name: lastWs.name, pass: lastWs.pass, create: null }, { onStatus: (t) => { say.textContent = t; } }); reconnecting = false; box.close(); stopGame(); enter(r); toast('Reconnected.', 'good'); return; }
    catch (e) { if (/Wrong passphrase|No such character|older version|newer version/.test(e.message)) { say.textContent = e.message; reconnecting = false; lastWs = null; setTimeout(() => { box.close(); leaveWith(e.message); }, 2500); return; } await new Promise((r2) => setTimeout(r2, Math.min(4000, 700 * i))); }
  }
  reconnecting = false; box.close(); leaveWith('Could not get back in. Log in again to continue.');
}
function leaveWith(msg) { stopGame(); showLogin(msg); }

showLogin(); setTimeout(() => prefetch(START_MAPS), 250);
import { RAIDS as __RAIDS } from '../raids.js';
import { ENEMIES as __EN, MOVES as __MV } from '../data.js';
window.__W = { getMap, blockedAt, inSafeZone, folkPos, folkById, RAIDS: __RAIDS, ENEMIES: __EN, MOVES: __MV };
window.__hl = { G, get view() { return view; }, leave };
