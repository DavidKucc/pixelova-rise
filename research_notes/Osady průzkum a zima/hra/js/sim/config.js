// Všechna čísla hry na jednom místě. P() dovolí číslo přepsat při měření (proměnná prostředí) i v prohlížeči (?JMENO=hodnota).
const given = typeof process !== 'undefined' && process.env ? process.env : Object.fromEntries(new URLSearchParams(location.search));
export const P = (name, value) => given[name] === undefined || given[name] === '' ? value : Number(given[name]);

export const N = 336;             // strana mapy v políčkách (musí jít dělit čtyřmi)
export const DT = 0.1;            // délka kroku hry v sekundách

// === ROK ===
export const YEARS = P('LET', 4);
export const SUMMER = P('LETO', 160);
export const WINTER = P('ZIMA', 50);
export const THAW_WARNING = 9;    // tolik sekund před táním se praskající led ozve

// === OSADY A ZEMĚ ===
export const CASTLE_REACH = P('DOSAH_HRADU', 41);   // dosah hradu a osad v políčkách
export const CASTLE_START = 18;
export const TOWN_REACH = P('DOSAH', 36);
export const TOWN_START = 10;     // s takovým dosahem osada vznikne...
export const TOWN_GROWTH = P('RUST', 0.32); // ...a tolik políček za sekundu přibývá
export const TOWN_LEVELS = [20, 30]; // od tohohle dosahu je z tábora vesnice a z vesnice městečko
export const REACH_MAX = 44;      // víc než tohle žádný dosah nemá (velikost tabulek)
export const WATER_PRICE = 2;     // voda ukrajuje z dosahu dvakrát tolik
export const TOWN_GAP = P('ROZESTUP', 21);       // tak daleko musí být osady od sebe
export const WAGON_SPEED = 4;
export const BUILD_TIME = 5;
export const TOWN_WOOD = P('OSADA_DREVO', 48), TOWN_WOOD_MORE = P('OSADA_DALSI', 4), TOWN_PEOPLE = 6;
export const SUPPLIES_NEW = 80, SUPPLIES = P('ZASOBY', 30), SUPPLIES_TAKEN = P('ZASOBY_DOBYTA', 80); // na kolik sekund má osada zásoby, když není spojená s hradem: nová, běžná a právě dobytá
export const CUT_SHRINK = P('VADNUTI', 3.8); // o tolik políček za sekundu se jí pak, bez zásob, země stahuje
export const CUT_FALL = 7;        // při takovém dosahu padne
export const CUT = P('ODRIZNUTI', 1);        // 0 = odříznutí nic nedělá (jen na měření)
export const BLOCK_REACH = P('PRETRZENI', 4); // tak daleko kolem sebe cizí oddíl přetrhne spojení

// === OBRANA OSAD ===
export const MILITIA = [6, 11, 16].map(n => n * P('DOMOBRANA', 1)); // domobrana podle velikosti osady
export const MILITIA_FORT = 34, MILITIA_TAKEN = P('DOBYTA', 8); // právě dobytou osadu drží aspoň tolik lidí, než se usadí
export const MILITIA_CASTLE = P('HRAD', 60), CASTLE_FADES = P('HRAD_SLABNE', 15), CASTLE_LEAST = P('HRAD_NEJMIN', 6);
/** Kolik obránců má hrad v kterém roce: 60, 45, 30, 15 a v zápase bez limitu od pátého roku 6. */
export const castleMilitia = (year) => Math.max(Math.min(MILITIA_CASTLE, CASTLE_LEAST), MILITIA_CASTLE - CASTLE_FADES * (year - 1));
export const MILITIA_HEAL = 0.25;            // za sekundu, když ji nikdo neobléhá
export const SIEGE_RATE = P('OBLEHANI', 0.028);    // kolik obránců za sekundu ubere jeden voják
export const SIEGE_LOSS = 0.045;             // kolik vojáků za sekundu ubere jeden obránce
export const SIEGE_REACH = 4.5;
export const FORT_RANGE = 10, FORT_SHOT = 0.55;
export const SHOOT_TOWN = P('LUK_OSADA', 0.5);  // lučištníci ubírají obránce i na dostřel, takhle silně proti kopiníkům v první řadě
export const RIDER_RISK = 0.5;               // jezdci kolem osady jen krouží, od obránců dostanou polovinu
export const LOOT = { wood: P('KORIST', 0.08), iron: P('KORIST', 0.08) / 3, people: P('KORIST', 0.08) / 6 }; // co jeden jezdec za sekundu sebere
export const GARRISON = 2, GARRISON_CASTLE = 3, GARRISON_LOSS = P('POSADKA', 0.5); // kolik oddílů kopiníků se schová do osady a o kolik míň tam ztrácejí
export const TAKE_TIME = 3;                  // za jak dlouho oddíl zabere opuštěnou osadu
// Obklíčený hrad: když je kolem něj dost cizích vojáků a výrazně víc než domácích, začne hladovět, i když na něj nikdo neútočí
export const RING_REACH = 17, RING_MEN = 30, RING_OVER = 1.5, RING_TIME = 8; // do jaké dálky se počítají, kolik jich musí být, kolikrát víc než domácích a jak dlouho
export const HUNGER = P('HLAD', 1), HUNGER_INCOME = 0.3; // kolik obránců za sekundu ubude a jaký díl surovin hrad ještě dává
export const HEIR = P('DEDIC', 1);           // dobyvatel hradu převezme celou říši (0 = osady poraženého zůstanou opuštěné, jen na měření)

