// Země: čí je které políčko, jak se rozrůstá, co je spojené s hradem a co z půdy plyne.
import * as C from './config.js';
import { S, random, isSoldier, castleOf } from './state.js';
import { N, terrain, land, linked, openCells, isGround, MEADOW, FOREST, WATER, ROCK, ORE, cell } from './map.js';

export const M = N / 2;                          // oblasti se počítají na mřížce 2×2 políčka
const nodeCost = new Float32Array(M * M);
const zone = new Int16Array(M * M), zoneKey = new Float32Array(M * M);   // které osadě uzel patří
let zoneTowns = [];

const BUCKET = 0.5, BUCKETS = Math.ceil(C.REACH_MAX / BUCKET) + 12;
const head = new Int32Array(BUCKETS), nextEntry = new Int32Array(M * M * 16), entryNode = new Int32Array(M * M * 16);

export function prepareLand() {
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
        let sum = 0, rock = 0;
        for (const i of [2 * y * N + 2 * x, 2 * y * N + 2 * x + 1, (2 * y + 1) * N + 2 * x, (2 * y + 1) * N + 2 * x + 1]) {
            if (terrain[i] === ROCK) rock++;
            sum += terrain[i] === WATER ? C.WATER_PRICE : 1;
        }
        nodeCost[y * M + x] = rock > 1 ? 0 : sum / 4;
    }
}

// Osm sousedů a osm tahů jezdcem: dosah pak vychází skoro kulatý
const SIDES = [1, 0, 2, -1, 0, 2, 0, 1, 2, 0, -1, 2, 1, 1, 2.83, 1, -1, 2.83, -1, 1, 2.83, -1, -1, 2.83]; // dx, dy, délka
for (const [a, b] of [[1, 2], [2, 1]]) for (const s of [1, -1]) for (const t of [1, -1]) SIDES.push(a * s, b * t, 4.47);

// Rozlije dosah osad po mapě. Políčko dostane ta, která má k němu nejvíc dosahu nazbyt.
function spread(sources, outZone, outKey) {
    outZone.fill(-1); outKey.fill(C.REACH_MAX); head.fill(-1);
    let entries = 0;
    const put = (node, key) => { const b = (key / BUCKET) | 0; entryNode[entries] = node; nextEntry[entries] = head[b]; head[b] = entries++; };
    sources.forEach((town, k) => {
        if (town.owner < 0 || town.reach <= 0) return;
        const node = (cell(town.y) >> 1) * M + (cell(town.x) >> 1), key = C.REACH_MAX - town.reach;
        if (key < outKey[node]) { outKey[node] = key; outZone[node] = k; put(node, key); }
    });
    for (let b = 0; b < BUCKETS; b++) while (head[b] >= 0) {
        const entry = head[b], node = entryNode[entry], key = outKey[node];
        head[b] = nextEntry[entry];
        if (((key / BUCKET) | 0) !== b) continue; // mezitím se našla kratší cesta
        const x = node % M, y = (node / M) | 0;
        for (let s = 0; s < 48; s += 3) {
            const dx = SIDES[s], dy = SIDES[s + 1], length = SIDES[s + 2], nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= M || ny >= M) continue;
            const next = ny * M + nx;
            if (key + length * 0.5 >= outKey[next]) continue; // lepší už to být nemůže
            if (nodeCost[next] === 0 || (length > 4 && (nodeCost[(y + Math.trunc(dy / 2)) * M + x + Math.trunc(dx / 2)] === 0 || nodeCost[(y + dy - Math.trunc(dy / 2)) * M + x + dx - Math.trunc(dx / 2)] === 0))) continue;
            const k = key + length * (nodeCost[node] + nodeCost[next]) / 2;
            if (k >= outKey[next] || k >= C.REACH_MAX || entries >= entryNode.length) continue;
            outKey[next] = k; outZone[next] = outZone[node]; put(next, k);
        }
    }
}

// Pro každé políčko jeho uzel a pro každý uzel, čí má být (0 nikoho, jinak hráč + 1)
const nodeAt = Int32Array.from({ length: N * N }, (_, i) => ((i / N) >> 1) * M + ((i % N) >> 1)), wanted = new Uint8Array(M * M);
export function updateZones() {
    zoneTowns = S.towns.slice();
    spread(zoneTowns, zone, zoneKey);
    for (let n = 0; n < M * M; n++) wanted[n] = zone[n] < 0 ? 0 : zoneTowns[zone[n]].owner + 1;
    S.hasNewTowns = false;
}


