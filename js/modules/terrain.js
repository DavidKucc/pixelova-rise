// js/modules/terrain.js
// Krajina zápasu (v238): hřebeny s průsmyky, souvislé lesy a bažiny. Celá mapa vznikne z jednoho
// čísla (seed) a po otočení o 90° je stejná, takže má každý hráč totéž.
// Počítá se jen sčítáním, násobením a odmocninou: každý prohlížeč tak ze stejného čísla dostane
// stejnou mapu (sinus nebo mocnina se mezi prohlížeči můžou lišit v posledních číslicích).
console.log('[DEBUG] terrain.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';

// Protějšek políčka x je MIRROR - x: základna 1 zabírá buňky 50-55, základna 2 buňky 344-349
export const MIRROR = C.GRID_SIZE - 1;
export const MIDDLE = MIRROR / 2;

const S = MIRROR + 1;
const { TERRAIN_NONE: NONE, TERRAIN_FOREST: FOREST, TERRAIN_SWAMP: SWAMP, TERRAIN_ROCK: ROCK } = G;

/** Otočení bodu o 90° kolem středu mapy. */
export function turn(p) {
    return { x: MIRROR - p.y, y: p.x };
}

function allTurns(p) {
    const second = turn(p), third = turn(second);
    return [p, second, third, turn(third)];
}

/** Generátor náhodných čísel 0-1, který ze stejného čísla vydá vždy stejnou řadu. */
export function createRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const near = (x, y, points, r) => points.some(p => (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) < r * r);

/**
 * Vygeneruje krajinu do G.terrain. Vrací středy krystalových míst a úzkých průsmyků.
 */
export function generateTerrain(seed) {
    const random = createRandom(seed);
    const map = new Uint8Array(S * S);

    // 1. Hřebeny: jedno zvlněné rameno od středové pláně k hornímu okraji, otočené čtyřikrát.
    //    Každé má dva průchody, v tom širším leží krystalové místo.
    const narrowAt = 74 + random() * 18, wideAt = 132 + Math.floor(random() * 25);
    raiseRidges(map, random, narrowAt, wideAt);
    const sites = [{ x: MIDDLE, y: MIDDLE }, ...allTurns({ x: MIDDLE, y: MIDDLE - wideAt })];
    const narrowPasses = allTurns(ridgePoint(narrowAt));
    const bases = allTurns({ x: 52.5, y: 52.5 });

    // 2. Lesy a bažiny ze dvou nezávislých vln, které se zprůměrují přes všechna čtyři otočení.
    //    Hranice je podíl plochy, ne pevné číslo: lesa je tak na každé mapě zhruba stejně.
    const open = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            const i = y * S + x;
            if (map[i] === NONE && !near(x, y, bases, C.TERRAIN_BASE_CLEAR) && !near(x, y, sites, C.SITE_CLEAR_RADIUS + 1)
                && !near(x, y, [sites[0]], C.PLAZA_RADIUS)) open[i] = 1;
        }
    }
    const forest = evenOut(noise(random, 48, 3)), swamp = evenOut(noise(random, 64, 2));
    const forestFrom = shareLimit(forest, open, C.FOREST_SHARE), swampFrom = shareLimit(swamp, open, C.SWAMP_SHARE);
    for (let i = 0; i < map.length; i++) {
        if (!open[i]) continue;
        if (forest[i] > forestFrom) map[i] = FOREST;
        else if (swamp[i] > swampFrom && !near(i % S, (i / S) | 0, narrowPasses, C.PASS_NARROW)) map[i] = SWAMP;
    }
    smooth(map, FOREST);
    smooth(map, SWAMP);
    dropSmall(map, FOREST);
    dropSmall(map, SWAMP);
    fillPockets(map);

    for (let y = 0; y < G.N; y++) {
        for (let x = 0; x < G.N; x++) {
            const type = map[y * S + x];
            const idx = y * G.N + x;
            G.terrain[idx] = type;
            G.solid[idx] = type === ROCK || G.structAt[idx] >= 0 ? 1 : 0;
        }
    }
    return { sites, narrowPasses };
}

// --- HŘEBENY ---
let ridgeKnots = [];

// Bod na ose horního ramene ve vzdálenosti r od středu
function ridgePoint(r) {
    let k = 1;
    while (k < ridgeKnots.length - 1 && r > ridgeKnots[k].r) k++;
    const a = ridgeKnots[k - 1], b = ridgeKnots[k];
    const t = Math.max(0, Math.min(1, (r - a.r) / (b.r - a.r)));
    return { x: MIDDLE + a.off + (b.off - a.off) * t * t * (3 - 2 * t), y: MIDDLE - r };
}

