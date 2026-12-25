# OpenFront.io and related territory-conquest games: mechanics, numbers, praise, complaints

**Version looked at:** OpenFront tag `v0.38.5` (released 2026-12-24), read on 2026-12-24. All OpenFront numbers are from this version unless marked *(older version)*. The balance changes nearly every month, so treat numbers as a snapshot.
**Units:** 1 tick = 100 ms, so 10 ticks = 1 s. "Tile" = one land pixel of the map.
**How facts and opinion are separated:** "Cited Findings" = verified in the linked source. "Inferences" = my own design reasoning or my own arithmetic from the cited formulas. The last section is entirely inference unless a link is given.
**Weaker evidence is marked:** *(search excerpt)* = I only saw the text through a search result because the page itself could not be opened. *(fan site)* = unofficial, unsourced.

Main source files (short names used below):
- [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts) – attack formula, costs, trade, nukes
- [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts) – troop growth, caps, win threshold, alliances
- [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts) – how an attack runs tile by tile
- [PlayerExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/PlayerExecution.ts) – income, encirclement
- [WinCheckExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/WinCheckExecution.ts), [DoomsdayClock.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/game/DoomsdayClock.ts), [MapPlaylist.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/src/server/MapPlaylist.ts)

## 1. How exactly does an OpenFront attack work?

### Takeaway
An attack is a pool of troops taken out of the player's reserve that eats the enemy's border tile by tile. Two ratios decide the bloodshed (defender army / attacking stack, and defender troops per tile); terrain is a mild modifier, and a defense post is a very strong one. There is no local concentration of force: the defender's army counts as spread evenly over all its land.

### Cited Findings

**Flow of one attack**
- The chosen troops are removed from the owner's reserve when the attack starts — [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts)
- If both players attack each other, the two attacks cancel 1:1 and only the larger one continues with the difference. Repeated attacks on the same target merge into one pool (boat landings do not merge) — [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts)
- The front expands from the whole shared border through a priority queue. Low-lying tiles and tiles already touched by more of the attacker's land go first, with some randomness. Terrain weights in the queue are 1 / 1.5 / 2 (plains / highland / mountain) — [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts)
- The player cannot aim the attack. A request to aim has been open since March 2025; a contributor's pull request for directed attacks was closed without a merge — [issue #112](https://github.com/openfrontio/OpenFrontIO/issues/112), [PR #2262](https://github.com/openfrontio/OpenFrontIO/pull/2262)
- Calling an attack off costs 25% of the remaining stack against a player, nothing against wilderness — [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts)
- A defender that drops under 100 tiles is conquered whole at the next lost tile — [AttackExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/AttackExecution.ts)

**Losses per tile taken from a player** (paraphrased from `attackLogic` in [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts))
- `ratio` = defender's reserve troops / attacking stack; `density` = defender's reserve troops / defender's tiles.
- Defender loses `density` troops per tile. Terrain and defense posts do **not** change this.
- Attacker loses `mag × clamp(ratio, 0.6, 2) × (0.463 × A × D + 0.0039 × density)`.
- `A` and `D` are large-territory discounts: about 1 for small empires, falling to a floor of 0.3 (attacker) and 0.7 (defender) for giants, half-way at 300,000 tiles.
- Attacking a bot ("tribe"): attacker loss ×0.7. Attacking a marked traitor: ×0.5.

**Speed**
- Each tick has a budget of roughly "number of border tiles". A tile uses `tileCost × clamp(ratio, 0.82, 7.5) / 8.55` of it, times the size discounts; beyond 20:1 against you a second penalty makes the attack nearly stop — [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)

**Terrain and modifiers** — [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts), range from [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts)

| Modifier | Attacker loss (`mag`) | Time per tile (`tileCost`) |
|---|---|---|
| Plains | 80 | 16.5 |
| Highland | 100 (×1.25) | 20 (×1.21) |
| Mountain | 120 (×1.5) | 25 (×1.52) |
| Defense post within 30 tiles | ×5 | ×3 |
| Nuclear fallout | ×5 falling to ×3 as more of the map is irradiated | same |
| Traitor defender | ×0.5 | ×0.8 |
| Impassable terrain (added in v0.33) | cannot be entered | – |

- Neutral land costs a flat `mag / 5` troops per tile (16 / 20 / 24), so expansion is cheap — [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)

