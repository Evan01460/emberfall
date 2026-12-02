// ATLAS ICONS — every symbol on the atlas, drawn pixel by pixel in the game's own style: a 1px dark outline (sprite() adds it), three tones lit from the upper left, no flat
// colour and no translucency. 12×12 art pixels each. `ramp` gives [darkest … lightest].
import { sprite } from '../../src/client/px.js';
import { ramp } from '../../src/client/art.js';

const ROOF = ramp('#c8483a'), WALL = ramp('#e8d8b0'), WOOD = ramp('#8a5a2e'), STONE = ramp('#8a8a98'), DARK = ramp('#3a3446'), GOLD = ramp('#e0b24a'), CRYS = ramp('#4aa8ff'), BONE = ramp('#e8e4d0'), FIRE = ramp('#ff8a2e'), RED = ramp('#d83a3a'), CLOTH = ramp('#d8503a'), STEEL = ramp('#aab4c8'), VIOLET = ramp('#8a5ac8');
const circle = (p, cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) p.p(cx + x, cy + y, c); };

export const ICONS = {
  // a house with a chimney, a lit window and a door
  house: () => sprite(12, 12, (p) => {
    p.r(2, 6, 8, 5, WALL[3]); p.r(2, 6, 1, 5, WALL[4]); p.r(9, 6, 1, 5, WALL[1]); p.r(2, 10, 8, 1, WALL[1]);
    for (let i = 0; i < 5; i++) { p.r(5 - i, 1 + i, 2 + i * 2, 1, ROOF[i === 0 ? 4 : i % 2 ? 3 : 2]); } p.r(0, 6, 12, 1, ROOF[1]);
    p.r(8, 1, 2, 3, STONE[2]); p.r(8, 1, 2, 1, STONE[4]); p.r(5, 7, 2, 4, WOOD[2]); p.p(5, 7, WOOD[3]); p.p(6, 9, GOLD[4]); p.r(3, 7, 2, 2, GOLD[3]); p.p(3, 7, GOLD[4]);
  }),
  // a keep: two towers, battlements, a gate and a banner
  castle: () => sprite(12, 12, (p) => {
    p.r(1, 4, 3, 7, STONE[3]); p.r(8, 4, 3, 7, STONE[3]); p.r(3, 6, 6, 5, STONE[2]); p.r(1, 4, 1, 7, STONE[4]); p.r(8, 4, 1, 7, STONE[4]); p.r(3, 6, 1, 5, STONE[3]);
    for (const x of [1, 3, 8, 10]) p.r(x, 3, 1, 1, STONE[4]); p.r(5, 5, 2, 1, STONE[4]); p.r(5, 8, 2, 3, DARK[1]); p.p(5, 8, DARK[2]); p.p(6, 7, DARK[1]);
    p.p(2, 6, GOLD[4]); p.p(9, 6, GOLD[4]); p.r(5, 0, 1, 3, WOOD[3]); p.r(6, 0, 2, 2, RED[3]); p.p(6, 0, RED[4]);
  }),
  // the mouth of a dungeon: a rocky mound with a dark arch and two red eyes in the dark
  dungeon: () => sprite(12, 12, (p) => {
    for (let y = 2; y < 11; y++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - ((y - 10) / 8.5) ** 2)) * 5.6); p.r(6 - w, y, w * 2, 1, STONE[y < 5 ? 4 : y < 8 ? 3 : 2]); }
    p.r(2, 9, 8, 2, STONE[1]); p.r(4, 6, 4, 5, DARK[0]); p.r(5, 5, 2, 1, DARK[0]); p.p(5, 8, RED[4]); p.p(7, 8, RED[4]); p.r(3, 5, 1, 1, STONE[4]); p.r(8, 4, 1, 1, STONE[4]);
  }),
  // a raid gate: crossed swords over a red gem, so it reads as "a fight for several players"
  raid: () => sprite(12, 12, (p) => {
    p.line(1, 10, 9, 1, STEEL[3]); p.line(10, 10, 2, 1, STEEL[3]); p.line(2, 10, 10, 1, STEEL[4]); p.line(9, 10, 1, 1, STEEL[2]);
    p.r(0, 9, 3, 1, GOLD[3]); p.r(9, 9, 3, 1, GOLD[3]); p.r(1, 10, 1, 2, WOOD[2]); p.r(10, 10, 1, 2, WOOD[2]); p.p(0, 1, '#ffffff'); p.p(11, 1, '#ffffff');
    circle(p, 6, 6, 2, RED[2]); p.p(5, 5, RED[4]); p.p(6, 7, RED[1]); p.r(4, 3, 4, 1, GOLD[3]);
  }),
  // a waystone: a blue crystal on a stone foot, with a spark
  waystone: () => sprite(12, 12, (p) => {
    p.r(5, 0, 2, 1, CRYS[4]); p.r(4, 1, 4, 2, CRYS[3]); p.r(3, 3, 6, 3, CRYS[3]); p.r(4, 6, 4, 2, CRYS[2]); p.r(5, 8, 2, 1, CRYS[1]);
    p.r(3, 3, 1, 3, CRYS[4]); p.p(4, 1, CRYS[4]); p.r(8, 3, 1, 3, CRYS[1]); p.p(5, 2, '#ffffff'); p.p(5, 4, CRYS[4]);
    p.r(2, 9, 8, 2, STONE[2]); p.r(2, 9, 8, 1, STONE[3]); p.p(0, 4, '#bfe6ff'); p.p(11, 2, '#bfe6ff');
  }),
  // the lair of a region's boss: a skull
  lair: () => sprite(12, 12, (p) => {
    circle(p, 6, 5, 4, BONE[3]); p.r(3, 8, 6, 2, BONE[3]); p.r(4, 10, 1, 1, BONE[2]); p.r(6, 10, 1, 1, BONE[2]); p.r(7, 10, 1, 1, BONE[2]);
    p.r(3, 2, 2, 2, BONE[4]); p.r(3, 4, 2, 3, DARK[0]); p.r(7, 4, 2, 3, DARK[0]); p.p(4, 5, RED[3]); p.p(8, 5, RED[3]); p.p(6, 7, DARK[1]); p.r(8, 3, 1, 4, BONE[2]);
  }),
  // a camp: a tent with a flap and a small fire beside it
  camp: () => sprite(12, 12, (p) => {
    for (let i = 0; i < 6; i++) p.r(5 - i + 1, 2 + i, 2 + (i - 0) * 2 - 0, 1, i < 2 ? CLOTH[4] : CLOTH[i % 2 ? 3 : 2]);
    p.r(0, 8, 11, 1, CLOTH[1]); p.r(5, 6, 3, 3, DARK[0]); p.p(6, 6, DARK[1]); p.r(4, 1, 1, 1, WOOD[3]);
    p.p(10, 7, FIRE[4]); p.r(10, 8, 1, 1, FIRE[3]); p.r(9, 9, 3, 1, WOOD[2]);
  }),
  // a ruin: two broken columns and a fallen block
  ruin: () => sprite(12, 12, (p) => {
    p.r(1, 3, 3, 8, STONE[3]); p.r(1, 3, 1, 8, STONE[4]); p.r(3, 3, 1, 8, STONE[2]); p.r(0, 2, 5, 1, STONE[4]); p.p(1, 1, STONE[3]);
    p.r(7, 6, 3, 5, STONE[3]); p.r(7, 6, 1, 5, STONE[4]); p.r(9, 6, 1, 5, STONE[2]); p.p(8, 5, STONE[4]); p.r(6, 5, 1, 1, STONE[3]);
    p.r(4, 9, 3, 2, STONE[2]); p.r(4, 9, 3, 1, STONE[3]); p.r(0, 11, 11, 1, STONE[1]);
  }),
  // a tower: the Endless Spire
  spire: () => sprite(12, 12, (p) => {
    p.r(4, 3, 4, 8, VIOLET[3]); p.r(4, 3, 1, 8, VIOLET[4]); p.r(7, 3, 1, 8, VIOLET[1]); p.r(5, 1, 2, 2, VIOLET[3]); p.p(5, 0, VIOLET[4]); p.p(6, 0, GOLD[4]);
    p.r(3, 10, 6, 2, STONE[2]); p.p(5, 5, GOLD[4]); p.p(6, 7, GOLD[4]); p.p(5, 9, GOLD[3]); p.r(2, 4, 2, 1, VIOLET[2]); p.r(8, 6, 2, 1, VIOLET[2]);
  }),
  // "you are here"-style star for the capital
  star: () => sprite(12, 12, (p) => {
    p.r(5, 0, 2, 12, GOLD[3]); p.r(0, 5, 12, 2, GOLD[3]); p.r(3, 3, 6, 6, GOLD[3]); p.r(4, 4, 4, 4, GOLD[4]); p.r(5, 5, 2, 2, '#ffffff'); p.r(5, 0, 1, 3, GOLD[4]); p.r(0, 5, 3, 1, GOLD[4]);
  }),
};
