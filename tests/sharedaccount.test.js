// One account for the Public world and the LAN / own servers: the same name + passphrase works on both, each world keeps its own characters, and a LAN world still works with
// no internet. (Two real host processes: the "public" one, and a LAN one that asks it.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../src/version.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function host(data, port, extra = {}) {
  const env = { ...process.env, PORT: String(port), DATA_DIR: data, VAULT_SECRET: 'test-secret', ...extra }; delete env.RENDER; if (!('ACCOUNT_AUTHORITY' in extra)) delete env.ACCOUNT_AUTHORITY;
  const p = spawn('node', ['host/server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env, stdio: ['ignore', 'pipe', 'pipe'] }); p.out = ''; p.stdout.on('data', (d) => (p.out += d)); p.stderr.on('data', (d) => (p.out += d)); return p;
}
const up = async (port) => { for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) return r.json(); } catch { /* not yet */ } await sleep(250); } throw new Error('host did not start'); };
const login = (port, name, pass, create) => new Promise((resolve) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); const t = setTimeout(() => { ws.close(); resolve({ timeout: true }); }, 20000);
  ws.on('open', () => ws.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name, pass, create: create ? { classId: 'warrior' } : undefined })));
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'login.error') { clearTimeout(t); ws.close(); resolve({ error: m.error }); } else if (m.t === 'welcome' || m.t === 'me' || m.t === 'map') { clearTimeout(t); ws.close(); resolve({ ok: true }); } }); });
const acct = async (port, o) => { const r = await fetch(`http://127.0.0.1:${port}/account`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }); return { status: r.status, ...(await r.json()) }; };

test('one name + passphrase works on the Public world and on a LAN server, with separate characters in each', async () => {
  const d1 = mkdtempSync(join(tmpdir(), 'ef-sa-')), d2 = mkdtempSync(join(tmpdir(), 'ef-sa-')), pub = host(d1, 8951); let lan;
  try {
    await up(8951); lan = host(d2, 8952, { ACCOUNT_AUTHORITY: 'http://127.0.0.1:8951' }); const h2 = await up(8952); assert.equal(h2.authority, 'remote');
    assert.deepEqual(await login(8951, 'Shared', 'pass1234', true), { ok: true }, 'made on the Public world');
    assert.deepEqual(await login(8952, 'Shared', 'pass1234', false), { error: 'No character with this name in this world yet. Press "Create character & enter" (your name and passphrase carry over).' }, 'the account is known here, the character is not');
    assert.deepEqual(await login(8952, 'Shared', 'pass1234', true), { ok: true }, 'the same account makes a character on the LAN world');
    assert.deepEqual(await login(8952, 'Shared', 'pass1234', false), { ok: true });
    assert.deepEqual(await login(8952, 'Shared', 'nope-nope', false), { error: 'That name already has a different passphrase on the Public world. Use that passphrase here too.' });
    assert.equal((await up(8951)).characters, 1, 'the Public world did not get the LAN character'); assert.equal((await up(8952)).characters, 1);
    // an account made on the LAN server is a Public account too, and the Public world lets its owner create the character there
    assert.deepEqual(await login(8952, 'LanBorn', 'lan-pass-9', true), { ok: true }); await sleep(600);   // (the registration with the Public world is not waited for)
    assert.deepEqual(await login(8951, 'LanBorn', 'lan-pass-9', false), { error: 'No character with this name in this world yet. Press "Create character & enter" (your name and passphrase carry over).' });
    assert.deepEqual(await login(8951, 'LanBorn', 'wrong-pass', true), { error: 'That name is taken.' });
    assert.deepEqual(await login(8951, 'LanBorn', 'lan-pass-9', true), { ok: true });
    assert.deepEqual(await login(8951, 'LanBorn', 'lan-pass-9', true), { error: 'That name is taken.' }, 'a second character with the same name is still refused');
    // the Public world never trusts a stranger with a character that has no account record
    assert.equal((await acct(8951, { name: 'Shared', pass: 'pass1234' })).state, 'match'); assert.equal((await acct(8951, { name: 'Shared', pass: 'badbadbad' })).state, 'wrong'); assert.equal((await acct(8951, { name: 'Nobody', pass: 'pass1234' })).state, 'none');
    assert.equal((await acct(8951, { name: 'x', pass: 'pass1234' })).status, 400); assert.equal((await acct(8951, { name: 'Valid', pass: 'abc' })).status, 400);
    assert.equal((await acct(8951, { name: '__proto__', pass: 'pass1234', register: true })).state, 'created', 'odd names are only names');
    assert.equal((await acct(8951, { name: '__proto__', pass: 'pass1234' })).state, 'match');
  } finally { pub.kill('SIGKILL'); lan?.kill('SIGKILL'); rmSync(d1, { recursive: true, force: true }); rmSync(d2, { recursive: true, force: true }); }
});

