// BALANCE TABLE for the signature skills. Measured with tools/skillbalance.mjs (every skill alone, on cooldown, in the real server loop, at the level
// it unlocks) and compared with the other skills of similar level. Numbers here multiply a skill's damage ("power") after it is registered, so the
// skill definitions themselves stay readable:
//   id: factor            -> every damage number of the skill
//   id: { step: factor }  -> only the steps of that type (bombs, rain, rings, nova, zone, ...); 'all' = the skill's own power and every step
// A factor under 1 is a nerf, over 1 a buff. Re-run the tool after changing anything.
export const TUNE = {
  // too strong: several times what the next-best skill of their level does
  slag_pit: 0.55, bounty: { bombs: 0.4, rain: 0.7 }, unmake: { bombs: 0.45, rings: 0.85 }, compound_interest: { bombs: 0.35 },
  homunculus_legion: 0.6, the_treasury: 0.55, the_last_dark: 0.65, world_forge: 0.8, null_veil: 0.6,
  living_library: 0.7, treant_guardian: 0.7, spore_swarm: 0.7, shade_legion: 0.75, wild_companion: 0.75,
  // too weak: far under what their level's skills do (their kit-mates are fine)
  worldbreaker: 3.5, hunters_moon: 2.5, molten_tide: 3, cyclone_wall: 2.5, meteor_swarm: 2.5, soul_chain: 1.8, chain_reaction: 3, sold: 1.8,
  piercing_gale: 1.5, thorn_barrage: 1.6, panacea_rain: 4,
};
// POWER LADDER (measured with tools/ladder.mjs, no gear): ascended base classes < hidden classes (a bit stronger, ~1.3x) << mythic classes (only one player per
// server can ever hold each: ~2.5x a hidden class). These per-class trims even out the hidden/mythic classes among themselves; the step between the
// three tiers is set by LADDER in advskills.js (a flat damage / health multiplier per tier).
export const CLASS_TRIM = { archivist: 0.38, desperado: 0.55, broker: 0.4, soulsmith: 0.215, transmuter: 0.34, apostle: 0.4, void_sovereign: 0.48, titan_forgemaster: 0.5, philosopher: 0.65, gilded: 0.55 }
const NOT_DAMAGE = new Set(['heal', 'guard', 'taunt', 'buff']);
const scaleObj = (o, f) => { if (typeof o.power === 'number' && o.power > 0) o.power = Math.max(1, Math.round(o.power * f)); if (o.land && typeof o.land.power === 'number' && o.land.power > 0) o.land = { ...o.land, power: Math.max(1, Math.round(o.land.power * f)) }; };
export function applyTune(skills) {
  for (const s of Object.values(skills)) {
    if (s.tuned) continue; const t = TUNE[s.id], trim = NOT_DAMAGE.has(s.kind) ? 1 : (CLASS_TRIM[s.cls?.[0]] ?? 1);
    if (t == null && trim === 1) continue; s.tuned = true;
    const per = typeof t === 'object' ? t : null, all = typeof t === 'number' ? t : per?.all ?? 1, f0 = all * trim;
    if (f0 !== 1 && (!per || per.all != null || Object.keys(per).length === 0)) scaleObj(s, f0); else if (trim !== 1) scaleObj(s, trim);
    if (Array.isArray(s.steps)) s.steps = s.steps.map((st) => { const f = (per && per[st.t] != null ? per[st.t] : all) * trim; if (f === 1 || typeof st.power !== 'number' || st.power <= 0) return st; const c = { ...st }; scaleObj(c, f); return c; });
  }
}
