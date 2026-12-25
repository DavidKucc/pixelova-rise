# Combat simulation: what the current combat rewards and what the candidate mechanics do

**How to read this file**
- **S** = the smaller side whose tactics are tested (200 units unless stated). **B** = the bigger side.
- **Break-even B:S** = the size ratio at which the fight is a coin toss. 1.40 means S wins against anything smaller than 1.40x its own size. 1.00 means no advantage. Below 1.00 means S is worse off.
- "B 59%" in a cell = B wins and keeps 59% of its units.
- Everything under "Cited Findings" was **measured** by me. Source codes [e1] to [e12] are result files, see Method. Everything under "Inferences" is my reasoning.
- ± is the standard deviation over random seeds (attack angle, position on the edge-noise map, forest layout).

## 0. Method, and how to rerun it

### Takeaway
The original `armies.js`, `combat.js`, `grid.js` and `config.js` (v234) ran unchanged. Candidate rules live in a separate copy of the damage step, which with every rule switched off reproduces the original `combat.js` to within 5e-9 units.

### Cited Findings
- Harness folder: `simulator/harness` next to this file. Run `node e0.mjs` (regression check), then `node e1_baseline.mjs` through `node e12_zlomeni.mjs`. Each writes `results/eN.md`. No network. The whole set takes under 6 minutes.
- `sim.mjs` = engine and prototype rules, `pool.mjs` = worker threads and statistics.
- Movement was re-implemented from `moveExpeditions` (local-game branch): 2 cells/s, 30 frames/s, braking from `contactN`, `ARMY_FRONT_FULL` and `armyRadius`. Combat steps 10 times per second. Orders are refreshed once per second.
- Sample sizes: e1 and e2 n = 20 per row. e3 to e8 and e10 to e12 n = 10 (e10 spread table 10). e9 n = 5 to 8, size-dependence table in e11 n = 8. Break-even values are a 9-step bisection per seed.
- Rerunning the earlier batches with the final harness gave the same values. Only swarms of 8+ armies moved in the last digit, because update order depends on earlier runs. [e1-e6 rerun]

### Inferences
- The harness was first written in a temporary folder and later copied to `simulator/harness`.

### Gaps
- Only the local-game movement was modelled. In multiplayer the position follows `startTime + duration` with no braking, which I did not simulate.
- Tactics are scripted, not optimal play. A better player could beat these numbers on either side.
- No buildings, fog, reinforcements, economy or AI opponents.

## 1. What does the current combat reward?

### Takeaway
Only total numbers in one lump. The winner and the survivors are fixed before the fight starts, equal armies always wipe each other out, and nothing a player does during the fight changes the result except leaving it.

### Cited Findings

**Result by ratio** (identical at 50, 200 and 1000 units, spread below 0.1 percentage point) [e1]

| Ratio | Winner | Winner keeps | Duration at S=50 / 200 / 1000 |
|---|---|---|---|
| 1:1.25 | B | 43% | 30 / 59 / 131 s |
| 1:1.5 | B | 59% | 25 / 49 / 107 s |
| 1:2 | B | 75% | 20 / 39 / 85 s |
| 1:4 | B | 91% | 13 / 26 / 62 s |

**Equal armies** [e1]: 25v25, 50v50, 100v100, 200v200, 500v500, 1000v1000, 3000v3000 all ended with **both sides at zero, 20 of 20 runs each**. Durations: 38, 56, 82, 116, 186, 263, 455 s.

- **Effective Lanchester exponent: 1.497 to 1.499** (12 size and ratio combinations, 20 runs each). The formula gives exactly 1.5; the gap is the 0.1 s time step. [e1]
- **Standing or attacking:** no effect. 200 v 300 leaves B 59.2% whether S attacks, S stands, or B stands. Only the duration changes (49, 49, 85 s). [e1]
- **Splitting hurts** (300 against 200, 20 runs each) [e1]:

| 300 units sent as | Against a standing 200 | Against an attacking 200 |
|---|---|---|
| 1 army | wins, keeps 59% | wins, keeps 59% |
| 2 side by side | wins, 38% | wins, 38% |
| 2 from opposite sides | wins, 38% | wins, 30% |
| 3 from three sides | wins, 15% | wins, 13% |
| 4 from four sides | **loses** | **loses** |
| 8 all round | loses, enemy keeps 50% | loses, 50% |
| 20 all round | loses, enemy keeps 70% | loses, 70% |

