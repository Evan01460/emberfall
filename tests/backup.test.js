// The off-site backup (host/server.mjs, a GitHub Gist): a redeploy wipes the disk, and the accounts and characters must come back from the gist. If the gist cannot be read at
// start-up the server must refuse to start with an empty world, because its next backup would overwrite the good copy. (A stand-in GitHub API; the real host process.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../src/version.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fakeGithub() {
  const S = { files: {}, fail: false, patches: 0 };
  S.server = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    if (S.fail) { res.writeHead(500); return res.end('boom'); } res.setHeader('content-type', 'application/json');
    if (req.method === 'PATCH') { S.patches++; for (const [k, v] of Object.entries(JSON.parse(b).files)) S.files[k] = { content: v.content }; return res.end('{}'); }
    res.end(JSON.stringify({ files: S.files })); }); });
  return new Promise((r) => S.server.listen(0, '127.0.0.1', () => { S.url = `http://127.0.0.1:${S.server.address().port}`; r(S); }));
}
function host(data, api, port, extra = {}) {
  const p = spawn('node', ['host/server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: String(port), DATA_DIR: data, VAULT_SECRET: 'test-secret', BACKUP_GIST_ID: 'g', BACKUP_GITHUB_TOKEN: 't', GITHUB_API: api, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.out = ''; p.stdout.on('data', (d) => (p.out += d)); p.stderr.on('data', (d) => (p.out += d)); p.exit = new Promise((r) => p.on('exit', (c) => r(c))); return p;
}
const up = async (port) => { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) return r.json(); } catch { /* not yet */ } await sleep(250); } throw new Error('host did not start'); };
const login = (port, name, create) => new Promise((resolve) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); const t = setTimeout(() => { ws.close(); resolve({ timeout: true }); }, 15000);
  ws.on('open', () => ws.send(JSON.stringify({ t: 'login', ver: PROTOCOL, name, pass: 'secret123', create: create ? { classId: 'warrior' } : undefined })));
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'login.error') { clearTimeout(t); ws.close(); resolve({ error: m.error }); } else if (m.t === 'welcome' || m.t === 'me' || m.t === 'map') { clearTimeout(t); ws.close(); resolve({ ok: true }); } }); });

test('a redeploy (the disk is wiped) brings the accounts and characters back from the gist', async () => {
  const gh = await fakeGithub(), data = mkdtempSync(join(tmpdir(), 'ef-bk-')); let h = host(data, gh.url, 8941);
  try {
    const first = await up(8941); assert.equal(first.backup, 'empty'); assert.deepEqual(await login(8941, 'Redeploy', true), { ok: true });
    h.kill('SIGTERM'); await h.exit; assert.ok(/Redeploy/.test(gh.files['world.json']?.content ?? ''), 'the shutdown backup holds the character'); assert.ok(/redeploy/.test(gh.files['accounts.json']?.content ?? ''), 'and the account');
    rmSync(data, { recursive: true, force: true });                                  // the new container has an empty disk
    h = host(data, gh.url, 8942); const again = await up(8942); assert.equal(again.backup, 'restored'); assert.equal(again.characters, 1); assert.equal(again.accounts, 1);
    assert.deepEqual(await login(8942, 'Redeploy', false), { ok: true }, 'the same name and passphrase log straight in'); assert.deepEqual(await login(8942, 'Redeploy', true), { error: 'That name is taken.' });
  } finally { h.kill('SIGKILL'); gh.server.close(); rmSync(data, { recursive: true, force: true }); }
});

test('a backup that cannot be read is never replaced by an empty world: the server refuses to start', async () => {
  const gh = await fakeGithub(); gh.files = { 'world.json': { content: '{"keep":"me"}' }, 'accounts.json': { content: '{"keep":"me"}' } }; gh.fail = true;
  const data = mkdtempSync(join(tmpdir(), 'ef-bk-')); const h = host(data, gh.url, 8943, { BACKUP_EVERY_MS: '300', BACKUP_RETRY_MS: '50' });
  try {
    const code = await Promise.race([h.exit, sleep(30000).then(() => 'still running')]);
    assert.equal(code, 1, `exit code ${code}`); assert.match(h.out, /REFUSING TO START/); assert.equal(gh.patches, 0, 'nothing was written over the backup'); assert.equal(gh.files['world.json'].content, '{"keep":"me"}');
  } finally { h.kill('SIGKILL'); gh.server.close(); rmSync(data, { recursive: true, force: true }); }
});

test('a placeholder gist (files such as {}) is not a saved world: the server starts fresh instead of crashing, and then backs itself up', async () => {
  const gh = await fakeGithub(); gh.files = { 'world.json': { content: '{}' }, 'accounts.json': { content: '{}' } };
  const data = mkdtempSync(join(tmpdir(), 'ef-bk-')); const h = host(data, gh.url, 8944, { BACKUP_EVERY_MS: '300' });
  try {
    const first = await up(8944); assert.equal(first.backup, 'empty'); assert.equal(first.characters, 0); assert.deepEqual(await login(8944, 'Placeholder', true), { ok: true });
    for (let i = 0; i < 40 && !/Placeholder/.test(gh.files['world.json'].content); i++) await sleep(250);
    assert.ok(/Placeholder/.test(gh.files['world.json'].content), 'the real world replaces the placeholder in the gist');
  } finally { h.kill('SIGKILL'); gh.server.close(); rmSync(data, { recursive: true, force: true }); }
});
