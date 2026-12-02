// ─────────────────────────────────────────────────────────────────────────────
// TOWN WARES — every village's vendor sells the ordinary raw goods AND a few things you cannot buy anywhere else:
//   · three pieces of gear in the town's own style (named after the town, a little stronger than the same metal crafted, one built-in effect, dear),
//   · two ready-made draughts that suit the place (a miner's brew, a ferryman's tonic...).
// What a town sells follows its culture (src/culture.js). Pure data + a builder that registers the gear like any other item.
// ─────────────────────────────────────────────────────────────────────────────
import { UX, statBlock } from './uniques.js';
export const WARES = {};            // vendor key (a region id) -> { town, culture, level, gear: [item ids], draughts: [{ name, fx, n, price }] }
// the hand-made villages (the generated ones register themselves in expansion.js VILLAGES)
export const HAND_TOWNS = {
  town: { town: 'Lanternfall', culture: 'ruin', level: 3, style: 'market' }, greenmeadow: { rumor: "The Boar King's tusks are rumoured to be the size of a plough. The bandits in the north camps pay him tribute in pigs.", town: 'Hollowbrook', culture: 'sylvan', level: 3, style: 'hamlet' }, saltmere: { rumor: 'Drowned sailors walk the shore at low tide. Do not answer if they ask the time.', town: 'Saltmere Harbor', culture: 'reef', level: 6, style: 'harbor' },
  frostpeak: { rumor: 'The Frost Giant keeps the pass. The Ice Queen keeps the Frost Giant. Nobody keeps the Ice Queen.', town: 'Highfrost Hold', culture: 'frost', level: 13, style: 'fort' }, moonspire: { rumor: "On a clear night the Moon Queen's court rises from the cairns. The silver they leave behind is real.", town: 'Silverhold', culture: 'sky', level: 23, style: 'monastery' }, cinder_foundry: { rumor: 'The Forge Tyrant never sleeps and neither do his furnaces. The pay is excellent, the funerals are quick.', town: 'The Foundry Quarter', culture: 'ashen', level: 26, style: 'mining' },
  aether_reach: { rumor: 'Things fall through the sky here. Most are stones. Keep the ones that hum.', town: 'Starfall Landing', culture: 'star', level: 29, style: 'monastery' },
};
// per culture: three archetypes of gear (see ARCH in gearsets.js), the built-in effects they carry, and two draughts [name, [effect ids from DRAUGHT_FX], potency]
const STYLE = {
  ashen:   { gear: ['hammer', 'mail', 'signet'],       ux: ['emberheart', 'stoneward', 'warbound'], dr: [['Slag-Tempered Tonic', ['ironskin', 'might']], ['Kiln Draught', ['renewal']]] },
  frost:   { gear: ['mace', 'greathelm', 'wardring'],  ux: ['stoneward', 'frostbrand', 'thornmail'], dr: [['Hoarfrost Brandy', ['ironskin', 'renewal']], ['Northwind Tonic', ['focus']]] },
  marsh:   { gear: ['spear', 'cap', 'band'],           ux: ['lifebloom', 'fleetfoot', 'bloodsong'], dr: [['Ferryman\'s Cordial', ['renewal']], ['Bog-Tea', ['mend', 'clarity']]] },
  dune:    { gear: ['rapier', 'coat', 'galering'],     ux: ['stormcall', 'fleetfoot', 'deadeye'], dr: [['Caravan Water', ['renewal', 'focus']], ['Sunstone Tonic', ['might']]] },
  sylvan:  { gear: ['bow', 'coat', 'band'],            ux: ['lifebloom', 'stormcall', 'fangbite'], dr: [['Greenwood Mead', ['renewal', 'mend']], ['Hunter\'s Draught', ['focus', 'bloodlust']]] },
  ruin:    { gear: ['sword', 'helm', 'wardring'],      ux: ['warbound', 'ironhide', 'oathward'], dr: [['Digger\'s Brew', ['mend', 'ironskin']], ['Old Crown Spirits', ['might']]] },
  bone:    { gear: ['staff', 'cowl', 'sagering'],      ux: ['gravewalk', 'manawell', 'hexbound'], dr: [['Vigil Wine', ['renewal', 'clarity']], ['Graveward Tonic', ['ironskin']]] },
  storm:   { gear: ['spear', 'helm', 'galering'],      ux: ['stormcall', 'ironhide', 'deadeye'], dr: [['Rod-Keeper\'s Spirit', ['focus', 'might']], ['Thunderhead Ale', ['bloodlust']]] },
  abyss:   { gear: ['hammer', 'greathelm', 'forgecharm'], ux: ['titanblood', 'stoneward', 'ironhide'], dr: [['Lamplight Stout', ['renewal', 'ironskin']], ['Delver\'s Dram', ['mend']]] },
  crystal: { gear: ['wand', 'cowl', 'locket'],         ux: ['spellweave', 'manawell', 'hexbound'], dr: [['Prism Cordial', ['clarity', 'focus']], ['Facet Tonic', ['arcane_surge']]] },
  sky:     { gear: ['staff', 'robe', 'sagering'],      ux: ['spellweave', 'hexbound', 'manawell'], dr: [['Cloudwater', ['clarity', 'renewal']], ['Stargazer\'s Draught', ['arcane_surge']]] },
  void:    { gear: ['sword', 'plate', 'signet'],       ux: ['oathward', 'ironhide', 'fangbite'], dr: [['Sentinel\'s Ration', ['ironskin', 'renewal']], ['Wallkeeper Tonic', ['bulwark']]] },
  reef:    { gear: ['rapier', 'coat', 'band'],         ux: ['fleetfoot', 'stormcall', 'bloodsong'], dr: [['Diver\'s Draught', ['renewal', 'focus']], ['Pearl Cordial', ['mend', 'clarity']]] },
  gear:    { gear: ['pistol', 'mail', 'signet'],       ux: ['warbound', 'ironhide', 'deadeye'], dr: [['Steam Tonic', ['might', 'focus']], ['Tinker\'s Oil', ['ironskin']]] },
  spore:   { gear: ['wand', 'robe', 'locket'],         ux: ['lifebloom', 'spellweave', 'gravewalk'], dr: [['Capbrew', ['renewal', 'mend']], ['Sporewine', ['bloodlust']]] },
  wyrm:    { gear: ['mace', 'greathelm', 'signet'],    ux: ['titanblood', 'emberheart', 'stoneward'], dr: [['Drake-Hunter\'s Mead', ['might', 'ironskin']], ['Boneash Tonic', ['berserk']]] },
  star:    { gear: ['staff', 'cowl', 'locket'],        ux: ['spellweave', 'manawell', 'hexbound'], dr: [['Moonmilk', ['clarity', 'renewal']], ['Listener\'s Draught', ['arcane_surge', 'focus']]] },
  kingdom: { gear: ['sword', 'plate', 'wardring'],     ux: ['oathward', 'ironhide', 'warbound'], dr: [['Royal Reserve', ['mend', 'ironskin']], ['Court Tonic', ['focus', 'clarity']]] },
};
// WHAT EACH PLACE FIGHTS WITH. Towns of one culture do not all sell the same weapon: the nth town of a culture takes the nth weapon of its pool, so neighbours differ and the
// pools follow how people live (harbours sell rapiers and pirates' revolvers, marsh-folk spears and bows, clockwork towns revolvers and hammers, smiths hammers and mauls, hill
// farmers bows and spears...). The kingdom's five towns are listed one by one, each with the armour of its own trade.
const WEAPONS = {
  ashen: ['hammer', 'mace', 'sword'], frost: ['mace', 'spear', 'bow'], marsh: ['spear', 'bow'], dune: ['rapier', 'bow', 'spear'], sylvan: ['bow', 'spear', 'sword'], ruin: ['sword', 'mace', 'spear'],
  bone: ['staff', 'wand', 'mace'], storm: ['bow', 'spear', 'rapier'], abyss: ['hammer', 'mace'], crystal: ['wand', 'staff'], sky: ['staff', 'staff', 'wand'], void: ['sword', 'spear', 'mace'],
  reef: ['rapier', 'pistol', 'spear'], gear: ['pistol', 'hammer', 'pistol'], spore: ['wand', 'bow', 'staff'], wyrm: ['mace', 'spear', 'hammer'], star: ['staff', 'wand'],
  kingdom: ['bow', 'sword', 'spear', 'mace', 'rapier'],
};
const ARMOURS = { kingdom: ['coat', 'plate', 'plate', 'mail', 'coat'] };
// What town gear costs: hours of a typical player's gold income at that level (about 1150 gilt per level per hour of killing, see scripts/balance.mjs), so a piece is an evening's
// saving rather than a few minutes' loot. The first piece is open to everybody, the second needs the town's trust (renown "Known"), the third its regard ("Trusted"), and each piece
// can be bought once per real day. (They used to cost three to five minutes of income, and were stronger than the same metal crafted.)
export const RENOWN_NEED = [0, 150, 600];
export const shopPrice = (level, n = 0) => Math.round((1150 * Math.max(6, level) * (1.2 + level * 0.018 + n * 0.35)) / 3 / 10) * 10;   // (the vendor then charges WARE_MARKUP x this, see economy.js)
export function buildWares({ ITEMS, TIERS, ARCH, registerGear, VILLAGES, extra = {} }) {
  const tierFor = (L) => { let t = TIERS[0]; for (const x of TIERS) if (x.lvl <= L + 2) t = x; return t; };
  const towns = { ...HAND_TOWNS, ...VILLAGES, ...extra }, nth = {};
  for (const [key, v] of Object.entries(towns)) {
    const St = STYLE[v.culture] ?? STYLE.ruin, T = tierFor(v.level), ti = TIERS.indexOf(T), gear = [], i = nth[v.culture] = (nth[v.culture] ?? -1) + 1, wp = WEAPONS[v.culture], ap = ARMOURS[v.culture];
    const kinds = [wp ? wp[i % wp.length] : St.gear[0], ap ? ap[i % ap.length] : St.gear[1], St.gear[2]];
    kinds.forEach((ak, n) => {
      const A = ARCH[ak]; if (!A) return; const id = `w_${key}_${n}`, boost = 1.0;
      ITEMS[id] = { n: `${v.town} ${A.name}`, k: 'gear', slot: A.slot, icon: '', fits: A.fits, ware: key, ux: [St.ux[n % St.ux.length]], ...statBlock(T, A, boost, ti), q0: 0.7,
        desc: `Made in ${v.town}, and sold nowhere else. ${UX[St.ux[n % St.ux.length]].name}.` };
      const it = ITEMS[id]; it.v = shopPrice(v.level, n); it.renownNeed = RENOWN_NEED[n] ?? 600; registerGear(id, T.id, ak); gear.push(id);
    });
    WARES[key] = { town: v.town, culture: v.culture, level: v.level, gear, draughts: St.dr.map(([name, ids], n) => ({ name, fx: ids.map((id) => ({ id, k: 1 + Math.min(0.5, v.level / 200) })), n: 3, price: Math.round((60 + v.level * 12) * (1 + n * 0.4)) })) };
  }
  return Object.keys(WARES).length;
}

// Renown: every purchase makes you better known in that town, and a town gives its regulars a better price (and the kingdom a title).
export const RENOWN_TIERS = [{ at: 0, name: 'Stranger', off: 0 }, { at: 150, name: 'Known', off: 0.05 }, { at: 600, name: 'Trusted', off: 0.1 }, { at: 2000, name: 'Honoured', off: 0.15 }];
export const renownTier = (n = 0) => [...RENOWN_TIERS].reverse().find((t) => n >= t.at);
