// WHAT LIVES WHERE — the little animals of every region (drawn by life.js critterSprite, moved by lifeview.js). Pure data, so a test can check it.
import { EXP_ZONES } from '../expansion.js';

const BIOME_OF = {}; for (const z of EXP_ZONES) if (z.biome) BIOME_OF[z.id] = z.biome;
const REGION_ALIAS = { frost: 'snow', sky: 'snow', dune: 'desert', bone: 'desert', marsh: 'swamp', gear: 'brass', spore: 'fungal', ashen: 'volcano', wyrm: 'bonewaste', star: 'astral', coral: 'reef', abyss: 'void', crystal: 'astral', hollow: 'main', cave: 'main' };
const HAND_REGION = { town: 'ruin', greenmeadow: 'sylvan', saltmere: 'reef' };
// the region a map belongs to (its biome, else its climate): what lives there is not what lives in the next one
export const regionKey = (id, theme) => { const r = BIOME_OF[id] ?? HAND_REGION[id] ?? theme ?? 'main'; return REGION_ALIAS[r] ?? r; };
// by day / by night. Kinds in `WATER` stay near water. Every region has its own animals, and its own night life.
export const FAUNA = {
  main: { day: ['sparrow', 'butterfly', 'rabbit', 'rabbit', 'deer', 'frog'], night: ['firefly', 'firefly', 'frog'] },
  sylvan: { day: ['squirrel', 'fox', 'deer', 'butterfly', 'sparrow', 'rabbit'], night: ['firefly', 'firefly', 'owl'] },
  ruin: { day: ['crow', 'sparrow', 'cat', 'rabbit', 'crow'], night: ['firefly', 'cat', 'frog'] },
  kingdom: { day: ['sheep', 'sheep', 'dove', 'rabbit', 'butterfly', 'deer'], night: ['firefly', 'firefly', 'owl'] },
  reef: { day: ['gull', 'gull', 'crab', 'crab', 'butterfly'], night: ['crab', 'crab', 'firefly'] },
  storm: { day: ['goat', 'hawk', 'goat', 'crow', 'rabbit'], night: ['bat', 'owl'] },
  void: { day: ['crow', 'moth', 'crow'], night: ['bat', 'bat', 'moth'] },
  snow: { day: ['snowhare', 'snowhare', 'arcticfox', 'reindeer', 'owl'], night: ['owl', 'arcticfox'] },
  desert: { day: ['lizard', 'lizard', 'camel', 'vulture', 'scarab'], night: ['bat', 'scarab'] },
  swamp: { day: ['frog', 'heron', 'dragonfly', 'frog', 'snail'], night: ['firefly', 'firefly', 'frog'] },
  brass: { day: ['clockbird', 'mouse', 'clockbird', 'mouse', 'sparrow'], night: ['mouse', 'mouse'] },
  fungal: { day: ['snail', 'sporefly', 'frog', 'snail', 'sporefly'], night: ['sporefly', 'sporefly', 'snail'] },
  volcano: { day: ['salamander', 'crow', 'salamander', 'lizard'], night: ['salamander', 'bat'] },
  bonewaste: { day: ['crow', 'bonelizard', 'crow', 'vulture'], night: ['bat', 'bat', 'bonelizard'] },
  astral: { day: ['moth', 'owl', 'moth'], night: ['moth', 'moth', 'owl'] },
};
// how each animal moves: 'fly' (flutters over open ground), 'bird' (perches, takes off when you come close), 'walk'; speed in tiles/second and how close you may come before it bolts
export const CRIT = { butterfly: ['fly', 0.35, 0], firefly: ['fly', 0.35, 0], dragonfly: ['fly', 0.5, 0], moth: ['fly', 0.35, 0], sporefly: ['fly', 0.3, 0], bat: ['fly', 0.55, 0],
  sparrow: ['bird', 0.6, 2.6], crow: ['bird', 0.6, 2.6], owl: ['bird', 0.5, 3], gull: ['bird', 0.6, 2.8], hawk: ['bird', 0.6, 3], vulture: ['bird', 0.5, 3], dove: ['bird', 0.6, 2.6], clockbird: ['bird', 0.6, 2.6], heron: ['bird', 0.45, 3.4],
  deer: ['walk', 1.3, 4], reindeer: ['walk', 1.3, 4], camel: ['walk', 0.8, 3], goat: ['walk', 1.0, 3.4], sheep: ['walk', 0.6, 2.4], rabbit: ['walk', 1.1, 2.4], snowhare: ['walk', 1.1, 2.4], fox: ['walk', 1.1, 3.4], arcticfox: ['walk', 1.1, 3.4], squirrel: ['walk', 1.0, 2.4], cat: ['walk', 0.8, 2],
  mouse: ['walk', 0.9, 1.8], lizard: ['walk', 0.9, 2], salamander: ['walk', 0.8, 2], bonelizard: ['walk', 0.9, 2], crab: ['walk', 0.6, 1.8], snail: ['walk', 0.15, 0], scarab: ['walk', 0.5, 1.4], frog: ['walk', 0.5, 1.6] };
export const WATER = new Set(['frog', 'firefly', 'dragonfly', 'heron']);
export const GLOW = { firefly: ['#fff6a8', '#d8ff7a'], sporefly: ['#9affd8', '#7ae8c8'], moth: ['#cfd8ff', '#fff6c0'], salamander: ['#ffa040', '#ff7a2a'] };
