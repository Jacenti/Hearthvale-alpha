# Hearthvale

A small, original, multiplayer pixel-art browser RPG for a group of friends. It uses Node with `ws` and `node:sqlite`, and all art is drawn in code.

## Rules
- **Keep everything original.** Never copy an existing game's map, names or art.
- **Use `npm.cmd`, not `npm`.** The tests run with `npm.cmd test`, and must pass before anything goes live.
- **Restarting the live server kicks players.** Always ask the user before restarting it.
- **Keep updates short.** The user wants to hear only when something is done or needs a decision. They often talk over voice.
- **Keep passwords out of chat.** The test accounts are listed in `data/dev-accounts.txt`; never repeat their passwords in chat.
- **This folder is not a git repo.**

## Running it
- **Live game:** `npm.cmd start` serves on localhost:8080. A Cloudflare quick tunnel points friends at that port; leave the tunnel alone.
- **Throwaway test server:** the `hearthvale-test` launch config runs on port 8090 with `GAME_FAST=1` and test hooks on. If the preview tool starts it from the wrong folder (check that `/index.html` has a Ranks tab), run it from this folder in a terminal instead: `$env:PORT = '8090'; $env:DB_PATH = 'data\play-test.db'; $env:GAME_FAST = '1'; $env:GAME_TEST_HOOKS = '1'; node server/server.js`.
- **Test flags:**
  - `GAME_FAST=1`: every roll succeeds.
  - `GAME_XP`: multiplies XP.
  - `GAME_TEST_HOOKS=1`: turns on the test messages (`testHp`, `testGive`, `testGo`, `wyrmTest`, `testBoard`).
  - `GAME_JOB_RESET=rolling`: daily jobs reset 24 hours after they are taken, instead of at midnight.
  - `GAME_TICK_MS`: the tick length (200 by default). `npm.cmd test` uses 100, which takes about 5 minutes.
- **"Done" means:**
  - It works for two players.
  - `npm.cmd test` passes, including new checks for the change.
  - You have played it on the test server.
  - Then ask the user before restarting the live game.

