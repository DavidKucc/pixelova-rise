# Combat mechanics when two mass armies clash

How to read this file:
- **Cited Findings** = stated by the linked source.
- **Inferences** = my own design reasoning or my own calculation.
- **[excerpt]** = I saw the fact only as a search-engine excerpt of that page; the page itself did not open for automated reading (Paradox wikis, totalwar.org, NamuWiki, tl.net, some Steam guides). Usable, but re-check the number before quoting it as exact.
- **[community]** = player testing or a forum post, not a developer.

Model used for my own numbers: an ODE copy of the game's current formula (`js/modules/combat.js`, `config.js`), assuming the front length is 0.9 × the diameter of the smaller blob (`ARMY_FRONT_FULL = 0.9`). Win/loss and survivor counts do not depend on that assumption in a 1v1. Battle durations do, so treat seconds as rough. I did not run the game itself.

---

## 1. How do Lanchester's laws describe this combat, when do numbers dominate too much, and how do designers soften it?

### Takeaway
The current formula is exactly a Lanchester law with exponent 1.5, which is a healthy middle value close to what was measured for StarCraft. The real problem is not the exponent. It is that no position, direction or timing changes the result, and that attacking from two sides with two armies is actively punished.

### Cited Findings
- Linear law: each fighter fights one opponent at a time, so survivors = the difference in numbers. Square law: `dA/dt = −βB`, `dB/dt = −αA`; strength grows with the square of numbers but only linearly with quality. Modern combat is often modelled with an exponent of about 1.5 — [Wikipedia, Lanchester's laws](https://en.wikipedia.org/wiki/Lanchester%27s_laws)
- General form: `A^n − B^n = A0^n − B0^n`, where n is the "attrition order" (1 = linear, 2 = square). The higher the order, the sooner numbers outweigh better fighting quality. Best single value for StarCraft battles: **n ≈ 1.56** — [Stanescu, Barriga, Buro, AIIDE 2015](https://ojs.aaai.org/index.php/AIIDE/article/download/12780/12628)
- The same paper stresses that range is not what makes the square law apply; what matters is how fast fighters find new targets. Under the linear law, splitting an army in two and fighting one after the other gives the same result (a draw); under the square law it loses — [same paper](https://ojs.aaai.org/index.php/AIIDE/article/download/12780/12628)
- Worked example: 10 vs 5 units means 2× relative strength in melee and 4× in firepower combat — [Pulsipher, EN World](https://www.enworld.org/posts/7787421/)
- Softening by **combat width**, Hearts of Iron 4: plains 70 (+35 for each extra attack direction), forest 60 (+30), marsh and mountain 50 (+25), urban 80 (+40). Penalty = excess ÷ limit, capped at −33% — [StratemGames](https://stratemgames.space/en/hearts-of-iron-iv/clusters/everything-about-divisions/complete-division-guide/division-stats-and-combat/division-combat-width); forest and plains values and the −33% cap match the [HOI4 Wiki](https://hoi4.paradoxwikis.com/Land_battle) [excerpt]
- Softening by **diminishing stack size**, Supremacy 1914: a stack is 100% efficient for 1–20 units, then falls linearly to 0% at 50 units — [Supremacy 1914 simulator](https://supremacy1914simulator.com/en/simulator/) [community]
- Softening by **clamping the ratio**, OpenFront: the defender/attacker troop ratio in the loss formula is clamped to 0.6–2 — [OpenFront Wiki, Combat](https://openfront.miraheze.org/wiki/Combat), [openfront.fyi, citing v0.34.11 `Config.attackLogic`](https://openfront.fyi/guides/attack-ratio/)

### Inferences
**The current formula, solved.** Contact edges are symmetric (both sides count the same edge), so front length cancels out: `dA/dB = √B/√A`, which gives `A^1.5 − B^1.5 = const`. Check: (100^1.5 − 50^1.5)^(2/3) = 74.8, matching the observed ~75.

| Exponent n | Survivors 100 vs 50 | Survivors 100 vs 80 | Feel |
|---|---|---|---|
| 1.0 (linear) | 50 | 20 | numbers trade 1:1 |
| 1.25 | 65 | 32 | mild |
| **1.5 (current)** | **75** | **43** | close to StarCraft |
| 2.0 (square) | 87 | 60 | deathball dominates |

**How big a bonus the smaller army needs** (total damage multiplier for a draw, = ratio^n):

| Enemy advantage | n=1 | n=1.25 | n=1.5 (now) | n=2 |
|---|---|---|---|---|
| 1.25 : 1 | 1.25 | 1.32 | **1.40** | 1.56 |
| 1.5 : 1 | 1.50 | 1.66 | **1.84** | 2.25 |
| 2 : 1 | 2.00 | 2.38 | **2.83** | 4.00 |
| 3 : 1 | 3.00 | 3.95 | **5.20** | 9.00 |

This is the main balancing tool: all tactical bonuses multiplied together should stay near **2.0**. Then good tactics can beat an army about 1.6× larger, but never one 2× larger. Reverse formula: beatable ratio = multiplier^(2/3) (1.25→1.16, 1.5→1.31, 2→1.59, 3→2.08).

**Three consequences in the current code:**
1. **Encirclement and front length only change speed, not the result.** More contact edges raise both sides' losses equally. The comment in `combat.js` ("obklíčení = velké [ztráty]") is true, but for both sides alike.
2. **A pincer is punished.** The mass factor is computed for each pair of armies, not for the whole side. Two armies of 50 hitting one army of 100 from both sides at the same time all die and leave 44 enemies, exactly the same as attacking one after the other. Splitting into k parts costs a factor of √k. A flank bonus would have to exceed ~1.41× just to repay the split.
3. **A narrow pass favours nobody.** It only makes the fight longer (400 vs 200 with a 4-edge front: 120 s instead of 78 s, same survivors). Its value is buying time for reinforcements.

**Fix for point 2 (prerequisite for any flanking mechanic):** compute the mass factor from the *sum* of all armies of that side touching the same enemy. Then 2×50 vs 100 is a draw, and any flank bonus becomes a real gain.

### Gaps
- No published source was found that analyses frontage for "liquid" armies; the solution above is my own derivation.
- The HOI4 developer post on combat width did not load. Search excerpts attributed to it (stacking penalty from 8 divisions, −2% each) are old and unconfirmed.

---

## 2. How do other games implement flanking, morale, width, fatigue, charge, entrenchment and stances?

### Takeaway
Successful systems share one pattern: a small direct damage bonus plus a large morale effect for flanking, and defensive bonuses that are directional or lost on movement. Direction and timing create the decision, not the size of the number.

### Cited Findings

**Flanking and encirclement**
- Total War: Warhammer game files as quoted by players: the defender's melee defence is multiplied by **0.6 when hit in the flank and 0.3 in the rear** — [Steam thread quoting the constants](https://steamcommunity.com/app/594570/discussions/0/2659871851779438316/) [community]. NamuWiki gives matching −40% / −70% plus leadership −6 (flank) and −14 (rear) — [NamuWiki](https://en.namu.wiki/w/%ED%86%A0%ED%83%88%20%EC%9B%8C:%20%EC%9B%8C%ED%95%B4%EB%A8%B8/%EB%B6%80%EB%8C%80%20%EC%86%8D%EC%84%B1) [excerpt]. Conflict: another thread quotes −30% / −60% ([Steam](https://steamcommunity.com/app/594570/discussions/0/5625537320590060797/?l=english) [excerpt]), and the first thread also mentions leadership −16.
- Medieval: Total War morale: flank or rear charge **−4**, by cavalry −6, ambush −8, friends routing up to −12, enemies routing up to +8; rout at about −6. Routing units get −8 attack and pursuers +4 — [Totalwar.org, MTW Morale](https://forums.totalwar.org/wiki/index.php/MTW_Morale) [excerpt]
- Hearts of Iron 4: encirclement gives the defender **−30%**, when all neighbouring land provinces are enemy-held — [HOI4 Wiki](https://hoi4.paradoxwikis.com/Land_battle) [excerpt]. Attacking from more directions also widens the battle (+35 on plains), so more troops can fight — [StratemGames](https://stratemgames.space/en/hearts-of-iron-iv/clusters/everything-about-divisions/complete-division-guide/division-stats-and-combat/division-combat-width)
- Europa Universalis 4: flanking range shrinks with losses: 100% range at ≥75% strength, 75% at 50–75%, 50% at 25–50% — [Paradox forum](https://forum.paradoxplaza.com/forum/threads/please-explain-combat-width.961915/) [excerpt, old thread]
- Company of Heroes: cover and emplacements are directional. A frontal attack on a prepared position is very costly, while attacking from the side or rear takes it apart — [Blendo Games](https://blendogames.com/news/post/2017-05-25-on-company-of-heroes/)
- Bannerlord does the opposite: a hit in the flank or rear has no morale effect of its own; it matters only by causing more deaths close together — [Gamer of Passion, v1.5.7](https://gamerofpassion.com/bannerlord-battle-tactics/)
- Ultimate General: Civil War: flank and rear fire sharply lowers morale; at about 17% morale a unit falls back on its own; a unit that routs while surrounded may surrender — community guides: [NamuWiki](https://en.namu.wiki/w/Ultimate%20General:%20Civil%20War), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2980580350) [excerpt; I could not match each claim to a single guide]

**Morale and organisation**
- Europa Universalis 4: every unit in the battle loses morale, including reserves; at zero morale the army tries to retreat — [GameWatcher](https://www.gamewatcher.com/eu4-army-compositions-how-does-combat-really-work-in-europa-universalis-iv)
- Bannerlord: starting morale 35 + 0–29; each death hits up to 10 allies within 4 m; the loss grows with the share of the side already lost; recovery +0.4/s up to 50% of the starting value — [Gamer of Passion](https://gamerofpassion.com/bannerlord-battle-tactics/)
- Supremacy 1914: damage = morale × 0.45 + 0.55, so even 0% morale deals 55% damage — [simulator](https://supremacy1914simulator.com/en/simulator/) [community]
- Mushroom Wars 2 (the closest single-unit "mass" game): 0–5 morale stars, each **+25% defence, +5% attack, +10% speed**. Failed attacks lower your morale and raise the defender's — [Level Winner](https://www.levelwinner.com/mushroom-wars-2-beginners-guide-tips-tricks-strategies/)
- Hegemony Gold: units track health, morale and food; with no food, morale collapses and troops break when attacked — [Destructoid](https://www.destructoid.com/reviews/review-hegemony-gold-wars-of-ancient-greece/) [excerpt]

**Entrenchment, charge, fatigue**
- HOI4 entrenchment: **+2% per point** for the defender, lost when attacking. Planning bonus for the attacker up to +30% — [HOI4 Wiki](https://hoi4.paradoxwikis.com/Land_battle) [excerpt]
- Total War: Warhammer: charge bonus lasts **13 seconds** — [Steam thread](https://steamcommunity.com/app/594570/discussions/0/3040481180157156179/?ctp=2) [excerpt, community]
- Warhammer fatigue has 6 levels. "Winded" is about −5% speed and attack; "Tired" about −10% speed and damage, −15% attack — [2d4chan](https://2d4chan.org/wiki/Total_War_Warhammer/Tactics) [excerpt, community]

- OpenFront defence post: attacker losses ×5 when in range — [OpenFront Wiki, Combat](https://openfront.miraheze.org/wiki/Combat). (Terrain multipliers differ between OpenFront sources and versions; latest cited: plains 80, highland 100, mountain 120 — [openfront.fyi](https://openfront.fyi/guides/attack-ratio/).)

**Cover and suppression (Company of Heroes)**
- One community guide: light cover −50% accuracy and −50% suppression; heavy cover −75% accuracy, −50% damage, −90% suppression — [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2314205662) [excerpt]. Values differ strongly between versions and patches ([Back to Basics patch notes](https://steamdb.info/patchnotes/10172471/)).

**Formations and stances**
- Kohan company formations: Combat = 100% attack, 55% speed; Skirmish = 80% attack, 68% speed, larger zone of control; Pressed = fastest, weakest in a fight — [Steam discussion](https://steamcommunity.com/app/97120/discussions/0/846963165465202546/) [community]
- Bannerlord speed caps by formation: Line 80%, Shield Wall 30%, Loose 90%, Square 30%, Skein (wedge) 90%, Column no cap — [Gamer of Passion](https://gamerofpassion.com/bannerlord-battle-tactics/)
- Northgard: found only clan perks, e.g. warband +15% attack outside own territory — [Northgard Wiki](https://northgard.fandom.com/wiki/Category:Wolf_Clan) [excerpt]

### Inferences

| System | Decision it gives the player | Complexity | Readability on a pixel map | How it breaks balance |
|---|---|---|---|---|
| Flank / encirclement | Split my force and risk defeat in detail? | Medium | High (visible geometry) | The larger side surrounds more easily, so it snowballs |
| Morale / rout | Push for the break, or pull back in time? | Medium | Medium (needs one visual signal) | Chain routs decide the game in one fight |
| Combat width | Where do I fight, how much do I commit? | High as a rule, low if derived from the front line | Low as a number, high as front length | Players tune to magic numbers; stalemates |
| Entrenchment | Hold ground or stay mobile? | Low | High (outline) | Turtling |
| Charge | When and from how far do I attack? | Low | Medium (short effect) | Repeated hit-and-run |
| Fatigue | When do I rotate reserves? | Medium | Low | Hidden losses that feel unfair |
| Stances | Which mode, and did I read the enemy's? | Medium | Medium (icon or shape) | One stance is always best |

- A directional defence bonus is worth more than a flat one: it answers "how do I beat an entrenched army" without adding a second unit type.

### Gaps
- Exact current numbers for Total War leadership thresholds and HOI4 organisation damage could not be confirmed.
- No reliable numbers were found for Kohan morale and entrenchment, Hegemony flanking, Northgard retreat, or Call of War.

---

## 3. What have "liquid" and cell-occupying army games learned?

### Takeaway
Liquid War proves that encirclement alone, with one unit type and no menus, can carry a whole game. It works there because a fighter attacks only towards its own cursor, so a surrounded army cannot fight back in all directions. This game currently lacks exactly that asymmetry.

### Cited Findings
- **Liquid War 5 rules, in priority order:** move in the main direction; else a good direction; else an acceptable one; if an enemy stands in the main or good direction, attack him (energy is drained from him and given to the attacker; when he dies he joins the attacker's team); if a friend stands there, heal him. The author had to add near-random direction preferences to make armies behave well — [Liquid War, Core algorithm](https://ufoot.org/liquidwar/v5/techinfo/algorithm/en/)
- Because a particle fights only towards its own cursor, surrounding opponents is clearly advantageous. Particles never die, so the total stays constant — [Wikipedia, Liquid War](https://en.wikipedia.org/wiki/Liquid_War)
- Author's tips: surround enemies completely and cut them off from walls; in narrow passages hold back, let the enemy come out, surround and destroy him. A fighter **gets darker as he loses health** — [liquidwar man page](https://linux.die.net/man/6/liquidwar)
- Liquid War has a "winner help" slider. In the anti-snowball setting the smaller team gets stronger, and the documentation warns that such games usually never end — [liquidwar man page](https://linux.die.net/man/6/liquidwar)
- **Creeper World 3:** two opposing fluids cancel on contact; fluid flows from higher to lower density; a very thin layer evaporates — [NamuWiki](https://en.namu.wiki/w/Creeper%20World%203%20:%20ARC%20ETERNAL), [Steam discussion](https://steamcommunity.com/app/280220/discussions/0/594820656457406191/) [excerpt, community]
- **Line War:** players draw orders instead of steering units. Developers report that observers can see both what units do and what the player intends, that five or six battles can run at once and all matter, and that beginners build huge armies with triple defensive lines while experienced players use smaller, better-placed forces — [Screen Rant interview](https://screenrant.com/christian-ulvaeus-stefan-persson-interview-line-war/)
- **Auralux:** each unit cancels exactly one enemy unit; critics praise the simplicity but note that one strategy works on all maps — [Thinking While Playing](http://www.thinkingwhileplaying.com/2012/08/review-auralux.html), [The Refined Geek](https://therefinedgeek.com.au/index.php/2012/08/08/auralux-the-essence-of-real-time-strategy/) [excerpt; I could not match each claim to one review]
- **Tooth and Tail:** units are not commanded singly; the army rallies to a commander. Reviewers call it more accessible but less precise — [TechRaptor](https://techraptor.net/gaming/reviews/tooth-and-tail-review-fur-and-loathing) [excerpt]
- **OpenFront:** a fully surrounded territory (or a cut-off part without a coast) is annexed instantly with no defender troop loss — [OpenFront Wiki, Combat](https://openfront.miraheze.org/wiki/Combat)

### Inferences
- Pure 1:1 cancellation (Auralux, Creeper World) is perfectly readable but strategically thin. Liquid War adds one asymmetry (direction) and gets real tactics from it. One asymmetry is probably enough here too.
- Liquid War's darkening fighters are a ready-made solution for showing army condition without a health bar.
- Converting killed units to the winner, as in Liquid War, would be a strong snowball here, because this game also has an economy. Not recommended.

### Gaps
- No postmortem or developer analysis of blob combat was found for Creeper World, Auralux, Mushroom Wars or Tooth and Tail.
- No reliable player feedback on OpenFront's combat balance was found.

---

## 4. Which retreat and rout mechanics stop battles from being all-or-nothing, and how are they exploited?

### Takeaway
The best model is "lose the ground, keep part of the army": retreat has a clear price, control is lost for a while, and an encircled army cannot retreat. Without a price, retreat becomes free hit-and-run.

### Cited Findings
- Company of Heroes: retreat lets players lose battles without having their forces annihilated; battles then decide mainly territory — [Wayward Strategy](https://waywardstrategy.com/2020/07/06/anti-snowball-design/)
- The player loses control of a retreating unit; most make it home — [Blendo Games](https://blendogames.com/news/post/2017-05-25-on-company-of-heroes/). CoH2 players quote 0.4 received accuracy and a speed bonus; the exact speed is disputed — [COH2.ORG](https://www.coh2.org/topic/30003/what-bonuses-do-units-get-on-retreat) [community]
- EU4: retreat is possible only after 12 days of battle. An army at zero morale and outnumbered 2:1 before then is destroyed. At 10:1 the smaller side is destroyed instantly. A "shattered retreat" happens below 50% morale — [EU4 Wiki, Land warfare](https://eu4.paradoxwikis.com/Land_warfare), [Defines](https://eu4.paradoxwikis.com/Defines) [excerpt]
- Kohan: once zones of control touch, both companies are locked in; the only ways out are retreat, flight, rout or victory. Retreating units take extra morale damage. A company heals back to full in supply if at least one unit survives — [Hardcore Gaming 101](https://hardcoregaming101.net/kohan-immortal-sovereigns/)
- OpenFront: cancelling an attack on a player costs **25%** of the surviving troops and takes about 2 s — [OpenFront Wiki](https://openfront.miraheze.org/wiki/Combat)
- Real pre-modern armies broke at roughly 10% losses. Greek hoplite battles: ~5% for winners, ~14% for losers; Rome 200–168 BC: 4.2% vs 16%. Most deaths came after the break, in the pursuit. Total War and Bannerlord often need 50–90% — [ACOUP](https://acoup.blog/2022/07/01/collections-total-generalship-commanding-pre-modern-armies-part-iiic-morale-and-cohesion/)
- **Exploits:** a player reports that in Rome II units constantly ordered away from the enemy auto-rout after roughly 15 move orders, as an anti-exploit rule against light cavalry running around the map. Players also describe repeating charge, withdraw, charge — [excerpt, community; both came from one search over several Total War forum threads and I could not tie them to a single page; closest match: [Steam discussion](https://steamcommunity.com/app/325610/discussions/0/458604254472070520)]
- **Slippery slope:** good when limited and temporary, bad when permanent; the extreme opposite (being behind puts you ahead) distorts play — [Sirlin](https://sirlin.net/articles/slippery-slope-and-perpetual-comeback). Overdone comeback mechanics can push players to lose exchanges on purpose — [CritPoints](https://critpoints.net/2017/04/01/comeback-mechanics-2/)
- Anti-snowball features should be subtle, and a defender's advantage that does not fade can stop a clearly winning player from finishing the game — [Wayward Strategy](https://waywardstrategy.com/2020/07/06/anti-snowball-design/)

### Inferences
Effect of a break threshold in the current formula (my model, no pursuit losses):

| Loser breaks after losing | 100 vs 50 | 100 vs 80 |
|---|---|---|
| never (now) | 75 : 0 | 43 : 0 |
| 50% | 84 : 25 | 66 : 40 |
| 40% | 87 : 30 | 72 : 48 |
| 30% | 90 : 35 | 79 : 56 |

- Morale saves the loser's army but **also** the winner's. In 100 vs 80 the total surviving is 120 instead of 43. Total army counts on the map will rise, so the economy or unit cost may need adjusting.
- At a 40% threshold, 100 vs 50 is decided in about 11 s. That may be too fast to react to. Lowering `COMBAT_DAMAGE_PER_CONTACT` from 0.35 to about 0.2–0.25 would compensate.
- All armies move at one fixed speed (2 cells/s), so a retreating army can neither be caught nor escape contact cleanly. Rout therefore needs a small speed bonus, and pursuit needs a reason to exist (extra damage in contact).

### Gaps
- No measured data was found on how often retreat leads to actual comebacks in any game.

---

## 5. Macro versus tactics: deathballs, kiting, split attacks, and stances versus unit counters

### Takeaway
Deathballs form when one big group is always more efficient and there is nothing worth defending elsewhere. The cure is a combination: limited benefit from size, several valuable places on the map, and a moderate defender's advantage. I found no published evidence on how attack/hold/skirmish triangles perform against unit counters.

### Cited Findings
- Planetary Annihilation essay: splitting forces makes them ineffective against a deathball, so the opponent must deathball too. Remedies: make very large groups less efficient, map control, several paths. Splash damage punishes tight clumps but does not stop deathballs — [PA forum](https://forums.planetaryannihilation.com/threads/there-be-dragons-slaying-the-deathball.45056/) [excerpt, community]
- StarCraft 2 forum: too strong a defender's advantage can make players afraid to split, which leads back to deathballs — [TL.net](https://tl.net/forum/starcraft-2/433623-address-the-deathball-problem-in-sc2) [excerpt, community]
- David Kim (StarCraft 2 balance): having to position and micro armies in major battles is good; two players just sitting back and massing up is not — [TL.net transcript](https://tl.net/forum/starcraft-2/442782-david-kim-answers-balance-questions-on-battlenet-forums) [excerpt]. He also wanted more harassment options for every race — [TL.net interview](https://tl.net/forum/starcraft-2/426693-interview-w-david-kim-on-balance-at-iem-shanghai) [excerpt]
- Stellaris players note that fixed fleet caps just mean two fleets in the deathball instead of one — [Steam](https://steamcommunity.com/app/281990/discussions/0/1482109512318151934/) [excerpt, community]
- Rock-paper-scissors: counters must be worth using but not make the countered option useless; situational modifiers (terrain, uphill) should be able to flip a matchup — [Game Developer](https://www.gamedeveloper.com/design/rock-paper-scissors-design-in-strategy-games)
- A single fixed choice in a rock-paper-scissors system is exploited once the opponent spots the pattern — [RTS balancing research](https://valdiviadev.github.io/RTS-balancing-research/) [excerpt]

### Inferences
- **Kiting** needs range or a speed difference. This game has neither, so it is not a risk today. It appears as soon as any stance or terrain makes one army faster in contact.
- **Split attacks** are doubly punished now: by the exponent and by the per-pair mass factor (section 1). Fixing the factor is the cheapest anti-deathball step.
- **A triangle without buttons.** With one unit type, the cycle can come from situation instead of a menu:
  - a **charge** breaks a force that is spread out or still moving into position,
  - a **dug-in front** stops a charge,
  - a **flank attack** beats a dug-in front (the bonus works only forwards),
  - and splitting up to flank exposes you to a charge against one half.
- This beats a stance menu on readability: both players see the cause on the map. A stance menu requires reading an icon and reacting, and gives the edge to whoever clicks second.

### Gaps
- No source compares stance triangles with unit-type counters in a real-time game. The nearest evidence is Kohan's formations, which trade attack for speed rather than countering each other.

---

## 6. Which mechanics are easy to show on a pixel map without extra UI?

### Takeaway
Anything that follows from the shape or colour of the blob is readable: front length, encirclement, digging in, breaking. Numeric bonuses such as width limits or fatigue levels are not, unless translated into colour.

### Cited Findings
- Liquid War shows health purely by darkening the fighter — [liquidwar man page](https://linux.die.net/man/6/liquidwar)
- Company of Heroes uses ordinary objects (sandbags, craters) as cover, which the author praises as readable at a glance — [Blendo Games](https://blendogames.com/news/post/2017-05-25-on-company-of-heroes/)
- Line War shows the player's drawn orders on the map, so observers understand intent — [Screen Rant](https://screenrant.com/christian-ulvaeus-stefan-persson-interview-line-war/)

### Inferences

| State | Pixel signal | Readable when zoomed out? |
|---|---|---|
| Flanked / surrounded | Front edges glow in a hotter colour the more sides are attacked | Yes |
| Low resolve | Holes appear in the blob (every nth cell missing), colour fades | Yes |
| Rout | Blob breaks into scattered pixels running home, white flicker | Yes |
| Dug in | Thick dark outline on the facing side only | Yes |
| Charge | Blob stretches forward, short trail, flash on impact | Partly |
| Fatigue | Desaturated colour | Weak, easily confused with resolve |
| Width limit | Rear cells pulse slower or stay darker ("not fighting") | Partly |

- Rule of thumb: at most **two** permanent signals (outline = dug in, density = resolve) and **two** short ones (impact flash, rout). Player colours already carry ownership, so state should use density, outline and brightness rather than hue.

### Gaps
- No usability research on this specific kind of display was found.

---

## 7. Ranked shortlist for a blob-army game with one unit type

### Takeaway
Start with numbers 1–3; together they already let a smaller army win through play. Add 4 and 5 to complete the charge / dig in / flank triangle. Treat 6 and 7 as optional.

### Cited Findings
- Reference points for the numbers below are cited in sections 1–4: Total War flank 0.6 / rear 0.3, HOI4 encirclement −30%, OpenFront retreat 25%, HOI4 entrenchment +2% per point, Warhammer charge 13 s, Supremacy 1914 size falloff from 20 to 50 units.

### Inferences
Everything below is my design proposal. Numbers are starting points for testing, not proven values.

**1. Flank and surround by direction of contact** (requires the mass-factor fix)
- *Rule:* measure how spread out the directions are from which an army is attacked (0 = one side, 1 = opposite sides). `computeContacts()` already sums contact directions, so the input is nearly free. The more spread, the more damage that army takes.
- *Decision:* split to surround, or stay together?
- *Pro:* visible geometry; rewards planning over clicking; uses existing data.
- *Con:* needs two armies, so more control work for the player.
- *Balance risk:* the larger side surrounds more easily. Limit the bonus and keep defeat in detail possible.
- *Start:* damage taken ×1.0 → **×1.5** when attacked from opposite sides (test range 1.3–1.75). Calculated with the mass fix and the full ×1.5: 2×50 vs 100 wins with about 48 left, 2×45 with about 33, 2×40 with about 13; 2×38 loses narrowly. Without the mass fix the same ×1.5 gives 2×50 only a weaker win (about 15 left).
- *Originality vs OpenFront:* **high.** OpenFront rewards surrounding territory, not outmanoeuvring an army.

**2. Resolve, rout and paid retreat**
- *Rule:* resolve falls with recent losses and with being surrounded. At zero the army breaks: 8–10 s without control, runs to the nearest own building, then regroups. An ordered retreat is possible earlier for a price. A fully surrounded army cannot retreat.
- *Decision:* cut losses now, or gamble on the enemy breaking first? Pursue, or turn elsewhere?
- *Pro:* battles stop being all-or-nothing; gives encirclement a real payoff.
- *Con:* a second value besides unit count that must be shown.
- *Balance risk:* armies survive more often, so games get longer; chain routs; free hit-and-run if retreat is too cheap.
- *Start:* break at **35–45%** losses in a frontal fight, 20–25% when surrounded; rout speed ×1.2–1.3; damage taken while fleeing in contact ×1.5; ordered retreat costs 10–15% of units (OpenFront: 25%); no re-engaging for 10 s.
- *Originality:* **high** compared with OpenFront, familiar from Total War.

**3. Soft combat width (only the front line counts)**
- *Rule:* in the mass factor, count at most K units per contact edge: `effective = min(units, K × front length)`.
- *Decision:* commit everything here, or use the surplus elsewhere?
- *Pro:* direct brake on deathballs; no UI; a one-line change; also softens the split penalty.
- *Con:* invisible unless rear cells are shown as idle.
- *Balance risk:* too low a K makes numbers nearly worthless and fights end in 1:1 grinding.
- *Start:* **K = 10–14.** In my model with K = 14: 100 vs 50 leaves 66 (now 75); 400 vs 200 leaves 220 (now 299). So it affects small fights mildly and large armies strongly.
- *Note:* with the mass fix from number 1, apply K to the summed side and its total front.
- *Originality:* **medium.** OpenFront clamps the ratio; deriving it from the visible front line is new.

**4. Digging in, forwards only**
- *Rule:* an army on Hold gradually takes less damage, but only on the side it faces. Lost on moving.
- *Decision:* hold the pass or stay mobile? Which way do I face?
- *Pro:* cheap; gives the existing Hold command a purpose; strong answer to a frontal deathball.
- *Con:* needs a facing direction and a way to set it.
- *Balance risk:* turtling, especially combined with forest (already ×0.2). The bonuses must not simply multiply.
- *Start:* −3% damage taken per second up to **−25%** after ~8 s (test 20–35%); full loss on moving; no effect from the flank.
- *Originality:* **medium.** OpenFront has defence posts (attacker losses ×5), but not mobile digging in.

**5. Charge**
- *Rule:* an army that moved far enough in a straight line deals more damage in the first seconds of contact. A dug-in front cancels it.
- *Decision:* when to strike and from how far; wait for the enemy to move?
- *Pro:* makes the moment of impact exciting; rewards timing.
- *Con:* short effect, easy to miss without a flash or sound.
- *Balance risk:* repeated charge–withdraw. Prevent it with the retreat price and a cooldown.
- *Start:* **×1.5–2.0 for 4–5 s** after at least 8–10 cells of movement; cooldown 15 s. In my model ×2 for 5 s lets 95 beat 100 with about 20 left, but 80 still loses to 100. It decides close fights and does not overturn clear ones.
- *Originality:* **high** vs OpenFront, common in Total War.

**6. Fatigue and rotation of reserves**
- *Rule:* long contact lowers damage dealt; rest restores it.
- *Decision:* keep a reserve and swap it in at the right time?
- *Pro:* rewards holding something back; ends long stalemates.
- *Con:* hard to show; armies occupy cells and block each other, so swapping lines is awkward.
- *Balance risk:* the larger side rotates more easily, so it can help the leader.
- *Start:* after 20 s of contact −1% damage per second down to **×0.75**; full recovery in 15–20 s out of contact.
- *Originality:* **medium.** Add only if fights prove too long.

**7. Stances: Attack / Hold / Skirmish**
- *Rule:* three modes, e.g. Attack (+15% dealt, +15% taken), Hold (enables digging in), Skirmish (−30% dealt, −40% taken, gives ground).
- *Decision:* read the enemy's mode and answer it.
- *Pro:* clear, few buttons, easy for AI to use.
- *Con:* extra UI and clicking; whoever switches second has the edge.
- *Balance risk:* one stance becomes the default best; Skirmish turns into kiting.
- *Start:* differences of at most ±15–40%, switching takes 3 s.
- *Originality:* **low to medium.** Numbers 1, 4 and 5 give the same triangle without a menu, so I rank it last.

**Shared balance rules**
- Cap the product of all bonuses at about **×2.0** (including forest). Then roughly 65 well-led units can beat 100, but 50 cannot.
- Combined check at n = 1.5: flank ×1.5 together with −20% damage taken (product 1.875) makes 70 beat 100 with 14 left, while 65 narrowly loses.
- Introduce one mechanic at a time. Order: mass-factor fix → 1 → 2 → 3 → 4 → 5.
- Do not add a direct bonus for being the smaller side: Liquid War's own documentation warns that such games usually never end.

### Gaps
- None of these numbers has been tested in the game. The front-length assumption, the reaction of the blob shape to two attackers, and the AI's ability to flank or retreat need a prototype.
