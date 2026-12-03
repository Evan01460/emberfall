// THE UPDATER — keeps the game file on this computer the same as the one the server hands out, with nothing for the player to do.
//   · on start it asks the server (GET /version.json) which build is current; a different fingerprint means a new version, which it downloads (and checks against that
//     fingerprint) into the player's own folder, replacing the old one only once the new one is complete and verified;
//   · the free host sleeps, so the first request can take a minute: it keeps asking, telling the splash screen what it is doing, then falls back to the copy it already has;
//   · while the game is running it asks again every few minutes, and tells the app when a newer build is ready.
// Pure Node (no Electron), so tests/desktop.test.js can run it against a stand-in server.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync, unlinkSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const readState = (dir) => { try { return JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')); } catch { return null; } };
const writeAtomic = (file, data) => { const tmp = `${file}.part`; writeFileSync(tmp, data); renameSync(tmp, file); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(server, path, fetchImpl, timeoutMs) {
  const r = await fetchImpl(server + path, { signal: AbortSignal.timeout(timeoutMs), headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json();
}
// download the server's current game file and install it; resolves { file, build } (throws, and leaves the old copy alone, if anything is wrong)
export async function download(server, info, dir, fetchImpl = fetch, timeoutMs = 120000) {
  const r = await fetchImpl(`${server}/emberfall.html`, { signal: AbortSignal.timeout(timeoutMs), headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`game file: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 200000 || !buf.subarray(0, 4000).toString('utf8').includes('<')) throw new Error('the download is not a game file');
  if (info?.build && sha(buf) !== info.build) throw new Error('the download does not match the server\'s fingerprint (it may have changed while downloading)');
  mkdirSync(dir, { recursive: true });
  const name = `game-${sha(buf).slice(0, 16)}.html`, file = join(dir, name); writeAtomic(file, buf);
  writeAtomic(join(dir, 'state.json'), JSON.stringify({ ...(readState(dir) ?? {}), build: sha(buf), file: name, protocol: info?.protocol ?? null, at: Date.now() }));   // (keeps what is known about the world program)
  for (const f of readdirSync(dir)) if (/^game-.*\.html$/.test(f) && f !== name) { try { unlinkSync(join(dir, f)); } catch { /* in use: removed next time */ } }
  return { file, build: sha(buf) };
}

// The server program as one file (for "Host a world for friends"): the same version as the game file. Downloaded next to it; any failure just keeps what is there. → its path, or null.
export async function syncServer(server, info, dir, fetchImpl = fetch, timeoutMs = 120000) {
  const st = readState(dir), have = st?.serverFile && existsSync(join(dir, st.serverFile)) ? join(dir, st.serverFile) : null;
  if (!info?.server || (have && st.server === info.server)) return have;
  try {
    const r = await fetchImpl(`${server}/lan-server.mjs`, { signal: AbortSignal.timeout(timeoutMs), headers: { 'cache-control': 'no-cache' } }); if (!r.ok) throw new Error(`server program: HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 50000 || sha(buf) !== info.server) throw new Error('the server program does not match its fingerprint');
    const name = `server-${sha(buf).slice(0, 16)}.mjs`; mkdirSync(dir, { recursive: true }); writeAtomic(join(dir, name), buf);
    writeAtomic(join(dir, 'state.json'), JSON.stringify({ ...(readState(dir) ?? {}), server: sha(buf), serverFile: name }));
    for (const f of readdirSync(dir)) if (/^server-.*\.mjs$/.test(f) && f !== name) { try { unlinkSync(join(dir, f)); } catch { /* in use: removed next time */ } }
    return join(dir, name);
  } catch { return have; }
}
export const serverFileOf = (dir) => { const st = readState(dir); return st?.serverFile && existsSync(join(dir, st.serverFile)) ? join(dir, st.serverFile) : null; };

// Start-up: resolves { file, build, updated, offline }.  `bundled` is the copy shipped inside the app, used the very first time if the server cannot be reached at all.
export async function prepare({ server, dir, bundled, onStatus = () => {}, fetchImpl = fetch, wakeMs = 75000, tryMs = 8000 }) {
  mkdirSync(dir, { recursive: true });
  const state = readState(dir), have = state && existsSync(join(dir, state.file)) ? { file: join(dir, state.file), build: state.build } : null;
  const t0 = Date.now(); let info = null, err = null, n = 0;
  onStatus('Checking for updates…');
  while (!info && Date.now() - t0 < wakeMs) {
    try { info = await getJson(server, '/version.json', fetchImpl, tryMs); if (info.game !== 'emberfall') { info = null; throw new Error('not an Emberfall server'); } }
    catch (e) { err = e; n++; if (have && n >= 2) break; onStatus(n === 1 ? 'Contacting the server…' : 'Waking the server… (up to a minute)'); await sleep(Math.min(3000, Math.max(0, wakeMs - (Date.now() - t0)))); }
  }
  if (info) {
    if (have && have.build === info.build) { await syncServer(server, info, dir, fetchImpl, 40000); return { ...have, updated: false, offline: false, info }; }
    try { onStatus(have ? 'Downloading the update…' : 'Downloading the game…'); const got = await download(server, info, dir, fetchImpl); await syncServer(server, info, dir, fetchImpl, 40000); return { ...got, updated: !!have, offline: false, info }; }
    catch (e) { err = e; }
  }
  if (have) return { ...have, updated: false, offline: true, error: err };
  if (bundled && existsSync(bundled)) { const file = join(dir, 'game-bundled.html'); copyFileSync(bundled, file); return { file, build: sha(readFileSync(file)), updated: false, offline: true, bundled: true, error: err }; }
  throw err ?? new Error('could not reach the server');
}

// While the game runs: every `everyMs`, ask the server; when the build changed, download it and call onReady({ file, build }) once per new build.
export function watch({ server, dir, current, onReady, everyMs = 5 * 60 * 1000, fetchImpl = fetch }) {
  let known = current, busy = false, stopped = false;
  const tick = async () => {
    if (busy || stopped) return; busy = true;
    try { const info = await getJson(server, '/version.json', fetchImpl, 10000); if (info.game === 'emberfall' && info.build !== known) { const got = await download(server, info, dir, fetchImpl); known = got.build; await syncServer(server, info, dir, fetchImpl, 40000); onReady(got); } else if (info.game === 'emberfall') await syncServer(server, info, dir, fetchImpl, 40000); }
    catch { /* offline or asleep: try again next time */ }
    busy = false;
  };
  const timer = setInterval(tick, everyMs); timer.unref?.();
  return { stop() { stopped = true; clearInterval(timer); }, check: tick };
}
