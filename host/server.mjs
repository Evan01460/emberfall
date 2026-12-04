// Online host: serves the game over HTTP and runs the shared world over WebSocket.
//   npm start                 → http://localhost:8080  (PORT env to change)
// State is saved to ./data/world.json (autosave + on shutdown). Accounts live in ./data/accounts.json.
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, statSync, createReadStream } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';
import { scryptSync, randomBytes, timingSafeEqual, createHmac, createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { GameServer } from '../src/server/gameserver.js';
import { PROTOCOL } from '../src/version.js';
import { WORLD_POS } from '../src/world.js';
import { installRestored, heldFor, applyHeld } from '../src/server/restore.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = +(process.env.PORT || 8080);
const DATA = resolve(process.env.DATA_DIR || join(ROOT, 'data'));
mkdirSync(DATA, { recursive: true });
const WORLD_FILE = join(DATA, 'world.json'), ACC_FILE = join(DATA, 'accounts.json');

const readJson = (f) => { try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch (e) { console.error('could not read', f, e.message); return null; } };
const writeJson = (f, o) => { const tmp = f + '.tmp'; writeFileSync(tmp, JSON.stringify(o)); renameSync(tmp, f); };

// ── optional off-site backup (a GitHub Gist) ─────────────────────────────────────────────────────────────────────────────────
// Free hosts wipe the disk on every restart. Set BACKUP_GIST_ID (a secret gist you created) and BACKUP_GITHUB_TOKEN (a token with the
// "gist" scope) and the whole world — market listings, orders, guilds, accounts — is saved to that gist every ~90 s and on shutdown,
// and restored automatically when the server starts with an empty disk.
const GIST_ID = process.env.BACKUP_GIST_ID, GIST_TOKEN = process.env.BACKUP_GITHUB_TOKEN, GITHUB_API = process.env.GITHUB_API || 'https://api.github.com';
const gh = async (path, opts = {}) => { const r = await fetch(GITHUB_API + path, { ...opts, headers: { authorization: `Bearer ${GIST_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'emberfall-server', 'content-type': 'application/json' } }); if (!r.ok) throw new Error(`GitHub answered ${r.status}`); return r.json(); };
// What happened at start-up, for /health: 'off' (no backup configured), 'disk' (the disk already had the world), 'restored', 'empty' (the gist has nothing yet) or 'failed'.
let backupState = GIST_ID && GIST_TOKEN ? 'disk' : 'off', remoteHadData = false;
if (GIST_ID && GIST_TOKEN && !existsSync(WORLD_FILE)) {
  // A world that cannot be read back must never be replaced by an empty one (the next backup would overwrite the good copy). So: try several times, and if GitHub still will not answer,
  // do NOT start (the host restarts the server and tries again) rather than serve, and then back up, an empty world.
  let last = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try { const g = await gh(`/gists/${GIST_ID}`); let n = 0; for (const name of ['world.json', 'accounts.json']) { const f = g.files?.[name]; if (!f) continue; const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content; if (!text) continue;
        let obj; try { obj = JSON.parse(text); } catch { if (text.trim().length < 40) continue; throw new Error(`${name} in the gist is not valid JSON`); }   // (a short non-JSON note is a placeholder; a long one is damage, and we refuse to start over it)
        if (name === 'world.json' ? !(obj && typeof obj === 'object' && obj.players && typeof obj.players === 'object') : !(obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length)) continue;   // an empty placeholder such as {} is not a saved world
        writeFileSync(join(DATA, name), text); n++; } remoteHadData = n > 0; backupState = n ? 'restored' : 'empty'; console.log(n ? 'Restored the world from the gist backup' : 'The gist backup is empty — starting fresh'); last = null; break; }
    catch (e) { last = e; console.error(`Could not restore from the gist backup (try ${attempt}/6):`, e.message); await new Promise((r) => setTimeout(r, +(process.env.BACKUP_RETRY_MS || 4000) * attempt)); }
  }
  if (last) { backupState = 'failed'; console.error('REFUSING TO START: the backup is configured but cannot be read, and an empty world would overwrite it. Fix BACKUP_GIST_ID / BACKUP_GITHUB_TOKEN (or GitHub being down) and restart. Set BACKUP_ALLOW_EMPTY_START=1 to start anyway.'); if (!process.env.BACKUP_ALLOW_EMPTY_START) process.exit(1); }
}
const state = readJson(WORLD_FILE);
const accounts = Object.assign(Object.create(null), readJson(ACC_FILE) ?? {});   // (no prototype: a name such as __proto__ is then just a name)
const game = new GameServer({ state: state?.v === 2 && state.players ? state : null });
console.log(state?.v === 2 && state.players ? `Loaded world: ${Object.keys(state.players).length} characters` : 'Fresh world created');

// ── the vault ───────────────────────────────────────────────────────────────
// On free hosting the disk is wiped whenever the server sleeps or is redeployed. So every player's browser also keeps a copy of their
// own character, SIGNED by this server (HMAC with VAULT_SECRET, which must stay the same between restarts — on Render it is generated once
// by render.yaml). If the world was wiped, the signed copy brings the character back; nobody can forge or edit one.
const SECRET_FILE = join(DATA, 'vault.key');
const VAULT_SECRET = process.env.VAULT_SECRET || (existsSync(SECRET_FILE) ? readFileSync(SECRET_FILE, 'utf8') : (() => { const k = randomBytes(32).toString('hex'); try { writeFileSync(SECRET_FILE, k); } catch {} return k; })());
if (!process.env.VAULT_SECRET) console.warn('VAULT_SECRET is not set: characters saved in players\' browsers only survive a wipe if this disk (data/vault.key) survives. Set VAULT_SECRET to a long random string on free hosting.');
const sign = (s) => createHmac('sha256', VAULT_SECRET).update(s).digest('hex');
const vaultFor = (S) => { game.syncRecord(S); const rec = JSON.stringify({ v: 2, name: S.P.name, acc: accounts[S.P.name.toLowerCase()] ?? null, P: S.P, held: heldFor(game, S.P), ts: Date.now() }); return { rec, sig: sign(rec) }; };
function restoreFromVault(name, pass, v) {
  try {
    if (!v || typeof v.rec !== 'string' || typeof v.sig !== 'string') return false;
    const a = Buffer.from(sign(v.rec)), b = Buffer.from(v.sig); if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const r = JSON.parse(v.rec); if (!(r.v === 1 || r.v === 2) || String(r.name).toLowerCase() !== name.toLowerCase() || !r.acc) return false;
    if (!timingSafeEqual(hash(pass, Buffer.from(r.acc.salt, 'hex')), Buffer.from(r.acc.hash, 'hex'))) return false;
    const P = installRestored(game, r.P); if (!P) return false; applyHeld(P, r.held);
    accounts[name.toLowerCase()] = r.acc; writeJson(ACC_FILE, accounts); return true;
  } catch { return false; }
}

// ── accounts ─────────────────────────────────────────────────────────────────
// ONE name + passphrase works on the Public world and on every LAN / own server, but each world keeps its own characters, economy and monsters. The Public world is the
// authority: a server started with ACCOUNT_AUTHORITY=<public address> (the desktop app's "host a world" does this) asks it whether a name + passphrase is right, and
// registers new accounts there. If the authority cannot be reached it falls back to its own list, so a LAN party never depends on the internet.
// (The solo world has no account at all: it lives in the player's browser.)
const hash = (pass, salt) => scryptSync(String(pass), salt, 32);
const sameHash = (acc, pass) => { try { return timingSafeEqual(hash(pass, Buffer.from(acc.salt, 'hex')), Buffer.from(acc.hash, 'hex')); } catch { return false; } };
const setAccount = (key, pass) => { const salt = randomBytes(16); accounts[key] = { salt: salt.toString('hex'), hash: hash(pass, salt).toString('hex') }; writeJson(ACC_FILE, accounts); };
const NO_CHAR = 'No character with this name in this world yet. Press "Create character & enter" (your name and passphrase carry over).';
// → { error } or { error: null, fresh } (fresh: the account was created by this very check, so a failed join can take it back)
function checkLocal(name, pass, create) {
  const key = name.toLowerCase(), acc = accounts[key], hasChar = game.byName.has(key);
  if (create) {
    if (hasChar) return { error: 'That name is taken.' };
    if (acc) return sameHash(acc, pass) ? { error: null, fresh: false } : { error: 'That name is taken.' };   // an account that has no character in this world yet (made on the Public world or another server): its owner may create one here
    setAccount(key, pass); return { error: null, fresh: true };
  }
  if (!acc) return { error: 'No such character. Check the name, or create one.' };
  if (!sameHash(acc, pass)) return { error: 'Wrong passphrase.' };
  return hasChar ? { error: null, fresh: false } : { error: NO_CHAR };
}
const rawAuthority = (process.env.ACCOUNT_AUTHORITY || '').trim().replace(/\/+$/, '');
const AUTHORITY = process.env.RENDER || /^(none|self|off)$/i.test(rawAuthority) || !/^https?:\/\//.test(rawAuthority) ? '' : rawAuthority;   // (the Public world itself, on Render, is the authority: it asks nobody)
async function askAuthority(name, pass, register) {
  try {
    const r = await fetch(`${AUTHORITY}/account`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pass, register: !!register }), signal: AbortSignal.timeout(+(process.env.AUTHORITY_TIMEOUT_MS || 3000)) });
    const j = await r.json(); if (r.ok && j && ['match', 'wrong', 'none', 'created'].includes(j.state)) return j;
  } catch { /* asleep, offline, or too slow: the local list decides */ }
  return { state: 'down' };
}
async function checkAccount(name, pass, create) {
  if (!AUTHORITY) return checkLocal(name, pass, create);
  const key = name.toLowerCase(), loc = accounts[key];
  // A player this server already knows, with the right passphrase, goes straight in: nobody waits for the Public server on every login. (Their account is quietly made sure of there, in the background.)
  if (loc && sameHash(loc, pass)) { const r = checkLocal(name, pass, create); if (!r.error) askAuthority(name, pass, true); return r; }
  const a = await askAuthority(name, pass, false);
  if (a.state === 'wrong') return loc && sameHash(loc, pass) ? checkLocal(name, pass, create) : { error: 'That name already has a different passphrase on the Public world. Use that passphrase here too.' };   // (a character made here with its own passphrase stays protected by it)
  if (a.state === 'match') {
    if (loc && !sameHash(loc, pass)) { if (game.byName.has(key)) return { error: 'A character with that name already exists on this server with another passphrase.' }; }
    if (!loc || !sameHash(loc, pass)) setAccount(key, pass);   // the shared account becomes this server's account too
    return checkLocal(name, pass, create);
  }
  const r = checkLocal(name, pass, create);                                          // 'none' (new to the Public world) or 'down'
  if (!r.error && a.state === 'none') askAuthority(name, pass, true);                // make it a shared account (not waited for)
  return r;
}

// ── HTTP (static) ────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PAGE = process.env.PAGE_FILE ? resolve(process.env.PAGE_FILE) : join(ROOT, 'dist', 'emberfall.html');   // (PAGE_FILE: the desktop app hosting a LAN world serves the game file it already has)
const SERVER_BUNDLE = join(ROOT, 'dist', 'emberfall-server.mjs');
// The page is the self-contained bundle (the game imports npm packages, so the raw source files cannot run in a browser as-is).
// Build it on first start if it is missing.
if (!existsSync(PAGE)) {
  const BUILD_SCRIPT = '../build.mjs';   // (kept in a variable so the single-file server bundle does not try to pull the build tool into itself)
  try { const cwd = process.cwd(); process.chdir(ROOT); await import(BUILD_SCRIPT); process.chdir(cwd); console.log('Built dist/emberfall.html'); }
  catch (e) { console.error('Could not build the game page. Run `npm install && npm run build` first.', e.message); process.exit(1); }
}
// The game page this server hands out, with THIS server's address written into it (a copy that lives on a player's computer, such as the desktop app's, has no web address of its own to
// find the world by). The address comes from PUBLIC_URL, or from Render's own RENDER_EXTERNAL_URL, else from the request. The fingerprint at /version.json is of exactly these bytes.
let pageCache = null;
function servedPage(req) {
  const st = statSync(PAGE), base = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || (req?.headers?.host ? `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}` : '');
  const ws = base ? `${/^https:/.test(base) ? 'wss' : 'ws'}://${base.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/ws` : '';
  if (pageCache && pageCache.mtime === st.mtimeMs && pageCache.ws === ws) return pageCache;
  let buf = readFileSync(PAGE); if (ws) buf = Buffer.from(buf.toString('utf8').replace('<head>', () => `<head><script>window.__EMBERFALL_WS__=${JSON.stringify(ws)}</script>`), 'utf8');
  return (pageCache = { mtime: st.mtimeMs, ws, buf, build: createHash('sha256').update(buf).digest('hex') });
}

// the one-file server program (dist/emberfall-server.mjs, made by build.mjs) and its fingerprint
let bundleCache = null;
function serverBundle() {
  try { const st = statSync(SERVER_BUNDLE); if (bundleCache && bundleCache.mtime === st.mtimeMs) return bundleCache; const buf = readFileSync(SERVER_BUNDLE); return (bundleCache = { mtime: st.mtimeMs, buf, build: createHash('sha256').update(buf).digest('hex') }); } catch { return null; }
}
// POST /account  { name, pass, register? }  →  { state: 'match' | 'wrong' | 'none' | 'created' }
const acctTries = new Map();   // per address: how many checks in the last minute, and how many were wrong
setInterval(() => acctTries.clear(), 60000).unref?.();
function accountCheck(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').toString().split(',')[0].trim();
  const say = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  const t = acctTries.get(ip) ?? { n: 0, bad: 0 }; acctTries.set(ip, t);
  if (++t.n > 90 || t.bad > 12) return say(429, { error: 'slow down' });
  let body = '', dead = false;
  req.on('data', (c) => { body += c; if (body.length > 2048 && !dead) { dead = true; say(413, { error: 'too big' }); req.destroy(); } });
  req.on('end', () => {
    if (dead) return;
    let m; try { m = JSON.parse(body); } catch { return say(400, { error: 'bad request' }); }
    const name = String(m?.name ?? '').replace(/[^\w \-'.]/g, '').trim().slice(0, 16), pass = String(m?.pass ?? ''), key = name.toLowerCase();
    if (name.length < 2 || pass.length < 4) return say(400, { error: 'bad name or passphrase' });
    const acc = accounts[key];
    if (acc) { const ok = sameHash(acc, pass); if (!ok) t.bad++; return say(200, { state: ok ? 'match' : 'wrong' }); }
    if (game.byName.has(key)) { t.bad++; return say(200, { state: 'wrong' }); }              // a character that has no account record: never hand it to a stranger
    if (m.register) { setAccount(key, pass); return say(200, { state: 'created' }); }
    say(200, { state: 'none' });
  });
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end(JSON.stringify({ ok: true, players: game.sessions.size, online: game.sessions.size, dropped: droppedSnaps, characters: game.players.size, accounts: Object.keys(accounts).length, backup: backupState, day: game.markets.main.day, uptime: Math.round(process.uptime()), authority: AUTHORITY ? 'remote' : 'self', lan: lanAddresses(), port: PORT, perf: { ...(perf.last ?? {}), saveMs: perf.saveMs, saveKB: Math.round(perf.saveBytes / 1024), regionsReady: perf.warm, regionsTotal: Object.keys(WORLD_POS).length, regionsMs: perf.warmMs } })); }
  // what the desktop app asks before it starts: the protocol and the fingerprint of the game file this server hands out. A different fingerprint means a new version: the app downloads it by itself.
  if (url.pathname === '/version.json') { try { const pg = servedPage(); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ game: 'emberfall', protocol: PROTOCOL, build: pg.build, bytes: pg.buf.length, ...(serverBundle() ? { server: serverBundle().build } : {}) })); } catch { res.writeHead(503); return res.end('game file missing'); } }
  if (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/emberfall.html') { try { const pg = servedPage(req); res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' }); return res.end(pg.buf); } catch { res.writeHead(503); return res.end('game file missing'); } }
  // the server program itself, as one file: the desktop app downloads it so "host a world" always runs the same version as the game file it shows
  if (url.pathname === '/lan-server.mjs') { const b = serverBundle(); if (!b) { res.writeHead(404); return res.end('not available'); } res.writeHead(200, { 'content-type': MIME['.mjs'], 'cache-control': 'no-cache' }); return res.end(b.buf); }
  // the shared account: another server (a LAN world) asks whether a name + passphrase is right. Only the Public world answers; it never tells which half was wrong beyond "no such / wrong".
  if (url.pathname === '/account' && req.method === 'POST' && !AUTHORITY) return accountCheck(req, res);
  res.writeHead(404); res.end('not found');
});

