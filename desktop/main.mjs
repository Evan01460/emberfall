// EMBERFALL DESKTOP — a small native window around the game. It keeps the game file up to date by itself (updater.mjs): the player installs this once, and every time the
// server is updated the new version is fetched on the next start (or while playing, with a prompt to restart).
import { app, BrowserWindow, Menu, dialog, shell, session, screen, ipcMain } from 'electron';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { prepare, watch, serverFileOf } from './updater.mjs';
import { createLanHost, lanAddresses } from './lanhost.mjs';
import { announce, discover } from './discovery.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = (process.env.EMBERFALL_SERVER || 'https://emberfall-s1ff.onrender.com').replace(/\/+$/, '');
app.setName('Emberfall');
if (!app.requestSingleInstanceLock()) app.quit();

const dataDir = () => join(app.getPath('userData'), 'game');
const prefsFile = () => join(app.getPath('userData'), 'window.json');
const loadPrefs = () => { try { return JSON.parse(readFileSync(prefsFile(), 'utf8')); } catch { return {}; } };
const savePrefs = (p) => { try { writeFileSync(prefsFile(), JSON.stringify(p)); } catch { /* read-only disk */ } };
let splash = null, win = null, watcher = null, current = null, lan = null;

// "Host a world for friends": the game's own server runs on this computer (the app itself, started as plain Node), data in the app's folder, accounts shared with the Public world.
function serverProgram() {
  const got = serverFileOf(dataDir()); if (got) return got;
  const bundled = join(HERE, 'server-bundled.mjs'); if (!existsSync(bundled)) return null;
  try { const out = join(dataDir(), 'server-bundled.mjs'); mkdirSync(dataDir(), { recursive: true }); writeFileSync(out, readFileSync(bundled)); return out; } catch { return null; }   // (copied out of the app's archive: a separate program cannot run from inside it)
}
const lanHost = () => (lan ??= createLanHost({ runtime: process.execPath, asNode: true, serverFile: serverProgram(), pageFile: current?.file, dataDir: join(app.getPath('userData'), 'lan-world'), authority: SERVER }));
let shout = null, hear = null;                                                    // announcing our own world / listening for friends' worlds on the network
const stopShouting = () => { shout?.stop(); shout = null; };
ipcMain.handle('lan:start', async (_e, opts) => {
  try {
    if (!lan?.status().running) { lan = null; const r = await lanHost().start(); if (!r.ok) return r; }
    const st = lan.status(), who = String(opts?.name ?? '').replace(/[^\w \-'.]/g, '').trim().slice(0, 16);
    stopShouting(); shout = announce({ name: who ? `${who}'s world` : 'A friend\'s world', port: st.port });
    return { ok: true, port: st.port, addresses: st.addresses };
  } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('lan:stop', () => { stopShouting(); lan?.stop(); return true; });
// the worlds heard on the network (not our own)
ipcMain.handle('lan:find', () => {
  hear ??= discover(); const mine = new Set([...lanAddresses(), '127.0.0.1']), st = lan?.status();
  return hear.list().filter((w) => !(st?.running && w.port === st.port && mine.has(w.host)));
});
ipcMain.handle('lan:status', () => (lan ? lan.status() : { running: false }));

function showSplash() {
  splash = new BrowserWindow({ width: 480, height: 270, frame: false, resizable: false, show: false, center: true, backgroundColor: '#120d1c', icon: join(HERE, 'assets', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true } });
  splash.once('ready-to-show', () => splash?.show()); splash.loadFile(join(HERE, 'splash.html'));
}
const say = (t) => { try { splash?.webContents.executeJavaScript(`window.setMsg(${JSON.stringify(t)})`); } catch { /* closing */ } };

function openGame(file) {
  const prefs = loadPrefs(), wa = screen.getPrimaryDisplay().workAreaSize, first = prefs.w === undefined;            // (the title screen needs about 800 px of height: the first start uses the whole desktop on a small screen)
  win = new BrowserWindow({ width: prefs.w ?? Math.min(1600, wa.width), height: prefs.h ?? Math.min(900, wa.height), minWidth: 960, minHeight: 540, x: prefs.x, y: prefs.y, show: false, title: 'Emberfall', backgroundColor: '#05030a', autoHideMenuBar: true, icon: join(HERE, 'assets', 'icon.png'),
    webPreferences: { preload: join(HERE, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, spellcheck: false } });
  if (prefs.max || (first && wa.height < 860)) win.maximize(); if (prefs.full) win.setFullScreen(true);
  win.once('ready-to-show', () => { win.show(); splash?.close(); splash = null; });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('dom-ready', () => win.webContents.insertCSS('html, body { scrollbar-width: none; } ::-webkit-scrollbar { display: none; }'));   // the game is a full-screen app: no browser scrollbars
  win.on('close', () => { const b = win.getNormalBounds(); savePrefs({ ...b, w: b.width, h: b.height, max: win.isMaximized(), full: win.isFullScreen() }); });
  win.on('closed', () => { win = null; watcher?.stop(); });
  // keep the window on the game: no other page may load in it, and links open in the browser
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => { if (input.type !== 'keyDown') return; if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadFile(file);
}

async function start() {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'fullscreen' || perm === 'clipboard-sanitized-write'));
  showSplash();
  let res;
  try { res = await prepare({ server: SERVER, dir: dataDir(), bundled: join(HERE, 'game-bundled.html'), onStatus: say }); }
  catch (e) { splash?.close(); await dialog.showMessageBox({ type: 'error', title: 'Emberfall', message: 'Emberfall could not start.', detail: `${e.message}\n\nCheck your internet connection and try again.` }); app.quit(); return; }
  current = res; if (res.updated) say('Updated. Starting…'); else if (res.offline) say('Offline: starting the saved copy…'); else say('Starting…');
  openGame(res.file);
  // while playing: when the server has a newer version it is downloaded quietly, and the player decides when to switch
  watcher = watch({ server: SERVER, dir: dataDir(), current: res.build, onReady: async (got) => {
    const r = await dialog.showMessageBox(win ?? undefined, { type: 'info', title: 'Emberfall', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1, message: 'A new version of Emberfall is ready.', detail: 'It has been downloaded. Restart the game to play it (your character is saved on the server). If you choose Later, it starts the next time you open the game.' });
    if (r.response === 0 && win) { current = got; win.loadFile(got.file); }
  } });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { stopShouting(); hear?.stop(); lan?.stop(); });
app.whenReady().then(start);