**Encirclement**
- About every 2 seconds, territory pieces are checked. A piece cut off and fully enclosed by enemies (not touching sea, map edge or free land) is annexed without a fight. It goes to the neighbour with the largest attack on that player, otherwise to the one with the longest shared border. The main body falls too if one single enemy encloses it completely — [PlayerExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/PlayerExecution.ts)
- Players teach this as a core trick: encircle bots to annex them for no troops — [Hacker News, July 2025](https://news.ycombinator.com/item?id=44536474)
- v0.34 fixed cases where a player lost the whole empire in one tick to a neighbour without an attack landing — [v0.34.0 notes](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.34.0)

### Inferences
Worked example (my arithmetic, both sides 20,000 tiles, defender 200,000 troops = 10 per tile, plains):

| Attacking stack | Attacker loss/tile | Defender loss/tile | Tiles/s per border tile | Same with defense post (loss, speed) |
|---|---|---|---|---|
| 50,000 (¼) | 80 | 10 | 1.3 | 401, 0.43 |
| 100,000 (½) | 80 | 10 | 2.6 | 401, 0.86 |
| 200,000 (1×) | 40 | 10 | 5.2 | 201, 1.7 |
| 400,000 (2×) | 24 | 10 | 6.3 | 120, 2.1 |

- Doubling the stack is worth more than doubling the attack count: losses per tile fall by up to 3.3× between a stack of half the enemy army and one of 1.67× or more. Small "poke" attacks are punished; the bonus is capped, so an absurdly large stack gains nothing more.
- Taking thinly held land costs the attacker more troops than the defender loses. On plains, with small empires, the trade favours the attacker only above roughly 54 defender troops per tile at equal stacks, 27 at the best ratio. Inside a defense post's range it practically never does. Attackers win by gaining land (future growth), not by killing troops.
- Sending troops out lowers your own density at home, so your land becomes cheaper to counter-attack. This is the central risk of every attack.
- Terrain (×1.25–1.5) is a tiebreaker; a post (×5) is a wall. Terrain alone will not let a small army hold against a big one here.

### Gaps
- Exact elevation thresholds between plains, highland and mountain were not checked.

## 2. Troop growth: the curve, the optimal percentage, the tension

### Takeaway
Growth is a skewed logistic curve: fastest at about 42% of your cap, near zero when full. Being full wastes growth, being empty invites attack, so the game constantly asks "spend now or save?".

### Cited Findings
- Cap = `2 × (1000 × tiles^0.6 + 50,000) + 250,000 per city level` — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts)
- Growth per tick = `(10 + troops^0.73 / 4) × (1 − troops / cap)` — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts)
- Humans start with 25,000 troops, tribes 10,000. Tribes get one third of the cap and half the growth. AI nations get 0.5 / 0.75 / 1 / 1.25× cap on Easy / Medium / Hard / Impossible — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)
- Player advice from 2025 matches the curve: expand each time you reach about 40% of the maximum, with attacks of 20–35% — [Hacker News](https://news.ycombinator.com/item?id=44536474) *(older version)*
- Another player describes the game as compounding growth with discrete losses, where one sized attack beats a constant trickle — [Hacker News](https://news.ycombinator.com/item?id=44533679)
- A troops/workers slider existed and was removed in August 2025 because players almost never touched it; gold became a flat 1,000 per second — [PR #1676](https://github.com/openfrontio/OpenFrontIO/pull/1676)

### Inferences
Computed from the formulas (no cities):

| Tiles | Cap | Cap per tile | Peak growth/s |
|---|---|---|---|
| 1,000 | 226,000 | 226 | 6,300 |
| 10,000 | 602,000 | 60 | 12,800 |
| 100,000 | 2,100,000 | 21 | 31,800 |
| 1,000,000 | 8,060,000 | 8 | 84,800 |

- Peak at 42% of cap (it is 0.73 / 1.73). At 20% full you still get about 80% of peak growth; at 80% full only about 55%. The curve forgives being low more than being full, so it nudges players to act.
- The 0.6 exponent is a built-in brake on snowballing: double the land gives about 52% more land-based cap, not 100%. Big empires are spread thinner and are cheaper to bite per tile.
- Flat gold income also helps small players relatively.
- A slider nobody moves is a decision that does not exist. Remove it or make its outcome visible.

### Gaps
- No telemetry found on how full players actually keep their army.

## 3. What do gold, buildings, boats, nukes and alliances add?

### Takeaway
Buildings turn gold into three things: a bigger army (cities), a wall (posts), and a way to hurt someone you do not border (nukes). Boats and alliances break the "only neighbours matter" rule. This gives variety, but players also report that trade cooperation and stacked late-game buildings distort free-for-all games.

### Cited Findings
Costs, ranges and rules from [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts) and [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts):

| Thing | Cost (gold) | What it does |
|---|---|---|
| Base income | – | 1,000 gold/s for everyone, regardless of land (tribes 500) |
| City | 125k, doubling to a 1M max | +250,000 troop cap per level; 2 s to build |
| Port | 125k doubling to 1M, price shared with factories | Spawns trade ships; pay grows with distance and is poor under ~300 tiles |
| Factory | same shared price | Spawns trains; 10k per own stop, 25k at others, 35k at an ally's; pay falls after about 10 stops |
| Defense post | 50k, +50k each, max 250k | ×5 attacker losses and ×3 slower within 30 tiles; 5 s to build |
| Warship | 250k, +250k each, max 1M | Hunts boats, captures trade ships |
| Missile silo | 1M | Launch site, 9 s cooldown |
| SAM launcher | 1.5M, then 3M | Shoots nukes down; range 70 at level 1, 30 s to build, 9 s cooldown |
| Atom bomb | 750k | Radius 12 full / 30 partial |
| Hydrogen bomb | 5M | Radius 80 / 100 |
| MIRV | 25M, +15M for every one launched by anyone | Many warheads over a target's land |

- Captured buildings change owner, but a captured defense post is destroyed — [PlayerExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/PlayerExecution.ts). The player request for this argued it slows snowballing and reduces clutter — [issue #1619](https://github.com/openfrontio/OpenFrontIO/issues/1619)
- Boats: at most 3 troop transports at once, default load 20% of troops — [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)
- A nuke removes land, kills a share of troops proportional to the land hit (including troops in outgoing attacks and boats) — [NukeExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/NukeExecution.ts)
- Alliances last 5 minutes and must be renewed. Breaking one marks you a traitor for 30 s: attackers lose half as many troops against you and advance faster — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)
- Players describe two mid-game styles: many cities for a mass army, or ports and trade for gold and nukes — [Hacker News](https://news.ycombinator.com/item?id=44536474)
- Trains reward cooperation in free-for-all: a player argued that two neighbours who both profit from a shared border have no reason to fight, which undermines the mode — [issue #2567](https://github.com/openfrontio/OpenFrontIO/issues/2567)
- The lead developer proposed resource spots at random places (oil fields) so players fight over points of interest. Still open — [issue #3129](https://github.com/openfrontio/OpenFrontIO/issues/3129)

### Inferences
- Each building answers one question: city "how big can I get?", post "where will I not be pushed?", silo "how do I reach the leader?". Clear roles matter more than the number of buildings.
- Doubling prices plus a price cap give an early "which first?" choice, but after the cap the late game becomes stacking the same building (a complaint, see section 5).
- Nukes are mainly the answer to a problem the land combat creates: you cannot reach a leader you do not border.

### Gaps
- I found no published data on which building order wins most.

## 4. Win condition, match length, stalemate, snowballing

### Takeaway
Win = 80% of land. That alone did not end games, so in 2026 the developers added a sinking threshold ("Overtime") and a battle-royale mode ("Doomsday Clock"). Snowballing was attacked repeatedly through formulas, and at least one early fix made it worse.

### Cited Findings

**Win rules**
- Holding more than 80% of non-irradiated land wins, in all modes — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), [WinCheckExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/WinCheckExecution.ts). Team games needed 95% until September 2026 *(older version)* — [PR #5223](https://github.com/openfrontio/OpenFrontIO/pull/5223)
- Overtime: in public free-for-all, from minute 25 the threshold sinks 2 percentage points per minute with no floor, so the leader always wins eventually — [MapPlaylist.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/src/server/MapPlaylist.ts), [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts)
- Overtime history: introduced August 2026, tested on 25% of games, made default a week later, start moved from 30 to 25 minutes in December — [PR #5062](https://github.com/openfrontio/OpenFrontIO/pull/5062), [PR #5099](https://github.com/openfrontio/OpenFrontIO/pull/5099), [PR #5159](https://github.com/openfrontio/OpenFrontIO/pull/5159), [PR #6647](https://github.com/openfrontio/OpenFrontIO/pull/6647)
- Ranked 1v1 has a 15-minute timer (10 on compact maps); the larger territory wins at the end — [MapPlaylist.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/src/server/MapPlaylist.ts), [WinCheckExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/WinCheckExecution.ts)
- Doomsday Clock (optional modifier): nothing for 10 minutes, then every side must hold a rising share of the map (2 / 4 / 7 / 11 / 17 / 25 / 35%). Falling below gives a 30 s warning, then troops drain, then land rots; dead 150 s after the mark. The leader is never marked — [DoomsdayClock.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/game/DoomsdayClock.ts), [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), [DoomsdayClockExecution.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/execution/DoomsdayClockExecution.ts)
- The developers' note there: in 85 tournament games the runner-up never held more than 21.6% of the map at the end — [DoomsdayClock.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/game/DoomsdayClock.ts)

**Match length**
- About 21 minutes on average on two popular maps, according to the third-party site OFstats *(search excerpt; the page did not load its numbers for me)* — [ofstats.io World](https://ofstats.io/map/World), [ofstats.io South America](https://ofstats.io/map/South%20America)
- A contributor put a competitive game at about 20 minutes and said normal games can run past an hour in a stalemate — [issue #4463](https://github.com/openfrontio/OpenFrontIO/issues/4463)

**Snowballing: what they tried**

| When | Change | Source |
|---|---|---|
| before Aug 2025 | Giants got stronger, faster attacks so the late game would not crawl. Result by the developer's own account: big players crushed small ones | [PR #1794](https://github.com/openfrontio/OpenFrontIO/pull/1794) |
| Aug 2025 | Proposal to flip it: giants get a defence penalty instead, so small players can bite them (this PR was closed without a merge; today's formula has both discounts) | [PR #1794](https://github.com/openfrontio/OpenFrontIO/pull/1794), [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts) |
| May 2026, v0.31 | Conquering a human gives 50% of their gold instead of 100%, explicitly to slow snowballing | [v0.31.0](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.31.0) |
| Aug 2026 | Attack formula tuned so equal-size pushes are not too cheap, "that favours snowballing" | [PR #5189](https://github.com/openfrontio/OpenFrontIO/pull/5189) |
| Sep 2026, v0.34 | Giant-empire speed bonus capped at about 3.3× a small player's rate instead of up to 9× | [v0.34.0](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.34.0) |
| Oct 2026, v0.35 | First few ports and factories work faster (also a comeback help) | [v0.35.0](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.35.0) |
| Dec 2026, v0.37 → v0.38 | AI nations ganged up on a runaway leader; players felt the whole map was colluding (24 nations sent 123 nukes at one human), so it was limited to bordering or top-3 rivals | [PR #6662](https://github.com/openfrontio/OpenFrontIO/pull/6662) |

- Two proposals to switch off alliances after 40–45 minutes were closed without a merge — [PR #2417](https://github.com/openfrontio/OpenFrontIO/pull/2417), [PR #3884](https://github.com/openfrontio/OpenFrontIO/pull/3884)

### Inferences
- Overtime works because it ends a game that is already decided, without inventing a new threat. Example: 80% → 60% at minute 35 → 40% at minute 45.
- Stalemate and snowball pull against each other. Strengthening the leader ends games but feels hopeless; strengthening defence keeps hope but freezes the map. OpenFront ended up solving them with separate tools: formula for snowball, clock for stalemate.

### Gaps
- No official match-length statistic. OpenFront has a public games API, but its terms require written permission for bulk collection without a key ([API.md](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/docs/API.md)), so I did not compute a distribution.
- No data on how often the early leader ends up winning.

## 5. What do players and reviewers criticise?

### Takeaway
Praise: easy to learn, addictive, visible land, diplomacy. Complaints about play: early elimination in huge lobbies, long stalemates, snowballing leaders, secret teaming, thin tactical depth. Most negative Steam reviews, though, are about monetisation, not mechanics.

### Cited Findings

**Praise**
- Steam review analysis: multiplayer (49 mentions), strategy (44), simple fun (35), diplomacy and betrayal (33), claiming land on the map (33), easy to learn but hard to master (30) — [Vaporlens](https://vaporlens.app/app/3560670/open_front)
- Several Hacker News players simply call it very addictive — [thread](https://news.ycombinator.com/item?id=44528943)

**Complaints and responses**

| Complaint | Evidence | Developer response |
|---|---|---|
| Early elimination in 80-player lobbies; many frustrating losses before one real endgame (the player's 70% figure is a guess) | [Hacker News, July 2025](https://news.ycombinator.com/item?id=44576189) | 5 s attack immunity after spawning by default, 30 s in ranked 1v1 ([Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), [MapPlaylist.ts](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/src/server/MapPlaylist.ts)); optional 4-minute peace-time mode |
| Stalemates past an hour | [issue #4463](https://github.com/openfrontio/OpenFrontIO/issues/4463) | Doomsday Clock, Overtime (section 4) |
| Snowballing mid and late game | [issue #1782](https://github.com/openfrontio/OpenFrontIO/issues/1782), [issue #5380](https://github.com/openfrontio/OpenFrontIO/issues/5380) | Formula changes (section 4) |
| Secret teaming in free-for-all | [issue #2066](https://github.com/openfrontio/OpenFrontIO/issues/2066) | Public profiles, report button, trusted lobbies in [v0.34](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.34.0) |
| Spawn luck: uneven AI placement raises win rate of some start spots | [issue #4199](https://github.com/openfrontio/OpenFrontIO/issues/4199) | Not verified whether maps were corrected |
| AI gangs up on humans, looks like cheating | [issue #6723](https://github.com/openfrontio/OpenFrontIO/issues/6723) | Reduced in December 2026, [PR #6662](https://github.com/openfrontio/OpenFrontIO/pull/6662) |
| Shallow: managing sliders and watching borders, few building types | [Game Atlas review, 68/100, Sept 2026](https://game-atlas.de/en/reviews/openfront/) | – |
| Repetitive late game (stacking and spamming buildings) | [Hacker News](https://news.ycombinator.com/item?id=44539012) | Bulk-build keys in [v0.36](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.36.0) |
| Attacks into defense posts so slow that attackers "stored" troops inside the attack | [PR #1397, July 2025](https://github.com/openfrontio/OpenFrontIO/pull/1397) *(older version)* | Post slowdown reduced |
| Lag from many trade ships | [PR #1934, Aug 2025](https://github.com/openfrontio/OpenFrontIO/pull/1934) *(older version)* | Merged: half the ships, double the gold each. Cap raised again in [v0.30](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.30.0) once pathfinding was faster |
| Steam reviews: subscription, premium currency, ads, little beyond the free browser version | [Steam negative reviews](https://steamcommunity.com/app/3560670/negativereviews/?browsefilter=toprated) | – |

- Overall Steam reception was 85% positive of 1,313 reviews in one snapshot *(search excerpt)* — [Steam](https://store.steampowered.com/app/3560670/OpenFront/)

### Inferences
- "Watching borders" is the exact hole RTS control fills. The author's two favourite things complement each other rather than compete.
- Problems from 80-player lobbies (early death, teaming, spawn luck) shrink with 2–4 players. Snowballing gets worse there, because fewer third parties can punish the leader.

### Gaps
- Reddit r/OpenFront could not be searched with my tools; the complaints above come from GitHub, Hacker News, Steam and one review site. Discord was not accessible.
- NamuWiki's OpenFront article refused access (403).

## 6. How does Territorial.io differ, and what does it teach?

### Takeaway
Territorial.io is the simpler ancestor: one number (balance) is money, army and defence at once, and it earns interest. Its lesson: a single resource creates strong tension, but strategy narrows to timing and patience.

### Cited Findings
- Balance earns interest, is spent on attacks, and is also your defence. Income peaks at 100× your pixel count — [Kavya78 tutorial, Feb 2024](https://kavya78.itch.io/territorialio/devlog/702590/the-territorial-tutorial)
- Maximum balance: 150× pixels in the 2024 tutorial; the 2022 version said 200× *(older version)* — [2024](https://kavya78.itch.io/territorialio/devlog/702590/the-territorial-tutorial), [2022](https://kavya78.itch.io/territorialio/devlog/372910/territorialio-tutorial)
- Interest starts at 7% and falls to 1% in the first ~107 seconds *(search excerpt; the wiki page itself refused access)* — [Territorial.io Wiki](https://territorial.fandom.com/wiki/Game_mechanics); the same number is on a [fan site](https://frontwars.org/game/territorial/)
- Every attack carries a percentage fee on your balance, so one 20% attack beats twenty 1% attacks — [2022 tutorial](https://kavya78.itch.io/territorialio/devlog/372910/territorialio-tutorial). A fan site gives 1.17% per land attack *(fan site, unverified)* — [frontwars.org](https://frontwars.org/game/territorial/)
- You need about twice the defender's troops to conquer a nation fully; short borders and natural barriers matter — [2024 tutorial](https://kavya78.itch.io/territorialio/devlog/702590/the-territorial-tutorial)
- A player who recommends OpenFront calls Territorial.io similar but far simpler, good for five spare minutes — [Hacker News](https://news.ycombinator.com/item?id=44530692)

| | Territorial.io | OpenFront |
|---|---|---|
| Resource | One balance = money + army + defence | Troops and gold are separate |
| Growth | Interest, highest at the start, peak at a fixed density per pixel | Curve peaks at 42% of a cap that grows with land^0.6 |
| Against spam attacks | Fee per attack | Worse loss ratio for small stacks |
| Buildings, terrain bonuses | Core has none that I found | Cities, posts, ports, nukes; three terrains |

**Other relatives**
- WarFront.io: open-source game OpenFront was forked from and largely rewrote — [OpenFront README](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/README.md), [LICENSING.md](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSING.md)
- Paper.io 2: you claim land by drawing a loop out of your zone and back; you die if someone cuts your trail *(search excerpt)* — [App Store](https://apps.apple.com/app/id1423046460)

### Inferences
- Both games punish many tiny attacks. Any system with cheap repeated actions needs this.
- Paper.io's rule "claiming is only final when you close the loop, and you are vulnerable while doing it" fits moving armies better than OpenFront's sliding border does.

### Gaps
- No official Territorial.io documentation found; its code is not public to my knowledge, so the numbers are community-sourced. State.io was not researched in depth: no useful source turned up.

## 7. Licence: what is allowed?

### Takeaway
Ideas and rules are free to use; OpenFront's code, art, sounds, maps and name are not free in practice for a closed game. Copying even part of the current code would pull the whole game under AGPL.

### Cited Findings
- Code: AGPL v3 since 4 September 2025. Earlier commits stay under MIT, or GPL v3 for the client folder from 25 March 2025 — [LICENSING.md](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSING.md)
- AGPL: a work based on the code must be licensed as a whole under AGPL, and a modified version played over a network must offer its source to its users — [LICENSE, sections 5(c) and 13](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSE)
- Extra terms: modified versions must keep the OpenFront copyright notice visible and must not use "OpenFront" as their main title — [LICENSE, end of file](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSE)
- Assets in `/resources` (graphics, sounds, map data): CC BY-SA 4.0, attribution and share-alike. `/proprietary` and server-hosted assets: all rights reserved — [LICENSE-ASSETS](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSE-ASSETS)
- EU law protects the expression of a program, not the ideas and principles behind it — [Directive 2009/24/EC, Art. 1](https://www.legislation.gov.uk/eudr/2009/24/article/1). The US Copyright Office likewise excludes ideas, methods and systems — [Circular 33](https://www.copyright.gov/circs/circ33.pdf)

### Inferences
- **Fine:** land ownership, growth curves, defense posts, sinking win threshold, own formulas and own numbers.
- **Avoid:** pasting or translating their code into your JavaScript, their map files, icons, sounds, the name, or a look that could be mistaken for theirs.
- Safest routine: write down the rule in words, close their code, then write your own version with your own constants. This is practical guidance, not legal advice.

### Gaps
- Trademark status of the name was not checked.

## What transfers to a cell-occupying army RTS

*Everything here is my design inference, based on the findings above and on the described game: 400×400 cells, 2–4 players or 1 v AI, armies that physically occupy cells, losses along the contact line.*

**The key difference.** OpenFront has no position for troops: the defender is spread evenly and the attack pushes everywhere at once. Your armies are somewhere. Flanking, holding a pass, hitting an undefended side are possible for you and impossible there. That is the source of originality, so build on it and use territory as the *result* of army movement.

### Ideas worth adapting

| Idea | Pro | Con / risk | How it could look here |
|---|---|---|---|
| **Land painted by armies** | Gives the visible conquest the author loves; army paths become the story of the match | Painting without purpose is decoration; one fast unit could paint the whole map | A cell changes owner when an army stands on it; small groups paint slowly or in a narrower strip. Free land fast, enemy land slower |
| **Land gives less and less** (OpenFront uses land^0.6) | Natural brake on snowballing | Players may not see why more land helps less; needs a clear display | Army cap from owned cells with an exponent of about 0.6, plus bonuses from villages |
| **Growth peaks at a partly full army** (~42% in OpenFront) | Rewards action, punishes hoarding | With few players it can turn into waiting for the right moment | Show a coloured "fast growth" zone on the army bar |
| **Capped numerical advantage** (OpenFront clamps the ratio to 0.6–2) | Big army still wins, small one is not deleted at once | Clamp too tight makes size feel useless | Clamp the "larger army loses less" bonus, and compute it from troops *near the contact*, not the whole army |
| **Terrain changes two things separately: losses and speed** | Easy to explain; forest, swamp and hill can feel different | ×1.25–1.5 as in OpenFront is hardly noticeable with 2–4 armies | Forest: fewer losses for the defender. Swamp: slow and worse when fighting. Test ×1.5–2 |
| **Valley as geometry, not as a bonus** | Losses depend on touching edges, so a narrow pass already limits how many enemies can fight; the small army gets its chance for free | Stalled fights in the pass; needs a way around | Impassable cliffs with a 10–20 cell gap, always with at least one longer detour |
| **Encirclement** | Strong, visible, skill-based; suits blobs very well | Sudden total losses feel unfair (OpenFront had to fix this) | A surrounded army first loses reinforcements and takes more losses; surrender only after a visible countdown |
| **Price for breaking off** (25% in OpenFront) | Makes attacking a commitment | With RTS controls a flat fee feels like a bug | Extra losses only for cells still touching the enemy while retreating |
| **Fort that is destroyed when captured** | Helps defence without feeding the attacker | ×5 would freeze a small map | Start with ×1.5–2 losses in a small radius, limited number |
| **Sinking win threshold** | Guarantees an end; simple to code once land has owners | The leader may just sit and wait; needs land ownership first | Win at e.g. 70% of land, from minute 12–15 falling 2 points per minute; tune by playtests |
| **Half loot for destroying a player** | Slows snowballing in 3–4 player games | Weaker reward for finishing someone | Gold from a conquered base at 50% |

### Ideas to avoid

| Idea | Why tempting (pro) | Why not (con) |
|---|---|---|
| **Percentage slider and automatic border push instead of moving armies** | Very easy to learn, works for 100 players | Reviewers call it watching borders; aiming attacks is a long-standing player request; it would also make the game an OpenFront copy |
| **Nukes and MIRVs as the comeback tool** | Spectacular, reaches a distant leader | Erase tactical work, need counter-buildings; on 400×400 one blast decides the match |
| **Attack bonus for the biggest empire** | Ends games faster | OpenFront's own developer reported it crushed small players; use a clock instead |
| **Alliances and mutual trade in free-for-all** | Drama and betrayal are praised | With 3–4 players an alliance is simply 2 v 1; meaningless in 1 v 1. If wanted, offer fixed 2 v 2 |
| **AI that gangs up on the leading human** | Automatic balance | Players read it as cheating. Let the AI choose targets by proximity and weakness, whoever owns them |
| **Interest as the main income** (Territorial.io) | One number, strong tension | Best move is often to wait, which is the boredom you want to avoid |
| **Many building types and endless stacking** | Feels like content | Late game turns into repetitive clicking; three buildings with clear roles are enough |
| **Whole-map border calculations every frame** | Smooth look | OpenFront checks enclosure only about every 2 s; do the same for land and encirclement |

### Suggested order (smallest step first)
1. Terrain with impassable cliffs and one or two terrain types. Works with the existing contact-line combat and needs no land ownership.
2. Cap on the numerical advantage, computed locally. Fixes "bigger always wins" before anything is built on top.
3. Land ownership painted by armies, at first only visual plus a percentage display.
4. Land as army cap with diminishing returns, and as the win condition with a sinking threshold.
5. Encirclement last: it is the most exciting and the most likely to feel unfair.

**Biggest risk to test early:** land + bigger cap + bigger army is a new snowball loop. If step 4 makes the first won battle decide the match, lower the exponent or give the land bonus only for land connected to a base, so raids can cut it off.
