// js/modules/world.js
// Rozmístění mapy pro zápas (v236): všechno se klade souměrně, takže každý hráč má stejně daleko
// ke stejným věcem. Doly jsou vzácné a krystalových míst je pět.
// v238: Celý svět vznikne z jednoho čísla (seed), i s krajinou z terrain.js. Žádný Math.random,
// sinus ani hypot: ze stejného čísla musí mít každý prohlížeč stejnou mapu.
console.log('[DEBUG] world.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { createStructure, isAreaClear } from './utils.js?v=240';
import { MIRROR, MIDDLE, generateTerrain, createRandom } from './terrain.js?v=240';
import { preparePaths } from './paths.js?v=240';
import { placeGuards } from './guards.js?v=240';
import { planVeins } from './vein.js?v=240';

const BASE_CENTRE = 52.5;

function distance(a, b) {
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
}

// Všechna souměrná umístění čtverce o straně size: 2 hráči = pootočení o 180°, víc hráčů = po 90°
function orbit(x, y, size, folds) {
    const places = [];
    for (let i = 0; i < 4; i++) {
        if (folds === 4 || i % 2 === 0) places.push({ x, y });
        [x, y] = [MIRROR - y - (size - 1), x];
    }
    return places;
}

function centreOf(place, size) {
    return { x: place.x + (size - 1) / 2, y: place.y + (size - 1) / 2 };
}

// K budově se musí vejít armáda, takže kolem ní nesmí být skála
function hasRockAround(place, size, margin) {
    for (let y = place.y - margin; y < place.y + size + margin; y++) {
        for (let x = place.x - margin; x < place.x + size + margin; x++) {
            if (G.inBounds(x, y) && G.terrain[y * G.N + x] === G.TERRAIN_ROCK) return true;
        }
    }
    return false;
}

/**
 * Položí jednu souměrnou skupinu budov. pick() vrací náhodný levý horní roh, accepts(střed) rozhodne.
 * Vrací středy položených budov, nebo null, když se nenašlo místo.
 */
function placeGroup(type, size, folds, makeData, pick, accepts) {
    for (let attempt = 0; attempt < 600; attempt++) {
        const start = pick();
        const places = orbit(start.x, start.y, size, folds);
        // Okraj jedné buňky, aby se mezi budovami dalo projít
        if (!places.every(p => isAreaClear(p.x - 1, p.y - 1, size + 2, size + 2) && !hasRockAround(p, size, 3))) continue;
        const centres = places.map(p => centreOf(p, size));
        if (centres.some((a, i) => centres.some((b, j) => j > i && distance(a, b) < size + 2))) continue;
        if (!centres.every(accepts)) continue;
        places.forEach(p => createStructure(type, p.x, p.y, size, size, makeData(), null));
        return centres;
    }
    return null;
}

export function generateMatchWorld(playerCount, seed) {
    const folds = playerCount > 2 ? 4 : 2;
    const bases = orbit(50, 50, 6, folds).map(p => centreOf(p, 6));
    const { sites, narrowPasses } = generateTerrain(seed);
    preparePaths();
    const random = createRandom(seed + 1);
    const anywhere = (size) => () => ({
        x: 3 + Math.floor(random() * (C.GRID_SIZE - 5 - size)),
        y: 3 + Math.floor(random() * (C.GRID_SIZE - 5 - size))
    });

    // 1. Krystalová místa: střed mapy a čtyři širší průsmyky, ke každému mají sousedé stejně daleko
    sites.forEach((s, i) => createStructure('crystal_site', s.x - 1.5, s.y - 1.5, 4, 4, { name: i === 0 ? 'Středové krystalové místo' : 'Krystalové místo', centre: i === 0 }, null));
    const clearOfSites = (c) => sites.every(s => distance(c, s) > C.SITE_CLEAR_RADIUS)
        && narrowPasses.every(p => distance(c, p) > C.PASS_NARROW); // budova by průsmyk zúžila

    // 2. Doly
    const mines = [];
    const addMines = (count, makeData, pick, accepts, spacing) => {
        for (let placed = 0; placed + folds <= count;) {
            const centres = placeGroup('mine', 2, folds, makeData, pick, c => accepts(c) && mines.every(m => distance(m, c) >= spacing));
            if (!centres) { spacing *= 0.8; if (spacing < 3) return; continue; }
            mines.push(...centres);
            placed += centres.length;
        }
    };
    const plainMine = () => ({ name: 'Důl', income: 5, cost: C.MINE_BASE_PRICE });
    const richMine = () => ({ name: 'Bohatý důl', income: 10, cost: C.MINE_BASE_PRICE, rich: true });

    const safeCount = C.MINE_SAFE_PER_BASE * folds;
    addMines(safeCount, plainMine, () => {
        for (;;) {
            const x = Math.floor(random() * 67) - 33, y = Math.floor(random() * 67) - 33, d2 = x * x + y * y;
            if (d2 >= 13 * 13 && d2 <= 33 * 33) return { x: Math.floor(BASE_CENTRE) + x, y: Math.floor(BASE_CENTRE) + y };
        }
    }, () => true, 9);

    const contested = (c) => clearOfSites(c) && bases.every(b => distance(b, c) > 48);
    // Bohaté doly jen tam, kam to mají soupeři podobně daleko
    const midway = (c) => {
        const d = bases.map(b => distance(b, c)).sort((a, b) => a - b);
        return contested(c) && d[1] - d[0] < 45;
    };
    const richCount = Math.max(1, Math.round(C.MINE_RICH_COUNT / folds)) * folds;
    addMines(richCount, richMine, anywhere(2), midway, 45);
    addMines(C.MINE_COUNT - safeCount - richCount, plainMine, anywhere(2), contested, 26);

    // 3. Vesnice a knihovny ve stejném počtu jako dřív, jen souměrně
    const elsewhere = (c) => clearOfSites(c) && bases.every(b => distance(b, c) > 9);
    for (let i = 0; i < Math.round(C.VILLAGE_COUNT / folds); i++) {
        placeGroup('village', 3, folds, () => ({ name: 'Vesnice', unit_bonus: 7, cost: 75 }), anywhere(3), elsewhere);
    }
    for (let i = 0; i < Math.round(C.LIBRARY_COUNT / folds); i++) {
        placeGroup('ancient_library', 4, folds, () => ({ name: 'Prastará knihovna', reveal_radius: 15, cost: 250 }), anywhere(4), elsewhere);
    }
    placeGuards();

    // 4. Zlaté žíly: dva hráči to mají stejně daleko na úhlopříčku mezi základnami,
    //    čtyři do úzkých průsmyků nebo na okraj středové pláně
    const isRoomy = (c) => isAreaClear(c.x - 2, c.y - 2, 5, 5) && !hasRockAround(c, 1, 5) && sites.every(s => distance(c, s) > 24);
    planVeins(() => {
        for (let attempt = 0; attempt < 200; attempt++) {
            let start;
            if (folds === 2) {
                const t = 45 + Math.floor(random() * 106);
                start = { x: Math.floor(MIDDLE) + t, y: Math.ceil(MIDDLE) - t };
            } else {
                const pass = narrowPasses[0];
                start = random() < 0.5 ? { x: Math.round(pass.x), y: Math.round(pass.y) } : { x: Math.floor(MIDDLE), y: Math.ceil(MIDDLE) - 34 };
            }
            const places = orbit(start.x, start.y, 1, folds);
            if (places.every(isRoomy)) return places;
        }
        return null;
    });
}

/** Otisk mapy (v239): hráči v síti si podle něj ověří, že mají každý stejnou. */
export function worldHash() {
    let hash = 2166136261;
    const add = (value) => { hash = Math.imul(hash ^ value, 16777619); };
    for (let i = 0; i < G.terrain.length; i++) add(G.terrain[i] * 8192 + G.structAt[i] + 1);
    G.forEachStructure(struct => add(struct.type.replace('owned_', '').length * 2 + (struct.data.rich ? 1 : 0)));
    return hash >>> 0;
}