## Code map
- `shared/game.js`: items, values, shops, skills, monsters, spells, quests, summons, thieving, bows and arrows, pyres and gods.
- `shared/map.js`: the deterministic zone maps (mulberry32 seeds), shared by the server and the client. Add new things after the random generation, so the rest of each map stays the same.
- `server/world.js`: the authoritative 200 ms tick, with most game logic. Stage 7 and 8 systems live beside it: `pvp.js`, `market.js`, `wyrm.js`, `party.js`, `board.js` (Hearth Board) and `deeps.js`.
- `public/render.js`: world sprites, and the hooks for the sprite overhaul files: `hero.js` (the player hero: the front-facing, cel-shaded Knight with a cape, build 'k1'; other builds and concepts stay for `/preview-hero.html`), `held.js` (weapons and tools in hand), `art-houses.js` (buildings and town furniture), `art-nodes.js` (trees, rocks, glowcaps, fishing spots) and `art-folk.js` (townsfolk and Elder Maren, front-facing and cel shaded like the Knight) and `art-deco.js` (decorations: bushes, barrels, braziers, reeds and the like, placed by `decorate()` in `shared/map.js` after the trees are thinned; solid ones never cut a path). The client draws the world at 2 detail pixels per world pixel (`RES` in client.js); a canvas with `.hd = true` keeps that detail. Preview pages: `/preview-hero.html`, `/preview-held.html`, `/preview-houses.html`, `/preview-nodes.html`, `/preview-icons.html`, `/preview-folk.html`.
- Maps since the overhaul: about a fifth of the old trees (much bigger), and each area's ore and fishing spots gathered in one cluster.
- Combat level (`combatLevel` in `shared/game.js`) comes from Defense, Health, the best attack style and Summoning. Aggressive monsters ignore anyone more than `AGGRO_GAP` (8) levels above them; bosses never do. Health is a skill: 2 XP per point of damage dealt or taken, and each level adds 1 max health.
- Character looks: `shared/looks.js` packs sex, skin (8 natural, 8 wild), hair style (men's and women's lists, classic and anime), hair colour and tunic into `p.look` (bit 20 marks a picked look; older looks 0–31 still decode the old way). `hero.js` draws them (`paintHair`, `femBuild`). `public/maker.js` is the hero maker: it opens after Create account, and at the looking glass (29,13) in the Hearthvale square. The server takes one `setLook` each time. Preview: `/preview-looks.html` (`?s=2,7` for chosen styles).
- Creature families: `shared/creatures.js` builds the Gelmire slimes (four elements × five tiers, levels 2–30, elites, the golden slime, the Slime Overlord) and the Howlwood wolves (pack, Greymaw the Alpha); `server/creatures.js` runs their abilities, variants, bosses, the prismatic slime staff (Gelwright Pell upgrades it) and the bestiary (Beasts tab). The design and how to add the next family: `docs-creature-system.md`. Test hook: `creatureTest` (`force`, `respawn`, `place`).
- HUD: `public/minimap.js` draws the always-on minimap (top-right, click to walk; the health and special bubbles and the map button sit down its left side). `public/worldmap.js` is the world map (M): `ZONE_INFO` holds each area's spot on the map and its write-up, and everything else (levels, creatures, people, resources, roads) is read from the shared maps, so a new area needs a `ZONE_INFO` entry. Bag, music, volume and log-out buttons sit in `#corner` (bottom-right).
- Tools and stations: axes, pickaxes and rods wear in their own gear slots (`TOOL_SLOTS`, end of `shared/game.js`); gathering uses `toolsOf(p)`, so a tool works from the bag or its slot. The anvil and crafting bench windows sort recipes into tabs by `recipeCategory` (Parts, Tools, Weapons, Arrows, Armour, Capes, Quest), with armour grouped by set.
- Noted items: every item that stacks under 1000 gets a `<id>_note` twin (end of `shared/game.js`) that stacks without limit and does nothing. The bank's "Taking out: notes" switch hands them out; banking one turns it back. The market lists notes as the item itself and hands big buys over as notes (`deliverAs`).
- Summoning: pouches take a `summon_reagent` (not rune essence), sold only by Magus Corvane in Port Saltmere (`SHOPS.reagents`, a coin sink: its price is in `VALUE`), and are made at the Summoning laboratory in Oakwild (still kind and station `obelisk`). `public/art-altars.js` draws the laboratory, the five rune altars and Corvane's frost wyrmling, with their animation. Preview: `/preview-altars.html`.
- Bag: drag a slot onto another to swap or top up a stack (`moveSlot` in `shared/game.js`, message `moveSlot`; `startDrag` in the client). The bank drags the same way (`bankIds`/`swapBank`, message `bankSwap`, saved as `bankOrder`).
- Runecrafting binds one stack of essence (`BIND_STACK`, 50) per tick, as the `bind` action, until it runs out or the player walks away.
- Dyes colour helmets too. `dyeable(id)` is false for drop-only pieces (no recipe), which keep their own colours.
- `public/icons.js`: 32×32 item icons. `public/client.js`: the UI and input, and `drawAmbience` (each area's drifting leaves, snow, embers, gulls and so on). `public/sound.js`: sound effects. `public/music.js`: music loops and which area plays which (sampler at `/music-demo.html`).
- `tests/smoke.mjs`: end-to-end checks.

## Design doc
The design doc is a Claude Docs doc: id `dab88a72-8354-4390-b50c-a20d5f78877f`, prose node `ebd7cf72-388c`. Update it when a stage is finished. `docs-handover-stage5.md` holds the notes from stages 1–5, `docs-handover-stage6.md` the notes from stage 6, `docs-handover-stage7.md` the notes from stage 7, and `docs-handover-stage8.md` the notes from stage 8 (parties, Hearth Board, the Deeps, charms, mastery, sound). Run single checks with `ONLY=<text> node tests/smoke.mjs`.