// ── WebSocket ────────────────────────────────────────────────────────────────
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });   // a login may carry the player's signed character copy
const perIp = new Map(); let droppedSnaps = 0;
wss.on('connection', (ws, req) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').toString().split(',')[0].trim();
  if ((perIp.get(ip) ?? 0) >= 8) { ws.close(1013, 'too many connections'); return; }
  perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  // Everything goes out through one door. A snapshot (the world, ten times a second) is dropped rather than queued if this player's connection is backed up, so a slow
  // phone falls a little behind instead of making the server hold ever more data for it; one that is hopelessly behind is cut loose and can reconnect.
  const out = (str, droppable) => { if (ws.readyState !== 1) return; const q = ws.bufferedAmount; if (q > 6 * 1024 * 1024) { try { ws.terminate(); } catch {} return; } if (droppable && q > 256 * 1024) { droppedSnaps++; return; } try { ws.send(str, () => {}); } catch {} };
  const conn = { session: null, send(o) { out(JSON.stringify(o), false); }, raw(str) { out(str, true); } };
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  let loginTries = 0, logging = false;
  ws.on('message', async (raw) => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!conn.session) {
      if (msg.t !== 'login' || logging) return;
      if (++loginTries > 8) { ws.close(1008, 'too many attempts'); return; }
      if (msg.ver !== PROTOCOL) return conn.send({ t: 'login.error', error: `This server runs Emberfall v${PROTOCOL} but your game file is ${msg.ver === undefined ? 'older' : 'v' + msg.ver}. Their maps differ, so please download the latest emberfall.html.` });
      const name = String(msg.name ?? '').replace(/[^\w \-'.]/g, '').trim().slice(0, 16), pass = String(msg.pass ?? '');
      if (pass.length < 4) return conn.send({ t: 'login.error', error: 'Passphrase needs at least 4 characters.' });
      if (name.length < 2) return conn.send({ t: 'login.error', error: 'Names need at least 2 letters.' });
      logging = true;
      try {
        if (!msg.create && msg.restore && !game.byName.has(name.toLowerCase())) { if (restoreFromVault(name, pass, msg.restore)) console.log('Restored', name, 'from its signed vault copy'); }
        const chk = await checkAccount(name, pass, !!msg.create);
        if (ws.readyState !== 1) { if (chk.fresh) { delete accounts[name.toLowerCase()]; writeJson(ACC_FILE, accounts); } return; }   // (they gave up while the shared account was being checked)
        if (chk.error) return conn.send({ t: 'login.error', error: chk.error });
        const r = game.join(conn, { name, create: msg.create ? { classId: msg.create.classId } : null });
        if (r.ok) { if (msg.create) save(); const S0 = conn.session; if (S0) conn.send({ t: 'vault', ...vaultFor(S0) }); }   // a brand-new character is on disk at once, and the player's own signed copy goes out straight away (not 20 s later)
        if (!r.ok) { if (chk.fresh) { delete accounts[name.toLowerCase()]; writeJson(ACC_FILE, accounts); } conn.send({ t: 'login.error', error: r.error }); }
      } catch (e) { console.error('login failed', e); try { conn.send({ t: 'login.error', error: 'Something went wrong on the server. Try again.' }); } catch {} }
      finally { logging = false; }
      return;
    }
    game.handle(conn, msg);
  });
  ws.on('close', () => { perIp.set(ip, Math.max(0, (perIp.get(ip) ?? 1) - 1)); game.leave(conn); });
  ws.on('error', () => {});
});