- Encirclement therefore only shortens the fight. For the smaller side it is worse still: 200 in one lump against 300 leaves the enemy 59%, as a two-sided attack 72%. [e1]

### Inferences
- With single armies the rule is A^1.5 - B^1.5 = constant. With several armies per side, each army contributes its own (size)^1.5, so two halves are worth only 1/√2 = 71% of the whole in "battle value".
- To let S win at a given ratio, the product of all its bonuses (how much more B loses, times how much less S loses) must reach ratio^1.5:

| Fair fight at | 1:1.25 | 1:1.5 | 1:2 | 1:3 |
|---|---|---|---|---|
| Needed bonus product, current exponent | 1.40 | 1.84 | 2.83 | 5.20 |
| Needed if numbers counted linearly | 1.25 | 1.50 | 2.00 | 3.00 |

This prediction matched the simulation to two decimals (−20/−30/−40/−50% losses gave 1.16, 1.27, 1.40, 1.58). [e3]

## 2. What do passes, walls, forest and retreat do today?

### Takeaway
Passes and forest are pure delay. Walls do not stop armies, and in a narrow pass an attacker can slip through a living defender. Retreat is almost free.

### Cited Findings
- **Pass (20 cells long, width 3, 6, 12; 200 defenders against 300, 400, 600):** defender inside, right at the exit, 10 cells beyond it, or in front of it. All 36 combinations gave exactly the open-field survivors (59, 75, 87%). Only width 3 with the defender inside slowed things much: 96, 89, 83 s instead of 49, 39, 30 s. Width 6 inside: 53, 50, 46 s. [e1]
- **Slipping through the defender:** B ordered to a point 45 cells behind a defender who plugs the pass [e2]:

| Pass width | 1:1 | 1:1.5 | 1:2 | 1:3 |
|---|---|---|---|---|
| 3 | 20/20 got through | 20/20 | 20/20 | 20/20 |
| 6 | 4/20 | 20/20 | 20/20 | 20/20 |
| 12 | 0/20 | 0/20 | 0/20 | 0/20 |

  It took 15 to 26 s of contact, with about 70-75% of the defenders still alive (width 6 at 1:1: 59 s and 21%).
- **Walls:** 50, 200 and 1000 units crossed solid walls 3 to 40 cells thick in every run (20/20). [e2]
- **Tested fix:** the army centre may not enter a wall cell or a foreign army's cell, otherwise it slides along the axis. Break-throughs fell from 20/20 to **0/20** for passes 3 and 6 wide and walls 3, 12 and 40 thick. Open-field results did not change (break-even 1.00 and 0.79 before and after). [e4]
- **Contiguous forest** (current x0.2 on both sides): same winner, same survivors, 4.5 to 5 times longer (200v200: 553 s instead of 116 s). A wood under the defender alone does exactly the same as forest everywhere. The current random single-cell forest changes nothing but adds about 10% time. [e1]
- **Retreat costs little.** 200 against 300, S leaves after 5 s and B pursues: S had 90.5% at that moment and still 85.5% 25 s later. Staying would have left 38%. After 15 s of fighting: 69% to 65%. [e2]

### Inferences
- An army under pursuit at equal speed can never be caught, so today only the player who forgets to leave loses.
- The centre fix alone stops an army at a wall but does not find a way round. Real passes also need pathfinding.

## 3. Independent check of the other researchers' claims

### Takeaway
All three main claims hold. The rejected or corrected ones are the expected effect of K = 14, and the "spread of directions" version of the flank bonus, which is much weaker than calculated.

### Cited Findings [e8]

