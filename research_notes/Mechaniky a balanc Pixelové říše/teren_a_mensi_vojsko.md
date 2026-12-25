# Terrain as a tactical tool for the smaller army

Evidence labels used below:
- **[page]** = I read the page or file itself.
- **[excerpt]** = I only saw a search-result excerpt; the page was blocked or not opened. Treat as weaker.
- **[own test]** = measured by me on a scratch copy of the game's modules (`armies.js`, `combat.js`, `config.js`, `grid.js`, v234) or on a generator prototype. Not a published source.

## 1. What modifiers do real games use?

### Takeaway
Passive terrain bonuses in published games are mostly modest (about 20-25% per terrain type). Very large multipliers are attached to things the player builds, or to a combination of narrow frontage and an attack penalty. Movement cost is usually about 2x on rough ground.

### Cited Findings

| Game | Terrain | Effect | Evidence |
|---|---|---|---|
| OpenFront.io | Plains / Highland / Mountain | Attacker loss magnitude 80 / 100 / 120; tile cost (slowness) 16.5 / 20 / 25 | [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts) [page, commit b80cecc] |
| OpenFront.io | Defense post (built) | Attacker losses x5, tile cost x3 | same file [page] |
| OpenFront.io | Impassable tiles | Exist; cannot be conquered, attacked or built on | [ImpassableTerrain.test.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/tests/ImpassableTerrain.test.ts) [page] |
| Hearts of Iron 4 | Combat width, base (+ per extra attack direction) | Plains/desert/hills 70 (+35), forest/jungle 60 (+30), marsh/mountain 50 (+25), urban 80 (+40) | [eip.gg](https://eip.gg/hoi4/guides/best-combat-width/) [page, dated April 2025, no patch named] |
| Hearts of Iron 4 | Marsh | General attack reduced to 60% of normal | [michaelkleen.com](https://michaelkleen.com/2025/11/05/win-battles-against-the-ai-in-hearts-of-iron-iv-every-time-with-s-t-a-l-i/) [page, fan guide] |
| Europa Universalis 4 | Mountains | Shorter battle line; the manual says this gives a smaller defending force a chance to hold until help arrives. Plains let the larger army flank | [Official manual PDF](https://cdn.cloudflare.steamstatic.com/steam/apps/236850/manuals/EuropaUniversalisIV_Manual_English.pdf) [page] |
| Europa Universalis 4 | Dice penalty to attacker | Hills about -1, river -1, strait or landing -2 | [GameWatcher](https://www.gamewatcher.com/eu4-army-compositions-how-does-combat-really-work-in-europa-universalis-iv) [excerpt] |
| Civilization 5 | Forest, jungle, hills | Move cost 2, +25% defence, not stacking | [well-of-souls Civ5](https://well-of-souls.com/civ/civ5_terrain.html) [page] |
| Civilization 5 | Marsh / river | Marsh: move cost 2, no combat modifier listed. River: -20% when attacking across, crossing ends movement unless bridged | same page [page] |
| Civilization 6 | Hills, woods | Move cost 2, +3 defence each; mountains impassable | [well-of-souls Civ6](https://well-of-souls.com/civ/civ6_terrain.html), [CivFanatics](https://civfanatics.com/?p=2010) [page] |
| Civilization 6 | Woods on hills | Bonuses stack to +6 | [Civ wiki, Combat](https://civilization.fandom.com/wiki/Combat_(Civ6)) [excerpt] |
| Advance Wars (AWBW) | Defence stars | Road 0, plains 1, forest 2, city 3, mountain 4 | [AWBW Mapmaking Guide](https://thegamerasd.github.io/AWBW-Mapmaking-Guide/beginner/terrain_placement.html) [page] |
| Advance Wars (AWBW) | Movement | Road 1 for all; forest 2 for treads, 3 for wheels; mountains block vehicles, slow infantry, extend infantry vision in fog | same guide [page] |
| Advance Wars 2 | Forest in fog | Units inside are seen only from an adjacent tile | [AW2 FAQ](https://www.video-games-museum.com/en/faqs/GameBoy%20Advance/21403-Advance-Wars-2-Black-Hole-Rising.pdf) [excerpt] |
| Age of Empires 2 | Elevation | +25% damage downhill, -25% uphill, fixed whatever the height difference | [AoE wiki, Elevation](https://ageofempires.fandom.com/wiki/Elevation) [excerpt] |
| Age of Empires 4 | Stealth forest | Units invisible until the enemy also enters; Scouts can see in | [GameSkinny](https://www.gameskinny.com/tips/age-of-empires-4-stealth-forests-explained/) [excerpt, over 4 years old] |
| Age of Empires 4 | Hills | Vision and no cavalry charge bonus uphill, rather than a damage bonus | [GameSkinny](https://www.gameskinny.com/tips/age-of-empires-4-hill-bonus-explained-how-does-it-work/) [excerpt] |
| Total War: Attila | Swamp / woodland / river | Swamp -50% speed and charge bonus; woodland -75% speed, most formations hidden until approached; river -50% speed | [Gamepressure](https://www.gamepressure.com/totalwarattila/choice-of-terrain/z073f0) [page] |
| Total War: Rome 2 | Forest / river | Cavalry far less effective among trees; river battles are fought over a few crossings, and the defender may have to hold two | [Official manual](https://r2enc.totalwar.com/en/manual/single-player/0089_enc_page_battle_play_phase_conflict_terrain) [page] |
| Company of Heroes | Cover | Light and heavy cover reduce damage; negative cover (streets, shallow water) is worse than none | [Giant Bomb](https://www.giantbomb.com/games/3030-18930/) [excerpt] |
| Company of Heroes 3 | Heavy cover | Accuracy penalty against heavy cover raised from 45% to 50% (March 2026) | [coh3stats news](https://dev.coh3stats.com/news) [excerpt] |
| Northgard | Distance from own land | -5% attack and defence for each zone beyond the first away from own territory | [SteamDB patch note](https://steamdb.info/patchnotes/6401553) [excerpt] |

- Sources conflict on OpenFront. Fan guides give plains +15% or +10% speed and mountains -25% ([openfrontpro attack guide](https://openfrontpro.pages.dev/mechanics/attack-ratio), [excerpt]). The source code above is authoritative: relative to highland, plains cost 20% fewer losses and mountains 20% more.
- In OpenFront the time to take a tile is divided by the length of the shared border, so front length sets speed there. The loss formula does not contain border length ([EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts)) [page].
- HoI4 widths were later reworked: a Paradox diary mentions plains 90, mountains 75, and a general range of 75 to 96 ([dev diary](https://forum.paradoxplaza.com/forum/threads/hoi4-dev-diary-combat-and-stats-changes.1472362)) [excerpt]. Either table is only good as an example of ratios.

### Inferences
- The recurring split is: small passive bonus (20-25%) on common terrain, strong effect only where the position is rare (mountain pass) or paid for (defense post x5).
- HoI4's extra width per attack direction is a ready-made counter to chokepoints: attacking from two sides restores the big army's advantage. A blob game gets this for free if the front is counted in edges.

### Gaps
- The Paradox wikis and forums returned an error page to my fetcher, so I could **not** confirm HoI4 attack penalties for forest, hills, mountains or rivers, nor EU4's terrain table (including the commonly quoted -2 for mountains). Do not quote those as verified.
- Civ 6 marsh and river values: not confirmed.
- Northgard: found no reliable numbers for forest, swamp or mountain tiles.
- Total War numbers come from one fan guide for one title (Attila).

## 2. How does this game behave today, and why does it matter for terrain?

### Takeaway
With the current rules neither a chokepoint nor a forest lets a small army win or trade better. Both only stretch the fight out. Two rule changes are needed before any terrain regions will produce tactics.

### Cited Findings
Facts read from the project's code (`C:\moje gamesa\js\modules\`, v234) and my own tests:
- `armies.js` line 210-212 applies `COMBAT_FOREST_FACTOR = 0.2` when **either** touching cell is forest, and each side counts the same edges. Both armies therefore deal x0.2. The forest slows the fight 5x and favours nobody.
- `combat.js` gives each edge a loss of `0.35 * 2*sqrt(enemy)/(sqrt(me)+sqrt(enemy))`. Front length multiplies both sides equally, so it cancels out. Mathematically `A^1.5 - D^1.5` stays constant.

| [own test] 1500 attackers vs 500 defenders, current rules | Attacker lost | Defender lost | Duration |
|---|---|---|---|
| Open ground | 200 | 500 | 48 s |
| Defender 20 cells behind a pass 6, 10, 14, 20 or 30 cells wide | 200 | 500 | 48-49 s |
| Forest (current x0.2 rule) | 199 | 497 | about 50 min |

- The front averaged 20-21 edges for every pass width. The blob is refilled ten times a second by straight-line distance from its centre, so it pours through any gap at once.
- An army ordered through a **solid** ridge crosses it. Tested at 4, 8, 12, 16 and 24 cells thick: its cells appear on the far side as soon as the centre passes the ridge's midline, because `findSeed` picks the nearest free cell within 14 cells on any side.
- The stop rule never fully triggers in a pass. A 1500-unit army stops at 27 contact edges (0.9 x its 30.9-cell diameter), but a 14-cell pass offers only about 14, so it keeps creeping at roughly half speed. In the test its centre slid past the defenders to the target.
- Multiplayer position is computed from `startTime + duration` with `duration = distance / 2`, so per-cell speed changes are currently ignored there.
- `charToTerrain` in `grid.js` turns any character other than `1` or `2` into empty ground. New terrain types would silently vanish for guests.

**Break-even formula** (derived from `combat.js`, matches simulation to two decimals): if the attacker takes `u` and the defender takes `d` times normal damage, the defender holds against an attacker up to `(u/d)^(2/3)` times its size.

| Defender takes | x0.8 | x0.7 | x0.6 | x0.5 | x0.4 | x0.3 | x0.2 |
|---|---|---|---|---|---|---|---|
| Holds against (current formula) | 1.16x | 1.27x | 1.41x | 1.59x | 1.84x | 2.23x | 2.92x |

### Inferences
- **Fix 1, engaged mass.** Use `min(units, 20 * contactEdges)` instead of total units in the mass factor. Only soldiers near the front then count. At 1500 vs 500 in the open the attacker loses 348 instead of 200 [own test]. In a 16-cell pass both sides count for at most 320, so numbers stop helping there.
- **Fix 2, one-sided forest.** Give the bonus only to an army that is *holding* in the forest. A per-cell rule ("my cell is forest, yours is not") does nothing in practice: once the armies touch inside the wood, both cells are forest [own test].

| [own test] Attackers vs 500 holding in forest | x0.6, no cap | x0.6 + cap 20 | x0.5 + cap 20 |
|---|---|---|---|
| 1500 | wins, loses 341 | wins, loses 581 | wins, loses 703 |
| 1000 | wins, loses 448 | wins, loses 661 | wins, loses 820 |
| 750 | wins, loses 596 | **defender wins**, loses 443 | **defender wins**, loses 355 |
| 600 | **defender wins**, loses 323 | **defender wins**, loses 336 | **defender wins**, loses 279 |

- Suggested target: terrain lets a small army beat about 1.5x its size and badly hurt 2-3x, but never beat 3x by standing still. `x0.6 + cap 20` lands there.

### Gaps
- Tests are one attacker against one defender in the local-game movement model. Several armies, splitting, buildings and multiplayer sync were not tested.
- The cap was tested in the open, in forest and in one plugged pass, not yet with corrected movement. Pass numbers must be re-measured after movement is fixed.

## 3. How have small forces beaten large ones through terrain?

### Takeaway
Three mechanisms do the work: limited frontage, a stretched or disordered enemy, and surprise. All three buy a local or temporary advantage, and all three fail when the enemy finds another way round.

### Cited Findings
- **Thermopylae (frontage).** The narrow pass kept the Persians from deploying effectively ([War History Online](https://www.warhistoryonline.com/history/battles-where-the-terrain-was-decisive.html)) [excerpt]. It ended when a mountain path let them outflank the Greeks ([Ancient War History](https://ancientwarhistory.com/terrain-advantage-paradox-high-ground-strategy/)) [page].
- **Teutoburg Forest (stretched column plus surprise).** Forest tracks stretched the Roman column so its parts could not support each other ([HistoryRise](https://historyrise.com/article/the-use-of-forest-terrain-in-ancient-warfare-lessons-from-teutoburg-forest/)) [excerpt]. The same forest hindered pursuit and consolidation ([Ancient War History](https://ancientwarhistory.com/terrain-advantage-paradox-high-ground-strategy/)) [page].
- **Agincourt (frontage plus mud).** Woods covered the English flanks, rain had turned the field to mud, and the French could bring only part of their force to bear ([War History Online](https://www.warhistoryonline.com/history/7-battles-terrain-decisive.html)) [excerpt]. Force ratios vary widely between sources, and an academic study questions the traditional site ([Cambridge](https://www.cambridge.org/core/books/journal-of-medieval-military-history-xxi/battle-is-its-ground-conflict-analysis-and-a-case-study-of-agincourt-1415/441B4B7113BEA8923B97A6D097899E5F)) [excerpt].
- **In games.** The StarCraft map-generation paper values chokepoints because a skilled player can stop a larger force whose units must pass one after another ([Togelius et al. 2010](https://www.um.edu.mt/library/oar/bitstream/123456789/29280/1/Multiobjective_exploration_of_the_starcraft_map_space_2010.pdf)) [page].
- **The trap.** Strong ground can pin its holder: it is predictable, invites containment, and costs mobility ([Ancient War History](https://ancientwarhistory.com/terrain-advantage-paradox-high-ground-strategy/)) [page].

### Inferences

| Mechanism | Translation into this game |
|---|---|
| Limited frontage | Impassable ridge with passes, plus engaged-mass cap |
| Stretched column | Blob fills by path distance rather than straight-line distance, so it becomes a column in a pass |
| Disorder in bad ground | Swamp lowers the engaged-mass cap, which hurts big armies more |
| Surprise | Army in forest is hidden until something is close |
| Outflanking as the answer | At least two passes per border plus an open centre |

### Gaps
- Most historical sources are popular history. I used them for mechanisms, not for troop numbers.

## 4. Which terrain creates choices, and which just slows the game or favours the turtle?

### Takeaway
Terrain creates choices when it trades one thing for another (speed for safety, short route for exposed route). It turns into a stalemate when defensive ground is common near the front and there is no way around it.

### Cited Findings
- AWBW's map-making guide warns against too many forests, mountains or cities at the front line because attacking becomes too hard. It uses roads to make attacks easier ([guide](https://thegamerasd.github.io/AWBW-Mapmaking-Guide/beginner/terrain_placement.html)) [page].
- Wayward Strategy: every RTS already has a defender's advantage from reinforcement time. More of it is useful early, but it should fade so a winning player can finish ([article](https://waywardstrategy.com/2020/07/06/anti-snowball-design/)) [page].
- The same article points to Company of Heroes' Victory Points as a separate reason to leave the base and fight for ground [page].
- Spring RTS community: maps full of chokepoints encourage passive fortification ([Chokepoint](https://springrts.com/wiki/Chokepoint)) [excerpt].
- HeroScape map advice: high ground should be contested, not handed to one side ([guide](https://rays-heroscape.netlify.app/heroscape_terrain_tactics)) [excerpt].
- **High ground and randomness.** Brood War's uphill miss chance is given as 120/256, about 47% ([TL.net](https://tl.net/forum/brood-war/87658-high-ground-advantage)) [excerpt]; Blizzard's old guide says 70% chance to hit ([battle.net](https://classic.battle.net/scc/GS/hc.shtml)) [excerpt]. These conflict.
- StarCraft 2 dropped the chance element. A forum post cites a designer saying the team disliked randomness, but does not name them ([TL.net](https://tl.net/forum/starcraft-2/143101-fixing-starcraft-2-high-ground-and-map-design?view=all)) [excerpt]. SC2 instead stops units below from hitting high ground without vision ([Blizzard guide](https://news.blizzard.com/en-us/article/4546768/game-guide-map-elements)) [page].
- SC2 counters closed positions with destructible rocks that open back routes, and with watchtowers that reward holding a point on the map ([Blizzard guide](https://news.blizzard.com/en-us/article/4546768/game-guide-map-elements)) [page].

### Inferences
- **Creates choices:** forest that hides but slows; a road that is fast but exposed; a narrow short pass against a wide long one; swamp that small armies cross well and large ones badly.
- **Only slows the game:** the current x0.2 forest; swamp that covers a whole route; any uniform movement penalty without an alternative.
- **Feeds the turtle:** forest or a narrow pass directly beside a base; a defensive bonus that stacks with a watchtower; a single entrance.
- **Counters that fit here:** at least two passes plus the centre; mines and libraries in the middle and near passes; no forest or swamp within about 38 cells of a base; defensive terrain bonuses that do not stack with buildings; deterministic modifiers only.

### Gaps
- I found no controlled study of how pass width affects win rates. The TL.net choke-point article and the Ashes of the Singularity map-design journal refused my fetcher.

## 5. How can regions and real passes be generated fairly?

### Takeaway
Build ridges with gaps by construction, then add forest and swamp from symmetrised noise with quantile thresholds. My prototype of this produced 40 of 40 connected, exactly symmetric maps in about 50 ms each.

### Cited Findings
- **Noise.** Sum octaves at frequencies 1, 2, 4 with amplitudes 1, 0.5, 0.25 and normalise. Use a second, separately seeded field for moisture. Ridge function: `2 * (0.5 - |0.5 - n|)`. Thresholds must be tuned per generator ([Red Blob Games](https://www.redblobgames.com/maps/terrain-from-noise/)) [page].
- **Cellular automata.** Start with 45% walls (40% in the refined version); a cell becomes wall if its 3x3 block holds at least 5 walls; run 5 passes. The refined version uses 4 passes with an extra radius-2 rule, then 3 without it ([RogueBasin](https://roguebasin.com/index.php/Cellular_Automata_Method_for_Generating_Random_Cave-Like_Levels)) [page].
- **Connectivity.** Flood fill from one open cell, close what it did not reach, and regenerate if too little is open (same page) [page].
- **Voronoi.** PSMAGE lays out balanced StarCraft maps from a Voronoi diagram, gives each region properties, and scores balance with several metrics ([Uriarte & Ontañón 2013](https://researchdiscovery.drexel.edu/esploro/outputs/conferenceProceeding/PSMAGE-Balanced-map-generation-for-StarCraft/991019173893304721)) [page, abstract only].
- **Fairness metrics** from [Togelius et al. 2010](https://www.um.edu.mt/library/oar/bitstream/123456789/29280/1/Multiobjective_exploration_of_the_starcraft_map_space_2010.pdf) [page]:
  - reject a map unless every base and resource is reachable from every base;
  - base space: share of the surrounding 5x5 cells that is passable and reachable;
  - base distance: shortest path between bases divided by width plus height, penalised below 0.5;
  - resource fairness: 1 minus the spread in distance to the nearest resource;
  - choke width: narrowest gap along the shortest path between bases.
- The authors note that scoring choke width alone tends to give scattered obstacles instead of one barrier with a single gap (same paper) [page].

### Inferences
**Recommended recipe for 400x400** [prototype tested]:
1. **Seeded random generator** (mulberry32). In multiplayer send only the seed instead of the 160,000-character terrain string. Avoid `Math.sin` and `Math.pow` so every browser gets the same map.
2. **Ridge arm.** Draw a wobbling line from radius 42 around the map centre to the middle of the top edge: 6 knots, sideways offset up to 22 cells, stamped with discs of radius 6. Copy it three times by 90-degree rotation, `(x, y) -> (399 - y, x)`. Each pair of neighbouring corners is then separated by a ridge.
3. **Passes.** Leave gaps of 16 and 26 cells at about 1/4 and 3/4 of the arm, position jittered by up to 9%. Add twice the ridge radius to each gap, or the discs eat it. Measured widths over 10 seeds: 15-24 and 26-31 cells.
4. **Forest and swamp fields.** Value noise, period 48 cells with 3 octaves for forest, 64 with 2 octaves for swamp.
5. **Symmetrise by averaging** each field over its four rotated positions. This leaves no seams, unlike copying a quadrant.
6. **Threshold by quantile,** not by fixed value: top 18% forest, next 7% swamp. Coverage then stays stable. Skip cells within 38 of a base.
7. **Smooth** with 3 passes of the 5-of-9 rule, copy one rotation orbit exactly, delete regions under 80 cells.
8. **Decide the centre yourself.** Averaging makes noise more extreme near the rotation centre, so 55% of 200 maps had forest or swamp on the centre cell, against 17% at an ordinary point [own test]. Clear a radius of about 15, or place a chosen objective there.
9. **Validate** with one Dijkstra run from a base; if anything fails, use seed + 1.

| [own test] 40 seeds | Result |
|---|---|
| All bases connected | 40 / 40 |
| Asymmetric cells | 0 |
| Coverage | forest 15.0%, swamp 4.8%, ridge 4.2% |
| Regions per map | about 23 forests, 10 swamps |
| Weighted path to a neighbouring corner | 300-338 cells (150-169 s at 2 cells/s) |
| Weighted path to the opposite corner | 424-507 cells (212-254 s) |
| Difference between a base's two neighbours | 0 |

**Pass width against army size:** 500 units form a blob 18 cells wide, 1500 units 31, and 3000 or more (the 1500-cell cap) 44. A 16-cell pass therefore matches the width of a blob of about 400 units; a 26-cell pass matches about 1060.

**Acceptance test per map:** all bases connected; path lengths to neighbours within 3%; at least two passes 12 or more cells wide per border; equal mine counts within 80 cells of each base (difference at most 1); no pass more than half covered by swamp.

**Fairness problems specific to this game:**
- The 1000 structures are placed at random, which would undo a symmetric map. Place 250 in one quadrant and rotate them. They also block movement, so keep them out of passes.
- With three players, the current spawn order fills three corners, so the player in the middle corner has two neighbours and the others one. Terrain symmetry cannot fix that.

### Gaps
- Structures were not part of the prototype.
- About 3-4% of maps (7 of 200) had a pass more than half covered by swamp, by an approximate strip count. The acceptance test should reject those.
- Timing was measured in Node on one PC, not on a phone.

## 6. What do impassable and slow cells require from movement?

### Takeaway
Impassable terrain cannot be added on its own: armies currently walk through it. The army centre needs a path, and the blob needs to spread by path distance.

### Cited Findings
- One search outward from the destination gives every cell a distance and a direction, so any number of units share one computation. With terrain costs, use Dijkstra instead of plain breadth-first search ([Red Blob Games](https://www.redblobgames.com/pathfinding/tower-defense/)) [page].
- Emerson's flow field tiles, written for moving hundreds to thousands of agents over large maps, split the map into sectors ([Game AI Pro chapter](https://www.taylorfrancis.com/books/9780429055096/chapters/10.1201/9780429055096-8)) [excerpt]. A forum recollection says Supreme Commander 2 first plans over sectors and then uses local flow fields ([GameDev.net](https://gamedev.net/forums/topic/701267-flow-field-architecture-advice/5401826/)) [excerpt].

### Inferences
Here an army is one moving centre plus a filled blob, not hundreds of agents. A full flow-field system is unnecessary. In order:
1. **Path for the centre.** Run Dijkstra or A* when the order is given. One full 400x400 run took about 26-41 ms [own test], which is fine per order but not per frame. A 100x100 coarse grid has 16x fewer cells if that is too slow.
2. **Keep the centre off walls:** only use cells at least 3 cells from rock.
3. **Costs:** plain 1, road 0.7, forest 1.43, swamp 2, rock infinite.
4. **Multiplayer:** `duration = path cost / 2`, position looked up by accumulated cost along the path. This keeps the existing time-driven sync.
5. **Blob fill:** order the heap by path distance from the centre, with rock blocked in `isFree`. The blob then stretches into a column in a pass.
6. **`findSeed`:** search outward only through connected free cells, so an army cannot hop over a ridge.
7. **Stop rule:** compare contact with the smaller of the army's width and the local passage width.

Steps 1, 5, 6 and 7 are needed before passes mean anything. Steps 3 and 4 are needed for swamp and roads.

### Gaps
- Steps 5 to 7 are design proposals. I tested the faults they address, not the fixes.

## 7. How do games make terrain readable?

### Takeaway
Use large flat shapes with muted colours, keep strong contrast for armies, and show the actual number when the player hovers or plans a move.

### Cited Findings
- EU4 shows the battlefield's terrain effect when the player hovers over the battle line ([manual](https://cdn.cloudflare.steamstatic.com/steam/apps/236850/manuals/EuropaUniversalisIV_Manual_English.pdf)) [page].
- StarCraft 2 marks vision-blocking terrain with a visible object, smoke or undergrowth ([Blizzard guide](https://news.blizzard.com/en-us/article/4546768/game-guide-map-elements)) [page].
- Too much contrast everywhere is as confusing as too little ([Game Developer](https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game)) [excerpt].
- Pixel artists advise flatter colours and larger shapes over high-contrast single-pixel noise ([Pixel Joint forum](https://pixeljoint.com/Forum/forum_posts.asp?TID=26072)) [excerpt].

### Inferences
- At one cell per texture pixel, today's single-pixel forest reads as noise. A minimum region of 80 cells fixes that as much as any colour choice.
- Give each type its own pattern as well as colour, for colour-blind players: forest dark green with a sparse darker dot, swamp blue-grey with short horizontal dashes, ridge light grey with a dark lower edge, road a thin pale line. Keep terrain less saturated than the four player colours.
- On hover, one line such as "Forest: speed 70%, holding army takes 60% damage, hidden".
- While giving an order, draw the path and its travel time. That teaches movement costs without text.
- Mark an army that has earned its bonus (holding in forest) with a small shield, and show the attacker the same icon.

### Gaps
- I found no strategy-specific study of terrain icons or tooltips.

## 8. Proposed terrain set for a one-unit-type blob game

### Takeaway
Start with ridge plus passes and forest, since those create the tactics the author asked for. Add swamp and roads next, hills last. All numbers are starting values, not verified balance.

### Cited Findings
- The size of the bonuses follows section 1: about 20-25% for common ground in [Civ 5](https://well-of-souls.com/civ/civ5_terrain.html), and terrain differences of 20% in [OpenFront](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts).
- Everything else in this section is my design inference.

### Inferences

**Before any terrain:** engaged-mass cap (section 2) and path-based movement (section 6).

| Terrain | Starting numbers | Who benefits | Tested? |
|---|---|---|---|
| Ridge with passes (valley) | Impassable; passes 16 and 26 cells; cap 20 units per contact edge | Small defender, delaying force | Generation yes; combat only partly |
| Forest | Speed x0.7; army holding 3 s takes x0.6; hidden until an enemy army or building is within 6 cells | Small defender, raider | Damage rule yes; hiding and speed no |
| Swamp | Speed x0.75 up to 150 units, falling to x0.4 at 800 or more; army inside has its mass cap halved to 10 | Raider; defender on the far edge | No |
| Road | Speed x1.4; army on it takes x1.15 | Attacker, reinforcements | No |
| Hill | Reveals 12 cells further; attackers fighting uphill take x1.25 | Whoever takes it first | Formula only: holds against 1.16x |

**1. Ridge with passes (valley)**
- *Pro:* the clearest place for a small army to hold; shapes the map into borders, which suits visible territory.
- *Con:* highest stalemate risk; needs the movement work first.
- *Counterplay:* use the second pass or the centre; attack from both sides, which doubles the front and the cap.
- *Generation:* recipe steps 2 and 3.

**2. Forest**
- *Pro:* ambush plus a real defensive bonus; replaces a rule that today helps nobody.
- *Con:* hidden armies can feel unfair; forest near a base helps the turtle.
- *Counterplay:* go around it; a watchtower reveals within its 10-cell radius; a small scout party triggers the ambush early; attack with 2x.
- *Generation:* steps 4 to 7, 18% before smoothing, period 48. Hiding needs its own check, because the fog never returns.

**3. Swamp**
- *Pro:* the one terrain that treats army sizes differently, so small armies get routes that large ones avoid. I did not find this in the games surveyed, so it also serves originality.
- *Con:* pure slowdown if it blocks a main route; the size rule must be shown in the tooltip.
- *Counterplay:* split the big army; wait at the exit; take the longer dry route.
- *Generation:* steps 4 to 7, 7% before smoothing, period 64; never across more than half of a pass.

**4. Road**
- *Pro:* helps the attacker and shortens dead time; gives roads a purpose, since they do nothing now.
- *Con:* speeds up the leader too; predictable.
- *Counterplay:* ambush from forest beside the road; cut it by holding a pass.
- *Generation:* run Dijkstra from a base to its neighbours and to the centre through the wide passes, draw the result 2 cells wide, rotate four times.

**5. Hill**
- *Pro:* a target worth fighting for away from the base; vision has real value under fog.
- *Con:* weakest fit, because the fog never returns, so extra vision pays off only once per area.
- *Counterplay:* surround it; ignore it.
- *Generation:* 4 symmetric discs of radius 10-14 near the passes plus one in the centre. Leave out of the first version.

**Balance rules across the set**
- Take the strongest defensive bonus only; never stack terrain with a watchtower.
- Keep the combined advantage at or below `u/d = 1.85`, which is about 1.5x army size in the current formula.
- Tune by the break-even table: decide which size ratio should be a fair fight, then read off the modifier.

**Order of work:** movement and seed fix, then engaged-mass cap, then the generator with ridge and forest, then swamp and roads, then hills.

### Gaps
- Swamp, road, hill and hiding numbers have not been simulated or play-tested.
- Whether an AI opponent can use passes and forests was not examined. It will need at least the same pathfinding.
- River with fords was left out on purpose: a ridge with passes already covers the same decision.
