# Osady, průzkum a zima (první verze 2026-12-26, druhá a třetí 2026-12-27)

Hratelný pokus mimo skutečnou hru, v pořadí třetí. Jeho první verze odpovídala na čtyři výhrady k předchozímu pokusu (`Získávání ze země a stálé armády`). Druhá přidala to, co si autor hry vybral z nabídnutých nápadů: větší a pokaždé jinou mapu, vzácná místa, ohlášený poklad místo koruny, obory osad, rozdíly mezi druhy vojska a doplňování za železo a dřevo. Třetí přidává čtyři další vybrané nápady: nabídku na pravé tlačítko, hrad, který jde dobýt, zápas do posledního hradu a odolnější dobyté osady. Svobodné vesnice, mosty a vypalování autor odmítl, vzhled schválil. Závěry jsou v `reports/Osady průzkum a zima.md`.

Spuštění: `node "research_notes/Osady průzkum a zima/spustit.mjs"`, potom http://localhost:8145/ (jen proti počítačům, po síti to nejde, na telefonu taky ne).

## Pravidla
- **Mapa** má 336 × 336 políček, dvakrát větší plochu než v první verzi. Pro každý zápas vznikne nová: vylosuje se jeden z 12 krajů (řeky, hory, jezera, pobřeží, delta…), namaluje se, otočí a najdou se v něm místa pro hrady. Nabídka nedá dvakrát po sobě stejný kraj. Každé číslo mapy je jiná krajina a stejné číslo dá vždycky stejnou.
- **Průzkum:** mapa je na začátku zakrytá a kde je soupeř, se neví. Zvěd chodí sám, nebo ho pošle hráč. Leží tam nálezy (dřevo, železo, lidé, ztracený oddíl, stará mapa), i na ostrovech, kam se dá jen v zimě po ledu.
- **Osada (B)** jde založit kdekoli v objeveném kraji, který nepatří soupeři, aspoň 21 políček od jiné. Stojí 6 lidí a 48 dřeva, každá další o 4 víc. Vyjede vůz, který jde cestou přepadnout; kdo ho přepadne, má polovinu dřeva. Zem kolem osady pak roste sama z 10 na 36 políček, v zimě a při obléhání ne. Náhled před založením počítá jen s krajem, který hráč zná.
- **Půda dává suroviny:** louka lidi, les dřevo, ložisko železo. Od hradu chodí za minutu 75 lidí a 180 dřeva i bez země. Vojáci jedí, takže s nimi lidí přibývá pomaleji. Počet oddílů omezují jen lidé.
- **Vzácná místa:** pastviny (jezdci o 10 železa levnější), lom (obory osad za polovinu) a pramen (oddíly se doma doplňují dvakrát rychleji). Patří tomu, čí země spojená s hradem pod nimi leží. Ve dvou hráčích je každé jednou, ve třech a čtyřech dvakrát, vždy tam, kam to mají dva hráči podobně daleko.
- **Poklad:** když začne zima, hra všem oznámí, kde se po tání objeví. Kope se 8 vteřin, oddíl musí stát do 6 políček a soupeř nesmí být blíž než 12. Dá 45 lidí, 80 dřeva a 50 železa. Za čtyři roky jsou tři, po poslední zimě už není kdy kopat. V zápase bez limitu je každý rok.
- **Obory osad:** osada, která vyroste na vesnici, může dostat jeden. Pevnost (T, 60 dřeva a 20 železa): domobrana 34 a střílí. Tržiště (U, 70 a 15): mění dřevo nebo železo za jinou surovinu, 40 dřeva na 10 lidí nebo 15 železa a 16 železa na 10 lidí nebo 34 dřeva za minutu. Sýpka (I, 50 dřeva): osady do 48 políček vydrží odříznuté třikrát déle a vojáci tu v zimě nemrznou. Cvičiště (O, 60 a 30): noví vojáci se objevují tam a mají o 15 % menší ztráty. Staví se 10 vteřin, nic z toho není povinné.
- **Oddíly:** 24 kopiníků (24 lidí), 18 lučištníků (18 lidí a 50 dřeva), 14 jezdců (14 lidí a 28 železa) a zvěd (4 lidé a 10 dřeva). Kopí platí na jízdu, jízda na lučištníky, lučištníci na kopí. Rána do boku je dvojnásobná, kdo 5 vteřin stojí, má o pětinu menší ztráty. V létě se oddíl v lese schová a jeho první rány jsou dvojnásobné.
- **Každý druh umí u osady něco jiného:** kopiníci dobývají nejrychleji a schovají se dovnitř jako posádka (dva oddíly, do hradu tři). Lučištníci ubírají obránce z dálky a skoro bez ztrát. Jezdci dobývají pomalu, ale osadu drancují: berou jí dřevo, železo a lidi.
- **Doplňování** běží samo na vlastní zemi spojené s hradem. Kromě lidí stojí jezdec 1,2 železa a lučištník 1 dřevo.
- **Spojení s hradem:** cizí oddíl přetrhne spojení v okruhu 4 políček kolem sebe. Odříznutá osada má zásoby na 30 vteřin, potom se její zem rychle stáhne a osada připadne tomu, kdo k ní první dojde. **Slabé místo** (zlatá značka s nůžkami) ukazuje, o kolik mapy soupeř přijde se ztrátou jedné osady.
- **Domobrana** má podle velikosti osady 6, 11 nebo 16 obránců. **Právě dobytá osada** jich má 8 a zásoby na 80 vteřin, aby ji dobyvatel stihl připojit (ve druhé verzi 2 a 40 vteřin).
- **Hrad slábne:** v prvním roce má 60 obránců, ve druhém 45, ve třetím 30 a ve čtvrtém 15. V zápase bez limitu jich má od pátého roku 6.
- **Obklíčený hrad hladoví.** Když do 17 políček od něj stojí víc než 30 cizích vojáků a je jich víc než jedenapůlkrát tolik co domácích, začne mu po 8 vteřinách každou vteřinu ubývat obránce, potom posádka, a hrad dává jen 30 % svých surovin. Zlomí to vojsko, které přijde na pomoc.
- **Kdo hrad dobude, převezme celou říši:** zem i osady s obory. Vojsko poraženého se rozejde. Co na zem dobyvatele nenavazuje, má zásoby na 80 vteřin. Platí to i proti hráči: když mu padne hrad, zápas pro něj hned končí.
- **Rok** má 160 vteřin léta a 50 vteřin zimy, hrají se 4 roky, tedy 14 minut. V zimě jdou přejít řeky a jezera, les neschová a mimo vlastní zemi vojáci mrznou dvakrát rychleji, než v létě slábnou na cizí. Před táním oddíly z ledu samy sejdou a pak pokračují v rozkazu.
- **Výhra:** poslední stojící hrad, nebo 57 % země držených 25 vteřin (když zbývají tři hráči, stačí 50 %, a když čtyři, 45 %), nebo nejvíc země po čtvrté zimě. Když někdo hranici překročí, hra to ohlásí velkým nápisem.
- **Zápas do posledního hradu** je druhá možnost v úvodní nabídce. Nemá časový limit a země v něm sama nevyhrává, hraje se, dokud nezbude jediný hrad.
- **Ovládání:** jako v RTS (levé vybírá, pravé posílá, tažení pravým staví řadu, skupiny Ctrl + číslo). Navíc pauza, ve které jdou dávat rozkazy (mezerník), rychlosti ½ až 4× a **Shift + pravé tlačítko**, které řadí až 8 rozkazů za sebe. P skočí k pokladu, G k hradu, Y posílá nováčky do vybrané osady.
- **Nabídka na pravé tlačítko:** když nejsou vybraní vojáci, otevře ji pravé tlačítko na vlastním hradu nebo osadě. Jde z ní naverbovat (nový oddíl se objeví právě tady), dát osadě obor, měnit suroviny na tržišti, založit další osadu, poslat dovnitř posádku nebo ji vybrat a určit, kam chodí nováčci. S vybranými vojáky je pravé tlačítko dál rozkaz, na vlastní osadě schová kopiníky dovnitř.

