// Client transports. Both expose the same Net interface:
//   net.send({t,...})  ·  net.on('type', fn)  ·  net.close()
// ONLINE: WebSocket to the Node host.   SOLO: a GameServer running inside this page.
import { GameServer } from '../server/gameserver.js';
import { PROTOCOL } from '../version.js';

export const SOLO_KEY = 'emberfall-solo-v2';

export class Net {
  constructor(mode) { this.mode = mode; this.h = {}; this.closed = false; this.ping = 0; }
  on(t, fn) { (this.h[t] ??= []).push(fn); return this; }
  emit(m) { for (const fn of this.h[m.t] ?? []) fn(m); for (const fn of this.h['*'] ?? []) fn(m); }
  send() {} close() {}
}

// ── waking a sleeping server ────────────────────────────────────────────────
// A free host (Render) puts the server to sleep after ~15 idle minutes and takes up to a minute to boot it again. The old login gave up after 8 s,
// so players had to press "Log in" again and again. Now the page starts waking the server as soon as the title screen shows, keeps retrying for up to
// three minutes in the background, and a login simply waits for that (and goes in the moment the server answers).
const warm = new Map();
export function warmUp(url) {
  let w = warm.get(url);
  if (w && (w.state === 'failed' || (w.state === 'ready' && Date.now() - w.readyAt > 45000))) { warm.delete(url); w = null; }
  if (w) return w;
  w = { state: 'waking', t0: Date.now(), readyAt: 0, tries: 0, done: null, lan: /^ws:/i.test(url) }; warm.set(url, w);   // (a plain ws:// address is a home / LAN world: it answers at once or it is not there, so give up after 25 s; a hosted wss:// one may be asleep for a minute)
  const limit = w.lan ? 25000 : 180000;
  w.done = new Promise((resolve) => {
    const next = () => { if (Date.now() - w.t0 > limit) { w.state = 'failed'; resolve(false); } else setTimeout(attempt, 1000); };
    const attempt = () => {
      w.tries++; let ws, fin = false;
      const t = setTimeout(() => { if (fin) return; fin = true; try { ws.close(); } catch {} next(); }, 9000);
      try { ws = new WebSocket(url); } catch { clearTimeout(t); fin = true; return next(); }
      ws.onopen = () => { if (fin) return; fin = true; clearTimeout(t); w.state = 'ready'; w.readyAt = Date.now(); w.sock = ws; ws.onerror = ws.onclose = () => { if (w.sock === ws) w.sock = null; }; setTimeout(() => { if (w.sock === ws) { w.sock = null; try { ws.close(); } catch {} } }, 40000); resolve(true); };   // (kept open: the login uses this very connection instead of paying for a second handshake)
      ws.onerror = ws.onclose = () => { if (fin) return; fin = true; clearTimeout(t); next(); };
    };
    attempt();
  });
  return w;
}
export const warmSecs = (w) => Math.max(0, Math.round((Date.now() - w.t0) / 1000));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function connectWs(url, login, { onStatus } = {}) {
  let w = warmUp(url), tick = null;
  if (onStatus) { const say = () => { if (w.state === 'waking') onStatus(w.lan ? `Looking for the world… ${warmSecs(w)}s` : `Waking the server… ${warmSecs(w)}s — you will be let in the moment it answers.`); else if (w.state === 'ready') onStatus('Server is up — logging in…'); }; say(); tick = setInterval(say, 500); }
  try {
    if (!(await w.done)) throw new Error(w.lan ? 'Could not find a world at that address. Check the numbers, that the host has started their world, and that you are on the same Wi-Fi / network.' : 'The server did not wake up within 3 minutes. Try again in a moment, or play the Solo world meanwhile.');
    let last;
    for (let i = 0; i < 3; i++) {
      try { return await connectWsOnce(url, login); } catch (e) {
        if (!e.transient) throw e; last = e;
        warm.delete(url); w = warmUp(url); if (onStatus) onStatus('Server went quiet — reconnecting…'); await w.done; await sleep(500);
      }
    }
    throw last;
  } finally { if (tick) clearInterval(tick); }
}

