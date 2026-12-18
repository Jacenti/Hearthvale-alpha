# Stage 6: archery, stealth leathers, pyre offering, ranks (built 2026-12-16, not live yet)

**Archery**
- Bows are weapons: oak shortbow (Ranged 1, range 5), willow recurve (Ranged 10, range 6), pine longbow (Ranged 20, range 7). Made at the crafting bench from 2 logs and a bowstring.
- Bowstrings: 1 spider silk at the bench, or buy from Fletcher Rowan.
- Arrows stay in the bag (no quiver slot). Copper arrows (Ranged 1) and frost-iron arrows (Ranged 15): 10 shafts and 10 tips make 10. Frost-iron tips come from the anvil.
- With a bow worn and no spell picked, attacking shoots from range. A picked spell still wins.
- About half the arrows shot at a monster come back when it dies, for everyone who shot it.
- Ranged XP is 4 per damage, plus Defense XP, the same as magic. The special orb also fires with a bow.

**Stealth leathers** (`GEAR_STATS`: racc, rstr, sneak)
- Hunter's set is made from boar hide (Ranged 1), Nightstalker from wolf pelt (Ranged 10), and Shadowscale from serpent scale (Ranged 20). Each piece also needs spider silk.
- The Duskfeather cloak is a new **cape** slot item: 3 harpy feathers, a wolf pelt and 2 silk (Ranged 15).
- **Sneak:** aggressive monsters notice you that many tiles later. With any sneak gear, your first arrow at a monster that hasn't noticed you is a sure hit for 1.5× your max ("from the shadows").
- Items now support `need: [skill, level]`, which wear() checks. Older gear has no requirement.

**Monsters that need range**
- Reef serpents sit between the Port Saltmere piers (`perch`: they never move, and blades can't reach them). They spit from 5 tiles and drop serpent scales.
- Frost harpies in Frostspire have defence 30 against blades but only 40% of it against arrows (`weak: 'ranged'`). They drop harpy feathers.

**Quest: Steady Aim** (Fletcher Rowan, Oakwild clearing)
- Rowan gives a shortbow and 40 arrows. Bring down 3 boars with arrows and bring 2 boar hides.
- Reward: 60 coins, Ranged and Crafting XP. Afterwards Rowan runs a shop: strings, shafts, tips, arrows and shortbows.

**Pyre Offering** (new skill, `pyre`)
- Two pyres west of the Emberwall road: Aunra of the Hearth (wisdom: +5/10/15/20% XP in every other skill) and Vell of the Wind (swiftness: 15/25/35/50% chance each action comes a tick sooner).
- Logs burn best-first: plain Lv1, oak Lv8, willow Lv16, pine Lv24. Each log adds 20, 30, 45 or 60 s of blessing, up to 30 min.
- The blessing's strength is the best wood burned while it lasts. Switching gods replaces it.
- The blessing is stored as a real end time, so it runs down while you're offline. A timer chip sits beside the orbs.
- Quest Embers of Favour (Pyrekeeper Odran): offer 10 logs and 5 oak logs. Reward: coins, Pyre XP and 10 more minutes of blessing.
- Pine logs now have their purpose. They still sell, and Hask still wants them.

**Social**
- Hovering over a player shows their total level (`tl` in the player data, updated on level-ups).
- The Ranks tab (key 6) lists everyone, online and offline, by total level or any skill. Click a name to see all of their levels. The server answers at most once every 2 s per player.

**Note:** the preview tool's `hearthvale-test` config started the server from the old chat's folder. Run the test server from this folder in a terminal instead (see CLAUDE.md).

Backup from before stage 6: `C:\Users\Jefferson\AppData\Local\Temp\claude\s\399042276518\scratchpad\pre-stage6\`.