## Soubory
- `hra/js/sim` jsou pravidla, nepotřebují stránku a běží i v Node. Mapu maluje `generate.js`, vzácná místa a poklad jsou v `places.js`, obory v `crafts.js`. `hra/js/view` kreslí, `hra/js/ui` je ovládání a panely (nabídku na pravé tlačítko dělá `popup.js`).
- Všechna čísla jsou v `hra/js/sim/config.js`. Co je tam zapsané jako `P('JMENO', …)`, jde přepsat proměnnou prostředí při měření i v adrese (`?ZASOBY=60`).
- Adresa `?mapa=41` spustí rovnou mapu 41, `&souperu=3` přidá soupeře, `&sam=1` nechá za hráče hrát počítač, `&bezlimitu=1` hraje do posledního hradu a `?divak=1` je jen dívání.

## Co je změřeno (počítač proti počítači)
Zápasy třetí verze, výpisy jsou v `mereni/vysledky.txt` (níž v něm zůstaly i výpisy druhé verze). Od poloviny se výsledek jen náhodou odchýlí až o 9 výher při 84 zápasech, o 11 při 126 a o 16 při 252. Menší rozdíl tedy nic nedokazuje.

„Chytrý“ počítač využívá slabá místa, verbuje to, co platí na soupeře, staví obory, hlídá osady posádkou, drancuje, vede dva útoky najednou a řadí si další cíle. „Jednoduchý“ jen osidluje a útočí na nejbližší osadu.

