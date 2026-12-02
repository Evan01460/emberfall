// Renders the world atlas (a poster of every region, road, wall and landmark) to atlas.png.   node tools/atlas.mjs [out.png]
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const HERE = dirname(fileURLToPath(import.meta.url)), out = resolve(process.argv[2] ?? join(HERE, '..', 'dist', 'atlas.png'));
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
await build({ entryPoints: [join(HERE, 'atlas', 'entry.js')], bundle: true, outfile: join(HERE, 'atlas', 'bundle.js'), format: 'iife', logLevel: 'error', minify: false });
const b = await chromium.launch({ args: ['--disable-gpu'] }), pg = await b.newPage({ viewport: { width: 1600, height: 1000 } }), errs = []; pg.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); pg.on('console', (m) => console.log('  page:', m.text().slice(0, 160)));
await pg.goto('file://' + join(HERE, 'atlas', 'index.html')); await Promise.race([pg.waitForFunction(() => window.__done, null, { timeout: 900000, polling: 500 }), new Promise((_, rej) => { const t = setInterval(() => { if (errs.length) { clearInterval(t); rej(new Error('the page failed: ' + errs[0])); } }, 500); })]);
const st = await pg.evaluate(() => window.__stats); console.log('atlas', JSON.stringify(st), errs.length ? errs : '');
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, await (await pg.$('#atlas')).screenshot()); console.log('wrote', out); await b.close();
