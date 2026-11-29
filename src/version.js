// Bump when the client/server message protocol changes so that old and new builds never share a public world.
export const PROTOCOL = 8;   // 8: stones, trees kept off mountains, props never overlap; 7: the look string carries gear ids
// The map data is generated, not sent: the client and the server each build the SAME tiles from the same code. If they run different versions of that code,
// the client walks through places the server thinks are walls and is dragged back ("I can't go past a certain point"). So the world's fingerprint is
// part of the version: tests/worldversion.test.js recomputes it and fails if the maps changed without this number being bumped, and a client refuses
// to join a server (and a server refuses a client) whose PROTOCOL differs.
export const WORLD_HASH = '6d2166d4';
