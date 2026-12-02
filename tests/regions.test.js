// Regions sell and wear different things: each town's weapon follows how its people live, and every class still finds weapons across the whole level range.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ARCH, tierOf, archOf } from '../src/data.js';
import { WARES } from '../src/wares.js';

test('town wares: weapons differ between regions, and every class can still shop for one', () => {
  const kinds = new Set(), byCulture = {};
  for (const [key, w] of Object.entries(WARES)) { const ak = archOf(w.gear[0]); assert.equal(ARCH[ak].slot, 'weapon', `${key}: the first ware is a weapon`); kinds.add(ak); (byCulture[w.culture] ??= []).push(ak); assert.equal(w.gear.length, 3); for (const id of w.gear) { assert.ok(tierOf(id), id); assert.ok(ITEMS[id].ware === key); } }
  assert.ok(kinds.size >= 8, `${kinds.size} different weapons on sale (${[...kinds]})`); for (const k of ['spear', 'pistol', 'rapier', 'bow', 'hammer', 'staff', 'sword', 'mace', 'wand']) assert.ok(kinds.has(k), `somebody sells a ${k}`);
  for (const c of ['kingdom', 'ashen', 'reef', 'gear', 'spore', 'wyrm', 'sky']) assert.ok(new Set(byCulture[c]).size >= 2, `${c}: its towns do not all sell the same weapon (${byCulture[c]})`);
  for (const cls of ['warrior', 'mage', 'archer', 'merchant', 'blacksmith', 'alchemist', 'desperado']) { const towns = Object.values(WARES).filter((w) => ITEMS[w.gear[0]].fits?.includes(cls)); assert.ok(towns.length >= (cls === 'blacksmith' ? 2 : 3), `${cls}: ${towns.length} towns sell a weapon for them`); const lv = towns.map((w) => w.level); assert.ok(Math.max(...lv) - Math.min(...lv) >= 5, `${cls}: across levels`); }
});

import { FAUNA, CRIT, regionKey } from '../src/client/fauna.js';
import { ATTIRE, attireFor, ATTIRE_OF_THEME, ATTIRE_OF_CULTURE } from '../src/client/attire.js';
import { WORLD_POS, getMap } from '../src/world.js';

test('every region has its own animals and its own dress, and every kind is defined', () => {
  for (const [r, F] of Object.entries(FAUNA)) for (const k of [...F.day, ...F.night]) assert.ok(CRIT[k], `${r}: ${k} has no movement`);
  const lists = new Set(Object.values(FAUNA).map((F) => [...new Set(F.day)].sort().join()));
  assert.ok(lists.size >= 14, `${lists.size} different animal sets across ${Object.keys(FAUNA).length} regions`);
  const keys = new Set(), dress = new Set();
  for (const id of Object.keys(WORLD_POS)) { const m = getMap(id), r = regionKey(id, m.theme); assert.ok(FAUNA[r], `${id}: region "${r}" has no animals`); keys.add(r); const a = attireFor(m.theme, WARES[id]?.culture ?? null); if (a) { assert.ok(ATTIRE[a], `${id}: dress ${a} is not drawn`); dress.add(a); } }
  assert.ok(keys.size >= 12, `${keys.size} regions seen: ${[...keys]}`); assert.ok(dress.size >= 12, `${dress.size} kinds of dress worn: ${[...dress]}`);
  for (const v of [...Object.values(ATTIRE_OF_THEME), ...Object.values(ATTIRE_OF_CULTURE)]) assert.ok(ATTIRE[v], v);
  // a cold region dresses for the cold, and a warm one does not
  assert.equal(attireFor('snow', 'frost'), 'winter'); assert.equal(attireFor('desert', 'dune'), 'desert'); assert.notEqual(attireFor('desert', 'dune'), attireFor('snow', 'frost'));
});
