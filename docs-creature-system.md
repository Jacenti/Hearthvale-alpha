# Creature system: families, tiers and variants

This is the archive of the slime system. It is written as a template: later creature families
(wolves already use part of it) are built the same way, by changing the table of breeds, tiers
and abilities. The code lives in `shared/creatures.js` (data and stat formulas) and
`server/creatures.js` (abilities, variants, bosses, the bestiary and the prism staff).

## 1. The idea

A **family** is a set of monsters built from one template instead of written out by hand.

- **Breeds**: the family's kinds. Slimes have four elements (fire, water, earth, air).
  Each breed has its own colours, stat leanings, weaknesses, resistances and ability list.
- **Tiers**: how far along the levelling road the creature is. Slimes have five
  (Little, plain, Big, Great, Ancient). A tier sets the base level and size; the breed adds a small
  level offset, so the four elements of one tier spread over a few levels.
- **Stats come from the level** (one formula), then the breed's multipliers.
- **Abilities unlock by tier.** A tier-1 creature has at most one trick; a tier-5 creature has
  them all, plus a last-stand surge. Each tier also attacks a bit faster and can turn aggressive.
- **Variants** are rolled every time a creature respawns: an **elite** (stronger, better loot) or a
  very rare **golden** one (runs away, big reward, vanishes if you are slow).
- **A boss** caps the family. It uses every breed's tricks and summons the family to help.
- **A rare material** drops from every member and crafts the family's signature weapon,
  which is strong against the family and can be upgraded.
- **The bestiary** tracks kills per creature and reveals abilities as you meet them.

## 2. Slimes, levels 2 to 30

### Tiers

| Tier | Name prefix | Base level | Size | Attack speed (ticks) | Aggressive |
|---|---|---|---|---|---|
| 1 | Little | 2 | small | 6 | no |
| 2 | (none) | 8 | medium | 6 | no |
| 3 | Big | 14 | large | 5 | yes, 3 tiles |
| 4 | Great | 20 | larger | 5 | yes, 3 tiles |
| 5 | Ancient | 27 | huge | 4 | yes, 4 tiles |

Level = tier base + element offset (water +0, earth +1, air +2, fire +3), so slimes run from
level 2 (Little water slime) to level 30 (Ancient fire slime).

### Stat formula (level L)

- Health: `5 + 1.6 L + 0.03 L²`, times the element's health multiplier
- Accuracy: `0.85 L + 1`
- Defence: `0.75 L`, times the element's defence multiplier
- Biggest hit: `1 + floor(L / 7)` (fire +1)
- Respawn: 20 seconds + 5 per tier

### Elements

| Element | Health | Defence | Weak to | Resists | Rune drop | Moves |
|---|---|---|---|---|---|---|
| Water | ×1.1 | ×1.0 | Leaf strike, Earth blast (×1.5) | Tide wave, Frost bolt (×0.5) | tide runes | slow hop |
| Earth | ×1.2 | ×1.3 | Ember burst (×1.5) | Earth blast, Leaf strike (×0.5) | earth runes | slow hop |
| Air | ×0.8 | ×0.9 | arrows (defence counts 40%) | nothing | leaf runes | fast, every tick |
| Fire | ×1.0 | ×1.0 | Tide wave, Frost bolt (×1.5) | Ember burst (×0.5) | ember runes | slow hop |

### Abilities (unlocked at tier)

| Element | Tier | Ability | What it does |
|---|---|---|---|
| Water | 2 | Mend | Every 6 s in a fight, heals 8% of its health |
| Water | 3 | Soak | 35% of its hits soak you for 4 s: every action is 2 ticks slower |
| Water | 4 | Split | When it dies it splits into two smaller water slimes |
| Earth | 2 | Harden | Every 10 s it hardens for 3 s and takes half damage |
| Earth | 3 | Quake | Every 9 s it shakes the ground: everyone beside it is dazed (next swing 1 s late) and takes a little damage |
| Earth | 4 | Pebbles | Throws pebbles from up to 3 tiles away |
| Air | 1 | Evasive | Dodges a quarter of melee hits |
| Air | 3 | Gust | Every 8 s it blows its target 2 tiles away |
| Air | 4 | Zephyr | Slices with wind from up to 3 tiles away |
| Fire | 2 | Burn | 40% of its hits set you burning: 1 damage a second for 3 s |
| Fire | 3 | Flare | Every 8 s it flares: everyone beside it is scorched |
| Fire | 4 | Erupt | When it dies it bursts and scorches everyone beside it |
| All | 5 | Surge | Below 35% health it attacks 2 ticks faster |

### Variants (rolled on every respawn)

