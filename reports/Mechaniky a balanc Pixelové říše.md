# Dejte vojskům místo, za které stojí bojovat

Pixelové říši chybí nejvíc dvě věci: konec zápasu a důvod být na určitém místě. Lepší boj je až třetí. Doporučuji jednu provázanou sadu: krystalová místa, která dávají body k vítězství, méně dolů s rostoucí cenou, mapu s horami, lesem a bažinou a v boji dvojici **útok z boku + zakopání**. Země, kterou armáda projde, zůstane obarvená. Místa určí, kde se bojuje, terén rozhodne, kdo se tam udrží, a obchvat je způsob, jak ho odtud dostat. V simulaci vašeho bojového kódu díky tomu dobře vedené menší vojsko porazí **asi 1,4× větší armádu na rovině a 1,6× větší v připraveném lese**, pokud soupeř běží přímo proti němu. Když soupeř odpoví správně, výhoda se skoro ztratí. Dvojnásobnou armádu v jedné bitvě neporazí, protože výhody mají strop. Začněte hrou proti počítači, protože síťová hra potřebuje nejdřív předělat pohyb.

**Jak číst čísla.** **[M]** je změřeno v simulaci této hry: původní kód armád, nová pravidla v kopii výpočtu ztrát, naskriptovaní soupeři, jen pohyb z místní hry. Většina měření má 10 až 20 opakování; dvě vlny, úhyb stranou, pomalejší ztráty a bažinu v celé sadě jsem doměřil při psaní (8 až 10 opakování). **[Z]** pochází z odkazovaného zdroje. **[N]** je můj výchozí návrh, který zatím nikdo nevyzkoušel. „Kód“ znamená, že jsem to přečetl ve verzi 234.

## Dnes rozhoduje jen počet a zápas nemá konec

Bitva je rozhodnutá dřív, než začne. Když se srazí 200 a 300 vojáků, větší armáda vyhraje a zůstane jí **59 %**, ať menší útočí, nebo stojí [M]. Stejně velké armády se pokaždé vyhladí navzájem [M]. Obchvat se dokonce trestá: 300 vojáků ve dvou armádách z opačných stran si proti stojícím 200 nechá jen 38 % místo 59 % [M], protože hra počítá sílu každé armády zvlášť. Les pomáhá oběma stranám stejně, takže boj jen protáhne ze 116 na 553 sekund [M].

Ještě víc nudy dělá zápas kolem boje. V kódu není výhra ani prohra. Počítačový soupeř nedostává zlato z dolů, takže má celou hru příjem 15 zlata za sekundu, tedy 18 vojáků za minutu (kód). Člověk má podle hrubého ekonomického modelu bez boje po deseti minutách stovky zlata za sekundu, a voják za 50 zlata pak není žádné rozhodnutí. Na mapě je zhruba 350 téměř stejných dolů, takže žádné místo nestojí za bitvu.

## Osm mechanik, které drží pohromadě

| # | Mechanika | Výchozí čísla | Původnost proti OpenFrontu | Velikost |
|---|---|---|---|---|
| 1 | Krystalová místa a dobytí základny | 5 míst, výhra za 600 bodů [N] | střední | střední |
| 2 | Vzácné doly | 60 dolů, cena 100 + 25 za každý vlastněný [N] | střední | malá |
| 3 | Stopa armád (viditelné území) | největší území: 1 bod za 3 s [N] | vysoká | střední |
| 4 | Útok z boku | ztráty ×1,5 [M, zkoušeno 1,3–1,75] | vysoká | střední |
| 5 | Zakopání | ztráty −25 % [M, zkoušeno 20–35 %] | střední | střední |
| 6 | Údolí a průsmyky | šířka 16 a 26 políček [N, mapy vyzkoušeny] | střední | velká |
| 7 | Les | ztráty ×0,6 [M, zkoušeno 0,5–0,75] | střední | malá, až budou nové mapy |
| 8 | Bažina | ztráty až ×1,25, rychlost ×0,5 [M] | střední | malá, až budou nové mapy |

