# Stage 5, slice 1: empty map (done, not live yet)

The user chose the cheapest slice, "lay out the whole map, mostly empty".

- `shared/map.js`: new zones oakwild, saltmere, emberwall, frostspire (a `blankArea` helper, a `BUILDERS` table). Hearthvale got exits: west road to Oakwild, east road to Saltmere, north road to the Emberwall; the Emberwall's east trail leads to Frostspire. New ground types `T.SNOW` and `T.ASH`. Saltmere's map carries a `depth(x, y)` function for shading the sea.
- Oakwild oaks and trees are choppable. Saltmere has 4 fishing spots off the piers. Pines in Frostspire are scenery only (no `act`). There are no enemies and no altars yet. The Emberwall gate is a solid wall with a "Gate barred" sign.
- `public/render.js`: snow and ash ground, pine sprite (`makePine`), sea depth. `public/client.js`: background colour for each zone.
- `shared/game.js`: DEATH is 'medium' for all four new zones.
- Tests: 2 new checks (exits pair up and land on open ground; two players walk to every new zone). All 32 pass.
- Played in the in-app browser on port 8090: zones drawn, Tester walked to Saltmere and saw Wanderer.
- `.claude/launch.json` was overwritten with a `hearthvale-test` config (port 8090, scratchpad DB) without reading the old one first.
- Next slices: Oakwild and Frostspire resources and enemies, then runecrafting altars.

## Slice 2: runecrafting altars (done; the live server was restarted after slice 1 only)
- `ALTARS` table and leaf/earth/frost runes in `shared/game.js`; `bindRunes` in `server/world.js` (act 'altar').
- Altars are added last in each map builder, so the rest of each map is unchanged: Verdant at oakwild (12,6), Stone at copperdeep (7,19), Frost at frostspire (39,6).
- `makeAltar` and rune icons in `public/render.js`. New test check passes (33/33).
- Not done: Tide altar (needs the Mirren Lake island), Ember altar, spells.

## Slice 3: first spells (done; live restart pending the user's OK)
- `SPELLS`, `SPELL_RANGE` (5), `hasRunes` in `shared/game.js`. Server: a 'spell' message picks or clears `p.spell` (saved). `fightTick` casts via `castAt` when in range and the runes are there; with no runes left it falls back to melee.
- Client: a Spells tab (key 5), spell bolts drawn in flight, spells CSS. The tab buttons now wrap to 2 rows.
- The runecrafting test check now also casts Leaf strike at a slime. 33/33 pass.

## Stage 5 finished (2026-12-16)
All five remaining pieces are built; `npm.cmd test` passes 35/35, including two new end-to-end checks:
- Saltmere: thieving, shops, Cinder quest, Ember altar.
- Summoning, frost-iron, pine, furnace, ferry, Tide altar.

Also played on the 8090 test server with no console errors. The launch config now sets GAME_TEST_HOOKS=1, but only for the test server.

**Where things are:**
- shared/game.js: items, VALUE/SHOPS, MONSTERS, SUMMONS, THIEVE, QUEST_CINDER, spells.
- shared/map.js: placements, `openNear`/`place` helpers.
- server/world.js: summon/petTick, thieve, shops, ferry teleport, cinderDoor, talkHask, `testGive` hook.
- public/render.js: beast sprites, petSprite, folk/stall/boat/door/obelisk.
- public/icons.js: new item icons.

**Changes from the plan:**
- Pine logs give woodcutting XP, sell well and are a quest item, because there is no firemaking.
- The Ember altar is behind a small Cinder Door west of the main gate, which stays barred until the endgame.
- Archery is deferred to stage 6.

**UI and fixes done this stretch:** overlay layout, new 32px icons, and the fix for monsters healing (`mobHp` broadcast).

Backup of everything from before stage 5: `C:\Users\Jefferson\AppData\Local\Temp\claude\s\081526817742\scratchpad\pre-stage5\`.