// === LIDÉ A SUROVINY (za minutu) ===
export const START = { people: P('START_LIDI', 40), wood: P('START_DREVA', 170), iron: 0 };
// Základ chodí od hradu vždycky. Čím víc by dávala země, tím dřív by se malý náskok nabalil do rozhodnutého zápasu.
export const PEOPLE_BASE = P('LIDI', 75), PEOPLE_LAND = P('LIDI_PUDA', 0.0014);
export const UPKEEP = P('JIDLO', 0.36);      // o tolik míň lidí za minutu přibude za každého vojáka
export const WOOD_BASE = P('DREVO', 180), WOOD_LAND = P('DREVO_LES', 0.013);
export const IRON_LAND = P('ZELEZO', 0.12);
export const REFILL = 0.9;                    // vojáků za sekundu doplní oddíl na vlastní zemi
export const REFILL_KEEP = 8;              // tolik lidí doplňování nechá na osadníky
export const REFILL_COST = { horse: { iron: P('DOPLNIT_ZELEZO', 1.2) }, bow: { wood: P('DOPLNIT_DREVO', 1) } }; // co kromě lidí stojí jeden doplněný voják
export const QUEUE_MAX = 5;

// === OBORY OSAD ===
export const CRAFTS = { // gift = co z toho má hráč, píše se do panelu
    fort:     { name: 'Pevnost',  wood: 60, iron: 20, gift: `Domobrana ${MILITIA_FORT} a střelba na každého, kdo přijde blízko.` },
    market:   { name: 'Tržiště',  wood: 70, iron: 15, gift: 'Pomalu mění jednu surovinu za druhou, vybereš si kterou.' },
    granary:  { name: 'Sýpka',    wood: 50, iron: 0,  gift: 'Osady kolem vydrží odříznuté třikrát déle a vojáci tu ani v zimě nemrznou.' },
    barracks: { name: 'Cvičiště', wood: 60, iron: 30, gift: 'Noví vojáci se objevují tady a mají o 15\u00a0% menší ztráty.' }
};
export const CRAFT_TIME = 10;
export const TRADES = [ // za minutu dá much jedné suroviny a dostane more druhé
    { give: 'wood', get: 'people', much: 40, more: P('TRH_LIDI', 10) }, { give: 'wood', get: 'iron', much: 40, more: 15 },
    { give: 'iron', get: 'people', much: 16, more: P('TRH_LIDI', 10) }, { give: 'iron', get: 'wood', much: 16, more: 34 }
];
export const TRADE_KEEP = 25;
export const GRANARY_REACH = P('SYPKA', 48), GRANARY_SUPPLIES = 3; // sýpka krmí okolí: tolikrát pomaleji tam ubývají zásoby odříznutých osad
export const TRAINED = P('VYCVIK', 0.85);    // vojáci z cvičiště mají o tolik menší ztráty