Původnost plyne z jednoho rozdílu. V OpenFrontu vojsko nikde nestojí: obránce je rozprostřený po celé zemi ([výpočet útoku](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts)) a [útok nejde zamířit](https://github.com/openfrontio/OpenFrontIO/issues/112). Vaše armády někde jsou, takže je lze obejít, zaskočit nebo zadržet.

### 1. Krystalová místa a dobytí základny

**Hráč vidí** pět zářících míst a body všech hráčů. Od 3. minuty dává každé držené místo bod za 3 sekundy. Od 15. minuty se body počítají dvojnásobně, od 20. trojnásobně a ve 25. minutě hra končí. Základna padne, když v ní nepřítel stojí 20 sekund bez obránce, nejdřív po 3. minutě. Vojáci doma ji brání a armáda, která dojde domů, se vrátí do zásoby. Vše [N].

**Rozhoduje se,** kolik míst držet a kolik vojáků nechat doma. **Pro:** dvě cesty k vítězství se hlídají navzájem a každý zápas skončí. **Proti:** chce to ukazatel bodů a jejich přenos po síti. **Riziko:** někdo obsadí dvě místa a zůstane sedět. **Protihra:** body vidí všichni, poslední minuty mají větší váhu a zakopaného obránce lze obejít. Dobyvatel základny získá jen polovinu zlata a doly poraženého budou neutrální. I OpenFront [snížil kořist na 50 %](https://github.com/openfrontio/OpenFrontIO/releases/tag/v0.31.0), aby zpomalil vedoucího [Z].

Že samotné území hru neukončí, ukazuje OpenFront. Vítězí se tam s 80 % země ([nastavení](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts)), ale podle jednoho z přispěvatelů se hry [vlekly i přes hodinu](https://github.com/openfrontio/OpenFrontIO/issues/4463). Vývojáři proto ve veřejných hrách nechávají hranici [od 25. minuty klesat](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/src/server/MapPlaylist.ts) [Z].

### 2. Vzácné doly s rostoucí cenou

**Hráč vidí** cenu dalšího dolu a **rozhoduje se,** zda ho koupit, nebo sebrat cizí za pevných 50 zlata. U každé základny je pět bezpečných dolů, zbytek leží mezi hráči a šest z nich nese dvojnásobek [N].

**Pro:** je to nejsilnější nástroj pro návrat do hry, a přitom nikomu nic nedává zadarmo. V ekonomickém modelu bez boje kleslo vedení po 10 minutách z 1,34× na **1,08×**. Méně dolů bez rostoucí ceny nepomohlo (1,42×). Podobně zdražuje území [Northgard](https://www.gamedeveloper.com/design/crafting-the-multiple-victory-states-of-the-rts-i-northgard-i-) [Z]. **Proti:** pomalejší začátek. **Riziko:** chudá hra svádí k čekání. **Protihra:** nájezdy na vzdálené doly.

### 3. Stopa armád: viditelné území

**Hráč vidí,** že políčka, přes která armáda prošla, zůstala v jeho barvě. Cizí políčko se přebarví, až na něm armáda 2 sekundy stojí. Počítá se jen země spojená s vaší základnou, takže malý oddíl může přeříznutím pruhu odpojit velký kus. Barví jen armády od 30 vojáků. Vše [N].

**Rozhoduje se** mezi rychlostí a silou. Pět set vojáků v jedné armádě obarví asi 1,3 % mapy za minutu, v deseti armádách asi 4 % (můj výpočet z rozměrů armád). Rozdrobené vojsko je ale snadná kořist. **Pro:** přesně to, co se vám líbí na OpenFrontu, jen jako stopa pochodu místo tlačené hranice. **Proti:** hra musí každé dvě sekundy ověřit, co je propojené.

**Riziko** je efekt sněhové koule: víc země, víc vojáků, ještě víc země. Proto území **patří do první verze, ale nesmí dávat zlato ani vojáky**, jen jeden bod za 3 sekundy tomu, kdo má nejvíc. Při stavu míst 2 : 2 tak zápas skončí kolem 13. minuty místo 16:30 (výpočet). **Protihra:** přemalovat, nebo přeříznout. Kdyby země měla později zvyšovat strop armády, ať roste pomaleji než rozloha. OpenFront používá [mocninu 0,6](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine-lib/src/configuration/Config.ts), takže dvojnásobek země zvýší část stropu odvozenou z území jen asi o 52 % [Z].

### 4. Útok z boku

**Hráč vidí,** že se napadený bok rozsvítí. Když na armádu zaútočí druhá armáda z výrazně jiného směru (nad 75°), má napadená až 1,5× větší ztráty. Plný účinek nastane, když má druhá armáda aspoň třetinu síly oběti, takže nestačí návnada.

**Rozhoduje se,** zda se rozdělit a riskovat porážku po částech. **Pro:** odměňuje přípravu, ne rychlé klikání. Že obkličování samo unese celou hru, ukázala [Liquid War](https://en.wikipedia.org/wiki/Liquid_War) [Z]. **Proti:** ovládáte dvě armády najednou. **Riziko:** větší strana obkličuje snáz. **Protihra:** postupovat dvěma armádami vedle sebe, nebo včas uhnout.

Úhyb je největší slabina návrhu. Proti soupeři, který z kleští hned ustoupí stranou, klesne výhoda léčky z 1,39 na **0,90** [M]. Pokud pohyb z dotyku zpomalíte na 70 %, vyjde 0,98 a útěk přestane být zadarmo: po minutě pronásledování zbude 55 % armády místo 85 % [M]. Ani tvrdší tresty úhyb nevyřešily [M]. Obchvat tedy funguje hlavně tam, kde soupeř uhnout nemůže nebo nechce: v průsmyku a na krystalovém místě. Bez nich by nový boj brzy omrzel.

Zároveň snižte ztráty na jednu hranu dotyku z 0,35 na 0,25. Bitvy budou asi 1,4× delší a obejít soupeře za pochodu z 30 políček se začne vyplácet (1,12 místo 1,00) [M].

### 5. Zakopání

**Hráč vidí** tlustý tmavý okraj. Armáda na povel Stát (klávesa H) má každou sekundu o 3 % menší ztráty, nejvýš o 25 %. Platí to jen čelně, příprava běží jen mimo dotyk a pohyb ji zruší.

**Rozhoduje se,** zda držet místo, nebo zůstat pohyblivý. **Pro:** povel Stát dostane smysl a netřeba nové tlačítko. **Proti:** další stav, který musí být na mapě vidět. **Riziko:** sezení na místě. **Protihra:** útok ze dvou stran, při kterém zakopaný na rovině neudrží ani stejně velkou armádu (0,76) [M]. Obchvat a zakopání proto vydejte **společně**, samotné zakopání nemá protihru. OpenFront má jen pevnou stavbu, která útočníkovi [zvýší ztráty pětkrát](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/packages/engine/src/configuration/EngineConfig.ts) [Z].

### 6. Údolí a průsmyky

**Hráč vidí** hřebeny, které nejdou přejít, a v každém dva průchody. Armáda o 400 vojácích je široká asi 16 políček. **Rozhoduje se,** kterou cestou jít a kterou hlídat.

**Pro:** průsmyk zakryje boky. Sám o sobě výsledek bitvy nemění [M], ale zakopaný obránce za ním odolá i dvěma armádám postupujícím vedle sebe (1,20) [M], zatímco na rovině ho kleště porazí. Stejnou úlohu mají hory v [příručce Europa Universalis IV](https://cdn.cloudflare.steamstatic.com/steam/apps/236850/manuals/EuropaUniversalisIV_Manual_English.pdf): dávají menší armádě šanci vydržet do příchodu pomoci [Z]. **Proti:** nejvíc práce, protože armády musí umět hledat cestu. **Riziko:** zaseknutá fronta. **Protihra:** vždy druhý průchod. Zkušební generátor vytvořil 40 ze 40 map souvislých a přesně souměrných [M].

Čtyři krystalová místa dejte k širším průsmykům a páté doprostřed. Do 15 políček od nich nesázejte les, jinak vznikne pevnost [N].

### 7. Les

**Hráč vidí** souvislé lesy místo dnešních jednotlivých políček a štít u armády, která v lese stojí aspoň 3 sekundy. Ta má ztráty ×0,6; útok z lesa bonus nedává. **Rozhoduje se:** počkat v lese, nebo soupeře vylákat ven?

**Pro:** nejsilnější opora menšího vojska. **Proti:** svádí k čekání. **Riziko:** les u základny nebo hned na frontě. Před tím varuje i [průvodce tvorbou map pro Advance Wars](https://thegamerasd.github.io/AWBW-Mapmaking-Guide/beginner/terrain_placement.html) [Z, komunitní]. **Protihra:** obejít ho, nebo zaútočit ze dvou stran (udrží se pak proti 1,07násobku místo 1,58násobku) [M]. Začněte s lesem asi na 15 % mapy a ne blíž než 38 políček od základen [N].

### 8. Bažina

**Hráč vidí** modrošedý pás. Armáda v něm jde polovičním tempem a má až ×1,25 větší ztráty podle toho, jaká její část v něm stojí. **Rozhoduje se:** jít zkratkou, nebo obejít?

**Pro:** zakopaný obránce na suchém břehu odolá 1,36× větší armádě, která jde čelně [M]. **Proti:** přes hlavní cestu by jen zdržovala; samotné zpomalení vítěze nemění [M]. **Riziko:** s vyšším postihem ×1,5 už se blíží lesu (1,50) [M]. **Protihra:** obejít, nebo přijít ze dvou stran (0,84) [M]. Pro menší vojsko zkuste mírnější zpomalení: ×0,75 do 150 vojáků, ×0,4 od 800 [N].

**Společná pojistka:** všechny výhody mezi dvěma armádami dohromady nejvýš **×2**. V zátěžové zkoušce bez stropu, se silnějšími bonusy a omezeným počtem bojujících porazil obránce v průsmyku i trojnásobek [M].

## Menší vojsko vyhraje do 1 : 1,6, ne do 1 : 2

Číslo říká, kolikrát větší armádu 200 vojáků ještě porazí. Pod 1,00 prohrají i se stejně velkou. Vše [M]. Celá doporučená sada najednou, tedy i s pomalejšími ztrátami a zpomaleným odpoutáním, dala stejné hodnoty s odchylkou do 0,02.

| Co udělá menší vojsko | Soupeř jde čelně | Soupeř odpoví správně |
|---|---|---|
| Jen se srazí | 1,00 | – |
| Zakope se na rovině | 1,21 | 0,76 (ze dvou stran) |
| Sevře zakopaného soupeře ze dvou stran | 1,31 (jen se brání) | 0,93 (polovinu drží v záloze), 0,83 (obě půlky samy zaútočí) |
| Zakope se za bažinou | 1,36 | 0,84 (ze dvou stran) |
| Léčka: půlka stojí, půlka udeří z boku | 1,39 | 1,05 (dvě armády vedle sebe), 0,98 (včas uhne) |
| Zakope se v lese | 1,58 | 1,07 (ze dvou stran) |
| Zakope se v lese za průsmykem | 1,55 (dvě armády průsmykem) | obejít druhým průchodem |

Příklad: 200 vojáků zakopaných v lese porazí 300 a zbude jich 38. Proti 400 prohrají, ale vítězi zůstane 176 vojáků místo dnešních 300 [M]. I prohraná bitva tak může mít smysl.

Poměr **1 : 2 je při stropu ×2 mimo dosah**, výhody by musely dát dohromady asi ×2,8. Přiblížit se lze jen tak, že soupeře chytíte rozděleného. Když přišel ve dvou vlnách, obránce v lese zvládl celkem 1,77násobek [M]. Hrají-li obě strany stejně dobře, rozhodne větší armáda, a to je správně: taktika má trestat bezhlavý útok, ne nahradit hospodářství.

## Co jsem zvážil a zamítl

| Nápad | Důvod |
|---|---|
| Náraz po rozběhu | Přidá jen 2–6 %, zato opakované „udeř a uteč“ by porazilo až 1,5× větší stojící armádu [M] |
| Omezit počet bojujících podle délky fronty | Na papíře slibné, v simulaci průsmyky nezachránilo a u velkých armád počet skoro přestal platit [M]. Snad později jako brzda armád nad 500 |
| Zlomení a útěk armády | Menšímu samo nepomůže (1,01) a při nízkém prahu je obklíčená armáda pryč za 8–12 s [M]. Vrátit se k němu později: zlom při 40 % ztrát, v obklíčení při 30–35 % [N] |
| Únava a bojové postoje | Špatně se ukazují a přidávají tlačítka. Neměřeno |
| Kopce s výhledem | Mlha se u vás nevrací, výhled by se využil jen jednou |
| Posuvník a samočinné tlačení hranice | Vznikla by kopie OpenFrontu, kterému [recenze](https://game-atlas.de/en/reviews/openfront/) vytýká právě hlídání hranic a posuvníků [Z] |
| Jaderné zbraně, spojenectví, úroky | Jedna bomba rozhodne malou mapu, spojenectví ve třech je dva na jednoho, úroky odměňují čekání |
| Dárky pro slabšího, spiknutí AI proti vedoucímu | Hry s takovou pomocí podle [dokumentace Liquid War](https://linux.die.net/man/6/liquidwar) obvykle nikdy neskončí; OpenFront musel [spolčování AI omezit](https://github.com/openfrontio/OpenFrontIO/pull/6662) [Z] |
| Údržba armády | Druhá brzda vedle ceny dolů, nechte ji v záloze |

## Nejdřív opravit základy, pak stavět po fázích

| Chyba dnes | Co kvůli ní nefunguje | Oprava |
|---|---|---|
| Počítač nemá zlato z dolů (kód) | Zkoušky proti AI nic neříkají | Připisovat ho i jemu |
| Krystalový důl se koupí sám za 300 zlata, když armáda projde kolem (kód) | Hráč přichází o zlato bez rozhodnutí | Zrušit, krystaly změnit na body |
| Síla spojených armád se nesčítá (kód) | Obchvat prodělává | Sečíst; dvě padesátky a stojící stovka se pak navzájem vyhladí [M] |
| Armáda projde zdí i obráncem v úzkém průsmyku (20 z 20) [M] | Údolí nemá smysl | Střed armády nesmí do zdi ani do cizí armády (0 z 20) [M], k tomu hledání cesty |
| Síť zná jen les a cestu (kód) | Hory a bažina by hostům zmizely | Posílat jen číslo, ze kterého si každý vytvoří stejnou mapu |
| V síti určuje polohu čas: armáda se o nepřítele nezastaví a po zrušení povelu Stát poskočí. Druhé bojující armádě se ztráty vracejí (kód a dřívější audit) | Obchvat ani zakopání | Přepsat pohyb a zápis ztrát |

| Fáze | Obsah | Velikost | Kontrola na konci |
|---|---|---|---|
| 0. Základy | První čtyři opravy (zatím bez hledání cesty), budovy bez účinku pryč z mapy, simulaci uložit k projektu | střední | Příjem AI roste s doly; armáda ani jednou z 20 pokusů neprojde zdí |
| 1. Zápas s koncem | Mechaniky 1–3 | střední až velká | 20 zápasů: všechny skončí do 25. minuty, většina za 12–18; vedoucí z 5. minuty vyhraje 65–75 % [N] |
| 2. Boj | Mechaniky 4 a 5, strop ×2, pomalejší odpoutání; AI se naučí obojí | střední | Simulace dá pro rovinu hodnoty z tabulky výše s odchylkou do 0,05; v 10 hrách s lidmi aspoň dvakrát vyhraje menší vojsko |
| 3. Krajina | Hledání cesty, souměrné mapy, hory a les, potom bažina | velká | 100 map: vše dostupné, na každé hranici dva průchody; útok ze dvou stran obránce v lese vyrovná (do 1,1) |
| 4. Síť | Nový pohyb, body počítá hostitel | velká | Dva prohlížeče mají po 10 minutách stejnou mapu, body i výsledek bitvy |
| 5. Po jednom | Neutrální strážci míst, ohlášená bohatá žíla, úkryt v lese, zlomení armády, strop armády podle území | malá až střední | Zůstane jen to, co mění, kam hráč pošle další armádu |

Do 4. fáze nechte síťovou hru na starých pravidlech. Cíl 12–18 minut odpovídá průzkumu portálu Poki, podle kterého hráči webových her v USA a Británii nejčastěji hrají [11–20 minut v kuse](https://poki.com/blog/state-of-web-gaming-report-2026) [Z]. Počítač ať hraje podle stejných pravidel. Lehčí úroveň má myslet pomaleji (rozhodnutí po 6, 3 nebo 1,5 sekundy) [N], ne dostávat potají jiný příjem. Dvacet zápasů odhalí jen hrubé chyby; na jemné ladění nechte AI hrát proti AI aspoň stokrát.

**OpenFront a licence.** Nápady a pravidla převzít můžete, [evropská směrnice](https://www.legislation.gov.uk/eudr/2009/24/article/1) chrání podobu programu, ne myšlenky. Jejich kód je ale od září 2025 pod [licencí AGPL v3](https://github.com/openfrontio/OpenFrontIO/blob/v0.38.5/LICENSING.md): i přepsaný kus by vás nejspíš zavázal zveřejnit pod ní zdrojový kód celé hry. Nepoužívejte ani jejich mapy, ikony a název. Pravidlo si popište vlastními slovy, jejich kód zavřete a napište svůj. Je to praktická rada, ne právní.

## Závěr

Nejcennější poznatek z měření je, že žádná z mechanik nefunguje sama. Průsmyk bez obchvatu nic nechrání, zakopání bez obchvatu nemá protihru a obchvat bez místa, které stojí za to držet, se dá obejít krokem stranou. Proto nemá smysl vybrat z tabulky jen tu nejlákavější položku. Pokud bude čas jen na dvě fáze, udělejte nultou a první.

Čtyři věci zatím nikdo neví: jestli je obchvat zábavný proti živému soupeři, který uhýbá, jestli AI zvládne průsmyky, jak se vše chová po síti a jak spravedlivě rozdat mapu třem hráčům, protože ten v prostředním rohu má dva sousedy a ostatní jednoho. Ladění proto začněte ve dvou a proti počítači.
