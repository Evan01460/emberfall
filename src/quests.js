// ─────────────────────────────────────────────────────────────────────────────
// HIDDEN QUESTS — nothing here is announced. There is no quest giver and no marker; the world gives
// clues (rumours, inscriptions, odd places) and the journal fills in only after you do something.
//
// A step is completed by exactly one of:
//   search: <qs>   press E on an invisible search spot (stand on the right tile) · optional night / dawn / have / stat / pay
//   touch:  <qs>   interact with a hidden point that is only visible once you are on this step
//   seq:    [..]   touch the points (qs) in this order — a wrong touch hurts and resets the sequence
//   kill:   <key>  defeat that enemy
// Optional on a step: travel [map,x,y] · give {item:n} · flag · claim <mythic id> · reward {...}
// ─────────────────────────────────────────────────────────────────────────────
import { dayPhase } from './world.js';

export const FIGHTER_CLASSES = ['warrior', 'mage', 'archer', 'archivist', 'desperado'];
export const isDawn = (now) => { const p = dayPhase(now); return p >= 0.93 || p < 0.1; };

export const QUESTS = {
  // ── Yggdrasil's Apostle ────────────────────────────────────────────────────────────────────────────────
  apostle: { title: 'The Root That Remembers', mythic: 'apostle', minLevel: 20, classes: FIGHTER_CLASSES, steps: [
    { id: 'well', search: 'well', night: true, hintNo: 'The well gives back only your reflection. Perhaps it is shy in daylight.',
      msg: 'You lean over the well at the dead of night. The water does not shake. It simply stops being water, and a shaft of pale roots spirals down into the dark.', log: 'At night the old well in Lanternfall opens onto a shaft of roots.' },
    { id: 'door', touch: 'door', travel: ['root_cellar', 20.5, 29.5], msg: 'You climb down the roots. The air is cold, green and alive.', log: 'Beneath the town lies a Root Cellar.' },
    { id: 'read', touch: 'inscription', msg: 'The roots have grown into letters: "THE ROOT WAKES AS THE SUN WALKS. WHERE IT RISES. WHERE IT STANDS HIGH. WHERE IT SETS. WHERE IT SLEEPS."', log: 'A root-carved riddle: the root wakes as the sun walks — rises, stands high, sets, sleeps.' },
    { id: 'stones', seq: ['e', 's', 'w', 'n'], qs: 'stone', msg: 'The last stone sinks into the floor. Far to the north, something heavy rolls aside.', log: 'Four root-stones answer to the path of the sun. The Living Gate is open.', wrong: 'The root lashes out — the stones go quiet. The sequence is wrong.' },
    { id: 'gate', touch: 'gate', travel: ['root_cellar', 20.5, 5.5], msg: 'You step through a doorway that is mostly a tree. Something enormous breathes in the dark.', log: 'Beyond the Living Gate waits a guardian of root and bark.' },
    { id: 'warden', kill: 'root_warden', give: { heartwood_seed: 1 }, flag: 'apostleSeed', msg: 'The Rootwarden collapses into a pile of kindling. In the ash, a warm seed pulses like a small heart.', log: 'The Rootwarden left a Heartwood Seed. It wants to be planted where the forest is thinnest — at first light.' },
    { id: 'plant', search: 'plant', dawn: true, have: { heartwood_seed: 1 }, consume: true, hintNo: 'The ground is willing. The light is not. Not yet.',
      msg: 'You press the seed into the cold soil as the first light touches the pond. The ground shudders. A sapling stands where there was none — and keeps growing.', log: 'The Heartwood Seed took root in Gloomwood. A sapling there opens a way up.' },
    { id: 'sapling', touch: 'treeportal', travel: ['world_tree', 22.5, 32.5], msg: 'The sapling is a doorway now. You walk up through the bark.', log: 'The sapling leads up into a vast tree: Yggdrasil\'s Crown.' },
    { id: 'guardian', kill: 'withered_guardian', msg: 'The Withered Guardian bows its antlers and comes apart like a late-autumn leaf. The Heartwood Altar blooms.', log: 'The Withered Guardian is dead. The Altar is ready for one worthy person.' },
    { id: 'claim', touch: 'altar', claim: 'apostle', msg: 'You lay your palm on the Heartwood Altar.' },
  ] },

  // ── Void Sovereign ──────────────────────────────────────────────────────────────────────────────────────
  void: { title: 'A Crown Cut From Nothing', mythic: 'void_sovereign', minLevel: 22, classes: FIGHTER_CLASSES, steps: [
    { id: 'obelisk', search: 'obelisk', have: { echo_shard: 5 }, consume: true, hintNo: 'The air by the northern obelisk hums a note. It wants something that is only an echo.',
      msg: 'You press five Echo Shards against the obelisk. It drinks them. Where the air was, a wound opens: a gate to somewhere that is not.', log: 'Five echoes bought a gate in the Depths.' },
    { id: 'gate', touch: 'gate', travel: ['void_rift', 24.5, 32.5], msg: 'You step into the Rift. The floor is a suggestion.', log: 'The Void Rift: islands floating in absolute dark.' },
    { id: 'king', kill: 'rift_king', msg: 'The Rift King unravels. The throne, empty, turns to look at you.', log: 'The Rift King is dead. His throne waits.' },
    { id: 'claim', touch: 'throne', claim: 'void_sovereign', msg: 'You sit on the throne. It does not resist.' },
  ] },

  // ── Titan Forgemaster (Blacksmith) ───────────────────────────────────────────────────────────────────
  titan: { title: 'The First Forge', mythic: 'titan_forgemaster', minLevel: 22, classes: ['blacksmith', 'soulsmith'], steps: [
    { id: 'offer', touchPoint: 'quarry.coldforge', stat: { masterworks: 15 }, have: { starmetal: 3 }, consume: true, flag: 'recipe_titan_core',
      hintNo: 'The Cold Forge hums when you pass — as if it recognises the work, but wants more shards than you carry.',
      msg: 'You feed three starmetal shards to the Cold Forge. It shows you the shape of something, in the way a forge shows you things: a Titan Core.', log: 'The Cold Forge taught you to forge a Titan Core: starmetal, shadowsteel and echoes.' },
    { id: 'core', touchPoint: 'quarry.coldforge', have: { titan_core: 1 }, consume: true, claim: 'titan_forgemaster', msg: 'You set the Titan Core on the Cold Forge.' },
  ] },

  // ── Philosopher's Heir (Alchemist) ──────────────────────────────────────────────────────────────────
  philosopher: { title: 'Gold From Lead', mythic: 'philosopher', minLevel: 22, classes: ['alchemist', 'transmuter'], steps: [
    { id: 'altar', search: 'altar', stat: { perfectBrews: 15 }, flag: 'recipe_philosophers_stone', hintNo: 'The ground behind the cauldron smells faintly of gold. Faintly.',
      msg: 'A paving stone gives under your heel and a recipe unfolds in your head, as if it were always there: a stone that is cooked, never found.', log: 'You learned the Philosopher\'s Stone recipe: Shadow Ichor, Ghostbloom, Ink — at the cauldron.' },
    { id: 'stone', search: 'altar', have: { philosophers_stone: 1 }, consume: true, claim: 'philosopher', msg: 'You set the stone on the hidden altar.' },
  ] },

  // ── Gilded Sovereign (Merchant) ─────────────────────────────────────────────────────────────────────
  gilded: { title: 'The Market Bows', mythic: 'gilded', minLevel: 22, classes: ['merchant', 'broker'], steps: [
    { id: 'vault', search: 'vault', stat: { profit: 5000, haggleWins: 15 }, hintNo: 'The cobbles here ring slightly hollow. Perhaps you are not yet someone the market notices.',
      msg: 'A seam in the cobbles opens onto a vault door, polished by nobody. A plate reads: "TRIBUTE: TWENTY THOUSAND."', log: 'There is a vault beneath the Exchange. It wants a tribute of 20,000 gilt.' },
    { id: 'tribute', search: 'vault', pay: 20000, claim: 'gilded', msg: 'You pay the tribute. The door opens.' },
  ] },


  // ── The four hidden CLASS trials (Desperado, Broker, Soulsmith, Transmuter) ─────────────────────────────
  // None of these can happen by playing on or by luck: every one needs a long, deliberate stretch of the class's own craft (a stat that only moves when you chase it), something found at night or at
  // dawn, a riddle in the world, a fight set on the trial's terms or a tribute, and only then does the figure at the end (rules.js HIDDEN) answer. Each trial ends by setting a flag, nothing more.
  desperado: { title: 'Three Deaths Owed', minLevel: 18, classes: ['warrior', 'mage', 'archer'], steps: [
    { id: 'table', search: 'table', night: true, stat: { lowSpWins: 25 }, hintNo: 'A scarred card table by the Tavern wall. The stranger who sits there does not look up. He deals only after dark, and only to those who have won again and again with a single breath left.',
      msg: 'You sit. He slides one black card across the wood. Three names are scratched into it, in a crooked hand. "Three owed. Settle them on the edge, or do not bother."', log: 'The Corner-Table Stranger named three debts: the Hag Queen of Mistfen, the Frost Giant of Frostpeak and the Magma Lord of the Emberwaste. Each must fall while you are within a breath of death.' },
    { id: 'queen', kill: 'hag_queen', lowHp: true, msg: 'The Hag Queen goes down, and so nearly do you. One name is crossed off the card.', log: 'The Hag Queen is settled.' },
    { id: 'giant', kill: 'frost_giant', lowHp: true, msg: 'The Frost Giant topples as your own vision tunnels to a point. The second name is crossed off.', log: 'The Frost Giant is settled.' },
    { id: 'magma', kill: 'magma_lord', lowHp: true, msg: 'The Magma Lord cracks open while you stand in the heat of your last breath. The third name is crossed off.', log: 'The Magma Lord is settled. One thing is left: the buy-in, paid on the Saltmere pier after dark.' },
    { id: 'buyin', search: 'deadmans', night: true, pay: 2000, hintNo: 'The planks on the Saltmere pier have a card-shaped hollow worn into them. A stake goes in it: two thousand gilt, after dark. Not before.',
      msg: 'You lay two thousand gilt in the hollow. The tide takes it without a splash. Somewhere behind you a coin that never lands starts to spin.', log: 'The buy-in is paid. The stranger will deal the last hand at first light.' },
    { id: 'hand', search: 'table', dawn: true, flag: 'trialDesperado', hintNo: 'The table is empty. He deals the last hand only at first light.',
      msg: 'At first light the stranger is still there, shuffling a deck with no faces. "Paid in blood and paid in coin. Come and sit. Talk to me."', log: 'The stranger will take you on. Speak to him.' },
  ] },

  broker: { title: 'The Weight of a Rumor', minLevel: 18, classes: ['merchant'], steps: [
    { id: 'ledger', search: 'ledger', night: true, stat: { profit: 2500, haggleWins: 20 }, hintNo: 'A lamp-lit corner of the Exchange hall where no stall stands, and the air smells of old ink. Whoever keeps books here reads yours first: a heavy ledger (real profit and many haggles won outright) and only after dark.',
      msg: 'A page lies folded under the lamp. In your own hand it lists every deal you ever struck. Under the last line, a different hand: "Read the margin note."', log: 'A margin note has appeared somewhere in the Exchange hall.' },
    { id: 'note', touch: 'note', msg: 'The note reads: "THE HONEST SCALE IS SECOND. THE GREEDY ONE IS THIRD. THE FOOL WHO FOLLOWS IS FIRST."', log: 'Riddle of the scales: second, third, first.' },
    { id: 'scales', seq: [2, 3, 1], qs: 'scale', msg: 'The last scale settles level. Something in the hall exhales, and a coin of silver mesh drops through the grating.', log: 'The three scales answered. A silver coin points to Saltmere, to the counting-house pier at first light.', wrong: 'The scale slams down. The weights were not honest, and the hall remembers.' },
    { id: 'dock', search: 'dock', dawn: true, pay: 3000, hintNo: 'The coin points at the Saltmere counting-house pier. At first light, and with three thousand gilt of commission in hand.',
      msg: 'You pay the commission to nobody. A harbour-master\'s ghost stamps your ledger "RECEIVED" and goes back to counting waves.', log: 'The commission is paid. Return to the lamp in the Exchange hall after dark.' },
    { id: 'veil', search: 'ledger', night: true, flag: 'trialBroker', hintNo: 'The lamp is out. Whoever waits in the hall comes only after dark.',
      msg: 'The lamp flares. A figure in a veil of silver mesh is standing where nobody stood. "Tomorrow is a rumor," they say. "Come. I will sell it to you."', log: 'The Veiled Broker will deal with you now. Speak to them.' },
  ] },

  soulsmith: { title: 'A Forge That Remembers', minLevel: 18, classes: ['blacksmith'], steps: [
    { id: 'quench', search: 'quench', night: true, stat: { masterworks: 8 }, have: { starmetal: 2 }, consume: true, hintNo: 'The cinders near the Cold Forge are warm in one spot only. It wants proof of mastery (eight masterworks) and two shards of fallen star, and it wakes only after dark.',
      msg: 'You quench two starmetal shards in the cinders. The slag screams a thin note and a name rises out of it: Foreman Gor, who forged a thousand blades and never put a thing of himself in one.', log: 'The cinders named Foreman Gor of the Ironhold Mines. The forge wants his hammer silenced.' },
    { id: 'gor', kill: 'foreman_gor', msg: 'Foreman Gor drops his hammer and, for the first time, looks at it. A line of script glows on the Cold Forge wall.', log: 'Gor is silenced. An inscription has appeared near the Cold Forge.' },
    { id: 'note', touch: 'note', msg: 'Carved in the stone: "THE BELLOWS BREATHE THIRD, THEN FIRST, THEN SECOND. A FORGE TAUGHT OUT OF ORDER FORGETS."', log: 'Riddle of the bellows: third, first, second.' },
    { id: 'bellows', seq: [3, 1, 2], qs: 'bellows', msg: 'The last bellows sighs. The Cold Forge breathes in and, for a heartbeat, it is warm.', log: 'The bellows answered. The anvil beyond waits for a dawn.', wrong: 'The bellows gust cold ash into your face. It was the wrong order.' },
    { id: 'anvil', search: 'anvil', dawn: true, stat: { masterworks: 12 }, have: { starmetal: 3 }, consume: true, flag: 'trialSoulsmith', hintNo: 'The anvil rings only at first light, for a smith with twelve masterworks behind them and three more shards of star.',
      msg: 'At first light you lay three shards on the anvil. It rings a note you have heard in every blade you ever made. The Cold Forge wants to speak to you.', log: 'The anvil rang. Go to the Cold Forge.' },
  ] },

  transmuter: { title: 'The Cauldron Listens', minLevel: 18, classes: ['alchemist'], steps: [
    { id: 'cauldron', search: 'cauldron', night: true, stat: { perfectBrews: 8 }, hintNo: 'An old cauldron by the Brewmaster\'s hut, cold for years. Its rim hums only for someone who has brewed perfectly again and again (eight perfect batches) and only after dark.',
      msg: 'The cauldron hums. In the soot on its rim: "THREE DROPS OF THE SHADOWFELL. FIVE GHOSTBLOOM. LAID IN GLOOMWOOD DEW AT FIRST LIGHT."', log: 'The cauldron wants three Shadow Ichor and five Ghostbloom, laid in Gloomwood at first light.' },
    { id: 'dew', search: 'dew', dawn: true, have: { hollow_ichor: 3, ghostbloom: 5 }, consume: true, hintNo: 'The grass in this clearing in Gloomwood beads with dew at first light. Three Shadow Ichor and five Ghostbloom would be laid here, and not before dawn.',
      msg: 'You tip the ichor and the ghostbloom into the dew. The grass drinks, and a bitter green smell turns toward Mistfen. The only other cauldron that remembers is the Hag Queen\'s.', log: 'The dew pointed to Mistfen: the Hag Queen\'s cauldron must be taken.' },
    { id: 'hag', kill: 'hag_queen', msg: 'The Hag Queen is dead. Her cauldron cracks, and the knowledge it held spills into your hands. A note appears by the Brewmaster\'s cauldron.', log: 'The Hag Queen is dead. A note has appeared in town.' },
    { id: 'note', touch: 'note', msg: 'The note reads: "THE SECOND WAKES IT. THE FOURTH FEEDS IT. THE FIRST QUIETS IT. THE THIRD LETS IT GO."', log: 'Riddle of the vials: second, fourth, first, third.' },
    { id: 'vials', seq: [2, 4, 1, 3], qs: 'vial', msg: 'The last vial seats itself. Four colours spiral into one, and the old cauldron\'s heat comes back.', log: 'The vials answered. Return to the cauldron at first light.', wrong: 'The vial shatters and a green fume bites your lungs. It was the wrong order.' },
    { id: 'listen', search: 'cauldron', dawn: true, flag: 'trialTransmuter', hintNo: 'The cauldron wakes fully only at first light.',
      msg: 'At first light the cauldron is warm. The Old Brewmaster is leaning on it. "Well. It never listened to me. Come here."', log: 'The Old Brewmaster will teach you. Speak to him.' },
  ] },


  archivist: { title: 'Read Before You Are Read', minLevel: 18, classes: ['warrior', 'mage', 'archer'], steps: [
    { id: 'inkwell', search: 'inkwell', night: true, stat: { pagesFound: 10 }, hintNo: 'In the Drowned Archive, an inkwell that was never dry, in a corner no shelf reaches. It is only ever opened after dark, and only for someone who has gathered many torn pages (ten at the least), not a handful.',
      msg: 'The ink in the well lifts out of it and writes a single name on the air: the Lectern Warden. It was the last reader, and it never stopped.', log: 'The inkwell named the Lectern Warden of the Drowned Archive. Its reading must end.' },
    { id: 'warden', kill: 'lectern_warden', msg: 'The Lectern Warden closes its book at last. Somewhere between the shelves a note flutters down onto the silt.', log: 'The Warden is dead. A note lies in the middle of the Archive.' },
    { id: 'note', touch: 'note', msg: 'The note reads: "READ THE SPINES: THE THIRD, THEN THE FIRST, THEN THE FOURTH. THE SECOND IS READ LAST, IF AT ALL."', log: 'Riddle of the spines: third, first, fourth, second.' },
    { id: 'spines', seq: [3, 1, 4, 2], qs: 'spine', msg: 'The fourth book shuts and the room breathes out. Ink gathers in the margins of a page that has been waiting for a pen.', log: 'The spines answered. A margin waits for six sheets of parchment and six measures of ink at first light.', wrong: 'The books snap shut on your fingers and the silt around them goes cold. Wrong order.' },
    { id: 'margin', search: 'margin', dawn: true, have: { ink: 6, parchment: 6 }, consume: true, flag: 'trialArchivist', hintNo: 'A blank margin, and a pen that waits at first light for six measures of ink and six sheets of parchment.',
      msg: 'You write in the margin until the ink runs out. By the end it is writing back. At the far end of the Archive, the Cracked Lectern lifts its face.', log: 'The margin is written. Go to the Cracked Lectern, with three torn pages.' },
  ] },


  // ── The fallen star (SOLO worlds only) ──────────────────────────────────────────────────────────────
  // Starmetal otherwise comes only from a Blacksmith's Cold Forge, the world boss and raids. A solo adventurer of any class gets a way in: this quest, then the fallen star itself.
  starquest: { title: 'The Star That Fell Quiet', minLevel: 5, classes: null, solo: true, steps: [
    { id: 'scorch', search: 'scorch', night: true, hintNo: 'Scorched stones, in a ring, and glass where the sand should be. But the sky is wrong for this: whatever fell here only shows itself at night.',
      msg: 'In the ring of scorched stones the sand has fused to black glass. It is cold as a well. A stripe of glass runs north-east, towards the Cold Forge, and something in the quarry has been chewing it.', log: 'Scorched stones in the Whispering Quarry hide black glass that is cold to the touch. The trail runs north-east. A Slag Brute has been feeding on it.' },
    { id: 'brute', kill: 'slag_brute',
      msg: 'The Slag Brute splits like a clay pot and a lump of black glass rolls out, ringing like a bell. It is the same glass. A star fell here, and it is not dead: it is only very, very cold.', log: 'A Slag Brute had swallowed star-glass. The star itself lies by the Cold Forge, cold and silent. Perhaps fire would wake it: five coal.' },
    { id: 'star', touchPoint: 'quarry.starfall', have: { coal: 5 }, consume: true, give: { starmetal: 2 }, flag: 'starSeen', reward: { gilt: 300, title: 'Star-Touched' },
      hintNo: 'The glass here is dead cold and the star beneath it will not wake. Fire might: lay five coal on it.',
      msg: 'You bank five coal against the glass. It cracks open like an egg and two shards of Starmetal fall into your palm, humming. The star is awake now: it will shed more, given time.', log: 'You woke the fallen star. It sheds Starmetal Shards now, one at a time.' },
  ] },

  // ── Hidden skill quests (two, open to every class) ───────────────────────────────────────────────────
  vault: { title: 'The Weeping Wall', minLevel: 8, classes: null, steps: [
    { id: 'wall', search: 'wall', hintNo: null, msg: 'You rap on the wall. It answers with a hollow knock. A crack opens like a mouth.', log: 'A cracked wall in the south-west of the Quarry hides a passage.' },
    { id: 'door', touch: 'door', travel: ['sunken_vault', 15.5, 21.5], msg: 'Cold air, old stone.', log: 'The Sunken Vault.' },
    { id: 'read', touch: 'inscription', msg: 'Worn letters: "THIRD WAKES THE VAULT. THEN THE FIRST. THE SECOND SEALS IT."', log: 'Riddle: Third, then First, then Second.' },
    { id: 'plates', seq: [3, 1, 2], qs: 'plate', msg: 'Stone grinds on stone. The sealed room beyond opens.', log: 'The three plates yielded.', wrong: 'The plates snap back up. Wrong order.' },
    { id: 'treasure', touch: 'treasure', reward: { hq: 'vault', gilt: 600, title: 'Vault Delver' }, msg: 'The chest holds a manual of forgotten technique.' },
  ] },
  bell: { title: 'The Ringer\'s Bell', minLevel: 10, classes: null, steps: [
    { id: 'grave', search: 'grave', night: true, hintNo: null, msg: 'A moss-covered grave marker is carved with a bell. Under it, a note: "BURIED WITHOUT HIS BELL. IT LIES WHERE WORDS DROWN."', log: 'The Ringer was buried without his bell. It lies where words drown.' },
    { id: 'bell', search: 'bell', msg: 'Beneath the sodden shelves: a bell with no clapper, wrapped in rags. You can almost hear it.', log: 'You found the Silent Bell in the Drowned Archive.' },
    { id: 'ring', touch: 'ring', count: 3, gap: 6000, reward: { hq: 'bell', gilt: 500, title: 'Ringer' }, msg: 'You strike the bell. It rings, though it has no sound.' },
  ] },
};

export const stepIndex = (P, qid) => P.quests?.[qid]?.step ?? 0;
export const questDone = (P, qid) => !!P.quests?.[qid]?.done;
export const classOk = (P, q) => !q.classes || q.classes.includes(P.classId);
// `solo` quests exist only in a single-player world: the caller says whether this is one (default no, so multiplayer never sees them)
export const eligible = (P, q, solo = false) => classOk(P, q) && P.level >= (q.minLevel ?? 1) && (!q.solo || solo === true);

// Index of the first step that needs a point with this `qs` (touch / seq); a point is visible once you are that far.
export function firstStepFor(q, p) {
  return q.steps.findIndex((s) => (s.touch && s.touch === p.qs) || (s.seq && s.qs === p.qs) || (s.touchPoint && s.touchPoint === p.id));
}
export function questPointVisible(P, p, solo = false) {
  const q = QUESTS[p.q]; if (!q || !eligible(P, q, solo)) return false;
  const i = firstStepFor(q, p); return i >= 0 && stepIndex(P, p.q) >= i;
}