| První proti druhému | Zápasů | Výhry | Rozdíl země na konci |
|---|---|---|---|
| stejní | 252 | 133:119 | +2,8 ± 1,9 % |
| chytrý proti jednoduchému | 84 | 60:24 | +15,2 ± 3,6 % |
| třikrát pomalejší chytrý proti rychlému jednoduchému | 84 | 45:39 | +8,6 ± 5,3 % |
| oba chytří, první třikrát pomalejší | 84 | 36:48 | −4 ± 4,1 % |
| totéž, když řadu rozkazů nemá ani jeden | 84 | 37:47 | +0,8 ± 3,9 % |
| první vede jeden útok, druhý dva | 84 | 31:53 | −4,9 ± 3 % |
| první osady nedobývá, jen drancuje | 84 | 23:61 | −12 ± 2 % |
| první nedobývá ani nedrancuje | 84 | 16:68 | −13,3 ± 2 % |
| první nemá nic ze vzácných míst | 84 | 37:47 | −3,6 ± 3,4 % |
| první si nevšímá pokladu | 84 | 23:61 | −11,1 ± 3,7 % |
| první nestaví obory | 84 | 43:41 | −8,7 ± 4,6 % |
| první neverbuje jezdce | 84 | 51:33 | +12 ± 4,2 % |
| první neverbuje kopiníky | 84 | 32:52 | −7 ± 3,9 % |
| první neverbuje lučištníky | 84 | 35:49 | −10,6 ± 4,4 % |
| Klidný proti Běžnému | 126 | 39:87 | −21,7 ± 3,2 % |
| Běžný proti Tvrdému | 126 | 36:90 | −10,8 ± 2,8 % |