function raiseRidges(map, random, narrowAt, wideAt) {
    const bend = () => (random() - 0.5) * 2 * C.RIDGE_BEND;
    // U krystalového místa je rameno vždy uprostřed, aby to k němu měli oba sousedé stejně daleko
    ridgeKnots = [
        { r: C.PLAZA_RADIUS, off: 0 }, { r: narrowAt, off: bend() }, { r: (narrowAt + wideAt) / 2, off: bend() },
        { r: wideAt, off: 0 }, { r: (wideAt + MIDDLE) / 2, off: bend() }, { r: MIDDLE + 1, off: bend() }
    ];
    const isGap = (r) => Math.abs(r - narrowAt) < C.PASS_NARROW / 2 + C.RIDGE_THICKNESS
        || Math.abs(r - wideAt) < C.PASS_WIDE / 2 + C.RIDGE_THICKNESS;
    for (let r = C.PLAZA_RADIUS; r <= MIDDLE + 1; r += 0.5) {
        const radius = C.RIDGE_THICKNESS + (random() - 0.5) * 2;
        if (!isGap(r)) stampRock(map, ridgePoint(r), radius);
    }
    forEachOrbit(cells => {
        if (cells.some(i => map[i] === ROCK)) cells.forEach(i => { map[i] = ROCK; });
    });
}

function stampRock(map, p, radius) {
    for (let y = Math.max(0, Math.ceil(p.y - radius)); y <= Math.min(S - 1, p.y + radius); y++) {
        for (let x = Math.max(0, Math.ceil(p.x - radius)); x <= Math.min(S - 1, p.x + radius); x++) {
            if ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) <= radius * radius) map[y * S + x] = ROCK;
        }
    }
}

// --- VLNY PRO LESY A BAŽINY ---
function noise(random, period, octaves) {
    const out = new Float32Array(S * S);
    for (let o = 0, strength = 1; o < octaves; o++, strength *= 0.5, period /= 2) {
        const w = Math.ceil(S / period) + 2;
        const lattice = new Float32Array(w * w);
        for (let i = 0; i < lattice.length; i++) lattice[i] = random();
        for (let y = 0; y < S; y++) {
            const y0 = Math.floor(y / period), fy = y / period - y0, ty = fy * fy * (3 - 2 * fy);
            for (let x = 0; x < S; x++) {
                const x0 = Math.floor(x / period), fx = x / period - x0, tx = fx * fx * (3 - 2 * fx);
                const a = lattice[y0 * w + x0], b = lattice[y0 * w + x0 + 1];
                const c = lattice[(y0 + 1) * w + x0], d = lattice[(y0 + 1) * w + x0 + 1];
                out[y * S + x] += strength * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
            }
        }
    }
    return out;
}

/** Projde mapu po čtveřicích políček, která se kryjí po otočení o 90°. */
export function forEachOrbit(callback) {
    for (let y = 0; y < S / 2; y++) {
        for (let x = 0; x < S / 2; x++) callback(allTurns({ x, y }).map(p => p.y * S + p.x));
    }
}

function evenOut(field) {
    forEachOrbit(cells => {
        const mean = (field[cells[0]] + field[cells[1]] + field[cells[2]] + field[cells[3]]) / 4;
        cells.forEach(i => { field[i] = mean; });
    });
    return field;
}

// Hodnota, nad kterou leží daný podíl volné plochy
function shareLimit(field, open, share) {
    const values = field.filter((_, i) => open[i] === 1 && i % 5 === 0).sort();
    return values[Math.floor((1 - share) * (values.length - 1))];
}

// Zarovná okraje: políčko patří k porostu, když ho má většina okolí
function smooth(map, type) {
    for (let pass = 0; pass < 3; pass++) {
        const before = map.slice();
        for (let y = 1; y < S - 1; y++) {
            for (let x = 1; x < S - 1; x++) {
                const i = y * S + x;
                if (before[i] !== NONE && before[i] !== type) continue;
                let count = 0;
                for (let dy = -S; dy <= S; dy += S) for (let dx = -1; dx <= 1; dx++) if (before[i + dy + dx] === type) count++;
                map[i] = count >= 5 ? type : NONE;
            }
        }
    }
}

const queue = new Int32Array(S * S);

// Zaplaví souvislou oblast políček, kterým vyhoví accepts, a vrátí jejich počet (jsou v queue)
function flood(start, seen, accepts) {
    let head = 0, tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    while (head < tail) {
        const i = queue[head++], x = i % S;
        for (let k = 0; k < 4; k++) {
            if ((k === 0 && x === 0) || (k === 1 && x === S - 1)) continue;
            const next = i + (k === 0 ? -1 : k === 1 ? 1 : k === 2 ? -S : S);
            if (next < 0 || next >= S * S || seen[next] || !accepts(next)) continue;
            seen[next] = 1;
            queue[tail++] = next;
        }
    }
    return tail;
}

function dropSmall(map, type) {
    const seen = new Uint8Array(S * S);
    for (let i = 0; i < map.length; i++) {
        if (map[i] !== type || seen[i]) continue;
        const size = flood(i, seen, j => map[j] === type);
        if (size < C.REGION_MIN_CELLS) for (let k = 0; k < size; k++) map[queue[k]] = NONE;
    }
}

// Kam se od základny nedá dojít, tam je skála. Nic tak nikdy neleží na nedostupném místě.
function fillPockets(map) {
    const seen = new Uint8Array(S * S);
    flood(52 * S + 52, seen, j => map[j] !== ROCK);
    for (let i = 0; i < map.length; i++) if (!seen[i]) map[i] = ROCK;
}
