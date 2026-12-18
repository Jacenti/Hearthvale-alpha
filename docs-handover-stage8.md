# Stage 8: together, and past level 30 (built 2026-12-16)

Backup of the code from before stage 8: `C:\Users\Jefferson\AppData\Local\Temp\claude\s\184049998668\scratchpad\pre-stage8\`.
The new server logic is in its own files, which `server/world.js` calls through small hooks: `server/party.js`, `server/board.js` and `server/deeps.js`. The stage 8 data is the last block of `shared/game.js`.

**Parties** (`server/party.js`)
- Right-click a player → Invite. Up to 4 players; only the leader can invite. A party exists only while the server runs, and someone logged out for 5 minutes is dropped from it.
- `/p text` is party chat. The Online tab shows the party with each member's health and area. Members' names are green, and an arrow at the screen edge points to members in the same area who are off screen.
- Every hit records damage per account (`mob.dmgBy`). The drops go to whoever did the most damage and is still there, not to whoever landed the last hit. This applies everywhere, not only in parties.
- Party members within 12 tiles of a kill share a bonus pool of 3 XP per point of the monster's health, given in the combat skill each one last used.
- Party members can't attack each other in PvP areas; a duel still works.

**The Hearth Board** (`server/board.js`, at 27,13 in the Hearthvale square)
- 3 jobs a day per player, taken from `JOBS` in game.js. They're picked to suit the player's levels, mostly from different skills, with a seed of account and day, so they stay the same all day.
- A job pays as soon as it's done: coins and Hearth tokens (`jobPay`). Doing all three earns 2 bonus tokens.
- Jobs reset at midnight server time (the user's choice). `GAME_JOB_RESET=rolling` switches to 24 hours after taking them.
- Tokens buy cosmetics (`COSMETICS`): 5 armour dyes, 4 titles and 3 followers (a fox kit, a toad and a moth). They're worn from the board window, and titles from the Skills tab.
- Others see what you wear through `pub(p).cos` and the `cos` message. It's all saved in the `hearth` part of the player's save.

**The Deeps** (`buildDeeps` in shared/map.js, zones `deeps1`–`deeps3`, death rule medium)
- The Copperdeep tunnel mouth (4,15) now leads in. Each floor is entered from the east edge and leads on from the west. New tile: `T.DEEP`.
- Floor 1, Glowcap Hollow: 14 glowcap clusters. Click one to pick 2–4 caps, with a little Cooking XP; it regrows in 45 s. Gloam crawlers (level 30) live here.
- Floor 2, Crystal Galleries: deep crystal rocks (Mining 28), crawlers and stone sentinels (level 34).
- Floor 3, Warden's Hall: the Gloam Warden (level 38, 520 HP). It sends a dark pulse at everyone within 3 tiles every 6 s, or every 4 s under half health. Under half health, crystal shards also hit the player furthest away. It respawns after 3 minutes.
- Everyone within 10 tiles when it falls rolls a 25% chance for a charm.
- Glowcaps cook into glowcap stew (Cooking 24, heals 12).
- The Deeps are private (the user's choice): each party, or each player on their own, gets its own copy of all three floors. A copy's zone is `deeps2~p7` (party 7) or `deeps2~s12` (account 12), so every zone check keeps copies apart. `routeZone` in deeps.js picks the copy on each floor change and on login; joining or leaving a party takes effect at the next floor change. Each copy has aliases in `ZONES`, `DEATH` and `w.maps`, and gets its own monsters. Players only see the plain floor name (`baseZone`, `pubKey` for node keys), and saves store the plain name. `roomsTick` closes a copy after 5 minutes with nobody in it and no dropped bags.

**Charms**
- `GEAR_SLOTS` gained `charm`. Rootsong adds +6% to every gathering roll, Keeneye adds +5% to hit with any style (PvP too), and Cinderguard cuts fire damage by 30% (on top of the frost ward).
- The new gearStats keys are `gather`, `accPct` and `fireCut`. Charms drop with the rest of your gear on a harsh death.

**Mastery**
- XP keeps counting past level 30, as before. Reaching 30 in a skill unlocks a title (`MASTERY_TITLES`).
- Every 50,000 XP past 30 is a mastery star. It's announced to everyone, shown on the Skills tab and on Ranks cards, and the Skills bar fills toward the next star.
- The Ranks tab can sort by Total XP.

**Sound and music**
- `public/sound.js` has the effects, with a mute button beside the orbs that's remembered in localStorage. The client loads it with a dynamic import, so the game still runs if the file is missing.
- Music is in the game (the user said yes, and wants better music later). `public/music.js` holds three original loops (town, deeps, ashen); `ZONE_TUNES`/`tuneFor` says which plays in each area (town by default). `client.js` loads it on the side, changes tune in `setZone`, and has a 🎵 button beside the sound button (on by default, saved as localStorage `hv-music`). To improve the music, change `TUNES` in music.js; try tunes at `/music-demo.html`.

**Tests**
- 9 new checks named "stage 8: …".
- Test hooks: `testBoard` (set tokens, pin jobs, run out the jobs). `wyrmTest` with `near` works for any monster, including `gloam_warden`.

**Tests:** `npm.cmd test` runs with `GAME_TICK_MS=100` (about 5 minutes). 50 ms breaks the logout check, which counts real seconds. `testHp` takes `calm: true` to make monsters in the zone leave that player alone for 30 s.

**Known, not changed:** `loadData` only keeps pyre blessings of tier 1–4, so a tier-5 ashwood blessing is dropped on login. This was already there before stage 8.
