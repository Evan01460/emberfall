// Bump when the client/server message protocol changes so that old and new builds never share a public world.
export const PROTOCOL = 10;   // 10: building details (doormats, lamps, signs, windows, gardens); 9: living world; 8: stones; 7: gear ids in the look
// The map data is generated, not sent: the client and the server each build the SAME tiles from the same code. If they run different versions of that code,
// the client walks through places the server thinks are walls and is dragged back ("I can't go past a certain point"). So the world's fingerprint is
// part of the version: tests/worldversion.test.js recomputes it and fails if the maps changed without this number being bumped, and a client refuses
// to join a server (and a server refuses a client) whose PROTOCOL differs.
export const WORLD_HASH = '6b2fa89b';
