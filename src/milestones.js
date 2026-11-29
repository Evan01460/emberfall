// ─────────────────────────────────────────────────────────────────────────────
// LEVEL MILESTONES — levelling is slow now, so past level 30 every fifth level is an event of its own, all the way to 100:
//   · a permanent VETERAN bonus (more HP, a little more damage) that stacks with every milestone reached,
//   · a cache: gilt, rare materials, and from level 40 a skill Tome your class can use,
//   · a title at 40 / 60 / 80 / 100.
// Pure data; progress.js hands the rewards out and units.js applies the bonus.
// ─────────────────────────────────────────────────────────────────────────────
export const MILESTONE_LEVELS = [30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
export const milestonesReached = (level) => MILESTONE_LEVELS.filter((l) => level >= l).length;
// +1.5% max HP, +1% attack and damage per milestone: +22% HP and +15% at level 100 - felt, not a different game
export const milestoneMods = (level) => { const n = milestonesReached(level); return n ? { hp: 1 + 0.015 * n, atk: 1 + 0.01 * n, dmg: 1 + 0.01 * n } : null; };
export const MILESTONE_TITLES = { 40: 'Hardened', 60: 'Warlord', 80: 'Paragon', 100: 'Living Legend' };
export function milestoneReward(level) {
  const big = level % 10 === 0;
  return {
    level, gilt: Math.round(level * level * 2.5), items: { echo_shard: Math.ceil(level / 15), ...(level >= 50 ? { starmetal: big ? 2 : 1 } : {}), ...(level >= 40 ? { coal: 10 + level / 2 } : {}) },
    tome: level >= 40, title: MILESTONE_TITLES[level] ?? null,
    text: `Level ${level}! A milestone: the Veteran bonus grows (+1.5% HP, +1% damage), and a cache awaits.`,
  };
}
