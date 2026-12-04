// FINDING FRIENDS' WORLDS — a world that is being hosted shouts its name on the local network every second or two (a tiny UDP broadcast), and the title screen lists what it hears,
// so joining is one click instead of typing an address. Pure Node (dgram), so tests/lanhost.test.js can run it for real.
import dgram from 'node:dgram';
import { networkInterfaces } from 'node:os';

export const DISCOVERY_PORT = 41234;
const ip4 = (s) => s.split('.').reduce((n, x) => n * 256 + (+x | 0), 0) >>> 0, str4 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
// the broadcast address of every network this computer is on (192.168.1.255 for a typical home Wi-Fi), plus the catch-all one
export function broadcastTargets(list = networkInterfaces()) {
  const out = new Set(['255.255.255.255']);
  for (const arr of Object.values(list)) for (const a of arr ?? []) if ((a.family === 'IPv4' || a.family === 4) && !a.internal && a.netmask) out.add(str4((ip4(a.address) | ~ip4(a.netmask)) >>> 0));
  return [...out];
}

export function announce({ name, port, targets = broadcastTargets(), everyMs = 1500, udpPort = DISCOVERY_PORT }) {
  const sock = dgram.createSocket('udp4'); let timer = null, closed = false;
  const msg = Buffer.from(JSON.stringify({ emberfall: 1, name: String(name).slice(0, 40), port }));
  const send = () => { if (!closed) for (const t of targets) { try { sock.send(msg, udpPort, t, () => {}); } catch { /* that network is gone */ } } };
  sock.on('error', () => {});
  sock.bind(0, () => { try { sock.setBroadcast(true); } catch { /* no broadcast here */ } send(); timer = setInterval(send, everyMs); timer.unref?.(); });
  return { stop() { closed = true; clearInterval(timer); try { sock.close(); } catch { /* closed */ } } };
}

// listen for announcements; list() → [{ name, host, port }] of the worlds heard in the last `ttlMs`
export function discover({ udpPort = DISCOVERY_PORT, ttlMs = 6000 } = {}) {
  const seen = new Map(); let sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }), ok = true;
  sock.on('error', () => { ok = false; try { sock.close(); } catch { /* closed */ } });     // (port in use or no network: the typed address still works)
  sock.on('message', (buf, rinfo) => {
    try { const m = JSON.parse(buf.toString('utf8')); if (m?.emberfall !== 1 || !Number.isInteger(m.port) || m.port < 1 || m.port > 65535) return; seen.set(`${rinfo.address}:${m.port}`, { name: String(m.name ?? 'A world').slice(0, 40), host: rinfo.address, port: m.port, at: Date.now() }); } catch { /* not ours */ }
  });
  try { sock.bind(udpPort); } catch { ok = false; }
  return { get ok() { return ok; }, list() { const now = Date.now(); for (const [k, v] of seen) if (now - v.at > ttlMs) seen.delete(k); return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name)).map(({ name, host, port }) => ({ name, host, port })); }, stop() { try { sock.close(); } catch { /* closed */ } } };
}