test('a LAN server with no internet (or an asleep Public world) still lets its players in, and the account is shared once the Public world is back', async () => {
  const d1 = mkdtempSync(join(tmpdir(), 'ef-sa-')), d2 = mkdtempSync(join(tmpdir(), 'ef-sa-')); let pub, lan;
  try {
    lan = host(d2, 8954, { ACCOUNT_AUTHORITY: 'http://127.0.0.1:8953', AUTHORITY_TIMEOUT_MS: '1500' }); await up(8954);        // nothing listens on 8953
    assert.deepEqual(await login(8954, 'Offline', 'pass1234', true), { ok: true }); assert.deepEqual(await login(8954, 'Offline', 'pass1234', false), { ok: true });
    assert.deepEqual(await login(8954, 'Offline', 'wrongwrong', false), { error: 'Wrong passphrase.' });
    pub = host(d1, 8953); await up(8953);
    assert.deepEqual(await login(8954, 'Offline', 'pass1234', false), { ok: true }); await sleep(600);
    assert.equal((await acct(8953, { name: 'Offline', pass: 'pass1234' })).state, 'match', 'the LAN login registered the account with the Public world');
    // a name somebody else took on the Public world meanwhile does not unlock the LAN character
    assert.equal((await acct(8953, { name: 'Taken', pass: 'public-pass', register: true })).state, 'created');
    assert.deepEqual(await login(8954, 'Taken', 'lan-pass-1', true), { error: 'That name already has a different passphrase on the Public world. Use that passphrase here too.' });
  } finally { pub?.kill('SIGKILL'); lan?.kill('SIGKILL'); rmSync(d1, { recursive: true, force: true }); rmSync(d2, { recursive: true, force: true }); }
});

test('the keep-awake ping and the single-file server', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ef-sa-')); const p = host(d, 8955, { KEEP_AWAKE_URL: 'http://127.0.0.1:8955', KEEP_AWAKE_EVERY_MS: '300' });
  try { const h = await up(8955); assert.equal(typeof h.uptime, 'number'); assert.ok(h.perf.regionsTotal > 100, 'the server reports how it is keeping up'); assert.equal(h.authority, 'self'); assert.equal(h.port, 8955, 'it says which port friends use'); assert.ok(Array.isArray(h.lan), 'and which addresses reach it (so the game can show the invite address)'); assert.equal((await fetch('http://127.0.0.1:8955/health')).headers.get('access-control-allow-origin'), '*', 'a page from anywhere can read it'); await sleep(1200); assert.match(p.out, /Keep-awake is on/); assert.doesNotMatch(p.out, /keep-awake ping failed/);
    if (!existsSync(new URL('../dist/emberfall-server.mjs', import.meta.url))) return t.skip('dist/emberfall-server.mjs is not built');
    const info = await (await fetch('http://127.0.0.1:8955/version.json')).json(); const buf = Buffer.from(await (await fetch('http://127.0.0.1:8955/lan-server.mjs')).arrayBuffer());
    const { createHash } = await import('node:crypto'); assert.equal(info.server, createHash('sha256').update(buf).digest('hex'), 'the fingerprint is of exactly the bytes that are handed out');
  } finally { p.kill('SIGKILL'); rmSync(d, { recursive: true, force: true }); }
});

import http from 'node:http';
test('a player this server already knows goes straight in even when the Public server is not answering', async () => {
  const hang = http.createServer(() => { /* never answers */ }); await new Promise((r) => hang.listen(8956, '127.0.0.1', r));
  const d = mkdtempSync(join(tmpdir(), 'ef-sa-')), lan = host(d, 8957, { ACCOUNT_AUTHORITY: 'http://127.0.0.1:8956', AUTHORITY_TIMEOUT_MS: '4000' });
  try {
    await up(8957); let t = Date.now(); assert.deepEqual(await login(8957, 'Quick', 'pass1234', true), { ok: true }); const first = Date.now() - t; assert.ok(first >= 3500, `a brand-new account waits for the Public world (${first} ms), then falls back`);
    t = Date.now(); assert.deepEqual(await login(8957, 'Quick', 'pass1234', false), { ok: true }); const again = Date.now() - t; assert.ok(again < 1500, `a known player does not wait (${again} ms)`);
  } finally { lan.kill('SIGKILL'); hang.closeAllConnections?.(); hang.close(); rmSync(d, { recursive: true, force: true }); }
});
