# Stage 7: the endgame (built 2026-12-16)

Backup of the code from before stage 7: `C:\Users\Jefferson\AppData\Local\Temp\claude\s\622635257822\scratchpad\pre-stage7\`.
The new server logic is in its own files, which `server/world.js` calls through small hooks: `server/pvp.js`, `server/market.js` and `server/wyrm.js`.

**The Ashen Reach** (`ashen`, `buildAshen` in shared/map.js)
- The Emberwall gate (23–24, 5) is now open. Clicking it shows a warning that must be confirmed (`gatePrompt` → `gate`).
- New tile `T.LAVA`, which can't be walked on. The Reach has 33 ashwood trees (Woodcutting 25) and 8 ember rocks (Mining 25).
- Ruins at x 4–14, y 8–16 hold 3 locked chests (Thieving 25, refill after 2 minutes). The crater door is at (23–24, 2).
- Monsters: ash hounds (level 20, south), drakes (26, middle; drop drake hide) and fire demons (28, north; weak to arrows; drop demon cloth and sometimes a demon horn).

**Ember tier**
- Ember bars come from the furnace (Smithing 25). The anvil makes ember-steel tools (tier 3), a sword and armour (Smithing 25–30).
- Ashwood bow and ember arrows (Ranged 25).
- Drake hide set (Ranged 25, with sneak on the hood). Embercloth robes (Magic 25), using the new gear stats `macc` and `mdmg`.
- Ember imp pouch (Summoning 28). The imp hits the wyrm for 1.5× damage.
- Ashwood logs are a Lv 28 pyre wood, and they gave each god a fifth blessing tier.

**PvP and harsh death** (`server/pvp.js`)
- In `ashen` and `lair`, players can attack each other with melee, bows or spells (`attackP`). PvP gives 75% of the usual XP. A banner shows while you're in a PvP zone.
- After arriving in a PvP zone you can't be attacked for 3 s, and attacking someone ends that early.
- Harsh death drops the bag AND worn gear in a pile. Only the owner can take it for 60 s, then anyone can, and it crumbles after 5 minutes. The killer is named in the death message.
- A player hit by another player in the last 10 s who logs out leaves their body in the world for 10 s.

**Duel arena** (Port Saltmere, south-east, `ARENA` in map.js)
- Right-click a player → Challenge. They accept, both are moved in, and the fight starts after a 3 s countdown.
- Nothing is lost: the loser is healed and put outside. Walking out of the gate or disconnecting forfeits. One duel at a time, and a duel that runs 5 minutes is a draw.

**Market board** (`server/market.js`, at 23,9 in Saltmere)
- List any bag item except coins with a quantity and a price each (1–1,000,000). Each player can have up to 10 listings.
- Players can buy part of a listing, and sales work while the seller is offline. Coins wait at the board for the seller to collect.
- Listings can be cancelled. Everything is stored in SQLite tables in the same db, and each trade is one transaction.

**Embers of the Wyrm** (`server/wyrm.js`, `QUEST_WYRM`)
1. Captain Isolde Brack on the Saltmere docks starts the quest. Pickpocket the Noble in the plaza (Thieving 18) for the old wyrm map.
2. Smith a frost-iron ward at the anvil: Smithing 15 and Runecrafting 18, from 2 frost bars and 10 frost runes. Carried in the bag, it halves fire damage.
3. Collect three seals: one from a drake, one from a fire demon (50% each, only on this stage) and one from a ruin chest.
4. The crater door takes the seals and opens into the lair; after that it always opens. Killing the wyrm completes the quest: 400 coins and XP.

**The Cinder Wyrm**
- Level 42 with 700 HP, so it's meant for a group. Below 66% it breathes fire on everyone near it; below 33% it calls ember whelps and slams the ground.
- Frost spells hurt it more and fire spells barely do. It respawns after 4 minutes, and the server announces its death.
- Drops: Wyrmscale blade and helm (need level 27), wyrm scales and a rare Smouldering wyrm heart.

**Tests**
- `ONLY=<text> node tests/smoke.mjs` runs just the checks whose names contain the text.
- Test hooks: `testGo` (jump to any zone) and `wyrmTest` (set quest stage, move, set monster health). Both work only with GAME_TEST_HOOKS.