- **Jezdci** vypadají v tabulce, jako by počítači škodili, ale je to na hraně náhody. Na dalších 84 mapách (2401 až 2484) to vyšlo 42:42, dohromady 93:75. Povinní tedy nejsou, kopiníci a lučištníci se vyplatí víc.
- **Průběh (stejní hráči):** první boj začne ve 3. minutě, hranice se dotknou ve 4. a volná zem dojde v 8. minutě. Za zápas proběhne 10 odříznutí, 36 obléhání a 5 dobytých osad. Hráč založí průměrně 23 osad a udělá z nich 4,6 tržiště, 1,5 pevnosti, 1,2 cvičiště a 1,1 sýpky.
- **Typický rozdíl země** ve 3., 5., 8. a 11. minutě a na konci: 2,6 / 5 / 10,5 / 12,5 / 31 %. Do 11. minuty je to jako ve druhé verzi (2,7 / 4,9 / 9,8 / 12,9), na konci víc (tam 17,6), protože kdo dobude hrad, dostane celou říši.
- **Slabina:** kdo má ve dvou hráčích v 8. minutě náskok aspoň 3 % země, vyhraje na čtyři roky v 85 % zápasů (ve druhé verzi v 86 %, na malé zrcadlové mapě v první verzi v 70 %). Vedení se mění 1,6× za zápas. Bez limitu vyhraje takový hráč ve dvou 18 z 25 a ve čtyřech 29 z 68 zápasů.
- **Čtyři hráči:** 56 zápasů na mapách 2201 až 2256 dopadlo 16:14:12:14. Navíc 28 map bez limitu, každá čtyřikrát tak, aby si hráči vystřídali všechna místa: 21:20:28:29. Žádné pořadí hráčů nemá výhodu.
- **Mapy:** 1200 map pro dva, tři a čtyři hráče vzniklo bez chyby, průměrně za 0,3 až 0,6 vteřiny, nejdéle za 2,9. Všech 12 krajů padá podobně často (`mereni/mapy.mjs`, z druhé verze, malování map se od té doby nezměnilo).
- **Místo hradu:** na 12 mapách, z nichž každá se hrála šestkrát s jinou náhodou, vyhrálo lepší místo 68 % zápasů. Čistou náhodou by to vyšlo na 66 %, takže místo skoro nerozhoduje. V 8. minutě přidá mapa typicky 3,7 % země a náhoda 10 % (`mereni/spravedlnost.mjs`).
- **Souboje jednoho oddílu proti jednomu** (kolik zbude vítězi): kopí jízdu porazí a zbude 18,5 z 24, luk kopí 6,8 z 18, jízda luk 8,8 ze 14. Napadené kopí v krytu vyhraje a zbude mu 8,2 (`mereni/souboje.mjs`).
- **Dobývání osady jedním oddílem** (`mereni/dobyvani.mjs`): tábor dobudou kopiníci za 8 vteřin, lučištníci za 25, jezdci za 50. Městečko kopiníci za 28 a ztratí 11 z 24, lučištníci za 73 a ztratí 5 z 18, jezdci vůbec. Pevnost až tři oddíly kopiníků, za 21 vteřin a za polovinu mužů. Jedna posádka odrazí dva oddíly kopiníků, dvě odrazí i tři.

### Hrady (`mereni/hrady.mjs`)

| | Druhá verze | Třetí verze |
|---|---|---|
| čtyři roky, dva hráči: zápas rozhodl dobytý hrad | 0 z 3542 | 21 z 252 |
| čtyři roky, čtyři hráči: aspoň jeden hrad padl (mapy 4101 až 4156) | 0 z 56 | 18 z 56 |
| bez limitu, dva hráči: padl poslední hrad (do 45 minut) | 1 ze 14 | 27 z 28 |
| bez limitu, čtyři hráči: totéž | 0 ze 14 | 98 ze 112 |
| dobytá osada se do dvou minut zase ztratí, dva hráči (mapy 4001 až 4042) | 34 % | 26 % |
| totéž, čtyři hráči (mapy 4101 až 4156) | 25 % | 19 % |