| Claim | Verdict | Measured |
|---|---|---|
| A^1.5 − B^1.5 constant; 100 v 50 leaves ~75 | **Agree** | 74.7 |
| 1500 v 500 loses 200 in the open and behind passes 6 to 30 wide | **Agree** | loses 200 in all 10 cases (open and 6, 10, 16, 30 wide, old and corrected movement), 48-50 s |
| Two 50s at once do no better than one after another | **Agree** | the 100 keeps 44.0 at once, 43.9 in sequence |
| Summing the mass of all friendly armies touching the enemy fixes it | **Agree** | against a standing 100: both sides end near zero (1.0 left). If the 100 attacks one half first it keeps 17.6. In sequence still 43.9, as it should be |
| Armies jump ridges once the centre passes the middle | **Agree, and worse** | 1000 units: jump at 40-55% depth up to 32 cells thick. 50 units: 40% in thin ridges, up to 78% in thick ones. Above 28 cells the army has **no cells at all** for 2 s (32 thick) to 6 s (40 thick), so it cannot be fought, then reappears. Thicker ridges do not help |
| K=20: 1500 v 500 loses 348 | **Agree** | 349 |
| Holding forest x0.6, with and without K=20, 8 cases against 500 | **Agree** | all 8 outcomes identical, losses within 2 units |
| K=14: 100 v 50 leaves 66; 400 v 200 leaves 220 | **Disagree** | 73.1 and 252.9. The real contact line is longer than that model assumed |
| Flank x1.5: 2x50 v 100 leaves ~48, 2x45 ~33, 2x40 ~13, 2x38 loses | **Depends on the rule** | rule "second army from another direction": 47.8, 32.5, 13.0, loses. Rule "spread of contact directions": 41.5, 23.8, **loses, loses** |
| Charge x2 for 5 s: 95 beats 100 with ~20 left, 80 loses | **Roughly agree** | 95 wins with 15 to 17 left, 80 loses |

## 4. Candidates one at a time

All runs from here use the corrected movement and summed mass (A) unless stated.

### Takeaway
Digging in, forest for the holder, and a flank bonus tied to a second army each do real work and check each other. The spread-of-directions flank rule, the charge and the outline rule do little or help the wrong side. No constant K behaves the same at 50 and 1000 units.

### Cited Findings