// ── heartbeat: drop dead sockets so their characters leave the world ──
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch {} } }, 30000);

// ── loops & persistence ──────────────────────────────────────────────────────
// The world's heartbeat: every 50 ms, but never stacked up behind itself (a slow tick pushes the next one back instead of queueing another), and one bad tick can not stop the world.
let slowTicks = 0;
// What /health reports about how the server is keeping up (measured over the last full minute): the time a tick takes, how late the event loop runs (everything waits when it is late, which is what a player feels as lag),
// and what the last save cost. A free Render instance has a fraction of a CPU, so anything long and synchronous shows up here at once.
const loopLag = monitorEventLoopDelay({ resolution: 10 }); loopLag.enable();
const perf = { win: { tickSum: 0, ticks: 0, tickMax: 0 }, last: null, saveMs: 0, saveBytes: 0, saves: 0, warm: 0, warmMs: 0 };
setInterval(() => { const w = perf.win; perf.last = { ticks: w.ticks, tickAvgMs: w.ticks ? +(w.tickSum / w.ticks).toFixed(2) : 0, tickMaxMs: +w.tickMax.toFixed(1), loopLagP99Ms: +(loopLag.percentile(99) / 1e6).toFixed(1), loopLagMaxMs: +(loopLag.max / 1e6).toFixed(1) }; perf.win = { tickSum: 0, ticks: 0, tickMax: 0 }; loopLag.reset(); }, 60000).unref?.();
(function loop() {
  const t0 = Date.now(), h0 = performance.now(); try { game.tick(); } catch (e) { console.error('tick error', e); }
  const spent = performance.now() - h0; perf.win.tickSum += spent; perf.win.ticks++; if (spent > perf.win.tickMax) perf.win.tickMax = spent;
  const took = Date.now() - t0; if (took > 200 && ++slowTicks <= 20) console.warn(`slow tick: ${took} ms`);
  setTimeout(loop, Math.max(1, 50 - took));
})();
process.on('uncaughtException', (e) => console.error('uncaught exception (the world carries on):', e));
process.on('unhandledRejection', (e) => console.error('unhandled rejection (the world carries on):', e));
// Saving the world means turning ~2 MB of state into text, which stops everything for a moment (tens of ms on a fast computer, several times that on a free host). So it is done once per
// round, the text is shared with the off-site backup instead of being made again, and the file is written without holding the world up.
let worldText = { json: '', at: 0 }, saving = false;
function worldJson() { const t = performance.now(); const json = JSON.stringify(game.exportState()); worldText = { json, at: Date.now() }; perf.saveMs = +(performance.now() - t).toFixed(1); perf.saveBytes = json.length; perf.saves++; return json; }
const save = (sync = true) => {
  try {
    const json = worldJson(), tmp = WORLD_FILE + '.tmp';
    if (sync) { writeFileSync(tmp, json); renameSync(tmp, WORLD_FILE); return; }
    if (saving) return; saving = true; writeFile(tmp, json).then(() => renameSync(tmp, WORLD_FILE)).catch((e) => console.error('save failed', e.message)).finally(() => { saving = false; });
  } catch (e) { console.error('save failed', e.message); }
};
setInterval(() => save(false), +(process.env.SAVE_EVERY_MS || 60000));
let lastBackup = '';
async function backupToGist() {
  if (!GIST_ID || !GIST_TOKEN) return;
  if (backupState === 'failed') return;                                                    // (started empty because the restore failed: never overwrite the backup)
  if (remoteHadData && !Object.keys(accounts).length && !game.players.size) { console.error('gist backup skipped: this server has no accounts at all but the backup does'); return; }
  const world = Date.now() - worldText.at < 70000 ? worldText.json : worldJson(), acc = JSON.stringify(accounts), sum = createHash('sha1').update(world).update(acc).digest('hex'); if (sum === lastBackup) return;
  await gh(`/gists/${GIST_ID}`, { method: 'PATCH', body: JSON.stringify({ files: { 'world.json': { content: world }, 'accounts.json': { content: acc } } }) }); lastBackup = sum;
}
if (GIST_ID && GIST_TOKEN) { console.log('Gist backup is ON'); setInterval(() => backupToGist().catch((e) => console.error('gist backup failed:', e.message)), +(process.env.BACKUP_EVERY_MS || 90000)); }
// every connected player gets a fresh signed copy of their own character every 20 s
setInterval(() => { for (const S of game.sessions.values()) { try { S.conn.send({ t: 'vault', ...vaultFor(S) }); } catch {} } }, 20000);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { console.log(`\n${sig}: saving world…`); save(); try { await Promise.race([backupToGist(), new Promise((r) => setTimeout(r, 8000))]); } catch (e) { console.error('final gist backup failed:', e.message); } process.exit(0); });