function connectWsOnce(url, login) {
  return new Promise((resolve, reject0) => {
    const reject = (e, transient = false) => { const er = e instanceof Error ? e : new Error(e); er.transient = transient; reject0(er); };
    let ws, pre = warm.get(url)?.sock; if (pre && pre.readyState === 1) { warm.get(url).sock = null; ws = pre; } else { pre = null; try { ws = new WebSocket(url); } catch (e) { return reject(new Error('Could not open a connection: ' + e.message), true); } }
    const net = new Net('online'); let welcomed = false;
    const timer = setTimeout(() => { if (!welcomed) { try { ws.close(); } catch {} reject(new Error('Connection timed out. Is the server running at that address?'), true); } }, 12000);
    net.send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
    net.close = () => { net.closed = true; try { ws.close(); } catch {} };
    const VK = `emberfall-vault-${(() => { try { return new URL(url).host; } catch { return 'x'; } })()}-${String(login.name ?? '').trim().toLowerCase()}`;
    let restore = null; try { restore = JSON.parse(localStorage.getItem(VK) ?? 'null'); } catch { /* none */ }
    if (login.create && restore) { clearTimeout(timer); try { ws.close(); } catch {} return reject(new Error(`A character named ${login.name} is saved in this browser from this server. Creating a new one would overwrite it — use "Log in as existing" (it restores that character), or pick another name.`)); }
    if (login.create) restore = null;
    const sendLogin = () => ws.send(JSON.stringify({ t: 'login', ver: PROTOCOL, ...login, ...(restore ? { restore } : {}) })); ws.onopen = sendLogin; if (pre) { ws.onerror = ws.onclose = null; sendLogin(); }
    let lastIn = Date.now();
    ws.onmessage = (ev) => {
      lastIn = Date.now(); let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'vault') { try { localStorage.setItem(VK, JSON.stringify({ rec: m.rec, sig: m.sig })); } catch { /* quota */ } return; }
      if (!welcomed) {
        if (m.t === 'login.error') { clearTimeout(timer); ws.close(); return reject(new Error(m.error)); }
        if (m.t === 'welcome') {
          if (m.ver !== PROTOCOL) { clearTimeout(timer); try { ws.close(); } catch {} return reject(new Error(`This server runs an ${m.ver === undefined || m.ver < PROTOCOL ? 'older' : 'newer'} version of Emberfall (server v${m.ver ?? '?'}, your file v${PROTOCOL}). The two build the maps differently, so you would be stuck on invisible walls. The server needs the matching update (redeploy it), or use a matching emberfall.html. The Solo world works meanwhile.`)); }
          welcomed = true; clearTimeout(timer); resolve({ net, welcome: m }); return;
        }
      }
      net.emit(m);
    };
    ws.onerror = () => { if (!welcomed) { clearTimeout(timer); reject(new Error('Could not reach the server. Check the address and that it is running.'), true); } };
    ws.onclose = () => { if (welcomed && !net.closed) net.emit({ t: 'disconnected' }); else if (!welcomed) reject(new Error('Connection closed.'), true); };
    // latency probe, and a watchdog: the server talks to a connected player ten times a second, so 15 s of silence means the link is dead even if the socket has not noticed
    const pinger = setInterval(() => { if (ws.readyState !== 1) { clearInterval(pinger); return; } net.send({ t: 'ping', c: performance.now(), rtt: net.ping }); if (welcomed && Date.now() - lastIn > 15000) { clearInterval(pinger); net.closed = true; try { ws.close(); } catch {} net.emit({ t: 'disconnected', msg: 'The connection went quiet.' }); } }, 4000);
    net.on('pong', (m) => { net.ping = Math.round(performance.now() - m.c); });
  });
}

export function loadSolo() { try { const t = localStorage.getItem(SOLO_KEY); return t ? JSON.parse(t) : null; } catch { return null; } }
export function soloCharacters() { const s = loadSolo(); return s ? Object.values(s.players).map((p) => ({ name: p.name, classId: p.classId, level: p.level })) : []; }
export function wipeSolo() { try { localStorage.removeItem(SOLO_KEY); } catch {} }

export function connectLocal({ name, create }) {
  return new Promise((resolve, reject) => {
    const state = loadSolo();
    const srv = new GameServer({ state: state?.v === 2 ? state : null, solo: true });
    const net = new Net('solo');
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const conn = { session: null, send: (m) => { const c = clone(m); queueMicrotask(() => { if (!net.closed) net.emit(c); }); } };
    net.send = (m) => { if (!net.closed) srv.handle(conn, clone(m)); };
    const save = () => { try { localStorage.setItem(SOLO_KEY, JSON.stringify(srv.exportState())); } catch {} };
    // The solo world is lively: a handful of simulated townsfolk stand in for other players' market activity (bots in the market).
    const welcomeHandler = (m) => { if (m.t === 'welcome') { net.h = {}; resolve({ net, welcome: m }); } };
    net.on('welcome', welcomeHandler);
    const res = srv.join(conn, { name, create });
    if (!res.ok) return reject(new Error(res.error));
    const tick = setInterval(() => { try { srv.tick(); } catch (e) { console.error(e); } }, 50);
    const autosave = setInterval(save, 5000);
    const unload = () => save(); window.addEventListener('beforeunload', unload);
    net.close = () => { net.closed = true; clearInterval(tick); clearInterval(autosave); window.removeEventListener('beforeunload', unload); srv.leave(conn); save(); };
    net.ping = 0; net.server = srv;
  });
}