**A. Summed mass** [e10; swarm row e9, today's values e4]

| Situation | 1:1 | 1:1.5 | 1:2 | 1:3 | Break-even |
|---|---|---|---|---|---|
| One army each | both 0 | B 59% | B 75% | B 87% | 1.00 |
| S two-sided attack | B 14% | B 62% | B 77% | B 88% | 0.97 (today 0.79) |
| S ambush (half stands, half strikes the side) | B 9% | B 61% | B 76% | B 87% | 0.98 |
| 8 / 20 / 40 small armies all round | | | | | 0.90 / 0.82 / 0.69 (today 0.50 / 0.37 / below 0.30) |

It removes the penalty for two armies and gives no reward for swarms. By itself it gives the smaller side nothing.

**B. Cap on engaged mass, `min(units, K x contact edges)`** [e9]. S stands, no other bonus. Cells show the effective exponent at 1:2 and what B keeps at 1:1.5 / 1:2 / 1:3.

| | No cap | K=40 | K=30 | K=20 | K=14 | K=10 | Scaled with √size |
|---|---|---|---|---|---|---|---|
| S=50, open | 1.50; 59/75/87 | 1.50; 59/75/87 | 1.50; 59/75/87 | 1.49; 59/74/86 | 1.45; 58/73/84 | 1.34; 55/69/81 | 1.43; 56/72/85 |
| S=200, open | 1.50; 59/75/87 | 1.49; 59/75/86 | 1.48; 59/74/85 | 1.35; 55/69/81 | 1.22; 47/63/78 | 1.14; 42/59/74 | 1.44; 57/73/85 |
| S=1000, open | 1.50; 59/75/87 | 1.31; 53/67/80 | 1.21; 47/63/77 | 1.12; 41/58/74 | 1.08; 38/55/71 | 1.05; 37/53/70 | 1.45; 57/73/85 |
| S=200 plugs a 6-wide pass | 1.50; 59/75/87 | 1.44; 59/73/83 | 1.36; 57/70/80 | 1.24; 51/64/76 | 1.18; 47/61/74 | 1.14; 45/59/73 | 1.35; 54/69/82 |
| S=1000 plugs a 6-wide pass | 1.50; 59/75/87 | 1.22; 48/63/77 | 1.13; 42/58/73 | 1.05; 37/54/69 | 1.03; 36/52/68 | 1.03; 36/52/68 | 1.37; 54/70/83 |

- A **16-wide pass gave the same numbers as open ground** (within 1 to 2 points) at every size and every K. So did standing at the exit of either pass.
- "Scaled" = mass x min(1, contact edges / (0.9 x army diameter)), roughly K = 1.4 x √units.
- The cap never lets S win by itself (break-even stays 1.00). It raises the value of other bonuses: holder taking x0.6 breaks even at 1.40 with no cap; with K=20 at 1.40 / 1.44 / 1.62 for S = 50 / 200 / 1000; with K=14 at 1.41 / 1.54 / 1.64.
- **Exploit:** if the cap uses the contact edges of each *pair* of armies instead of the whole army's contact, swarming wins outright. Break-even for S=200 in 8 armies: 1.61 (K=10), 1.23 (K=20). For S=1000 in 20 armies at K=20: **2.14**. With the whole army's contact: 0.71 to 0.94, no exploit.

**C. Flank bonus** [e10]. Three rules at x1.5:

| Situation, break-even | Spread of directions | Spread, first 0.3 ignored | Second army from >75°, weighted by its strength |
|---|---|---|---|
| S one army (no play) | 1.01 | 1.00 | 1.00 |
| S two-sided attack | 1.04 | 1.06 | **1.18** |
| S ambush from the side | 1.07 | 1.02 | **1.26** |
| Counter: B walks two abreast | 0.98 | 0.99 | 0.98 |
| B two-sided attack on one S army | 0.81 | 0.79 | 0.76 |
| S as 8 / 20 / 40 armies | 0.97 / 0.89 / 0.71 | 0.96 / 0.88 / 0.68 | 1.06 / 1.02 / 0.83 |

Detail for the third rule:

| Bonus | S ambush 1:1 | 1:1.5 | 1:2 | 1:3 | Break-even (attack / ambush) |
|---|---|---|---|---|---|
| x1.3 | S 33% | B 50% | B 72% | B 86% | 1.10 / 1.15 |
| x1.5 | S 43% | B 41% | B 69% | B 85% | 1.18 / 1.26 |
| x1.75 | S 52% | B 29% | B 65% | B 84% | 1.26 / 1.39 |

- In a plain head-on fight the smaller army already has a spread of 0.23 at 1:1.5, 0.31 at 1:2 and 0.40 at 1:3, because the bigger blob wraps around it. The bigger army has 0.04 to 0.10. A plain spread rule therefore slightly punishes the smaller side for being small.
- A rule based on the **share of the outline in contact** is worse: S's two-sided attack fell from 0.97 to 0.92 / 0.90 / 0.86 as the bonus grew x1.5 / x2 / x3. It rewards size. [e3]
- **Decoy exploit:** when the bonus is weighted by contact length, a 5% / 10% detachment behind the enemy already gives break-even 1.08 / 1.15 (at x2). Weighted by strength, with the full bonus only from 33% of the victim's strength, it gives 1.02 / 1.07. [e4]
- **Timing.** Strike 1 / 5 / 10 / 20 s after contact: break-even 1.68 / 1.63 / 1.48 / 1.24 (x2, digging −30%). [e5]
- **Marching around during the fight is mostly too slow.** Same settings, both halves starting together 30 / 45 / 70 cells from the enemy: 1.10 / 0.98 / 0.90. With damage lowered from 0.35 to 0.2 per edge: 1.35 / 1.25 / 1.11. [e5]
- **Side-stepping cancels it.** If B leaves the pincer sideways for 6 s, break-even drops from 1.42 to **1.00**. Slowing movement away from contact to x0.7 only restores 1.03. [e6]

**D. Forest that protects only an army that has held there for 3 s** [e10]

| Rule or situation | 1:1 | 1:1.5 | 1:2 | 1:3 | Break-even |
|---|---|---|---|---|---|
| x0.75, B head-on | S 40% | B 42% | B 65% | B 82% | 1.21 |
| **x0.6**, B head-on | S 54% | B 21% | B 55% | B 77% | 1.40 |
| x0.5, B head-on | S 63% | S 19% | B 44% | B 72% | 1.58 |
| x0.6, S attacks out of the forest | both 0 | B 59% | B 75% | B 87% | 1.00 |
| x0.6, B two-sided, no flank bonus | S 54% | B 20% | B 55% | B 77% | **1.40, no counter** |
| x0.6, B two-sided, flank x1.5 (spread rule) | S 31% | B 50% | B 70% | B 84% | 1.14 |

- Same 1.40 at S = 50, 200 and 1000. B pressing Hold on contact gains nothing. Splitting the holder into 4 / 8 armies: 1.00 / 0.71, no exploit.
- A **per-cell** forest or hill rule does nothing: break-even 1.00 for x0.8 down to x0.35 when the wood is 2+ cells wider than the army, because the attacker's touching cells stand in the wood too. [e3]

**E. Digging in, −3% per second** [e10]

| Rule or situation | 1:1 | 1:1.5 | 1:2 | 1:3 | Break-even |
|---|---|---|---|---|---|
| max −20%, B head-on | S 34% | B 47% | B 68% | B 83% | 1.16 |
| **max −25%**, B head-on | S 40% | B 42% | B 65% | B 82% | 1.21 |
| max −35%, B head-on | S 50% | B 30% | B 59% | B 79% | 1.33 |
| −25% all round, B two-sided | S 40% | B 42% | B 65% | B 82% | 1.21, no counter |
| −25% front only, B two-sided | S 9% | B 58% | B 74% | B 86% | 1.02 |
| −25% front only + flank x1.5 (spread rule), B two-sided | B 41% | B 71% | B 82% | B 91% | 0.83 |

- Ordering Hold when the enemy is 20 cells away is early enough: same 1.21.
- **Exploit:** if digging in also builds up *during* contact, the attacker presses Hold after touching and catches up. With −40% the defender's break-even fell from 1.40 to 1.23. If "not moving" counts instead of a Hold order, 1.29, because braked attackers dig in by accident. Building up only out of contact restores 1.40. [e3]
- Eight small dug-in armies abreast: 0.65, no exploit.

**F. Rout** [e10, e12]

| Break at (surrounded at) | One v one | S ambush (spread rule) | B two-sided v one S army |
|---|---|---|---|
| 35% (20%) | 1.01 | 1.13 | 0.76 |
| 40% (22.5%) | 1.01 | 1.11 | 0.76 |
| 45% (25%) | 1.01 | 1.11 | 0.76 |

- Rout alone does not help the smaller side: at 1:1.5 S breaks first with 60% left, B keeps 81%, after 19 s instead of 49 s.
- An S two-sided attack does *not* profit (0.95 to 0.99), because B turns on one half and that half breaks first.
- On top of flank x1.5 and digging, the surrounded threshold decides everything (break at 40%):

| Surrounded at | 40% | 30% | 22.5% |
|---|---|---|---|
| S ambush v B head-on | 1.38 (16 s) | 1.59 (13 s) | 1.75 (10 s) |
| One dug-in army v two-sided attack | 0.76 (13 s) | 0.66 (10 s) | 0.60 (8 s) |
| Dug in, in forest v two-sided attack | 1.07 (20 s) | 0.91 (16 s) | 0.77 (12 s) |

  Seconds = contact until one side breaks at 1:1.
- **Breaking does not save the loser** if the winner keeps attacking: at 200 v 300 S had 0 to 11% after 120 s and 0% after 400 s, for flight speed x1 and x1.25 and flight losses x1 and x1.5 (9 s without control).
- Swarms: 8 / 20 armies 0.91 / 0.81, no exploit.

**G. Charge** (15 s cooldown, 8 cells run-up) [e10]

| Situation, break-even | x1.5, 4 s | x2, 4 s | x2, 5 s |
|---|---|---|---|
| S charges a standing B | 1.02 | 1.05 | 1.06 |
| Both sides charge | 1.00 | 1.00 | 1.00 |
| **Hit, withdraw 10 s, repeat; B stands** | **1.25** | **1.49** | **1.51** |
| Same, B pursues | 1.00 | 1.00 | 1.00 |

- The 15 s cooldown does not prevent hit-and-run. A rule that a standing army cancels the charge does (1.00).
- 8 / 20 small armies each charging a standing B: 1.17 / 1.23.

**H. Swamp** (loss multiplier x share of the army standing in it, 16-cell belt, S waits at the far edge) [e10]

| Rule | 1:1 | 1:1.5 | 1:2 | 1:3 | Break-even |
|---|---|---|---|---|---|
| losses up to x1.25, speed x0.75 | S 30% | B 49% | B 69% | B 84% | 1.12 |
| losses up to x1.25, speed x0.5 | S 30% | B 49% | B 69% | B 84% | 1.12 |
| losses up to x1.5, speed x0.5 | S 45% | B 38% | B 63% | B 81% | 1.24 |
| same, S itself stands in it | B 28% | B 68% | B 81% | B 90% | 0.91 |
| same, B goes round completely | both 0 | B 59% | B 75% | B 87% | 1.00 |
| same + K=20, halved in swamp | S 52% | S wins 7 of 10 | B 37% | B 62% | 1.50 |
| same + K=20, not halved | S 40% | B 31% | B 53% | B 71% | 1.27 |

Speed only costs time; it did not change who wins. A per-cell swamp rule is weak (1.02 to 1.09 even at x2). [e3]

**High ground** (loss reduced by h x difference in the share of each army on the hill): h = 0.15 / 0.25 / 0.4 gives 1.11 / 1.20 / 1.36. [e4]

### Inferences
- D and E need a flank bonus and front-only digging. Without them a two-sided attack is no answer and holding has no counter.
- G adds a rule and an animation for almost no change in results once its exploit is closed.
- The cap (B) does not make passes matter. The blob is not narrowed enough at 16 cells; what makes a pass matter is that nobody can get behind the defender (section 5).

### Gaps
- H was tested alone, not in the combined packages.
- Not tested: fatigue, stances, hiding in forest, roads, blob filling by path distance.

## 5. Combined packages, with all bonuses between two armies capped at x2

### Takeaway
A + C + D + E gives a working rock-paper-scissors: digging in beats a frontal attack, a two-sided attack beats digging in, and advancing two abreast or keeping a reserve beats the two-sided attack. A well-led smaller army wins up to about 1:1.4 in the open and 1:1.6 in prepared forest. It never wins at 1:2.

### Cited Findings
P1 = A + C (second-army rule, x1.5) + E (−25%, front only). P2 = P1 + D (x0.6). P3 = P2 + K=20. P3s = P2 + cap scaled with √size. P4 = P2 + F (40%, surrounded 22.5%). P5 = P2 + G (x1.75 for 4 s, standing army cancels it). [e11]

**Break-even B:S, S = 200, n = 10**

| Situation | P1 | P2 | P3 | P3s | P4 | P5 |
|---|---|---|---|---|---|---|
| No play, both head-on | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| S dug in, open; B head-on | 1.21 | 1.21 | 1.23 | 1.24 | 1.21 | 1.21 |
| S dug in, in forest; B head-on | 1.21 | **1.58** | 1.64 | 1.62 | 1.58 | 1.58 |
| S ambush; B head-on | 1.39 | **1.39** | 1.40 | 1.32 | 1.75 | 1.39 |
| S two-sided attack on a dug-in B | 1.31 | 1.31 | 1.32 | 1.26 | 1.66 | 1.31 |
| *Counter:* S ambush; B two abreast | 1.05 | 1.05 | 1.08 | 1.06 | 1.01 | 1.10 |
| *Counter:* S ambush; B two-sided | 1.08 | 1.08 | 1.08 | 1.09 | 1.07 | 1.04 |
| *Counter:* S dug in, open; B two-sided | 0.76 | 0.76 | 0.76 | 0.80 | 0.60 | 0.76 |
| *Counter:* S dug in, in forest; B two-sided | 0.76 | 1.07 | 1.08 | 1.11 | 0.77 | 1.07 |
| S in forest behind a 16-wide pass; B two abreast through it | 1.20 | **1.55** | 1.55 | 1.61 | 1.53 | 1.55 |
| *Exploit:* S as 8 / 20 small armies | 0.95 / 0.82 | 0.95 / 0.81 | 0.96 / 0.80 | 0.90 / 0.77 | 0.93 / 0.78 | 0.96 / 0.84 |

Spread ±0.00 to 0.02, except the "two abreast" row (±0.02 to 0.06).

**P2 in detail**

| Situation | 1:1 | 1:1.5 | 1:2 | 1:3 |
|---|---|---|---|---|
| No play | both 0 | B 59% | B 75% | B 87% |
| S dug in, open | S 40% | B 42% | B 65% | B 82% |
| S dug in, in forest | S 63% | **S 19%** | B 44% | B 72% |
| S ambush | S 52% | B 25% | B 62% | B 82% |
| S ambush; B two abreast | S 30 ±13% | B 66 ±9% | B 80% | B 91% |
| S dug in, in forest; B two-sided | S 24% | B 54% | B 72% | B 85% |

**Size dependence of the break-even** (S = 50 / 200 / 1000)

| Situation | P2 | P3 (K=20) | P3s (scaled) |
|---|---|---|---|
| S dug in, in forest; B head-on | 1.58 / 1.58 / 1.58 | 1.59 / 1.64 / **1.91** | 1.63 / 1.62 / 1.62 |
| S ambush; B head-on | 1.34 / 1.39 / 1.39 | 1.34 / 1.40 / 1.56 | 1.29 / 1.32 / 1.30 |
| S ambush; B two abreast | 1.01 / 1.08 / 1.11 | 1.00 / 1.08 / 1.13 | 1.00 / 1.09 / 1.11 |

**Flank x digging sweep** (P1, S ambush, break-even): x1.3 with −20 / −25 / −35%: 1.24 / 1.27 / 1.33. x1.5: 1.36 / 1.39 / 1.39. x1.75: 1.46 / 1.46 / 1.46. The flat rows are the x2 cap at work.

**What the cap prevents:** dug in + forest without a cap 1.70, with x2 1.58, with x1.85 1.51 [e11]. In a separate stress test without a cap (3-wide pass, forest and digging −50% each) the holder broke even at 2.51, and with numbers counting less in the pass at **3.10**, so it beat three times its size [e5].

**Counter matrix without terrain** (flank x1.5, digging −30%, no cap, break-even for the row player) [e6]

| S plays / B plays | One army head-on | Two-sided | Two abreast | Three abreast | Dug in |
|---|---|---|---|---|---|
| One army, head-on | 1.00 | 1.03 | 1.00 | 0.97 | 0.79 |
| One army dug in | 1.27 | 0.76 | 1.25 | 1.16 | stand-off |
| Two-sided attack | 0.97 | 1.00 | 0.91 | 0.90 | 1.31 |
| Ambush with a reserve | 1.42 | 1.09 | 1.09 | 1.02 | stand-off |
| Two abreast, attacking | 1.00 | 1.00 | 1.00 | 0.95 | 0.80 |
| Two abreast, dug in | 1.00 | 1.27 | 1.27 | 1.08 | stand-off |

### Inferences
- **The bigger army always has a counter:** walk two abreast, or attack from two sides. Both bring S back to 1.0 to 1.1. A bigger army that just runs in head-on is the one that gets punished, which is the aim.
- **Attacking stays possible:** in the open a two-sided attack beats a lone dug-in army even at 0.76 of its size. Against forest it needs about 1.1x. Only forest behind a single pass needs about 1.6x, so every such spot needs a second way in.
- **1:2 is out of reach with a x2 cap** and the current exponent, since 2^(2/3) = 1.59. Reaching 1:2 needs a bonus product of about x2.8, or numbers that count less (K=20 gets to 1.91 at 1000 units). Both make a forest holder close to unbeatable head-on. I would aim for 1:1.5.
- F doubles down on flanks. With 22.5% a surrounded army is gone 8 to 12 s after contact, faster than most players react.

### Gaps
- Ambush numbers assume the second half is already in place and strikes 1 s after contact.
- "Two abreast" results vary widely between seeds, so treat that row as about 1.0 to 1.1.

## 6. Exploits found

### Takeaway
Splitting into many tiny armies is not an exploit under the recommended rules. It becomes one if the engaged-mass cap is counted per pair of armies.

### Cited Findings

| Exploit | Evidence | Closed by |
|---|---|---|
| Walking through ridges and through defenders in narrow passes | 20/20 [e2] | Centre may not enter walls or foreign armies: 0/20 [e4] |
| Leaving a losing fight, or a pincer, for free | Retreat costs about 5 points [e2]; side-step cancels the flank bonus, 1.42 to 1.00 [e6] | Partly: moving away at x0.7 while in contact leaves the pursued side 55% instead of 85% after a minute; x0.85 leaves 74% [e6]. It does not stop the side-step |
| Swarm with a per-pair cap | break-even up to 2.14 [e9] | Count the whole army's contact |
| Decoy detachment behind the enemy | 5% of the army: 1.08 [e4] | Weight the bonus by strength: 1.02 |
| Charge, withdraw, repeat | 1.51 despite the 15 s cooldown [e10] | Standing army cancels the charge, or drop the charge |
| Attacker presses Hold after contact to dig in | 1.40 to 1.23 [e3] | No build-up during contact |
| Stacking terrain, digging and a pass | beats 1:3 [e5] | Cap of about x2 on the bonus ratio |

### Inferences
- The free side-step is the one important hole left open. A flank bonus will feel weak against an attentive player until leaving contact costs something. An up-front price for retreat (10 to 15% of units, proposed elsewhere) was not simulated.

## 7. Cost per simulation step

### Takeaway
All rules together add about 0.2 ms to a step of about 0.7 ms with 8 armies of 1200 cells. At 10 steps per second that is under 1% of one desktop core.

### Cited Findings
Median / 95th percentile in ms, one thread, 250 steps, Intel i5-13600KF, Node 26.13 [e7]

| Situation | `stepArmies` today | Damage step today | Damage prototype, rules off | Full package A-E with K and x2 cap |
|---|---|---|---|---|
| 2 armies of 200 units | 0.013 / 0.017 | 0.001 | 0.006 | 0.007 / 0.009 |
| 8 armies of 1200 cells, no contact | 0.662 / 0.776 | 0.000 | 0.000 | 0.000 / 0.001 |
| 8 armies of 1200 cells, 4 fights | 0.656 / 0.728 | 0.007 | 0.180 | 0.200 / 0.207 |
| 8 armies of 1500 cells, 4 fights | 0.836 / 0.929 | 0.008 | 0.224 | 0.249 / 0.256 |
| 40 armies of 375 cells, fighting | 0.970 / 1.032 | 0.019 | 0.302 | 0.334 / 0.344 |

### Inferences
- Most of the added time is the prototype scanning every cell a second time. `computeContacts` already does that scan, so built in there the rules themselves should cost about 0.02 to 0.03 ms.
- Swarms cost by total cells, not by army count, so they are no performance threat.

### Gaps
- Not measured in a browser, on a phone, or together with rendering.

## 8. Recommended ranges

### Takeaway
Fix movement first, then A, then C + E together, then D. Leave B mild or out, make F gentler and last, drop G.

### Inferences

| Order | Mechanic | Use | Tested range | Why |
|---|---|---|---|---|
| 0 | Movement fix | centre may not enter walls or foreign armies | on/off | without it no pass or ridge works |
| 1 | A. Summed mass | sum all friendly armies touching the same enemy | on/off | precondition for any flanking |
| 2 | C. Flank | **x1.5** when a second army attacks from more than 75° away; full bonus from 33% of the victim's strength | 1.3 to 1.75 | x1.3 gives only 1.10 to 1.15, x1.75 hits the cap anyway. Not the spread rule |
| 2 | E. Digging in | **−25%** (20 to 30%), −3% per second, only out of contact, front only, lost on moving | 20 to 35% | must ship together with C, otherwise it has no counter |
| 3 | D. Forest | **x0.6 to 0.7** for an army that has held there at least 3 s; remove today's x0.2 | 0.5 to 0.75 | counted per army, never per cell |
| always | Cap | bonus ratio between two armies at most **x2.0** (x1.85 = safer) | none, 1.85, 2.0 | gives 1.58 / 1.51 as the hard ceiling |
| 4, optional | B. Engaged mass | **K = 30 to 40** if constant, as a brake on armies of about 500+; or scale with √size | 5 to 60 | K = 10 to 14 already flattens 200-unit fights, K = 20 makes 1000-unit fights almost linear. Count the whole army's contact |
| 5, optional | F. Rout | break at **40%**, surrounded at **30 to 35%**, not 20 to 25% | 35 to 60% / 20 to 45% | lower values end fights in 8 to 12 s. The loser also needs a real chance to escape |
| optional | H. Swamp | losses up to **x1.25 to 1.5** by share of army in it, speed x0.5 to 0.75 | x1.25 to 1.5 | needs a way round; tested alone only |
| drop | G. Charge | | x1.5 to 2, 3 to 6 s | tiny effect, or a hit-and-run exploit |

- To give players time to manoeuvre, consider lowering `COMBAT_DAMAGE_PER_CONTACT` from 0.35 towards 0.2. It does not change who wins head-on, makes fights about 1.75x longer, and made marching around the enemy worthwhile (0.98 to 1.25 from 45 cells). I tested this only with flank x2 and digging −30%.

### Gaps
- The recommended set was tested with scripted opponents in the local-game model. It needs a playtest, and a check in multiplayer movement.
- F at 30 to 35% together with K, H or a retreat price was not tested.
