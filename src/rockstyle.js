// ROCK FAMILIES. Every outdoor region has its own kind of stone, chosen from its biome and its seed (so two grassland regions can be slate-blue and rust-red
// mountains), and the same family colours the mountains, the boulders lying around and the cliffs. A family is six tones, light to dark, plus a "moss" colour
// that grows in the cracks and at the foot of the range. Pure data + a pure picker: shared by the world generator (which records the choice on the map) and the client.
export const ROCK_FAMILIES = {
  // temperate
  slate:      { name: 'Slate',        tones: ['#d4dce8', '#a4b2c8', '#7a8aa6', '#586888', '#38445e', '#22293c'], moss: '#6f9a58', strata: 0.35, snow: true },
  granite:    { name: 'Granite',      tones: ['#ecdcc8', '#c8b098', '#a28a74', '#7a6654', '#524436', '#32281f'], moss: '#7f9a56', strata: 0.1,  snow: true },
  sandstone:  { name: 'Sandstone',    tones: ['#ecd098', '#d4a868', '#b48450', '#8a5e34', '#5e3f24', '#3a2616'], moss: '#8a9a50', strata: 1,    snow: false },
  basalt:     { name: 'Basalt',       tones: ['#b4b0c6', '#8683a0', '#636080', '#464460', '#2d2b42', '#1a1828'], moss: '#5f8a66', strata: 0,    snow: true },
  ironstone:  { name: 'Ironstone',    tones: ['#eebc9a', '#cc8a68', '#a4624a', '#7c4632', '#522c22', '#331c16'], moss: '#7f9a56', strata: 0.55, snow: false },
  // snow country
  ice:        { name: 'Glacier',      tones: ['#f4fbff', '#c8e4f6', '#98c0e0', '#6896c0', '#44688e', '#2a4062'], moss: '#9ad0c8', strata: 0.2,  snow: true },
  frostgrey:  { name: 'Frostgrey',    tones: ['#eef0f8', '#c4ccdc', '#98a4bc', '#6e7a96', '#4a5470', '#2e3650'], moss: '#8ab0a0', strata: 0.3,  snow: true },
  // desert and badlands
  redmesa:    { name: 'Red mesa',     tones: ['#f6bc94', '#de8e62', '#b8683e', '#8c482e', '#5e2e22', '#3a1c16'], moss: '#a8a050', strata: 1,    snow: false },
  ochre:      { name: 'Ochre',        tones: ['#f2d48a', '#dcae58', '#b88434', '#8a5c22', '#5c3c16', '#3a240e'], moss: '#9aa050', strata: 0.9,  snow: false },
  pale:       { name: 'Chalk',        tones: ['#ece0c0', '#d0bc92', '#ad966c', '#85704c', '#5c4c32', '#3a301e'], moss: '#9aa060', strata: 0.8,  snow: false },
  // fire country
  basaltblack:{ name: 'Black basalt', tones: ['#908698', '#665c72', '#483f54', '#31293c', '#1c1624', '#0e0a14'], moss: '#ff6a2a', strata: 0,    snow: false, glow: '#ff7a30' },
  obsidian:   { name: 'Obsidian',     tones: ['#8a98b4', '#586480', '#3c4662', '#28304a', '#161c30', '#0a0e1c'], moss: '#ff8a38', strata: 0.1,  snow: false, glow: '#ff9040' },
  ash:        { name: 'Ashstone',     tones: ['#a29a94', '#7a726c', '#585049', '#3e3733', '#26211f', '#14100f'], moss: '#e8602a', strata: 0.3,  snow: false, glow: '#e8602a' },
  // wet and strange
  moss:       { name: 'Mossrock',     tones: ['#b6c49c', '#869e72', '#5f7a50', '#435a3a', '#2a3a28', '#17221a'], moss: '#b4c868', strata: 0.2,  snow: false },
  peat:       { name: 'Peat crag',    tones: ['#aca088', '#82765f', '#5c5240', '#403828', '#27221a', '#15110c'], moss: '#86a456', strata: 0.3,  snow: false },
  violet:     { name: 'Amethyst',     tones: ['#dcc4f6', '#b08ede', '#8664b6', '#60468a', '#3e2c5e', '#241a3a'], moss: '#ff82c8', strata: 0.3,  snow: false },
  teal:       { name: 'Teal stone',   tones: ['#a8ecd8', '#6cc0ac', '#459488', '#2f6a62', '#1c4240', '#0e2626'], moss: '#ffa0d8', strata: 0.3,  snow: false },
  bone:       { name: 'Bonerock',     tones: ['#efe6cc', '#d2c6a6', '#aa9c7c', '#807458', '#584e38', '#362e22'], moss: '#b4a070', strata: 0.5,  snow: false },
  bronze:     { name: 'Bronzestone',  tones: ['#f0d09a', '#d0a460', '#a87e40', '#7a5a2c', '#503a1e', '#2e2012'], moss: '#6aa8a0', strata: 0.6,  snow: false },
  steel:      { name: 'Steelrock',    tones: ['#d2d6e0', '#a4aab8', '#7a8094', '#575c70', '#383c4e', '#212432'], moss: '#d8a050', strata: 0.1,  snow: false },
  indigo:     { name: 'Star-iron',    tones: ['#c4c4fc', '#9494e8', '#6868c0', '#46449a', '#2a2866', '#171540'], moss: '#ffe08a', strata: 0.2,  snow: true },
  coral:      { name: 'Coral rock',   tones: ['#fff2ea', '#f6cdbc', '#dca096', '#aa746c', '#724c4a', '#472e2e'], moss: '#58c8a8', strata: 0.5,  snow: false },
  pearl:      { name: 'Pearlstone',   tones: ['#f8fcfc', '#d6e8e8', '#a8c6ca', '#7c9ca4', '#506e78', '#2e4650'], moss: '#f0a8a0', strata: 0.2,  snow: false },
};
// which families suit which biome (the first is the "classic" look of that biome; the seed picks among them)
const BY_THEME = {
  main: ['slate', 'granite', 'sandstone', 'basalt', 'ironstone', 'moss'],
  snow: ['ice', 'frostgrey', 'slate'],
  desert: ['redmesa', 'ochre', 'pale', 'sandstone'],
  volcano: ['basaltblack', 'obsidian', 'ash'],
  swamp: ['moss', 'peat', 'basalt'],
  fungal: ['violet', 'teal'],
  bonewaste: ['bone', 'pale', 'ash'],
  brass: ['bronze', 'steel'],
  astral: ['indigo', 'pearl'],
  coral: ['coral', 'pearl'],
  cave: ['basalt', 'slate'], hollow: ['violet', 'indigo'],
};
const mix = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rockStyleFor = (theme, seed) => { const list = BY_THEME[theme] ?? BY_THEME.main; return list[Math.floor(mix(seed, 71, 5) * list.length) % list.length]; };
export const rockFamily = (key) => ROCK_FAMILIES[key] ?? ROCK_FAMILIES.slate;
// per-region shape of the range: how long the ridges run, which way, how tall, how steep. 0..1 numbers derived from the seed.
export const rangeShape = (seed) => ({ ang: mix(seed, 3, 9) * Math.PI, ridge1: 30 + mix(seed, 4, 9) * 26, ridge2: 18 + mix(seed, 5, 9) * 12, amp: 5.6 + mix(seed, 6, 9) * 3.8, tall: 0.88 + mix(seed, 7, 9) * 0.42, stretch: 1.0 + mix(seed, 8, 9) * 1.6, crack: mix(seed, 9, 9), snowLine: 0.38 + mix(seed, 10, 9) * 0.5 });