- **Elite** (7%): "Elite big fire slime". Level +3, health ×1.7, accuracy and defence +3,
  biggest hit +1, always aggressive. Double gel and coins, 15% chance of prism gel.
- **Golden slime** (1.5%, from any slime including the Greenmead ones): level 12, 70 health,
  defence 22, never attacks and runs from whoever hits it. It glitters away after 60 seconds if
  nobody pops it. Drops 150 to 400 coins, 1 to 2 prism gel and a pile of slime gel. The whole area
  is told when one appears.

### The Slime Overlord (boss)

- Level 36, 650 health, lives in the Overlord's pool in the east of the Gelmire.
- **Forms**: shifts element every 15 s (water, fire, earth, air; every 10 s below half health).
  Its form decides its weakness and resistance (as the element table), and what its hits do
  (soak, burn, daze or gust).
- **Brood**: every 20 s it summons two slimes of its current form (four below half health, tier 2,
  then tier 3), up to six at a time. Summoned slimes vanish when the fight resets or the boss dies.
- **Gel wave**: every 7 s, everyone within 2 tiles takes 3 to 8 damage.
- **Respawn**: 5 minutes after it dies; the whole server hears when it returns.
- **Loot**: 120 to 300 coins, 3 to 5 prism gel, 6 slime gel, an 8% Overlord's crown.
  Everyone else within 10 tiles also gets 1 to 2 prism gel.

### The rare material and the staff

- **Prism gel** drops from every slime: 2% + 1% per tier, 15% from elites, always from golden
  slimes and the Overlord.
- **Prismatic slime staff**: made at a crafting bench (Crafting 20) from 5 prism gel, 10 slime gel
  and 2 willow logs. Needs Magic 20 to wield. Magic accuracy +6, spell damage +2.
  - Every spell cast with it also strikes **2 more monsters within 1 tile** of the target
    (each rolled separately, at up to 70% of the spell's biggest hit; runes are used once).
  - Against slimes, its spells hit 25% harder.
- **Upgrades** at Gelwright Pell in the Gelmire. They belong to the player, not the item:
  - Reach: +1 tile per level (up to 3), costs 2, 4, 6 prism gel and 500, 1500, 4000 coins
  - Targets: +1 extra target per level (up to 3), same costs
  - Speed: casts 1 tick faster per level (up to 2), costs 3, 6 prism gel and 1000, 3000 coins

### The bestiary (Beasts tab)

- Counts every kill of every creature (shared by everyone who hurt it, like kill jobs).
- Each creature's abilities show as "???" until you see them used on you, or after 10 kills.
- Grouped by family: slimes (by element, then tier, plus elites, golden and the Overlord),
  wolves, and other beasts.

## 3. Wolves (the second family, using the same parts)

Wolves live in the **Howlwood**, west of Oakwild's clearing. They use the family tools without
breeds: each wolf is written out, but shares the `pack` ability, the bestiary and the boss pattern.

| Wolf | Level | Notes |
|---|---|---|
| Wolf pup | 8 | not aggressive; the pack joins in if you hit one |
| Grey wolf | 16 | the Oakwild wolf; pack |
| Timber wolf | 21 | pack, sometimes a wolf fang |
| Dire wolf | 27 | pack, Maul: 25% of hits make you bleed (1 a second for 3 s) |
| Greymaw the Alpha | 34 | boss: howls every 18 s to call two grey wolves (four at most); 4 minute respawn |

- **Pack**: when one wolf picks a target, every wolf within 5 tiles without a target joins in.
- **Loot**: wolf fangs, pelts, and from Greymaw an alpha pelt (35%).
- **Alpha cloak**: crafting bench, Crafting 24: 1 alpha pelt and 4 wolf fangs. Cape: defence 3,
  accuracy 3, strength 2.

## 4. Making the next family

1. Add a breed table and tier table to `shared/creatures.js` (or write the creatures out, like
   the wolves), give each creature `family`, `abil` and, for bred ones, `el` and `tier`.
2. New abilities go in `ABILITIES` (shared, for the bestiary text) and in the matching hook in
   `server/creatures.js`: `tick` (timed tricks), `onMobHit` (on-hit effects), `dmgIn` (damage it
   takes), `onKill` (death tricks) and `bossTick`.
3. Variants: give the family an elite chance in `VARIANTS`; a golden-style rare is one more type.
4. Sprites: `public/render.js` builds slimes from their element and tier (`slimeSpriteFor`) and
   wolves from a shared body (`wolfKind`). A new family needs one parameterised sprite function.
5. A family material and weapon: an item, a recipe and a `dmgIn` bonus against the family.
