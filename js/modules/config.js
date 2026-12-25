// js/modules/config.js v=163
// Všechny neměnné hodnoty, konstanty a statická data hry..

export const GRID_SIZE = 400, INITIAL_GOLD = 500, INITIAL_UNITS = 20;
export const UNIT_COST = 50, UNIT_COST_OVER_LIMIT = 75, BASE_INCOME = 5, ATTRITION_RATE = 20;
export const EXPANSION_TICK_RATE = 150, PRODUCTION_TICK_RATE = 15000;
export const EXPEDITION_SPEED = 2.0; // Pevná rychlost: 2 buňky za sekundu.
export const CELL_SIZE = 10, GAP_SIZE = 1;
export const UNIT_PIXEL_SIZE = 10; // Přesně velikost buňky CELL_SIZE
export const UNIT_SPREAD = 20;     // Rozptyl pro "mrak" efekt

export const MIN_SCALE = 0.2, MAX_SCALE = 2.5;

// === ARMÁDY JAKO OBSAZENÍ BUNĚK (v233) ===
export const ARMY_CELLS_PER_UNIT = 0.5;   // Kolik buněk mapy zabere jedna jednotka
export const ARMY_MAX_CELLS = 1500;       // Strop velikosti jedné armády na mapě
export const ARMY_SIM_RATE = 10;          // Kolikrát za sekundu se přepočítá obsazení a fronta
export const ARMY_EDGE_NOISE = 0.25;      // Nepravidelnost okraje (0 = dokonalý kruh)
export const ARMY_FRONT_FULL = 0.9;       // Armáda se zastaví, když fronta dosáhne tohoto násobku jejího průměru
export const ARMY_DETOUR_STEPS = 24;      // Jak dlouhou oklikou (v buňkách) armáda obteče překážku; delší = zeď
export const ARMY_OBSTACLE_DEPTH = 8;     // Jak hluboko do překážky smí střed armády (základna má 6x6)
export const ARMY_BLOCKED_AFTER = 3;      // Po kolika sekundách bez pohybu armáda u překážky zastaví
export const ARMY_ENGAGE_RANGE = 3;       // Do nepřítele takhle blízko se armáda na místě pustí sama, pokud nedrží pozici

// === BOJ PODLE DÉLKY FRONTY (v233, taktika od v237) ===
export const COMBAT_DAMAGE_PER_CONTACT = 0.25; // Ztráta jednotek za sekundu na jednu dotykovou hranu
export const COMBAT_MASS_EXPONENT = 0.5;       // 0 = ztráty 1:1, vyšší = větší armáda ztrácí méně
export const COMBAT_BONUS_CAP = 2;             // Všechny výhody mezi dvěma armádami dohromady nejvýš dvojnásobek
export const FLANK_LOSS = 1.5;                 // Kolikrát víc ztrácí armáda napadená z boku...
export const FLANK_ANGLE = 75;                 // ...druhou armádou, která tlačí aspoň o tolik stupňů jinudy
export const FLANK_FULL_SHARE = 0.33;          // Plný účinek má útok z boku od třetiny síly napadené armády
export const DIG_MAX = 0.25;                   // Zakopaná armáda má čelně nejvýš o tolik menší ztráty
export const DIG_PER_SECOND = 0.03;            // Jak rychle se na povel Stát zakopává
export const DISENGAGE_SPEED = 0.7;            // Kdo se odpoutává z boje, jde pomaleji

// === KOLIK VOJÁKŮ UŽIVÍ ÚZEMÍ (v240) ===
// Kdo jich má víc, platí za další o polovinu víc. S odmocninou plochy: dvojnásobek země uživí jen o 41 % víc.
export const SUPPLY_BASE = 100, SUPPLY_PER_LAND = 5; // SUPPLY_BASE = Infinity strop vypne
export const SUPPLY_PER_VILLAGE = 3;     // Vesnice uživí pár vojáků navíc, proto má smysl ji soupeři vzít

