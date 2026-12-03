// Bundles the online server into ONE file (dist/emberfall-server.mjs): host/server.mjs + the game rules + the `ws` library, nothing else to install.
// The Public server hands it out at /lan-server.mjs, and the desktop app runs it for "Host a world for friends" (so the hosted world is always the same version as the game file).
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

export async function buildServerBundle(out = 'dist/emberfall-server.mjs') {
  mkdirSync('dist', { recursive: true });
  await build({
    entryPoints: ['host/server.mjs'], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node20', minify: !process.env.DEBUG_BUILD, legalComments: 'none',
    external: ['bufferutil', 'utf-8-validate'],                                                   // (optional speed-ups of `ws`; it works without them)
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    logLevel: 'warning',
  });
  return out;
}
if (import.meta.url === new URL(process.argv[1] ?? '', 'file://').href) { const o = await buildServerBundle(); console.log(`${o} built`); }
