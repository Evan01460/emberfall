// Builds the desktop game: Emberfall-Windows.zip (Emberfall.exe) and Emberfall-Linux.zip, in desktop/out.
//   node desktop/build.mjs            (from the repository root, after `npm i` inside desktop/)
// The game file inside is built with the online address baked in (EMBERFALL_GLOBAL_WS); the app updates it by itself from the server.
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import * as ResEdit from 'resedit';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), OUT = join(HERE, 'out');
const SERVER = process.env.EMBERFALL_SERVER || 'https://emberfall-s1ff.onrender.com';
const WS = process.env.EMBERFALL_GLOBAL_WS || SERVER.replace(/^http/, 'ws') + '/ws';
const VERSION = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version;

console.log('building the game file…'); execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, EMBERFALL_GLOBAL_WS: WS } });
copyFileSync(join(ROOT, 'dist', 'emberfall.html'), join(HERE, 'game-bundled.html'));
copyFileSync(join(ROOT, 'dist', 'emberfall-server.mjs'), join(HERE, 'server-bundled.mjs'));      // (and the world program for "Host a world for friends", used until the updater has fetched the current one)          // the copy shipped inside the app (used only if the very first start is offline)
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });

// the Windows executable gets the game's icon and proper file properties (no Wine needed: the resources are edited directly)
function patchExe(exe) {
  const data = ResEdit.NtExecutable.from(readFileSync(exe)), res = ResEdit.NtExecutableResource.from(data);
  const icon = ResEdit.Data.IconFile.from(readFileSync(join(HERE, 'assets', 'icon.ico'))), groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries), g = groups[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g?.id ?? 1, g?.lang ?? 1033, icon.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0]; if (vi) {
    const v = VERSION.split('.').map(Number); vi.setFileVersion(v[0] ?? 1, v[1] ?? 0, v[2] ?? 0, 0, 1033); vi.setProductVersion(v[0] ?? 1, v[1] ?? 0, v[2] ?? 0, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'Emberfall', FileDescription: 'Emberfall', InternalName: 'Emberfall', OriginalFilename: 'Emberfall.exe', CompanyName: 'Emberfall', LegalCopyright: '', ProductVersion: VERSION, FileVersion: VERSION });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(data); writeFileSync(exe, Buffer.from(data.generate()));
}

for (const [platform, label] of [['win32', 'Windows'], ['linux', 'Linux']]) {
  console.log(`packaging ${label}…`);
  const [dir] = await packager({ dir: HERE, out: OUT, name: 'Emberfall', platform, arch: 'x64', overwrite: true, prune: true, asar: true, appVersion: VERSION,
    ignore: [/^\/out($|\/)/, /^\/build\.mjs$/, /^\/package-lock\.json$/, /^\/\.gitignore$/], quiet: true });
  if (platform === 'win32') patchExe(join(dir, 'Emberfall.exe'));
  writeFileSync(join(dir, 'README.txt'), platform === 'win32'
    ? 'EMBERFALL\r\n\r\nDouble-click Emberfall.exe to play. Keep this folder together (you can move it anywhere, or make a desktop shortcut to Emberfall.exe).\r\nThe game updates itself: when the server has a new version it is downloaded the next time you open the game.\r\nF11 toggles full screen.\r\n\r\nWindows may show "Windows protected your PC" the first time because the game is not code-signed: click "More info" then "Run anyway".\r\n'
    : 'EMBERFALL\n\nRun ./Emberfall (you may need: chmod +x Emberfall). The game updates itself. F11 toggles full screen.\n');
  const name = `Emberfall-${label}.zip`; execFileSync('zip', ['-qr9', join(OUT, name), dir.split('/').pop()], { cwd: OUT }); console.log('  →', join('desktop/out', name));
}
rmSync(join(HERE, 'game-bundled.html'), { force: true }); rmSync(join(HERE, 'server-bundled.mjs'), { force: true });
