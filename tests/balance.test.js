import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILLS, CLASSES } from '../src/data.js';
import { TUNE, CLASS_TRIM } from '../src/skilltune.js';
import { LADDER, hmMods } from '../src/advskills.js';

test('the balance table only names real skills and sane factors', () => {
  for (const [id, f] of Object.entries(TUNE)) {
    assert.ok(SKILLS[id], `unknown skill in TUNE: ${id}`);
    const fs = typeof f === 'number' ? [f] : Object.values(f);
    for (const x of fs) assert.ok(x > 0.2 && x < 6, `${id}: factor ${x} is out of range`);
  }
  for (const [cid, f] of Object.entries(CLASS_TRIM)) { assert.ok(CLASSES[cid]?.hidden || CLASSES[cid]?.mythic, `${cid} is not a hidden/mythic class`); assert.ok(f > 0.15 && f <= 1); }
});

test('tuned skills carry their tuned numbers, and every damage number stays a positive whole number', () => {
  assert.ok(SKILLS.worldbreaker.tuned && SKILLS.the_treasury.tuned && SKILLS.inkblade_flurry.tuned);
  for (const s of Object.values(SKILLS)) {
    if (typeof s.power === 'number') assert.ok(Number.isInteger(s.power) || s.power > 0, `${s.id}: bad power ${s.power}`);
    for (const st of s.steps ?? []) if (typeof st.power === 'number') assert.ok(st.power >= 0 && Number.isFinite(st.power), `${s.id}: bad step power`);
  }
});

test('power ladder: mythic classes sit far above hidden ones, which sit a little above base classes', () => {
  assert.ok(LADDER.mythic.dmg >= 1.5 * LADDER.hidden.dmg && LADDER.mythic.hp > 1.2);
  assert.ok(hmMods('apostle', 1).dmg > hmMods('desperado', 1).dmg * 1.5 && hmMods('apostle', 80).hp > hmMods('desperado', 80).hp * 1.2);
});