// === KRAJINA (v238) === rozměry v políčkách
export const PLAZA_RADIUS = 42;           // Otevřená pláň uprostřed mapy, odkud vybíhají hřebeny
export const RIDGE_THICKNESS = 6;         // Poloviční tloušťka hřebenu
export const RIDGE_BEND = 18;             // O kolik se hřeben smí vlnit do stran
export const PASS_NARROW = 16, PASS_WIDE = 26; // Šířka průsmyků, armáda se 400 vojáky je široká 16
export const FOREST_SHARE = 0.18, SWAMP_SHARE = 0.07; // Díl volné plochy (před zarovnáním okrajů)
export const TERRAIN_BASE_CLEAR = 38;     // Tak daleko od základen není les ani bažina
export const REGION_MIN_CELLS = 80;       // Menší lesíky a kaluže zmizí
export const FOREST_COVER = 0.4;          // O kolik menší ztráty má armáda, která stojí v lese
export const FOREST_COVER_AFTER = 3;      // Po kolika sekundách stání ji les kryje
export const FOREST_HIDE_SHARE = 0.8;     // Když v něm stojí aspoň takový díl armády, soupeř ji nevidí...
export const FOREST_SIGHT = 6;            // ...dokud se k ní nepřiblíží na tolik políček
export const SWAMP_LOSS = 0.25;           // O kolik víc ztrácí armáda, která celá stojí v bažině
export const SWAMP_SMALL_ARMY = 150, SWAMP_LARGE_ARMY = 800;     // Malý oddíl projde bažinou líp...
export const SWAMP_SPEED_SMALL = 0.75, SWAMP_SPEED_LARGE = 0.4;  // ...než velká armáda

// === ZÁPAS (v236) === časy jsou v sekundách. Všechna čísla jsou výchozí návrh k ladění.
export const MATCH_POINTS_FROM = 180;     // Od kdy krystalová místa dávají body
export const MATCH_DOUBLE_FROM = 900;     // Od kdy se body počítají dvojnásobně
export const MATCH_TRIPLE_FROM = 1200;    // Od kdy se body počítají trojnásobně
export const MATCH_END = 1500;            // Konec zápasu, vyhrává víc bodů
export const MATCH_POINTS_TO_WIN = 750;
export const MATCH_POINT_INTERVAL = 3;    // Jak často místo (a největší území) přidá bod

export const SITE_CLEAR_RADIUS = 15;      // Kolem místa nejsou budovy ani les
export const SITE_REVEAL_RADIUS = 6;      // Kolik z okolí místa vidí od začátku všichni
export const SITE_CAPTURE_TIME = 5;       // Jak dlouho musí armáda u místa stát sama
export const SITE_MIN_UNITS = 5;          // Menší oddíl místo ani základnu nezabere

export const BASE_SIEGE_FROM = 180;       // Dřív základna padnout nemůže
export const BASE_SIEGE_TIME = 20;        // Jak dlouho musí nepřítel stát u základny bez obránce
export const BASE_LOOT = 0.5;             // Jaký díl zlata poraženého dostane dobyvatel
export const GARRISON_RANGE = 10;         // Jak blízko základny musí nepřítel být, aby vyběhla posádka
export const GARRISON_RATIO = 1.5;        // Kolik obránců vyběhne na jednoho útočníka
export const HOME_RETURN_TIME = 3;        // Za jak dlouho se armáda doma vrátí do zásoby

// === VZÁCNÉ DOLY (v236) ===
export const MINE_COUNT = 60, MINE_SAFE_PER_BASE = 5, MINE_RICH_COUNT = 6;
export const MINE_BASE_PRICE = 100;       // Cena prvního dolu...
export const MINE_PRICE_STEP = 25;        // ...a o kolik ji zvedne každý další vlastněný
export const MINE_CAPTURE_PRICE = 50;     // Přebrat cizí důl stojí vždycky stejně
export const VILLAGE_COUNT = 350, LIBRARY_COUNT = 100;
export const VILLAGE_PRICE_STEP = 10;    // O kolik zdraží další vesnice s každou, kterou hráč má (v240)

// === STRÁŽCI (v240) === kolik vojáků hlídá co na začátku zápasu, 0 = nikdo
export const GUARDS_SITE = 25, GUARDS_CENTRE = 40, GUARDS_RICH_MINE = 15;

// === ZLATÁ ŽÍLA (v240) === časy jsou v sekundách
export const VEIN_FIRST = 270, VEIN_INTERVAL = 240; // kdy se otevře první a po jaké době další
export const VEIN_WARNING = 90;           // Jak dlouho předem je na mapě vidět
export const VEIN_TIME = 90;              // Jak dlouho je otevřená
export const VEIN_GOLD = 1000, VEIN_GROWTH = 500; // Zlato v jedné žíle a o kolik ho je příště víc, 0 = žádné žíly
export const VEIN_RATE = 25;              // Kolik zlata za sekundu armáda těží
export const VEIN_REACH = 3;

