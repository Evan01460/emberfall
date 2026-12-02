// Bump when the client/server message protocol changes so that old and new builds never share a public world.
export const PROTOCOL = 16;   // 16: the world map is one landmass (every neighbour joined by a road, nineteen new roads, one impossible one removed), shops sell different weapons by region, regional dress; 15: faster connect (warm socket), per-tick event messages, lag compensation, tiered gear looks, Paragon levels and Heroic raids; 14: massive raid bosses with gimmicks and effects, laned HUD; 13: eight regional raids, raid spoils and sets, villager help requests (the world-wide events are gone); 12: windows keep clear of door lamps and signs; 11: tidier scenes (grouped stones, berry patches, apiaries, camps, signposts at the exits); 10: building details; 9: living world; 8: stones; 7: gear ids in the look
// The map data is generated, not sent: the client and the server each build the SAME tiles from the same code. If they run different versions of that code,
// the client walks through places the server thinks are walls and is dragged back ("I can't go past a certain point"). So the world's fingerprint is
// part of the version: tests/worldversion.test.js recomputes it and fails if the maps changed without this number being bumped, and a client refuses
// to join a server (and a server refuses a client) whose PROTOCOL differs.
export const WORLD_HASH = '614745e0';