// === VZÁCNÁ MÍSTA A POKLAD ===
export const PLACE_HOLD = 3;                 // tolik vteřin musí pod místem být něčí země, než mu připadne
export const PASTURE_IRON = P('PASTVINY', 10), QUARRY_PRICE = P('LOM', 0.5), SPRING_REFILL = P('PRAMEN', 2);
export const PLACES = {
    pasture: { name: 'Pastviny', gift: `Jezdci stojí o ${PASTURE_IRON} železa míň.` },
    quarry:  { name: 'Lom',      gift: 'Obory osad stojí polovinu.' },
    spring:  { name: 'Pramen',   gift: 'Oddíly se doma doplňují dvakrát rychleji.' }
};
export const TREASURE = { people: P('POKLAD', 45), wood: P('POKLAD', 45) * 16 / 9, iron: P('POKLAD', 45) * 10 / 9 }, TREASURE_TIME = 8; // jak dlouho se kope
export const TREASURE_REACH = 6, TREASURE_FOE = 12; // jak blízko musí oddíl stát a jak daleko musí být soupeř

// === ODDÍLY === cells = kolik políček zabere jeden voják
export const SPEED = P('RYCHLOST', 3);
export const KINDS = {
    spear: { name: 'Kopiníci', one: 'kopí', size: 24, speed: 1,   cells: 1,   time: 9,  people: 24, wood: 0,  iron: 0,  siege: P('KOPI_DOBYVA', 1.25), sight: 13 },
    bow:   { name: 'Lučištníci', one: 'luk', size: 18, speed: 1,  cells: 1.3, time: 11, people: 18, wood: P('LUK_DREVO', 50), iron: 0,  siege: 0.8, sight: 14 },
    horse: { name: 'Jezdci', one: 'jízda', size: 14, speed: 1.75, cells: 1.6, time: 12, people: 14, wood: 0,  iron: P('KUN', 28), siege: P('JIZDA_DOBYVA', 0.4), sight: 15 },
    scout: { name: 'Zvěd', one: 'zvěd', size: 2, speed: 2.1,      cells: 1.5, time: 6,  people: 4,  wood: 10, iron: 0,  siege: 0,   sight: 21 }
};
// Kolikrát větší ztráty má oddíl (řádek), když bojuje zblízka s jiným (sloupec). Kopí > jízda > luk > kopí.
export const MELEE = {
    spear: { spear: 1,    bow: 1.2,  horse: 0.8,  scout: 0.2 },
    bow:   { spear: 0.85, bow: 1,    horse: 2.1,  scout: 0.3 },
    horse: { spear: 1.1,  bow: 0.55, horse: 1,    scout: 0.2 },
    scout: { spear: 4,    bow: 4,    horse: 4,    scout: 1 }
};
export const ARROWS = { spear: 1.45, bow: 1, horse: 0.6, scout: 1 }; // kolikrát větší ztráty mají pod střelbou
export const BOW_RANGE = P('DOSTREL', 11), BOW_RATE = P('STRELBA', 0.05);

// === BOJ ===
export const EDGE_LOSS = P('BOJ', 0.15);     // vojáků za sekundu na každé políčko dotyku
export const FLANK = P('BOK', 2), FLANK_COS = Math.cos(110 * Math.PI / 180);
export const COVER = 0.2, COVER_AFTER = 5;   // kdo chvíli stojí, kryje se
export const FOREST_COVER = 0.25, FOREST_HORSE = 1.4, FORD_LOSS = 1.3;
export const HIDE_AFTER = 3, HIDE_SIGHT = 5; // v lese oddíl zmizí a uvidí ho jen ten, kdo přijde blízko
export const AMBUSH = P('PREPAD', 2), AMBUSH_TIME = 5;
export const COLD = P('MRAZ', 0.008), ABROAD = P('CIZINA', 0.004); // díl oddílu za sekundu, o který přijde v zimě / v létě na cizí zemi
export const GUARD_REACH = 17;               // na tuhle dálku nečinný oddíl sám vyrazí bránit

// === KONEC HRY ===
export const WIN_SHARE = { 2: P('PODIL', 0.57), 3: 0.5, 4: 0.45 }, WIN_HOLD = 25;

// === HRÁČI ===
export const COLORS = ['#2f7de1', '#d8412f', '#8d4fd3', '#e59a1c'];
export const NAMES = ['Modří', 'Rudí', 'Fialoví', 'Zlatí'];

// === POČÍTAČ === čím se řídí při výběru, kam zaútočit
export const AI_JOIN = 51;       // tak blízko vlastní osadě musí být cíl, aby po dobytí navázal na vlastní zemi