const before = new Uint8Array(N * N);

/** Země se po krocích posouvá tam, kam dosahují osady. Rozhoduje stav před krokem, jinak by rostla rychleji doprava a dolů. */
export function growLand() {
    before.set(land);
    for (let i = 0; i < N * N; i++) {
        const want = wanted[nodeAt[i]];
        if (before[i] === want || terrain[i] === ROCK) continue;
        const x = i % N, a = x > 0 ? before[i - 1] : 0, b = x < N - 1 ? before[i + 1] : 0, c = i >= N ? before[i - N] : 0, d = i < N * N - N ? before[i + N] : 0;
        if (want === 0) { if ((a !== land[i] || b !== land[i] || c !== land[i] || d !== land[i]) && random() < 0.4) land[i] = 0; }
        else if ((a === want || b === want || c === want || d === want) && random() < 0.55) land[i] = want;
    }
}

/** Nová osada má hned pod sebou kousek vlastní země, z něj se pak rozroste. */
export function plantLand(town, r = 3) {
    for (let y = Math.floor(town.y - r); y <= town.y + r; y++) for (let x = Math.floor(town.x - r); x <= town.x + r; x++)
        if (x >= 0 && y >= 0 && x < N && y < N && Math.hypot(x - town.x, y - town.y) <= r && terrain[y * N + x] !== ROCK) land[y * N + x] = town.owner + 1;
}

const blocked = new Uint8Array(N * N), queue = new Int32Array(N * N);

const isNext = (n, own) => land[n] === own && linked[n] === 0 && blocked[n] === 0;
/** Co je spojené s hradem. Cizí oddíl, který na zemi stojí, spojení pod sebou přetrhne. */
export function linkLand() {
    blocked.fill(0); linked.fill(0);
    for (const q of S.squads) {
        if (!isSoldier(q) || q.units < 5 || q.inTown) continue;
        const r = C.BLOCK_REACH + 1;
        for (let y = Math.max(0, cell(q.y - r)); y <= Math.min(N - 1, q.y + r); y++) for (let x = Math.max(0, cell(q.x - r)); x <= Math.min(N - 1, q.x + r); x++)
            if (land[y * N + x] !== q.owner + 1 && Math.hypot(x - q.x, y - q.y) <= r) blocked[y * N + x] = 1;
    }
    for (const t of S.towns) { t.land = 0; t.soil = { meadow: 0, forest: 0, ore: 0 }; }
    for (const p of S.players) {
        const count = p.soil = { meadow: 0, forest: 0, ore: 0 };
        p.land = 0;
        const castle = castleOf(p.id);
        if (!castle) { p.share = 0; continue; }
        const own = p.id + 1;
        let tail = 0;
        for (let y = cell(castle.y - 4); y <= cell(castle.y + 4); y++) for (let x = cell(castle.x - 4); x <= cell(castle.x + 4); x++) {
            const i = y * N + x;
            if (land[i] === p.id + 1 && !linked[i]) { linked[i] = 1; queue[tail++] = i; }
        }
        for (let at = 0; at < tail; at++) {
            const i = queue[at], x = i % N, t = terrain[i];
            if (isGround(t)) {
                p.land++;
                const kind = t === FOREST ? 'forest' : t === ORE ? 'ore' : t === MEADOW ? 'meadow' : null, k = zone[nodeAt[i]];
                if (kind) count[kind]++;
                if (k >= 0) { zoneTowns[k].land++; if (kind) zoneTowns[k].soil[kind]++; }
            }
            if (x < N - 1 && isNext(i + 1, own)) { linked[i + 1] = 1; queue[tail++] = i + 1; }
            if (x > 0 && isNext(i - 1, own)) { linked[i - 1] = 1; queue[tail++] = i - 1; }
            if (i + N < N * N && isNext(i + N, own)) { linked[i + N] = 1; queue[tail++] = i + N; }
            if (i >= N && isNext(i - N, own)) { linked[i - N] = 1; queue[tail++] = i - N; }
        }
        p.share = p.land / openCells;
    }
    for (const t of S.towns) if (t.owner >= 0) {
        t.linked = t.isCastle;
        for (let y = -2; y <= 2 && !t.linked; y++) for (let x = -2; x <= 2; x++) if (linked[cell(t.y + y) * N + cell(t.x + x)]) { t.linked = true; break; }
    }
}

