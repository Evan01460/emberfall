// Prints the HP_CAL table for src/units.js: for each level on the grid, the median base-class variant (geared as the model expects) is timed against the real monsters of that
// level band with calibration switched off, and the factor that would bring that to the target fight length is printed.   node scripts/hpcal.mjs
import { audit, variants } from './fightsim.mjs';
import { CAL_LEVELS } from '../src/units.js';
const target = { mob: (L) => 7 + 0.03 * L, elite: (L) => 30 + 0.2 * L, boss: (L) => 110 + 0.7 * L };
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const base = variants().filter((v) => v.kind === 'base'), out = { mob: [], elite: [], boss: [] };
for (const L of CAL_LEVELS) { const rows = base.map((v) => audit(v, L, 'expected')); for (const r of ['mob', 'elite', 'boss']) { const t = med(rows.filter((x) => x[r]).map((x) => x[r].ttk)); out[r].push(+(target[r](L) / t).toFixed(3)); console.error(`L${L} ${r}: median fight ${t.toFixed(1)} s -> x${out[r].at(-1)}`); } }
console.log(JSON.stringify(out));
