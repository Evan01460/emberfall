// The desktop app's updater (desktop/updater.mjs): installs the server's game file, keeps it current by itself, and never replaces a working copy with a broken one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { prepare, watch, download } from '../desktop/updater.mjs';

const page = (tag) => Buffer.from(`<!doctype html><html><head><title>Emberfall</title></head><body>${tag} ${'x'.repeat(250000)}</body></html>`);
const sha = (b) => createHash('sha256').update(b).digest('hex');
function fake() {
  const S = { game: page('v1'), claim: null, up: true, hits: [], delayVersion: 0 };
  S.server = http.createServer((req, res) => {
    S.hits.push(req.url);
    if (!S.up) { res.writeHead(503); return res.end('asleep'); }
    if (req.url === '/version.json') { const send = () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ game: 'emberfall', protocol: 16, build: S.claim ?? sha(S.game), bytes: S.game.length })); }; return S.delayVersion ? setTimeout(send, S.delayVersion) : send(); }
    if (req.url === '/emberfall.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(S.game); }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => S.server.listen(0, '127.0.0.1', () => { S.url = `http://127.0.0.1:${S.server.address().port}`; r(S); }));
}
const dirs = () => mkdtempSync(join(tmpdir(), 'ef-desktop-'));

test('first start downloads the game; a second start with nothing new downloads nothing', async () => {
  const S = await fake(), dir = dirs(), bundled = join(dirs(), 'b.html'); writeFileSync(bundled, page('bundled'));
  const msgs = []; const a = await prepare({ server: S.url, dir, bundled, onStatus: (m) => msgs.push(m) });
  assert.equal(a.updated, false); assert.equal(a.offline, false); assert.equal(readFileSync(a.file, 'utf8').includes('v1'), true); assert.equal(a.build, sha(S.game)); assert.ok(msgs.some((m) => /Downloading the game/.test(m)));
  const hitsBefore = S.hits.filter((u) => u === '/emberfall.html').length; const b = await prepare({ server: S.url, dir, bundled });
  assert.equal(b.file, a.file); assert.equal(S.hits.filter((u) => u === '/emberfall.html').length, hitsBefore, 'unchanged build: no second download'); S.server.close();
});

test('a new build on the server is downloaded by itself and the old copy removed', async () => {
  const S = await fake(), dir = dirs(); const a = await prepare({ server: S.url, dir });
  S.game = page('v2'); const b = await prepare({ server: S.url, dir });
  assert.equal(b.updated, true); assert.notEqual(b.file, a.file); assert.ok(readFileSync(b.file, 'utf8').includes('v2')); assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('game-')), [b.file.split(/[\\/]/).pop()], 'only the new copy is kept'); S.server.close();
});

test('a broken or mismatched download never replaces a working copy', async () => {
  const S = await fake(), dir = dirs(); const a = await prepare({ server: S.url, dir });
  S.claim = 'f'.repeat(64); S.game = page('v2');                                    // the fingerprint the server announces is not the file it sends
  const b = await prepare({ server: S.url, dir }); assert.equal(b.file, a.file); assert.equal(b.offline, true); assert.ok(b.error); assert.ok(readFileSync(a.file, 'utf8').includes('v1'));
  S.claim = null; S.game = Buffer.from('<html>tiny</html>'); const c = await prepare({ server: S.url, dir }); assert.equal(c.file, a.file, 'a truncated file is refused');
  await assert.rejects(download(S.url, { build: sha(S.game) }, dirs()), /not a game file/); S.server.close();
});

test('a sleeping server is waited for; an unreachable one falls back to the saved copy, then to the bundled one', async () => {
  const S = await fake(), dir = dirs(); S.up = false; setTimeout(() => { S.up = true; }, 700);
  const msgs = []; const a = await prepare({ server: S.url, dir, onStatus: (m) => msgs.push(m), tryMs: 300, wakeMs: 8000 }); assert.equal(a.offline, false); assert.ok(msgs.some((m) => /Waking the server|Contacting/.test(m)), 'tells the player it is waking the server');
  S.up = false; const b = await prepare({ server: S.url, dir, tryMs: 300, wakeMs: 3000 }); assert.equal(b.offline, true); assert.equal(b.file, a.file, 'plays the saved copy when the server cannot be reached');
  const bundled = join(dirs(), 'b.html'); writeFileSync(bundled, page('bundled')); const c = await prepare({ server: S.url, dir: dirs(), bundled, tryMs: 300, wakeMs: 1500 }); assert.equal(c.bundled, true); assert.ok(existsSync(c.file));
  await assert.rejects(prepare({ server: S.url, dir: dirs(), tryMs: 200, wakeMs: 800 }), Error, 'nothing at all to play');
  await assert.rejects(prepare({ server: 'http://127.0.0.1:9', dir: dirs(), tryMs: 200, wakeMs: 600 })); S.server.close();
});

test('while the game runs, a new build is fetched once and reported', async () => {
  const S = await fake(), dir = dirs(); const a = await prepare({ server: S.url, dir }); const got = [];
  const w = watch({ server: S.url, dir, current: a.build, onReady: (g) => got.push(g), everyMs: 1e9 });
  await w.check(); assert.equal(got.length, 0, 'nothing new'); S.game = page('v3'); await w.check(); await w.check();
  assert.equal(got.length, 1, 'reported once'); assert.ok(readFileSync(got[0].file, 'utf8').includes('v3')); S.up = false; await w.check(); assert.equal(got.length, 1, 'an unreachable server is not an error'); w.stop(); S.server.close();
});

test('the server announces its build (host/server.mjs /version.json) and the desktop app has what it needs to ship', () => {
  const host = readFileSync(new URL('../host/server.mjs', import.meta.url), 'utf8'); assert.match(host, /\/version\.json/); assert.match(host, /createHash\('sha256'\)/);
  const pkg = JSON.parse(readFileSync(new URL('../desktop/package.json', import.meta.url), 'utf8')); assert.equal(pkg.main, 'main.mjs'); for (const f of ['main.mjs', 'updater.mjs', 'splash.html', 'assets/icon.ico', 'assets/icon.png', 'assets/pixel.woff2', 'build.mjs']) assert.ok(existsSync(new URL(`../desktop/${f}`, import.meta.url)), f);
});

import { spawn } from 'node:child_process';
test('the server writes its own address into the page it hands out, and the fingerprint is of those exact bytes', async (t) => {
  if (!existsSync(new URL('../dist/emberfall.html', import.meta.url))) return t.skip('dist/emberfall.html is not built');
  const data = mkdtempSync(join(tmpdir(), 'ef-pg-')), h = spawn('node', ['host/server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: '8945', DATA_DIR: data, PUBLIC_URL: 'https://example.onrender.com' }, stdio: 'ignore' });
  try {
    let info; for (let i = 0; i < 80 && !info; i++) { try { info = await (await fetch('http://127.0.0.1:8945/version.json')).json(); } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const buf = Buffer.from(await (await fetch('http://127.0.0.1:8945/emberfall.html')).arrayBuffer());
    assert.ok(buf.toString('utf8').includes('window.__EMBERFALL_WS__="wss://example.onrender.com/ws"')); assert.equal(info.build, sha(buf)); assert.equal(info.bytes, buf.length);
  } finally { h.kill('SIGKILL'); rmSync(data, { recursive: true, force: true }); }
});
