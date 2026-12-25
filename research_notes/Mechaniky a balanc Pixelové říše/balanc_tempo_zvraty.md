# Match-level design: pacing, snowball control, comebacks, victory conditions, balance

**How to read this file**
- "Cited Findings" = facts or opinions with a URL. "Inferences" = my design reasoning, not sourced.
- `[excerpt]` = I saw the claim only in a search-result excerpt, not on the opened page. Treat as weaker.
- `[forum]` / `[guide]` = community source, not the developer.
- `[code]` = read directly in this project's source (V234), by reading, not by running the game.
- `[model]` = output of a small economy model I wrote for this report. It has no combat, no fog and no travel routes, so use it only to compare rules with each other.

---

## Baseline: what the current rules do over a match

### Takeaway
The economy is limited only by how fast armies can walk past mines, one purchase never competes with another after a few minutes, and nothing ends the match. In single player the AI appears to earn nothing from its mines, so the human wins the economy by default.

### Cited Findings
All `[code]`, files in `C:\moje gamesa\js\modules\`:
- A mine pays through workers: every ~3 s a worker leaves and delivers 15 gold, i.e. ~5 gold/s. Worker speed is 2 cells/s. Distance delays the first delivery but does not lower throughput (`game.js` `updateWorkers`, `spawnWorker`).
- **AI mines pay nothing.** Workers are spawned and gold is credited only when `ownerId === gameState.myPlayerId`, and `recalculatePlayerIncome` counts only bases and villages (villages placed on the map have no `income`). The AI still pays 100 gold per mine. Its income therefore stays at 15 gold/s = 18 units per minute, all match. It also never earns crystals, so its building branch (needs > 100 crystals) never runs.
- **Crystal mines are bought automatically.** `captureMinesByProximity` matches any type containing `mine`, so an army walking past a crystal mine spends 300 gold without asking. Crystals pay only for barracks (5 crystals), which have no effect and cost 2 gold/s upkeep.
- **Losing the base is economic death without an ending.** With no base `spawnWorker` returns, so all mines stop paying; income falls to 5 gold/s and the match continues.
- Values differ between the map generator and `config.js`: map mines cost 100 and villages cost 75 for 7 units (`game.js` lines 211-212), while `config.js` lists a mine at 200 gold and a village at 100 gold for 5 units. A player-built mine costs 200 and still yields ~5 gold/s, because delivery is hard-coded to 15 gold per worker.
- Bases sit 50 cells from the edges and armies move 2 cells/s: opposite corners are 424 cells = ~212 s, adjacent corners 300 cells = 150 s, base to centre ~106 s.
- Combat loss per contact edge is multiplied by `2*sqrt(enemy)/(sqrt(me)+sqrt(enemy))` (`combat.js`, exponent 0.5).

### Inferences
- Combat math: with equal contact, `dB/dS = sqrt(S/B)`, so `B^1.5 - S^1.5` is constant. 200 units against 100 leaves ~150 survivors. A linear law would leave 100, Lanchester's square law 173. Winning a 2:1 fight costs 25 % of the bigger army, so the winner keeps a large usable lead. This is moderate, not extreme, snowballing.
- With ~350 mines on 160,000 cells the mean spacing is ~21 cells, about 10 s of walking. Growth is therefore roughly linear in the number of claiming armies, not truly exponential. In the model, 4 claiming armies against 3 give:

| Rule set `[model]` | Mines at 10 min | Income/s at 10 min | Army at 10 min | Leader/trailer ratio at 5 / 10 min |
|---|---|---|---|---|
| 1. Current (350 mines, flat 100 gold) | 210 / 140 | 1065 / 715 | 6458 / 4813 | 1.30 / 1.34 |
| 2. 60 mines, split 36/24, flat price | 36 / 24 | 195 / 135 | 2118 / 1495 | 1.38 / 1.42 |
| 3. 60 mines, price 100 + 25 x owned | 27 / 24 | 150 / 135 | 1404 / 1301 | 1.03 / 1.08 |
| 4. Rule 2 + smooth upkeep (-0.15 % income per unit above 100, floor 40 %) | 36 / 24 | 78 / 54 | 1063 / 814 | 1.21 / 1.31 |
| 5. Rule 2 + flat upkeep (0.1 gold/s per unit above 50) | 36 / 24 | 67 / 46 | 1325 / 937 | 1.38 / 1.41 |

- Reading the table: the biggest current problem is **inflation**, not only the lead. At ~570 gold/s (5 min) a player gets ~11 units per second, so no purchase is a decision. A **rising mine price** closes the gap most. **Proportional** upkeep helps somewhat. **Flat per-unit** upkeep shrinks armies but barely changes the ratio.
- Fewer mines alone does not fix the lead (row 2 is slightly worse), it only makes each mine worth fighting over.

### Gaps
- Not run in the live game; the AI-income finding should be confirmed with one logged AI match before anything is tuned.
- Real capture speed, number of armies per player and match length have never been measured.

---

## What causes snowballing, and which countermeasures work or feel unfair?

### Takeaway
Snowballing comes from advantages that compound and never expire. The counters that designers defend are gradual, visible and built into the economy (diminishing returns, rising expansion cost, smooth upkeep, fading defender advantage). Sharp thresholds and automatic help that decides the match are the ones that feel unfair.

### Cited Findings
**Definitions and cost**
- Slippery slope means "falling behind causes you to fall even further behind". The result is decided early and the rest is tedious; a *limited* slippery slope (temporary, capped) can be good design — [Sirlin](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback)
- Unrecoverable buildings and units (sunk costs) make early losses permanent; the author proposes more points of interest, reclaimable resources and partly independent objectives — [Game Developer, Casteel](https://www.gamedeveloper.com/design/the-balance-of-power-progression-and-equilibrium-in-real-time-strategy-games)
- Setbacks that cost *time* (retreat, reinforcement) are more forgiving than those that permanently remove the ability to act — [Wayward Strategy](https://waywardstrategy.com/2018/08/03/time-based-disadvantages-and-permanence-in-real-time-strategy-games/)

**Upkeep numbers**
- Warcraft 3: 0-50 food = 100 % gold income, 51-80 = 70 %, 81-100 = 40 %. The stated purpose is to push players to attack instead of turtling and to force a choice about army size — [Warcraft 3 guide mirror](https://classic.hiveworkshop.com/war3/basics/upkeep.shtml)
- Company of Heroes 2: about 300 manpower/min, minus 4 per population point between 25 and 75 population — [Prima guide](https://primagames.com/eguides/company-of-heroes-2-eguide/essentials/introduction-to-company-of-heroes-2/soviets-and-germans-essentials) `[excerpt]`; another guide gives a floor of 100/min — [CoH blog](https://companyofheroes29.blogspot.com/2020/12/company-of-heroes-know-your-mechanic.html) `[excerpt]`. Sources disagree on details.
- One RTS designer prefers CoH's version because it is "gradual and granular, not firmly banded", and calls WC3's bands a speed *limit* players dislike — [Game Developer, speed bumps](https://www.gamedeveloper.com/game-platforms/the-importance-and-challenge-of-speed-bumps-in-rts-economies)

**Other counters**
- Diminishing returns, saturation limits, population caps, retreat and reinforcement distance all work as anti-snowball tools. They should be subtle so the winner does not feel punished, and defender advantage should fade by mid-game so a clear winner can finish — [Wayward Strategy, anti-snowball](https://waywardstrategy.com/2020/07/06/anti-snowball-design/)
- Northgard's team says a colonization cost that rises with each tile paced expansion, stopped direct rushes and made the other victory types possible — [Game Developer, Northgard](https://www.gamedeveloper.com/design/crafting-the-multiple-victory-states-of-the-rts-i-northgard-i-)
- Northgard colonization cost in food: 2nd area 20, 4th 80, 6th 160, 8th 250, 10th 430, 12th 670 — [After Strategy](https://after-strategy.com/en/northgard-complete-guide-viking-rts-2026.md) `[guide]`
- Overextension: in Northgard's winter warriors lose 30 % strength outside their territory but only 10 % inside — [After Strategy](https://after-strategy.com/en/northgard-complete-guide-viking-rts-2026.md) `[guide]`
- OpenFront makes land sublinear: troop cap = `2*(tiles^0.6*1000 + 50000)` plus 250,000 per city level. Troop growth is `(10 + troops^0.73/4) * (1 - troops/cap)` — [OpenFront Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/configuration/Config.ts) (commit b80cecc, 24 Dec 2026)
- OpenFront's base passive gold is a flat 100 per tick for every human, whatever their land; ports and factories double in price from 125,000 to a 1,000,000 cap — [OpenFront EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts). This contradicts a [docs mirror](https://www.mintlify.com/openfrontio/OpenFrontIO/guides/gameplay) `[excerpt]` that says larger empires generate more passive gold.
- **OpenFront deliberately reverses this late**: very large attackers lose as little as 0.3x troops per tile "so late games stay dynamic" — [OpenFront EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts)

**Catch-up mechanics and fairness**
- Riot: comebacks should be earned through the leader's mistakes, "an achievable but difficult path back". Too strong and early leads stop mattering, too weak and comebacks never happen — [League of Legends dev blog](https://www.leagueoflegends.com/en-us/news/dev/quick-gameplay-thoughts-2-25-comeback-mechanics/)
- CHI 2024 study (racing game, eight pairs, seven mechanics): players preferred help that depends on skill. Help that ignores skill was still accepted when temporary, subtle, and able to enable but not guarantee a comeback. Taking away control felt bad. Help in the final moments may feel unfair — [Gonçalves et al.](https://techandpeople.github.io/downloads/2024_chi_balancing.pdf)
- Visible rules feel fairer: Mario Kart's item boxes and Catan's robber are accepted, hidden rubber-banding is not — [Game Developer, Johnson](https://www.gamedeveloper.com/game-platforms/analysis-game-ai-our-cheatin-hearts)
- Offworld Trading Company: all-or-nothing buyouts let the winner of one race snowball; splitting the prize among several players fixed it — [Designer Notes](https://www.designer-notes.com/otc-designer-notes-17-stock-market/)

### Inferences
- Classification for this game:

| Counter | Effect on the lead | Risk of feeling unfair | Prolongs lost games? |
|---|---|---|---|
| Rising mine price | Strong | Low (a price tag is visible) | Slightly |
| Fewer, contested mines | None alone, creates fights | Low | No |
| Smooth proportional upkeep | Medium | Low if shown in the UI | Yes, if there is no win condition |
| Banded upkeep (WC3) | Medium | High at each threshold | Yes |
| Strength loss far from home | Medium, helps the defender | Low if drawn on the map | Yes, needs a closer |
| Bounty for hitting the leader | Medium, needs action | Medium | No |
| Free gold for the loser | Strong | High | Yes |

- Every counter that slows the leader must be paired with something that *ends* the match. OpenFront's late bonus for giants shows the same logic: contain early, accelerate late.
- In OpenFront's formula growth peaks at 0.73/1.73 = 42 % of the cap, so sending everything and hoarding everything are both mistakes. That single curve produces a constant "how much do I send" decision and is a cheap idea to borrow in principle.

### Gaps
- No controlled study was found comparing upkeep, supply and catch-up in an RTS. The CHI study is small and about racing.
- No official Relic document with the exact upkeep formula was found.

---

## Which victory conditions keep matches short and decisive, and how do they fail?

### Takeaway
Use one military condition plus one map-control clock. The clock forces fights and guarantees an end; the military condition punishes a player who ignores the enemy. Total annihilation alone drags, a pure timer is weak, and separate "race" victories let players ignore each other.

### Cited Findings
| Condition | Evidence | Known failure |
|---|---|---|
| Annihilation | Simple, no extra system ([Game Developer](https://www.gamedeveloper.com/design/what-are-we-fighting-for-winning-and-victory-conditions-in-rts)) | Winner hunts the last units, loser quits early (same source) |
| Kill the king / HQ | Tense, keeps the loser in the game (same source) | Sudden, unfair-feeling loss; mitigated by a second life or several key targets (same source) |
| Victory points / tickets | Map control matters more than kills, gives the trailing player a chance (same source) | A dominant player waits out the clock; in Iron Harvest players bypass it by crushing the HQ (same source) |
| Hold all sites | AoE4: hold every Sacred Site for 10 min; recapture breaks the countdown ([GameRant](https://gamerant.com/age-of-empires-4-religious-sacred-victory-tips-guide/)) | Few games end this way, but it works as a "forcing function" against stalemate ([Game Developer](https://www.gamedeveloper.com/design/what-are-we-fighting-for-winning-and-victory-conditions-in-rts)) |
| Territory share | OpenFront: 80 % of land not covered by fallout ([Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/configuration/Config.ts)) | Long mop-up, so the game has anti-stall options (below) |
| Several unrelated paths | Dune: Spice Wars offers four ([Game Developer](https://www.gamedeveloper.com/design/what-are-we-fighting-for-winning-and-victory-conditions-in-rts)) | Players race separately and one path (Hegemony) is far easier (same source) |

**Ticket numbers (Company of Heroes)**
- CoH2 starts each player at 500 points, usually with 3 victory positions; the side holding fewer loses points — [coh2.org guide](https://www.coh2.org/guides/5732/company-of-heroes-2-basic-concepts-and-glossary)
- The clock ticks every 4 s in CoH2 and every 3 s in CoH3. Holding all three drains 500 points in ~11 min (CoH2) or ~8.3 min (CoH3); a one-point advantage takes ~33 or ~25 min. Balanced CoH2 games run ~30-40 min — [coh2.org thread](https://www.coh2.org/topic/111061/coh3-faster-vp-tick-rate/post/893081) `[forum]`
- In the same thread critics say the faster clock removes comebacks and ends games "right as they picked up"; supporters like that lopsided games end sooner `[forum]`

**Sudden death and anti-stall (OpenFront, both off by default)**
- Overtime: after 30 min the required share falls by 2 percentage points per minute with no floor, "so a stalled game always ends" — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/configuration/Config.ts)
- Doomsday clock: 10 min grace, then a rising *minimum* share of 2/4/7/11/17/25/35 % reached at 35:00 on normal speed. A side below it gets a 30 s warning, then its troops drain. The comment cites 85 tournament games in which the runner-up never held more than 21.6 % at the end — [DoomsdayClock.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/game/DoomsdayClock.ts)

**Free-for-all problems**
- Turtling = defending only; leader bashing = attacking whoever is ahead; kingmaking = a player who cannot win decides who does. Listed fixes: hidden victory information, small increments, eliminating players who cannot win, points for second place, effects that hit several players — [Skeleton Code Machine](https://www.skeletoncodemachine.com/p/three-player-problem)
- A poll reported kingmaking as the worst (42 %), leader bashing 23 %, turtling 0 % — [Skeleton Code Machine](https://www.skeletoncodemachine.com/p/three-player-problem) `[excerpt; poll did not load on the page]`. It concerns board games.
- Offworld eliminates a player as soon as rivals own the majority of their stock, so hopeless players do not linger and sabotage — [Designer Notes](https://www.designer-notes.com/otc-designer-notes-17-stock-market/)
- Dissenting view: timers are "the cheapest and least effective" cure for turtling; better is momentum built into the rules, such as Puzzle Strike's growing gem pile — [Game Developer, Turtling](https://www.gamedeveloper.com/design/turtling)

### Inferences
- Points that *accumulate* per site held are better here than a "hold all" countdown: with 3-4 players a hold-all rule can be reset forever by any one opponent.
- Accumulated points are also momentum built into the rules (the bar only rises), which answers the criticism of plain timers.
- Kingmaking is reduced if the loser of a base is out quickly and the winner gets only part of the spoils. OpenFront gives the conqueror half of a human victim's gold ([EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts)).
- Show each player's points to everyone. In a 4-player game leader bashing then becomes a natural, visible catch-up mechanism with no extra rule.

### Gaps
- No measured data on how often each condition decides real matches.
- CoH timing comes from forum users, not Relic.

---

## How do map objectives and timed events create tension, and how often?

### Takeaway
Successful games announce a contested objective well ahead and repeat it on a fixed beat. The best-sourced example is ~5 minutes in a ~30-minute game. For a 12-18 minute match I infer a beat of ~3 minutes, with 30-45 s of warning.

### Cited Findings
- League of Legends: dragons first at 5:00 and then every 5:00; Void Grubs ~6:00; Rift Herald 14:00; Baron 25:00 — [Guild Order](https://guildorder.com/games/league/wiki/objectives-reference) `[guide, page dated Aug 2026]`. Another guide says a 2026 patch moved Baron to 20:00 `[excerpt]`, so check before quoting.
- Northgard: winter lasts three of twelve months, disasters appear on the calendar about three months ahead — [After Strategy](https://after-strategy.com/en/northgard-complete-guide-viking-rts-2026.md) `[guide]`. A blizzard adds +50 % food and wood demand on top of winter — [Gamepressure](https://www.gamepressure.com/northgard-game-guide/time-and-random-events/z9aacd) `[guide]`
- Northgard also reveals map-specific victories during play (Yggdrasil, Odin's sword, the gate to Helheim), so players must adapt instead of choosing a win path up front — [Game Developer, Northgard](https://www.gamedeveloper.com/design/crafting-the-multiple-victory-states-of-the-rts-i-northgard-i-)
- OpenFront's shrinking allowance works in waves like a battle-royale zone: 168 s ramp, 54 s pause, seven waves — [DoomsdayClock.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/game/DoomsdayClock.ts)
- Neutral guards in Warcraft 3 force players to build up before claiming ground and pull them out onto the map. Downsides: extra multitasking, frustration while scouting, and irrelevance by mid-game if they have no larger purpose — [Wayward Strategy, creep camps](https://waywardstrategy.com/2017/08/09/youre-creepin-me-out-some-thoughts-about-creep-camps-in-rts-multiplayer/)
- WC3 map guidance: easy camps near the start, harder ones towards contested ground — [Battle.net melee map guide](https://classic.battle.net/mod/dev/melee.shtml) `[excerpt]`
- Offworld added a public, fixed start (revealed map plus a debt auction) after tournament players complained that random early finds decided games — [Designer Notes](https://www.designer-notes.com/offworld-trading-company-early-access-postmortem/)

### Inferences
- Walking to the centre takes ~106 s, so any event needs at least ~45 s warning plus a 60-90 s window, otherwise only the player who is already there can react.
- Prefer events with a **place** (a rich vein appears near the midline) over events with only a **modifier** (−25 % income). A place produces a battle, a modifier mostly produces waiting. Winter works because it changes *who is favoured where*.
- Randomise which event comes and where, keep the time fixed and public. Spawn points must be equally far from all living players.

### Gaps
- Real-time length of a Northgard year is unverified (one guide says 7:40).
- I found no study measuring the ideal event interval.

---

## How many strategies, how to keep any from dominating, and how to test it?

### Takeaway
Three clearly different openings plus two or three mid-game switches are enough. Keep them balanced with visible counters and scouting, then test with automated AI-vs-AI matches at 100-400 games per change, and confirm with people.

### Cited Findings
- The classic loop is rush beats economy, economy beats defence, defence beats rush; Burgun argues it should not be treated as a strict triangle — [Keith Burgun](https://keithburgun.net/designing-strategy-rushdown-economy-and-defense/) `[excerpt; page returned 404]`
- Early aggression is a needed part of an RTS but should not be a dice roll that decides the game at about two minutes; good rushes are risky, hard and scoutable — [Game Developer, early game](https://gamedeveloper.com/design/some-thoughts-about-the-early-game-phase-of-rts)
- Interesting decisions have trade-offs, depend on the situation, express a style and persist. Warning sign: players always pick the same option. Meier estimates that a third or more of tried ideas get cut — [Game Developer, Meier GDC 2012](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions)

**Testing methods**
- Relic: tune one baseline unit, value others as `sqrt(damage x effective health)` relative to it, convert to cost, then correct by playtests. Close-range units turned out ~25 % less efficient than the formula — [Game Developer](https://www.gamedeveloper.com/design/balancing-multiplayer-games-intuition-iteration-and-numbers)
- Prismata: AI-vs-AI games by the million find over- and underpowered units before release — [Game Developer, Prismata AI](https://gamedeveloper.com/design/the-prismata-ai-how-i-learned-to-stop-worrying-and-love-the-bots)
- RuleSmith (2026 preprint): 16-64 self-play games per rule candidate, ~3,500 in total, 100 for the final check; ~45-55 % win rate counts as balanced. Limit: results depend on how good the agents are and may not transfer to people — [arXiv 2602.06232](https://arxiv.org/html/2602.06232v1)
- Northgard's team used an internal tool logging production, jobs and territory in real time, but called actual play irreplaceable — [Game Developer, Northgard](https://www.gamedeveloper.com/design/crafting-the-multiple-victory-states-of-the-rts-i-northgard-i-)
- Offworld put controversial rules behind toggles and tested them in tournaments — [Designer Notes](https://www.designer-notes.com/offworld-trading-company-early-access-postmortem/)

### Inferences
- Sampling error of a 50 % win rate (95 % interval, my calculation): 50 games ±14 points, 100 ±10, 200 ±7, 400 ±5, 1000 ±3. Under 100 games you can only see gross imbalance.
- Three scripted AI profiles (rush, boom, turtle) playing a round robin give a 3x3 table. Target: each profile beats one other at 55-65 % and no profile exceeds ~55 % overall.
- Natural counters in this game: **rush** punishes an undefended base; **boom** beats turtle because crystal sites and mines are outside; **turtle** beats rush through garrison and defender bonus. Rush and turtle do not work today, because home units do not defend and taking the base does not win.
- Raiding is the missing fourth option. It needs a target that hurts but does not kill, and the worker lines already drawn on the map are exactly that.
- Log per match: winner, duration, mines and income each 30 s, first contact time, lead changes, share of gold spent on units. "Leader at 5 min wins" is the best single snowball metric; aim for about 65-75 %. That target is my judgement, not a sourced number.

### Gaps
- No source gives a proven "right" number of strategies for a small RTS.

---

## Match length, decision frequency and boredom

### Takeaway
Aim for 12-18 minutes with a hard end by ~25. That fits measured browser sessions and leaves room for a second match.

### Cited Findings
- CrazyGames: average US web session 30 min, from 1.74 billion play sessions, May 2025 to May 2026 — [press release](https://www.gamespress.com/Browser-game-platform-CrazyGames-releases-extensive-analysis-of-US-bro) (session definition not explained)
- Poki survey of 2,000 US/UK players: the most common player spends 11-20 min per session and plays two to three titles in it — [Poki 2026](https://poki.com/blog/state-of-web-gaming-report-2026)
- Tooth and Tail: 5-12 min according to the studio — [PC Gamer](https://pcgamer.com/tooth-and-tail-an-rts-from-the-creators-of-monaco-is-out-now) `[excerpt]`; "sub-20 minute" — [Game Developer](https://gamedeveloper.com/design/crafting-i-tooth-tail-i-a-gamepad-rts-that-aims-to-i-hearthstone-starcraft-i-)
- Offworld was built around the "standard half-hour RTS format" — [Designer Notes, GDC](https://www.designer-notes.com/offworld-trading-company-gdc-postmortem/)
- Age of Empires 2 and 4 average roughly 23-26 min — [AoE forum](https://forums.ageofempires.com/t/standardize-games-to-30-minutes/218364?page=2) `[forum, excerpt]`

**Boredom by phase**
- Early: slow ramp-up while waiting for things to accumulate. Fixes used: more starting workers (StarCraft 2: Legacy of the Void), a starting scout (Age of Empires 2), a refunded first refinery (Grey Goo mod, halving a ~7 min wind-up) — [Game Developer, early game](https://gamedeveloper.com/design/some-thoughts-about-the-early-game-phase-of-rts)
- Middle: players who both want to turtle barely interact (StarCraft example: ~20 min) — [Game Developer, Turtling](https://www.gamedeveloper.com/design/turtling)
- Late: the outcome is known long before the end — [Sirlin](https://www.sirlin.net/articles/slippery-slope-and-perpetual-comeback); the winner hunts remaining units — [Game Developer, victory conditions](https://www.gamedeveloper.com/design/what-are-we-fighting-for-winning-and-victory-conditions-in-rts)
- Decisions that arrive too fast overwhelm, too slow or simple ones bore — [Meier GDC 2012](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions)

### Inferences
- Proposed rhythm: 0-3 min safe expansion and scouting; 3 min crystal sites switch on; an event every 3 min; 15 min overtime; 25 min hard end.
- First contact now takes at least ~75 s between adjacent corners (two armies walking towards each other) and ~106 s across the diagonal. That is acceptable **if** there is something to decide on the way (which mine, guard or not, scout or not).
- Decision target (judgement): one meaningful decision every 10-20 s, one *strategic* choice every 2-3 min. Repeated unit clicking is not a decision; a "buy MAX" button is a sign that the price means nothing.

### Gaps
- No measured session data for .io strategy games or for OpenFront match length.
- No sourced number for decisions per minute in casual strategy games.

---

## How low-complexity strategy games create depth with few rules

### Takeaway
They remove chores, keep one or two resources, and get depth from position, timing and hidden information instead of from more units and buildings. Several of their developers say outright that they resisted adding systems.

### Cited Findings
- **Tooth and Tail**: "anything that felt like a chore in your classic RTS" was dumped. Six unit types or defences per match, random maps to force improvisation, partly hidden information as in poker, "attention is a resource" — [Game Developer](https://gamedeveloper.com/design/crafting-i-tooth-tail-i-a-gamepad-rts-that-aims-to-i-hearthstone-starcraft-i-). A critic says the cut went too far and you never commit to a plan — [Vice](https://vice.com/en/article/zm3vze/tooth-and-tail-is-a-cute-strategy-game-at-war-with-its-own-genre) `[excerpt]`
- **Northgard**: many actions are automated so micro stays low; the tile system with limited building slots makes expansion itself the resource — [Game Developer, Northgard](https://www.gamedeveloper.com/design/crafting-the-multiple-victory-states-of-the-rts-i-northgard-i-)
- **Polytopia**: seven principles, including meaningful choices, informative art and elimination of redundancy — [Mobidictum](https://mobidictum.com/christian-lovstedt-midjiwan-polytopia-minimalism/)
- **Bad North**: "a conscious effort to resist adding a lot of complexity" (Oskar Stålberg) — `[excerpt]`, surfaced in a search over several interviews such as [Nintendo Life](https://www.nintendolife.com/news/2018/05/feature_battling_the_viking_horde_with_bad_north_dev_plausible_concept); that page refused to load, so the exact origin of the quote is unconfirmed
- **Mushroom Wars 2**: essentially one unit type and about three kinds of buildings — [TechRaptor](https://techraptor.net/content/mushroom-wars-2-first-impressions) `[excerpt]`
- **Offworld**: dropped unit selection altogether to move decisions from dexterity to strategy — [Designer Notes, GDC](https://www.designer-notes.com/offworld-trading-company-gdc-postmortem/)
- **Thronefall** (same family as Kingdom): players choose *when* to build, not where. Destroyed buildings return each morning, but economic ones earn nothing right after. The developer criticises Kingdom for leaving players idle "for the whole night" — [Game Developer](https://gamedeveloper.com/design/mastering-minimalism-and-layering-complexity-with-strategy-game-thronefall)

### Inferences
- One unit type is enough for this game. Depth should come from *where* the army stands, *how large* it is and *what it leaves undefended*.
- Test for each new feature: does it change where I send the next army? If not, cut it. Trading posts, barracks and watchtowers currently fail this test and should be removed from the map or given one clear effect.
- Thronefall's "building survives but pays nothing for a while" is a good template for a raided mine: a temporary setback instead of a permanent loss.

### Gaps
- No Kingdom or Mushroom Wars developer text on these rules was found. The Bad North interviews could not be opened.

---

## Designing an AI opponent that feels fair and interesting without cheating

### Takeaway
Give the AI the same rules, make weaker levels specifically flawed instead of random, vary its personality, and declare any handicap openly.

### Cited Findings
- Perception decides: "the player is always right" about fairness. Small, gradual and explained AI discounts in Civilization were accepted; free units under fog and instant Wonders were not — [Game Developer, Johnson](https://www.gamedeveloper.com/game-platforms/analysis-game-ai-our-cheatin-hearts)
- In the original Civilization the AI attacked a leading human in 1900 AD. Players felt ganged up on, although humans would do the same — same source
- "Good AI" plays to win, "fun AI" plays to lose in an interesting way — [Johnson talk page](https://rosetta.to/u/googletechtalks/playing-to-lose-ai-and-civilization-soren-johnson) `[excerpt]`. For Civ he argued that a truly "fair" level where the AI plays the same game is not possible — [Designer Notes](https://www.designer-notes.com/?p=74)
- Prismata: build the strongest AI first, then switch off specific parts for easier levels. Easy simply defends badly, a flaw the player can learn. No hidden information, no bonus resources, random click delays. Levels live in data files; all weaker ones took ~15 minutes — [Game Developer, Prismata AI](https://gamedeveloper.com/design/the-prismata-ai-how-i-learned-to-stop-worrying-and-love-the-bots)
- OpenFront uses open number handicaps per difficulty: troop cap x0.5 / 0.75 / 1 / 1.25, growth x0.9 / 0.95 / 1 / 1.05, start 12,500 / 18,750 / 25,000 / 31,250 troops (human 25,000) — [Config.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine-lib/src/configuration/Config.ts), [EngineConfig.ts](https://github.com/openfrontio/OpenFrontIO/blob/main/packages/engine/src/configuration/EngineConfig.ts)

### Inferences
- **First fix parity**: the AI must earn from mines. Until then every balance test against the AI is meaningless and no difficulty setting can help.
- The AI already picks targets only from what it can see, which is good. The one leak is exploration aimed at real enemy base positions; since the corners are fixed, a human knows them too.
- Three personalities in data, not code: *Raider* (sends 60 % early, targets mines), *Farmer* (up to 15 mines, one guard army), *Fortress* (holds 2 crystal sites, large garrison). Pick at random and hint with a name or flag.
- Difficulty levers in order of preference: (1) decision interval 6 / 3 / 1.5 s, (2) number of simultaneous armies 2 / 4 / 6, (3) quality rules on or off (retreat when outnumbered 1.5:1, merge before attacking), (4) as a last resort an openly labelled income factor 0.8 / 1.0 / 1.25.
- To feel alive the AI should react visibly: retreat from a lost fight, counter-attack an exposed base, contest every crystal event.

### Gaps
- No developer source was found on reaction-delay or command-rate limits in RTS AI. Statements about AoE2 DE are contradictory forum posts and are left out.

---

## (a) Diagnosis: biggest match-level problems (design inference, based on the baseline above)

1. **Nothing ends the match.** No victory or defeat; losing the base stops the mines but leaves a powerless player in the game.
2. **Single player has no opponent in economic terms.** AI income stays at 15 gold/s while the human reaches hundreds.
3. **Inflation removes decisions.** At several hundred gold per second the 50-gold unit is free. The only skill left is sweeping past mines quickly.
4. **No reason to be at a particular place.** 350 almost identical mines make every spot replaceable, so there are no focal points and no predictable battles.
5. **Attack and defence are both hollow.** The base cannot really be defended by home units, armies cannot come home, so keeping reserves is always wrong.
6. **Dead or harmful content.** Crystals, trading posts, barracks and watchtowers do nothing, and crystal mines silently take 300 gold.

## (b) Candidate systems (numbers are starting points for testing, not sourced values)

**Prerequisites, not systems:** AI earns from mines; crystal mines stop auto-buying; useless buildings leave the map until they have an effect; values live in one place.

| # | System | Pro | Con | Balance risk | Starting numbers | Size |
|---|---|---|---|---|---|---|
| 1 | **Base capture = defeat** | Clear goal, ends lost games, makes defence matter | Can end a match suddenly | Early rush decides everything | Attacker must hold the base 20 s with no defender in reach; visible bar, alarm at once. Base cannot fall before 3:00. Conqueror gets 50 % of the victim's gold; the victim's mines turn neutral, not his | Small-medium |
| 2 | **Crystal sites = victory points** | Gives crystals a purpose, focal points, guaranteed end, non-military route | Needs a scoreboard and network sync | Player with the centre runs away; turtling on 2 sites | 5 sites (centre + 4 edge midpoints; fair for 2 or 4 players, 3 players need a check), active from 3:00. 1 point per 3 s per site, win at 600. 3 sites = 10 min, 5 sites = 6 min. Overtime: points x2 from 15:00, x3 from 20:00, hard end 25:00 (most points wins) | Medium |
| 3 | **Scarce mines with rising price** | Strongest lead control in the model, ends inflation, mines worth fighting for | Slower, poorer early game; retune prices | Too poor = passive play | ~60 mines instead of ~350: 5 safe near each base, the rest contested. Price 100 + 25 x mines owned. 6 rich mines (10 gold/s) near the midlines. Taking an *enemy* mine costs a flat 50 | Small |
| 4 | **Garrison, defender bonus, return home** | Makes reserves a real choice, creates turtle and timing attacks, removes cheap rushes | Can favour turtling | Defence too strong = stalemate | Units at home defend the base 1:1. Defender takes 25 % less damage within 15 cells of its base; bonus fades to 10 % after 10:00. An army reaching its own base rejoins the pool after 3 s | Medium |
| 5 | **Raiding worker lines** | Fourth strategy, small armies matter, uses visuals that already exist | Workers are simulated only by their owner, so multiplayer needs work | Annoying hit-and-run; too much multitasking | Enemy army within 3 cells of a worker line blocks it and steals 50 % of the cargo. A raided mine restarts 10 s after the raider leaves. Alarm on the minimap | Medium (multiplayer: large) |
| 6 | **Smooth upkeep** | Limits giant armies, rewards spending them, tiny change | Feels like a tax; slows the game | Hoarding below the free limit; double punishment with #3 | First 100 units free, then -0.15 % income per unit, floor 40 % (reached at 500 units). Show "income 78 %, army 245" in the UI | Small |
| 7 | **Neutral guards** | Early game has decisions, paces expansion, gives the lone player something to fight | Another thing to fight before fighting players | Fixed strength becomes irrelevant by mid-game | Village 8 units, rich mine 20, crystal site 40 (centre 60). Safe mines unguarded. No regeneration, no pursuit beyond 6 cells | Medium |
| 8 | **Announced events every 3 min** | Rhythm, variety, tension peaks | Randomness, extra UI | Event decides the match; helps whoever is closest | First at 4:30, then every 3 min, 45 s warning, 60-90 s duration. *Rich vein* (500 gold at a point equally far from all), *Winter* (-30 % strength away from own buildings, -10 % near them), *Fog* (vision halved) | Medium |

**Optional small rule (visible comeback):** taking a mine or site from the player with the most points gives +100 gold. It needs an action, is shown in advance and does not decide the match. Add only if the leader at 5 min wins far more than ~75 % of tests.

**Check of #2 (my arithmetic).** Two players at 2 sites each: 480 points by 15:00, then double rate, finish ~16:30. Four players with 1 site each: 240 points by 15:00, 440 by 20:00, finish ~22:40. The match always ends as long as someone holds a site.

**If territory painting is added** (the part of OpenFront the author likes): count land share as a sixth "site", for example the largest territory gives 1 extra point per 3 s. A separate 80 % victory would duplicate #1 and #2 and is slow.

## (c) What combines well, what conflicts

**Combine well**
- **1 + 2 (core):** two routes to victory that check each other. Sitting on crystals exposes the base, all-in on a base gives up points.
- **2 + 7 + 8:** guards decide *when* a site can be taken, events pull armies off sites. Together they provide the peaks.
- **3 + 5:** few, valuable mines make raids meaningful. With 350 mines a raid means nothing.
- **1 + 4:** defeat by base capture is only fair when home units defend.
- **4 + 8 (Winter):** seasons shift the advantage between attacker and defender on a public schedule.

**Conflict**
- **3 + 6 in full strength:** both tax the leader. Start with 3 alone and add 6 only if armies still grow too large.
- **4 + 6:** strong defence plus shrinking income pushes towards stalemate. Needs #2 running.
- **4 without 2:** a pure turtle game.
- **5 + 7 + 8 all at once:** too many alarms for one player on a large map. Add one at a time.
- **1 + a separate 80 % territory victory:** redundant, long mop-up.
- **Winter that also cuts income + 6:** double punishment. Let Winter affect strength only.

**Recommended small set**
1. Prerequisites (AI income, no automatic crystal purchase).
2. **Core: 1 + 2 + 3 + 4.** Gives an ending, focal points, a real economy and a real defence. All four strategies except raiding already work.
3. After ~20 test matches add **7**, then **8** with one event type (rich vein).
4. **5** and **6** only if tests show passive play or oversized armies.

**What to measure first:** match length (target 12-18 min), leader at 5 min who wins (65-75 %), number of lead changes (at least 1-2), share of wins by base and by points (neither above ~75 %), and rush/boom/turtle results between AI profiles over at least 100 games per pairing.