- **Kdy hrad padne:** na čtyři roky nejdřív v 7. minutě, typicky ve 12. Bez limitu trvá zápas dvou počítačů 17 minut a čtyř 25 až 27 (medián). První hrad ze čtyř padne v 15. minutě.
- **Kdo na čtyři roky dobyl hrad, vždycky vyhrál** (21 z 21 ve dvou, 18 z 18 ve čtyřech). Ve čtyřech od pádu prvního hradu do konce uběhne typicky 50 vteřin, protože dobyvatel přeroste hranici země. Bez limitu se hraje ještě 10 minut.
- **Slabší hráč o hrad přijde častěji:** Klidný proti Běžnému ho ztratil v 21 ze 126 zápasů, nejdřív v 8. minutě. Klidný proti třem Běžným v 10 z 28, nejdřív v 5. minutě (mapy 4101 až 4128).
- **Vyhladovět hrad hned na začátku nejde** (`mereni/obklicit.mjs`, 20 map): hráč, který v dané minutě sebral všechny vojáky a obklíčil jimi hrad, ho získal od 2. a 3. minuty jednou z 20, od 5. třikrát, od 8. šestkrát a od 11. jedenáctkrát.
- **Kolik oddílů kopiníků na hrad stačí, když mu nikdo nepřijde na pomoc** (`mereni/dobyvani.mjs`): v prvním roce 4 (padne 52 z 96 mužů), ve druhém a třetím 3 (42 a 24 ze 72), ve čtvrtém 2 (14 ze 48), od pátého 1. Vyhladoví ho i dva oddíly: v prvním roce za 70 vteřin a za 13 mužů, ve čtvrtém za 25 vteřin a za 6.
- **Posádka v hradu:** ve třetím roce je na hrad s jedním oddílem uvnitř potřeba 4 oddíly místo 3, se třemi 7. Vyhladovění se protáhne ze 40 vteřin na 64, se třemi oddíly na 112.

### V prohlížeči

- Skutečnými kliky a klávesami prošlo na třech mapách bez chyby 46 kontrol ovládání (`okno/klikani.mjs`), až 28 kontrol nabídky na pravé tlačítko (`okno/nabidka.mjs`) a 25 kontrol dobývání, porážky, zápasu bez limitu a držení země (`okno/dobyti.mjs`).
- Čtyři hráči v okně 1920 × 1080 běží na zkušebním počítači na 144 snímků za vteřinu, nejdelší snímek trval 14 ms (`okno/plynulost.mjs`). Krok pravidel trvá průměrně 0,6 ms, nejdéle 8.
- V oknech širokých 1000 až 2560 bodů se panely nepřekrývají a nabídka se vždycky vejde celá (`okno/sirky.mjs`).
- **Pád grafiky:** když prohlížeči spadne grafika, třeba protože počítači dojde paměť, hra se zastaví, krajinu sama namaluje znovu a do čtyř vteřin pokračuje (`okno/pad.mjs`). Po druhém pádu za sebou to trvá dvě minuty, dřív to Chrome nedovolí. Při spouštění zápasů si grafika nárazově vezme 0,5 až 0,8 GB paměti navíc, před opravou to bylo 0,9 až 1,9 GB.

## Chyby nalezené a opravené ve třetí verzi

- **Počítače se tlačily na prvního hráče.** Když znaly víc hradů, mířily na první v seznamu, a to je vždycky hrad člověka. Teď se řídí nejbližším (`knownFoe` v `ai.js`). Na mapách 4101 až 4156 bylo před opravou 14:20:10:12 a první hráč držel na konci 21,3 % země proti 29,2 % druhého, po opravě 16:18:11:11 a 23,2 proti 26,9 %.
- **Zvěd přestal hledat**, když ho na ledu zastihlo tání, a počítače po 7. minutě nové zvědy necvičily. Znaly tak jen 50 až 65 % mapy a často nevěděly, kde hrady jsou. Teď znají v 7. minutě typicky 80 % a ve 14. skoro celou.
- **Závěrečná obrazovka zůstala viset** přes novou hru po kliknutí na „Nová mapa“ nebo „Tahle mapa znovu“.
- **Odpočet zásob** u odříznuté osady ukazoval vždycky 30 vteřin bez ohledu na to, kolik jich měla a jestli je u sýpky.