// === STOPA ARMÁD (v236) ===
export const LAND_BASE_RADIUS = 12;       // Obarvené okolí základny na začátku
export const LAND_MIN_UNITS = 30;         // Menší armáda nebarví
export const LAND_REPAINT_TIME = 2;       // Jak dlouho musí armáda stát na cizím políčku
export const LAND_CHECK_INTERVAL = 2;     // Jak často se kontroluje spojení se základnou

// === SÍŤOVÁ HRA (v239) === časy jsou v sekundách
export const NET_RATE = 4;                // Kolikrát za sekundu posílá hostitel stav hry
export const NET_DELAY = 0.4;             // O kolik pozadu ho ostatní ukazují, aby byl pohyb plynulý
export const NET_FULL_INTERVAL = 10;      // Jak často posílá celé území a majitele všech budov
export const NET_START_WAIT = 20;         // Nejdéle tak dlouho se čeká, až se všem načte mapa
export const NET_SILENCE = 5;             // Po jak dlouhém tichu se hráč dozví, že hostitel neodpovídá
export const NET_LEAVE_TIME = 30;         // Kdo se do té doby nevrátí, ten prohrál

// === MULTIPLAYER N-HRÁČŮ KLÍČE ===
export const MAX_PLAYERS = 4;

// v240: Základna měří 6 políček, takže všechny mají ke krajům mapy přesně 50. Dřív měl hráč vlevo nahoře o 6 víc.
const BASE_NEAR = 50, BASE_FAR = GRID_SIZE - 50 - 6;
export const BASE_POSITIONS = [
    { x: BASE_NEAR, y: BASE_NEAR }, // Hráč 1: Levý Horní
    { x: BASE_FAR, y: BASE_FAR },   // Hráč 2: Pravý Dolní
    { x: BASE_FAR, y: BASE_NEAR },  // Hráč 3: Pravý Horní
    { x: BASE_NEAR, y: BASE_FAR }   // Hráč 4: Levý Dolní
];

export const PLAYER_COLORS = [
    { name: "Hráč 1", color: '#03A9F4', baseColor: '#29B6F6', borderColor: '#81D4FA' }, // Modrá
    { name: "Hráč 2", color: '#b71c1c', baseColor: '#d32f2f', borderColor: '#ef5350' }, // Červená
    { name: "Hráč 3", color: '#8e24aa', baseColor: '#ab47bc', borderColor: '#ce93d8' }, // Fialová
    { name: "Hráč 4", color: '#fbc02d', baseColor: '#fdd835', borderColor: '#fff59d' }  // Žlutá
];

// --- DĚLNÍCI (WORKERS) KONFIGURACE ---
export const WORKER_SPEED = 2.0; // Rychlost dělníků (buňky za sekundu)
export const WORKER_SIZE_RATIO = 0.5; // Velikost dělníka (násobek CELL_SIZE)
export const WORKER_PULSE_SPEED = 0.15; // Rychlost pulzování barvy
export const WORKER_PROXIMITY_RADIUS = 2.5; // Vzdálenost pro aktivaci dolu (v buňkách)
export const WORKER_PULSE_COLOR_GOLD = 'rgba(255, 215, 0, 0.8)'; // Žlutá pro zlato

export const CELL_COLORS = {
    'hidden': '#111',
    'none': '#3d9440',
    'expanding': '#336e35',
    'owned-land': '#3d9440',
    'owned_base': '#5aab5d', 'owned_village': '#5aab5d', 'owned_mine': '#5aab5d', 'owned_crystal_mine': '#5aab5d',
    'owned_ancient_library': '#5aab5d', 'owned_trading_post': '#5aab5d', 'owned_barracks': '#5aab5d', 'owned_watchtower': '#5aab5d',
    'visible_mine': '#795548',
    'visible_village': '#03A9F4',
    'visible_crystal_mine': '#4dd0e1',
    'visible_ancient_library': '#673ab7',
    'visible_trading_post': '#ff9800',
    'forest': '#1b5e20',
    'road': '#a1887f',
    'swamp': '#54707a',
    'rock': '#8a8178',
    'hidden_rock': '#34312e'
};

export const STRUCTURE_ICONS = {
    base: '🏡', crystal_site: '💎', village: '🏘️', mine: '⛏️', crystal_mine: '💎',
    ancient_library: '📚', trading_post: '⚖️', barracks: '⚔️', watchtower: '👁️'
};