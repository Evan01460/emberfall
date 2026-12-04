// "Host a world for friends" (desktop/lanhost.mjs) runs the real one-file server, and the app keeps that program up to date next to the game file (desktop/updater.mjs syncServer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildServerBundle } from '../buildserver.mjs';
import { createLanHost, lanAddresses } from '../desktop/lanhost.mjs';
import { syncServer, serverFileOf } from '../desktop/updater.mjs';
import { normalizeServer, pageUrlOf } from '../src/client/config.js';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const tmp = () => mkdtempSync(join(tmpdir(), 'ef-lan-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = new URL('..', import.meta.url).pathname;
let bundle = null;
async function built() { if (bundle) return bundle; const d = tmp(); bundle = join(d, 'emberfall-server.mjs'); const cwd = process.cwd(); process.chdir(root); try { await buildServerBundle(bundle); } finally { process.chdir(cwd); } return bundle; }

test('typing just the host\'s number is enough to join a world', () => {
  assert.equal(normalizeServer('192.168.1.23'), 'ws://192.168.1.23:8080/ws'); assert.equal(normalizeServer(' 192.168.1.23:8081 '), 'ws://192.168.1.23:8081/ws'); assert.equal(normalizeServer('my-pc'), 'ws://my-pc:8080/ws');
  assert.equal(normalizeServer('http://192.168.1.23:8080/'), 'ws://192.168.1.23:8080/ws'); assert.equal(normalizeServer('ws://10.0.0.5:8080/ws'), 'ws://10.0.0.5:8080/ws'); assert.equal(normalizeServer('ws://10.0.0.5:8080'), 'ws://10.0.0.5:8080/ws');
  assert.equal(normalizeServer('play.example.com'), 'wss://play.example.com/ws'); assert.equal(normalizeServer('https://emberfall-s1ff.onrender.com'), 'wss://emberfall-s1ff.onrender.com/ws'); assert.equal(normalizeServer(''), ''); assert.equal(normalizeServer('   '), '');
  assert.equal(pageUrlOf('ws://192.168.1.23:8080/ws'), 'http://192.168.1.23:8080'); assert.equal(pageUrlOf('wss://a.example.com/ws'), 'https://a.example.com');
});

test('the likeliest home-network address comes first, loopback and link-local never', () => {
  const a = lanAddresses({ lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], vpn: [{ family: 'IPv4', address: '100.64.1.2', internal: false }], wifi: [{ family: 'IPv4', address: '192.168.1.23', internal: false }, { family: 'IPv6', address: 'fe80::1', internal: false }], x: [{ family: 'IPv4', address: '169.254.9.9', internal: false }, { family: 'IPv4', address: '10.0.0.5', internal: false }] });
  assert.deepEqual(a, ['192.168.1.23', '10.0.0.5', '100.64.1.2']);
});

test('the app starts a real world on this computer, serves the game file it was given, and stops it again', async () => {
  const file = await built(), data = tmp(), page = join(data, 'game.html'); writeFileSync(page, readFileSync(join(root, 'dist', 'emberfall.html')));
  const lan = createLanHost({ serverFile: file, pageFile: page, dataDir: join(data, 'world'), firstPort: 8961 });
  try {
    const r = await lan.start(); assert.equal(r.ok, true, r.error); assert.equal(r.port, 8961); assert.ok(Array.isArray(r.addresses)); assert.equal(lan.status().running, true);
    const h = await (await fetch(`http://127.0.0.1:${r.port}/health`)).json(); assert.equal(h.authority, 'self', 'no account authority was given'); assert.equal(h.characters, 0);
    const html = await (await fetch(`http://127.0.0.1:${r.port}/`)).text(); assert.ok(html.includes('EMBERFALL') || html.length > 200000, 'a friend opening the address in a browser gets the game');
    assert.equal((await lan.start()).port, r.port, 'asking again does not start a second one');
    // a second world on the same computer lands on the next free port
    const lan2 = createLanHost({ serverFile: file, pageFile: page, dataDir: join(data, 'world2'), firstPort: 8961 }); const r2 = await lan2.start(); assert.equal(r2.ok, true, r2.error); assert.equal(r2.port, 8962); lan2.stop();
    lan.stop(); for (let i = 0; i < 40 && (await fetch(`http://127.0.0.1:${r.port}/health`).then(() => true, () => false)); i++) await sleep(100);
    assert.equal(await fetch(`http://127.0.0.1:${r.port}/health`).then(() => true, () => false), false, 'stopped'); assert.equal(lan.status().running, false);
  } finally { lan.stop(); rmSync(data, { recursive: true, force: true }); }
});

test('hosting with a missing program or a program that crashes says so instead of hanging', async () => {
  const data = tmp(); const none = await createLanHost({ serverFile: null, dataDir: join(data, 'w') }).start(); assert.equal(none.ok, false); assert.match(none.error, /missing/);
  const bad = join(data, 'bad.mjs'); writeFileSync(bad, "console.error('boom: cannot start'); process.exit(3);");
  const r = await createLanHost({ serverFile: bad, dataDir: join(data, 'w'), firstPort: 8971, readyMs: 8000 }).start(); assert.equal(r.ok, false); assert.match(r.error, /boom/); rmSync(data, { recursive: true, force: true });
});

test('the updater fetches the world program next to the game file, checks it, and keeps the old one if anything is off', async () => {
  const file = await built(), buf = readFileSync(file), S = { buf, serve: true }; 
  const srv = http.createServer((req, res) => { if (req.url === '/lan-server.mjs' && S.serve) { res.writeHead(200); return res.end(S.buf); } res.writeHead(404); res.end(); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}`, dir = tmp();
  try {
    assert.equal(await syncServer(url, {}, dir), null, 'an older server that has no world program: nothing to do');
    const got = await syncServer(url, { server: sha(buf) }, dir); assert.ok(got && existsSync(got)); assert.equal(serverFileOf(dir), got); assert.deepEqual(readFileSync(got), buf);
    S.serve = false; assert.equal(await syncServer(url, { server: sha(buf) }, dir), got, 'unchanged: no download'); assert.equal(await syncServer(url, { server: 'f'.repeat(64) }, dir), got, 'a failed download keeps the old program');
    S.serve = true; S.buf = Buffer.concat([buf, Buffer.from('\n// v2')]); assert.equal(await syncServer(url, { server: 'a'.repeat(64) }, dir), got, 'a download that does not match its fingerprint is thrown away');
    const got2 = await syncServer(url, { server: sha(S.buf) }, dir); assert.notEqual(got2, got); assert.equal(serverFileOf(dir), got2); assert.deepEqual(readdirSync(dir).filter((f) => /^server-/.test(f)), [got2.split('/').pop()], 'the old one is removed');
  } finally { srv.close(); rmSync(dir, { recursive: true, force: true }); }
});

import { announce, discover, broadcastTargets } from '../desktop/discovery.mjs';
test('a hosted world is found by friends on the network without typing anything', async () => {
  const hear = discover({ udpPort: 41999, ttlMs: 1500 }); await sleep(100);
  const shout = announce({ name: "Sam's world", port: 8080, targets: ['127.0.0.1'], everyMs: 200, udpPort: 41999 });
  try {
    let list = []; for (let i = 0; i < 30 && !list.length; i++) { await sleep(100); list = hear.list(); }
    assert.deepEqual(list, [{ name: "Sam's world", host: '127.0.0.1', port: 8080 }]);
    shout.stop(); await sleep(1800); assert.deepEqual(hear.list(), [], 'a world that stopped hosting disappears from the list');
    // junk on the same port is ignored
    const { createSocket } = await import('node:dgram'); const j = createSocket('udp4'); await new Promise((r) => j.send('{"hello":1}', 41999, '127.0.0.1', r)); await new Promise((r) => j.send('nonsense', 41999, '127.0.0.1', r)); await new Promise((r) => j.send(JSON.stringify({ emberfall: 1, name: 'x', port: 99999 }), 41999, '127.0.0.1', r)); j.close(); await sleep(200); assert.deepEqual(hear.list(), []);
  } finally { shout.stop(); hear.stop(); }
  const t = broadcastTargets({ wifi: [{ family: 'IPv4', address: '192.168.1.23', netmask: '255.255.255.0', internal: false }], lo: [{ family: 'IPv4', address: '127.0.0.1', netmask: '255.0.0.0', internal: true }], big: [{ family: 'IPv4', address: '10.1.2.3', netmask: '255.255.0.0', internal: false }] });
  assert.deepEqual(t.sort(), ['10.1.255.255', '192.168.1.255', '255.255.255.255']);
});