## Co se doladilo podle měření

Ve třetí verzi:

- **Hrad od pátého roku drží jen 6 lidí.** S 15 se na 14 mapách bez limitu do 45 minut dohrálo 12 zápasů dvou a 9 zápasů čtyř počítačů, se 6 všech 28.
- **Hranice země k výhře roste, když ubývá hráčů** (45, 50 a 57 %). Dokud po pádu prvního hradu zůstávala na 45 %, vyhrál ve čtyřech hráčích dobyvatel pokaždé do 40 vteřin. Teď to trvá typicky 50 a občas se hraje ještě několik minut.
- **Počítač se před hradem ještě jednou seřadí** a rozhodne se podle toho, kolik vojáků došlo: zaútočí naráz, hrad obklíčí a nechá vyhladovět, nebo se vrátí domů. Předtím k hradu chodil po kouskách.

Ve druhé verzi:

- **Lučištníci zdražili z 35 na 50 dřeva.** Když začali střílet na osady zdálky, vyplatili se nejvíc ze všech: počítač, který je neverboval, vyhrál jen 11 ze 42 zápasů. Teď žádný druh povinný není, viz tabulku.
- **Počítač stavěl cvičiště moc daleko od fronty**, takže mu spíš škodilo (bez něj vyhrál 52 z 84). Teď ho staví kousek za frontu a pomáhá mu (bez něj vyhraje jen 33 z 84).
- **Malý náskok se na velké mapě rychleji nabaloval.** Trochu pomohly hrady dál od sebe (průměrně 282 políček vzdušnou čarou místo 205, na malé mapě to bylo 230), víc surovin od hradu a míň ze země a stejně velký les u každého hradu. Typický rozdíl na konci klesl z 20 na 18 % země.
- **Nepomohlo:** slabší domobrana, větší ztráty na cizí zemi, dražší jídlo pro vojsko, pomalejší doplňování, levnější první a dražší další osady, širší okruh přetržení. Nová pravidla za to nemohou, bez oborů, vzácných míst a pokladu vyšlo totéž.

## Co chybí
- Živí hráči. Všechna čísla výš jsou počítač proti počítači.
- Hra po síti a ovládání na telefonu.
- Zvuk.
- Počítač neumí nastražit přepad ani naplánovat přechod po ledu, proti člověku tak hraje čitelněji, než pravidla dovolují.

## Měření
Pouští se z prázdné složky mimo projekt, výpisy se ukládají tam. První číslo je počet zápasů, potom počet hráčů a první mapa:

`node .../mereni/serie.mjs 42:2:1001 "chytry:A2=smart:0" "pomaly:A1=slow:3" "bezzimy:ZIMA=0.1"`

`A1` až `A4` je nastavení jednotlivých počítačů (popis je na začátku `hra/js/sim/ai.js`). `mereni/hrady.mjs 56 4 4101` spočítá, jak často padají hrady a kdo z toho má užitek (`bez` na konci = zápas do posledního hradu), `mereni/obklicit.mjs 20 2 4001` zkouší v různých minutách vyhladovět soupeřův hrad vším, co hráč má. `mereni/souhrn.mjs` sečte hotové výpisy, `mereni/dva.mjs` porovná oba hráče, `mereni/rozptyl.mjs` spočítá typický rozdíl země v průběhu zápasu a `mereni/spravedlnost.mjs` hraje jednu mapu víckrát a řekne, kolik rozhoduje místo hradu.

Skripty v `okno/` potřebují běžící pokus na portu 8145 (jinou adresu jim dá proměnná `ADRESA`) a ovládají ho v neviditelném okně Edge. `klikani.mjs`, `nabidka.mjs` a `dobyti.mjs` zkoušejí ovládání, nabídku a dobývání hradů, `sirky.mjs` a `uvod.mjs` různě velká okna a `pad.mjs` pád grafiky. `okno/kraje.mjs` nakreslí všech 12 krajů vedle sebe.
