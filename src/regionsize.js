// Region sizes. Every region used to be one of two sizes; now a region's size comes from what it is - a hub is broad, a spur is a tight side valley, the
// crown regions sprawl - plus its own aspect ratio, so a walk through the world is not a walk through identical rooms. Deterministic from the seed.
const rnd = (seed, k) => { let v = (seed * 374761393 + k * 668265263) | 0; v = (v ^ (v >>> 13)) * 1274126177 | 0; return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
const RANGE = { hub: [148, 200], ring: [124, 196], crown: [184, 240], spur: [96, 140], kingdom: [136, 184], cave: [96, 148], leaf: [100, 148], realm: [128, 200] };
export function regionSize(spec) {
  const key = spec.kind === 'cave' ? 'cave' : spec.role ?? (spec.leaf ? 'leaf' : 'realm'), [lo, hi] = RANGE[key] ?? RANGE.realm;
  let w = lo + rnd(spec.seed, 1) * (hi - lo); const aspect = 0.6 + rnd(spec.seed, 2) * 0.36;
  const needsRoom = (spec.landmarks ?? []).some((l) => l.t === 'castle'); if (needsRoom) w = Math.max(w, 176);
  w = Math.round(w / 4) * 4; let h = Math.round((w * aspect) / 4) * 4; h = Math.max(needsRoom ? 136 : 76, Math.min(176, h));
  return { w, h };
}
