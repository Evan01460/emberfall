// HOST A WORLD FOR FRIENDS — runs the game's own server (the one-file program the Public server hands out, see ../buildserver.mjs) on this computer, so friends on the same Wi-Fi / network
// can join. Pure Node (no Electron API), so tests/lanhost.test.js can run it for real. Inside the desktop app the server is started with the app's own program in "run as plain Node" mode.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import net from 'node:net';

// this computer's addresses on its network(s), the likeliest-to-be-right first (home Wi-Fi is nearly always 192.168.x.x)
export function lanAddresses(list = networkInterfaces()) {
  const out = []; for (const arr of Object.values(list)) for (const a of arr ?? []) if ((a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address);
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return [...new Set(out)].sort((a, b) => rank(a) - rank(b));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isEmberfall = async (port) => { try { const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) }); const j = await r.json(); return r.ok && typeof j.players === 'number'; } catch { return false; } };
// is anything listening on this port? (a refused connection is answered at once, so asking is quick)
const portFree = (port) => new Promise((resolve) => { const s = net.connect({ port, host: '127.0.0.1' }); const done = (free) => { s.destroy(); resolve(free); }; s.once('connect', () => done(false)); s.once('error', (e) => done(e.code === 'ECONNREFUSED')); s.setTimeout(500, () => done(false)); });

export function createLanHost({ runtime = process.execPath, asNode = true, serverFile, pageFile, dataDir, authority = '', firstPort = 8080, readyMs = 30000 }) {
  let child = null, info = null, starting = null, tail = '';
  const status = () => (info && child && child.exitCode === null ? { running: true, ...info } : { running: false });
  async function start() {
    if (status().running) return { ok: true, ...info };
    if (starting) return starting;
    return (starting = (async () => {
      try {
        if (!serverFile) return { ok: false, error: 'The world program is missing. Restart the game while online to download it.' };
        mkdirSync(dataDir, { recursive: true });
        let port = 0; for (let p = firstPort; p < firstPort + 12; p++) { if (await portFree(p)) { port = p; break; } } if (!port) return { ok: false, error: `No free port from ${firstPort} up. Close other programs that host games and try again.` };
        const env = { ...process.env, ...(asNode ? { ELECTRON_RUN_AS_NODE: '1' } : {}), PORT: String(port), DATA_DIR: dataDir, PAGE_FILE: pageFile ?? '', ACCOUNT_AUTHORITY: authority, KEEP_AWAKE: '0' }; if (!pageFile) delete env.PAGE_FILE; if (!authority) delete env.ACCOUNT_AUTHORITY;
        tail = ''; child = spawn(runtime, [serverFile], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        const keep = (d) => { tail = (tail + d).slice(-2000); }; child.stdout.on('data', keep); child.stderr.on('data', keep);
        const dead = new Promise((r) => child.once('exit', (c) => r(c)));
        for (let t0 = Date.now(); Date.now() - t0 < readyMs;) { if (await isEmberfall(port)) { info = { port, addresses: lanAddresses() }; return { ok: true, ...info }; } if (child.exitCode !== null) break; await Promise.race([sleep(40), dead]); }
        const why = tail.trim().split('\n').pop() || 'it did not start'; stop(); return { ok: false, error: why };
      } catch (e) { stop(); return { ok: false, error: e.message }; } finally { starting = null; }
    })());
  }
  function stop() { const c = child; child = null; info = null; if (c && c.exitCode === null) { try { c.kill('SIGTERM'); } catch { /* gone */ } setTimeout(() => { try { c.kill('SIGKILL'); } catch { /* gone */ } }, 4000).unref?.(); } }
  return { start, stop, status, get log() { return tail; } };
}