// ── always awake (Render free plan) ──────────────────────────────────────────────────────────────────────────────────────────
// The free plan puts a service to sleep after ~15 minutes without a request from outside. A request to our own public address comes from outside as far as Render can tell, so asking
// for /health every 9 minutes keeps this server awake around the clock (one free service awake 24/7 is ~744 of the 750 free hours a month). /health shows `uptime` to prove it.
const SELF_URL = (process.env.KEEP_AWAKE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
if (SELF_URL && process.env.KEEP_AWAKE !== '0') {
  setInterval(() => { fetch(`${SELF_URL}/health`, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'emberfall-keepawake' } }).catch((e) => console.warn('keep-awake ping failed:', e.message)); }, +(process.env.KEEP_AWAKE_EVERY_MS || 9 * 60 * 1000)).unref?.();
  console.log(`Keep-awake is on: pinging ${SELF_URL}/health every ${Math.round(+(process.env.KEEP_AWAKE_EVERY_MS || 540000) / 60000)} min`);
}
// this computer's addresses on its network(s), the likeliest-to-be-right first (home Wi-Fi is nearly always 192.168.x.x)
function lanAddresses() {
  const out = []; try { for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address); } catch { /* none */ }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

server.listen(PORT, () => {
  console.log(`Emberfall online → http://localhost:${PORT}   (ws path /ws, data in ${DATA})`);
  const lan = lanAddresses(); if (lan.length) console.log(`Friends on the same Wi-Fi / network: open http://${lan[0]}:${PORT}  — or type ${lan[0]}${PORT === 8080 ? '' : ':' + PORT} under "My own server" in the game.`);
  if (AUTHORITY) { console.log(`Accounts are shared with ${AUTHORITY}`); fetch(`${AUTHORITY}/health`, { signal: AbortSignal.timeout(60000) }).catch(() => {}); }   // (wake the Public world now so the first login is quick)
  // The server is up and answering already; now build every region ahead of its first visitor (building one on the spot stops the whole world for a moment, longer than that on a free host).
  // The regions people start in come first; one at a time, with a rest after each, and nothing at all while anyone is online (a region still unbuilt is built on its first visit, as before).
  const first = ['town', 'quarry', 'greenmeadow', 'gloomwood', 'ironhold', 'mistfen', 'saltmere', 'sunscorch', 'frostpeak', 'archive'], warm = [...new Set([...first, ...Object.keys(WORLD_POS)])], t0 = Date.now();
  (function next() {
    if (!warm.length) { console.log(`All ${perf.warm} regions ready in ${Date.now() - t0} ms`); return; }
    if (game.sessions.size) return void setTimeout(next, 3000);   // building one stops the world for seconds on a free host: only ever do it while nobody is playing
    const id = warm.shift(), a = Date.now(); try { game.warmMap(id); } catch (e) { console.error('warm-up failed for', id, e.message); }
    const took = Date.now() - a; perf.warm++; perf.warmMs = Date.now() - t0; if (perf.warm === first.length) console.log(`Starting regions ready in ${Date.now() - t0} ms`);
    setTimeout(next, Math.max(25, took * 3));
  })();
});
