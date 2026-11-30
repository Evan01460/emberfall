// The element of a boss (from its colour): decides how its patterns, auras and particles look. Shared by the boss scripts (server) and the boss art (client).
export const ELEMENTS = ['fire', 'ice', 'void', 'storm', 'earth', 'poison', 'holy'];
export const ELEMENT_COLOR = { fire: '#ff7a3a', ice: '#8ad8ff', void: '#b070ff', storm: '#ffe04a', earth: '#c8a060', poison: '#7aff6a', holy: '#fff0a0' };
// the boss's colour decides its element
export function elementOf(color = '#888888') {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color); if (!m) return 'earth';
  const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12) return mx > 0.75 ? 'holy' : 'earth';
  let hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hu = (hu * 60 + 360) % 360;
  return hu < 20 || hu >= 340 ? 'fire' : hu < 45 ? (mx > 0.85 ? 'fire' : 'earth') : hu < 70 ? 'storm' : hu < 165 ? 'poison' : hu < 255 ? 'ice' : 'void';
}
