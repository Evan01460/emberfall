// Where "the global world" lives. Three ways, in order:
//  1. a dedicated server baked into this build (EMBERFALL_GLOBAL_WS=wss://… node build.mjs), or written into the page by the server that serves it  — one always-on world for everyone
//  2. this page itself is served by an Emberfall Node host (GET /health answers)  — visitors of that URL share that server
//  3. otherwise the zero-setup peer-to-peer public room
/* global __GLOBAL_WS__ */
const BUILT = typeof __GLOBAL_WS__ !== 'undefined' ? __GLOBAL_WS__ : '';
// the host name of the Public world's address (baked into the build or written into the page), or ''
export function publicHost() {
  const u = BUILT || (typeof window !== 'undefined' && typeof window.__EMBERFALL_WS__ === 'string' ? window.__EMBERFALL_WS__ : ''); try { return u ? new URL(u).host : ''; } catch { return ''; }
}
export async function dedicatedServer() {
  try { const o = localStorage.getItem('emberfall-global'); if (o) return o; } catch { /* ignore */ }
  const q = new URLSearchParams(location.search).get('global'); if (q) return q;
  if (BUILT) return BUILT;
  if (typeof window !== 'undefined' && typeof window.__EMBERFALL_WS__ === 'string' && /^wss?:\/\//.test(window.__EMBERFALL_WS__)) return window.__EMBERFALL_WS__;   // written into the page by the server that hands it out (host/server.mjs), so a copy kept on a player's computer knows where its world is
  if (/^https?:$/.test(location.protocol) && location.host && location.host !== 'null') {
    try { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1500); const r = await fetch('/health', { signal: ctl.signal }); clearTimeout(t); if (r.ok) { const j = await r.json(); if (j && typeof j.players === 'number') return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; } } catch { /* not a node host */ }
  }
  return '';
}

// What a player types for "My own server" → the WebSocket address. A host's number is enough: "192.168.1.23", "192.168.1.23:8081", "my-pc", "friend.example.com",
// "http://192.168.1.23:8080" and the full "ws://192.168.1.23:8080/ws" all work. A bare computer name or number gets the default port 8080 and plain ws; a real web address gets wss.
export function normalizeServer(input) {
  let t = String(input ?? '').trim(); if (!t) return '';
  if (/^wss?:\/\//i.test(t)) return /^wss?:\/\/[^/]+\/?$/i.test(t) ? t.replace(/\/?$/, '/ws') : t;
  t = t.replace(/^https?:\/\//i, (m) => (/^https/i.test(m) ? 'https://' : 'http://'));
  const secure = /^https:\/\//i.test(t); t = t.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!t) return '';
  const port = /:(\d{1,5})$/.exec(t), hostOnly = t.replace(/:\d{1,5}$/, '');
  const local = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostOnly) || !hostOnly.includes('.') || /\.(local|lan|home|internal)$/i.test(hostOnly);
  if (secure || (!local && !port)) return `wss://${t}/ws`;
  return `ws://${hostOnly}:${port ? port[1] : 8080}/ws`;
}
// the same address as a page link a browser can open (what a friend types into a browser's address bar)
export const pageUrlOf = (ws) => String(ws).replace(/^ws(s?):/, 'http$1:').replace(/\/ws$/, '');