/** Slabá místa: o kolik země by hráč přišel navíc, kdyby mu osada padla (všechno, co visí jen na ní). */
export function findWeakSpots() {
    const edges = new Map();
    const join = (a, b) => { if (a !== b && a >= 0 && b >= 0 && zoneTowns[a].owner === zoneTowns[b].owner) { const key = a * 1024 + b; edges.set(key, (edges.get(key) || 0) + 1); } };
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
        const n = y * M + x;
        if (x < M - 1) join(zone[n], zone[n + 1]);
        if (y < M - 1) join(zone[n], zone[n + M]);
    }
    const near = zoneTowns.map(() => []);
    for (const [key, count] of edges) if (count > 1) { const a = (key / 1024) | 0, b = key % 1024; near[a].push(b); near[b].push(a); }
    zoneTowns.forEach((town, gone) => {
        town.near = near[gone].map(k => zoneTowns[k]);
        // Oddíl, který osadu dobývá, ji nejdřív odřízne. Ať se při tom neztratí, co na ní viselo.
        if (town.linked) town.linkedAt = S.time;
        else if (town.owner >= 0 && S.time - (town.linkedAt ?? -99) < 45) return;
        town.cuts = 0;
        if (town.owner < 0 || town.isCastle || !town.linked || near[gone].length < 2) return;
        const from = zoneTowns.findIndex(t => t.isCastle && t.owner === town.owner);
        if (from < 0) return;
        const seen = new Set([from, gone]), list = [from];
        for (let k = 0; k < list.length; k++) for (const n of near[list[k]]) if (!seen.has(n)) { seen.add(n); list.push(n); }
        zoneTowns.forEach((t, k) => { if (t.owner === town.owner && t.linked && !seen.has(k)) town.cuts += t.land; });
    });
}

const tryZone = new Int16Array(M * M), tryKey = new Float32Array(M * M);
/** Co by hráč získal, kdyby na místě založil osadu: { gain, soil, joins, mask } (mask = uzly 2×2, které by přibyly). */
export function previewTown(owner, x, y, isKnown = () => true) {
    const planned = S.wagons.filter(w => w.owner === owner).map(w => ({ owner, x: w.tx, y: w.ty, reach: C.TOWN_REACH, planned: true }));
    const grown = S.towns.map(t => t.owner === owner ? { ...t, reach: Math.max(t.reach, t.isCastle ? C.CASTLE_REACH : C.TOWN_REACH) } : t);
    const all = [...grown, ...planned, { owner, x, y, reach: C.TOWN_REACH }], own = all.length - 1;
    spread(all, tryZone, tryKey);
    const mask = new Uint8Array(M * M), soil = { meadow: 0, forest: 0, ore: 0 };
    let gain = 0, unknown = 0, joins = false; // co hráč ještě neviděl, to mu náhled neprozradí
    for (let ny = 0; ny < M; ny++) for (let nx = 0; nx < M; nx++) {
        const n = ny * M + nx;
        if (tryZone[n] !== own) continue;
        const isDark = !isKnown(2 * nx, 2 * ny);
        if (!joins) for (const s of [n + 1, n - 1, n + M, n - M]) { const k = tryZone[s]; if (k >= 0 && k !== own && all[k].owner === owner) joins = true; }
        for (const i of [2 * ny * N + 2 * nx, 2 * ny * N + 2 * nx + 1, (2 * ny + 1) * N + 2 * nx, (2 * ny + 1) * N + 2 * nx + 1]) {
            if (isDark) { unknown++; mask[n] = 1; continue; }
            if (land[i] === owner + 1 || !isGround(terrain[i])) continue;
            gain++;
            mask[n] = 1;
            if (terrain[i] === FOREST) soil.forest++; else if (terrain[i] === ORE) soil.ore++; else if (terrain[i] === MEADOW) soil.meadow++;
        }
    }
    return { gain, unknown, soil, joins, mask, places: S.places.filter(p => p.owner !== owner && mask[(p.y >> 1) * M + (p.x >> 1)]) };
}
