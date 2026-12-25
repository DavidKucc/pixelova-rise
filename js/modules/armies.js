// js/modules/armies.js
// Armáda = skutečné obsazení buněk mapy. Každá expedice má střed (exp.x, exp.y) a z něj se
// rozlévá do N volných buněk. Buňku s budovou nebo cizí armádou zabrat nejde, takže se dvě
// armády do sebe nikdy nevnoří - opřou se o sebe a rozlijí se podél linie dotyku.
console.log('[DEBUG] armies.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { gameState } from './state.js?v=240';
import { isRockNear, isRockBetween } from './paths.js?v=240';
import { createRandom, forEachOrbit } from './terrain.js?v=240';

const N = G.N;
const armies = [];       // handle -> exp (nebo null)
const freeHandles = [];
let stepCounter = 0;

// Pracovní paměť rozlévání (bez alokací v každém kroku)
const stamp = new Uint32Array(N * N);
let stampValue = 0;
const heapKey = new Float32Array(N * N);
const heapIdx = new Int32Array(N * N);
let heapSize = 0;

const walked = new Uint16Array(N * N); // kolik kroků od středu armáda na buňku došla

// Pevný šum okraje - blob není dokonalý kruh a při pohybu se přelévá
// (v239: u všech hráčů stejný, ať v síťové hře vidí stejně tvarované armády; v240: a stejný
// i na všech čtyřech stranách mapy, jinak by armáda na jedné z nich vycházela natrvalo širší)
const edgeNoise = new Float32Array(N * N);
const random = createRandom(1);
forEachOrbit(cells => {
    const value = random();
    for (const i of cells) edgeNoise[i] = value;
});

function heapPush(key, idx) {
    let i = heapSize++;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heapKey[parent] <= key) break;
        heapKey[i] = heapKey[parent];
        heapIdx[i] = heapIdx[parent];
        i = parent;
    }
    heapKey[i] = key;
    heapIdx[i] = idx;
}

function heapPop() {
    const top = heapIdx[0];
    heapSize--;
    if (heapSize > 0) {
        const key = heapKey[heapSize];
        const idx = heapIdx[heapSize];
        let i = 0;
        while (true) {
            let child = 2 * i + 1;
            if (child >= heapSize) break;
            if (child + 1 < heapSize && heapKey[child + 1] < heapKey[child]) child++;
            if (heapKey[child] >= key) break;
            heapKey[i] = heapKey[child];
            heapIdx[i] = heapIdx[child];
            i = child;
        }
        heapKey[i] = key;
        heapIdx[i] = idx;
    }
    return top;
}

export function resetArmies() {
    armies.length = 0;
    freeHandles.length = 0;
    G.armyOwner.fill(0);
    G.armyAt.fill(-1);
}

export function getArmyByHandle(h) {
    return h >= 0 ? (armies[h] || null) : null;
}

export function getArmyAt(x, y) {
    if (!G.inBounds(x, y)) return null;
    return getArmyByHandle(G.armyAt[y * N + x]);
}

export function allArmies() {
    return armies;
}

export function cellsForUnits(units) {
    return Math.max(1, Math.min(C.ARMY_MAX_CELLS, Math.ceil(units * C.ARMY_CELLS_PER_UNIT)));
}

// Poloměr blobu v buňkách (pro výběr rámečkem a aktivaci dolů blízkostí)
export function armyRadius(exp) {
    const count = exp.cells ? exp.cells.length : cellsForUnits(exp.unitsLeft);
    return Math.sqrt(count / Math.PI);
}

// Stojí armáda u budovy? (doly, krystalová místa, obléhání základny)
export function isArmyNear(exp, struct) {
    if (exp.x === undefined) return false;
    const { x: cx, y: cy } = G.centreOf(struct);
    const dist = Math.hypot(exp.x - cx, exp.y - cy);
    return dist <= armyRadius(exp) + C.WORKER_PROXIMITY_RADIUS + Math.max(struct.w, struct.h) / 2
        && !isRockBetween(exp.x, exp.y, cx, cy); // v238: přes hřeben se na důl nedosáhne
}

function register(exp, playerId) {
    const h = freeHandles.length > 0 ? freeHandles.pop() : armies.length;
    armies[h] = exp;
    exp.handle = h;
    exp.ownerId = playerId;
    exp.cells = [];
    exp.contacts = []; // s kým se dotýká: { enemy, edges, dx, dy }
    exp.contactN = 0;
    exp.contactNX = 0;
    exp.contactNY = 0;
    exp.inForest = 0;  // jaký díl armády stojí v lese...
    exp.inSwamp = 0;   // ...a v bažině
}

function releaseCells(exp) {
    const cells = exp.cells;
    for (let i = 0; i < cells.length; i++) {
        const idx = cells[i];
        if (G.armyAt[idx] === exp.handle) {
            G.armyAt[idx] = -1;
            G.armyOwner[idx] = 0;
        }
    }
    cells.length = 0;
}

function unregister(exp) {
    releaseCells(exp);
    armies[exp.handle] = null;
    freeHandles.push(exp.handle);
    exp.handle = undefined;
}

function isFree(idx) {
    return G.solid[idx] === 0 && G.armyAt[idx] < 0;
}

// Nejbližší volná buňka ke středu (střed může ležet na budově nebo v cizí armádě)
function findSeed(cx, cy) {
    const sx = G.cellOf(cx), sy = G.cellOf(cy);
    if (isFree(sy * N + sx)) return sy * N + sx;

    let best = -1, bestD = Infinity;
    for (let r = 1; r <= 14; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; // jen obvod čtverce
                const x = sx + dx, y = sy + dy;
                if (!G.inBounds(x, y)) continue;
                const idx = y * N + x;
                if (!isFree(idx)) continue;
                const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                if (d < bestD) { bestD = d; best = idx; }
            }
        }
        if (best >= 0 && bestD <= r * r) return best;
    }
    return best;
}

// === POHYB JEN TAM, KAM SE DÁ DOJÍT (v235) ===
// exp.anchor = poslední průchozí buňka, na které armáda opravdu byla. Střed armády smí překročit
// malou budovu, ale nikdy se nesmí dostat na místo, kam od kotvy nevede krátká cesta.
// Bez toho armáda prošla zdí libovolné tloušťky i obráncem v úzkém průchodu.
const nearStamp = new Uint32Array(N * N);
const nearQueue = new Int32Array(4 * C.ARMY_DETOUR_STEPS * C.ARMY_DETOUR_STEPS + 16);
let nearStampValue = 0;
let nearCount = 0;

function cellIndex(x, y) {
    return G.cellOf(y) * N + G.cellOf(x);
}

function isForeign(idx, code) {
    return G.armyOwner[idx] !== 0 && G.armyOwner[idx] !== code;
}

// Vlastními armádami se projít dá, jinak by se nemohly sloučit
function isWalkable(idx, code) {
    return G.solid[idx] === 0 && !isForeign(idx, code);
}

// Naplní nearQueue buňkami, kam se ze startu dojde nejvýš ARMY_DETOUR_STEPS kroky
function exploreFrom(startIdx, code) {
    nearStampValue++;
    nearCount = 0;
    nearStamp[startIdx] = nearStampValue;
    nearQueue[nearCount++] = startIdx;
    let head = 0;
    for (let stepNo = 0; stepNo < C.ARMY_DETOUR_STEPS && head < nearCount; stepNo++) {
        const levelEnd = nearCount;
        while (head < levelEnd) {
            const idx = nearQueue[head++];
            const x = idx % N, y = (idx / N) | 0;
            for (let k = 0; k < 4; k++) {
                const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
                const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
                if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
                const nIdx = ny * N + nx;
                if (nearStamp[nIdx] === nearStampValue || !isWalkable(nIdx, code)) continue;
                nearStamp[nIdx] = nearStampValue;
                nearQueue[nearCount++] = nIdx;
            }
        }
    }
}

// Ze všech buněk v nearQueue ta nejbližší k bodu, která splňuje podmínku
function nearestExplored(cx, cy, accepts) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < nearCount; i++) {
        const idx = nearQueue[i];
        const dx = idx % N - cx, dy = ((idx / N) | 0) - cy;
        const d = dx * dx + dy * dy;
        if (d < bestD && accepts(idx)) { bestD = d; best = idx; }
    }
    return best;
}

function canStepTo(exp, to) {
    if (exp.anchor === undefined) return true; // ještě nestojí na mapě, teprve vychází ze základny

    const from = cellIndex(exp.x, exp.y);
    if (from === to) return true;

    const code = G.playerCode(exp.ownerId);
    if (isForeign(to, code)) return isForeign(from, code);
    if (G.terrain[to] === G.TERRAIN_ROCK) return false;

    if (G.solid[to] === 0 && isWalkable(from, code)) {
        // Krok po volné mapě. Šikmo jen tehdy, když aspoň jedna strana rohu není zastavěná.
        const fx = from % N, fy = (from / N) | 0, tx = to % N, ty = (to / N) | 0;
        const steps = Math.abs(tx - fx) + Math.abs(ty - fy);
        if (steps === 1) return true;
        if (steps === 2 && fx !== tx && fy !== ty &&
            (isWalkable(fy * N + tx, code) || isWalkable(ty * N + fx, code))) return true;
    }

    exploreFrom(exp.anchor, code);
    if (G.solid[to] === 0) return nearStamp[to] === nearStampValue;

    // Do budovy jen tak hluboko, aby armáda pořád stála hned vedle ní
    const tx = to % N, ty = (to / N) | 0;
    const edge = nearestExplored(tx, ty, () => true);
    return Math.hypot(edge % N - tx, ((edge / N) | 0) - ty) <= C.ARMY_OBSTACLE_DEPTH;
}

/**
 * Posune střed armády na [x, y], pokud se tam dá dojít. Vrací, jestli se to povedlo.
 */
export function moveArmyTo(exp, x, y) {
    const to = cellIndex(x, y);
    if (!canStepTo(exp, to)) return false;
    exp.x = x;
    exp.y = y;
    if (exp.anchor !== undefined && isWalkable(to, G.playerCode(exp.ownerId))) exp.anchor = to;
    return true;
}

/** Postaví armádu tam, kde ji hlásí hostitel síťové hry. Jestli tam smí, prověřil už on. */
export function placeArmy(exp, x, y) {
    exp.x = x;
    exp.y = y;
    const at = cellIndex(x, y);
    if (isWalkable(at, G.playerCode(exp.ownerId))) exp.anchor = at;
}

// Buňka, ze které se armáda rozlije
function pickSeed(exp, cx, cy, code) {
    const centre = cellIndex(cx, cy);
    if (isFree(centre)) {
        if (exp.anchor === undefined) exp.anchor = centre;
        return centre;
    }
    if (exp.anchor === undefined) {
        // Právě vychází ze základny: kotvou je nejbližší místo venku
        const seed = findSeed(cx, cy);
        if (seed >= 0) exp.anchor = seed;
        return seed;
    }

    // Střed je v budově nebo ve vlastní armádě: jen místa, kam armáda od kotvy dojde
    exploreFrom(exp.anchor, code);
    exp.anchor = nearestExplored(cx, cy, () => true);
    const seed = nearestExplored(cx, cy, isFree);
    if (seed >= 0) return seed;
    return exp.seed !== undefined && isFree(exp.seed) ? exp.seed : findSeed(cx, cy);
}

// v240: Strážci se rozestaví kolem budovy dokola. Rozlití z jednoho místa by je postavilo vždy
// na stejnou stranu, takže by je někdo měl před sebou a jeho soupeř až za rohem.
function surround(struct, cx, cy) {
    for (let y = struct.y - 1; y <= struct.y + struct.h; y++) {
        for (let x = struct.x - 1; x <= struct.x + struct.w; x++) {
            const idx = y * N + x;
            if (!G.inBounds(x, y) || !isFree(idx)) continue;
            stamp[idx] = stampValue;
            walked[idx] = 0;
            heapPush(((x - cx) * (x - cx) + (y - cy) * (y - cy)) * (1 + C.ARMY_EDGE_NOISE * edgeNoise[idx]), idx);
        }
    }
}

function flood(exp) {
    releaseCells(exp);
    if (exp.unitsLeft <= 0) return;

    const want = cellsForUnits(exp.unitsLeft);
    const cx = exp.x, cy = exp.y;
    const code = G.playerCode(exp.ownerId);
    const seed = exp.post === undefined ? pickSeed(exp, cx, cy, code) : cellIndex(cx, cy);
    exp.seed = seed < 0 ? undefined : seed;
    if (seed < 0) return;

    stampValue++;
    heapSize = 0;
    if (exp.post === undefined) {
        stamp[seed] = stampValue;
        walked[seed] = 0;
        heapPush(0, seed);
    } else surround(gameState.structures.get(exp.post), cx, cy);
    const seedX = seed % N, seedY = (seed / N) | 0;
    const byRock = isRockNear(seedX, seedY, 2 * Math.sqrt(want / Math.PI) + 4);
    let forest = 0, swamp = 0;

    const cells = exp.cells;
    while (heapSize > 0 && cells.length < want) {
        const idx = heapPop();
        G.armyAt[idx] = exp.handle;
        G.armyOwner[idx] = code;
        cells.push(idx);
        if (G.terrain[idx] === G.TERRAIN_FOREST) forest++;
        else if (G.terrain[idx] === G.TERRAIN_SWAMP) swamp++;

        const x = idx % N, y = (idx / N) | 0;
        const steps = walked[idx] + 1;
        for (let k = 0; k < 4; k++) {
            const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
            const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
            if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const nIdx = ny * N + nx;
            if (stamp[nIdx] === stampValue) continue;
            stamp[nIdx] = stampValue;
            if (!isFree(nIdx)) continue;
            walked[nIdx] = steps;
            let d2 = (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy);
            // v238: Místo schované za skálou je pro armádu o celou okliku dál. V průsmyku se
            // proto protáhne do zástupu a nerozlije se na druhou stranu hřebene.
            const detour = byRock ? steps - Math.abs(nx - seedX) - Math.abs(ny - seedY) : 0;
            if (detour > 0 && isRockBetween(seedX, seedY, nx, ny)) d2 = (Math.sqrt(d2) + detour) * (Math.sqrt(d2) + detour);
            heapPush(d2 * (1 + C.ARMY_EDGE_NOISE * edgeNoise[nIdx]), nIdx);
        }
    }
    exp.inForest = forest / cells.length;
    exp.inSwamp = swamp / cells.length;
}

// Spočítá dotyk s nepřítelem: směr, kterým armáda naráží (pro zastavení pohybu), a u každé
// cizí armády délku společné fronty a směr od těžiště, odkud tlačí (pro boj).
function computeContacts(exp) {
    const cells = exp.cells, contacts = exp.contacts;
    contacts.length = 0;
    exp.contactN = 0;
    if (cells.length === 0) return;
    const myCode = G.armyOwner[cells[0]];
    let sumX = 0, sumY = 0, massX = 0, massY = 0;
    let last = null;

    for (let i = 0; i < cells.length; i++) {
        const idx = cells[i];
        const x = idx % N, y = (idx / N) | 0;
        massX += x;
        massY += y;
        for (let k = 0; k < 4; k++) {
            const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
            const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
            if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const nIdx = ny * N + nx;
            const other = G.armyOwner[nIdx];
            if (other === 0 || other === myCode) continue;

            exp.contactN++;
            sumX += nx - exp.x;
            sumY += ny - exp.y;

            const enemy = armies[G.armyAt[nIdx]];
            if (!last || last.enemy !== enemy) {
                last = contacts.find(c => c.enemy === enemy);
                if (!last) contacts.push(last = { enemy, edges: 0, dx: 0, dy: 0 });
            }
            last.edges++;
            last.dx += x;
            last.dy += y;
        }
    }
    massX /= cells.length;
    massY /= cells.length;
    for (const c of contacts) {
        c.dx -= c.edges * massX;
        c.dy -= c.edges * massY;
    }

    const len = Math.hypot(sumX, sumY);
    exp.contactNX = len > 0 ? sumX / len : 0;
    exp.contactNY = len > 0 ? sumY / len : 0;
}

/**
 * Jeden krok simulace obsazení. Sám si dohledá nové a zaniklé expedice, takže ho nezajímá,
 * kde všude v kódu expedice vznikají (vyslání, dělení, síťová synchronizace).
 * Vrací všechny armády na mapě, dotyky mají zapsané v exp.contacts (čte je combat.js).
 */
export function stepArmies() {
    stepCounter++;
    const alive = [];

    for (const side of [...Object.values(gameState.players), gameState.guards]) {
        if (!side) continue;
        for (const exp of side.activeExpeditions) {
            if (exp.handle === undefined || armies[exp.handle] !== exp) register(exp, side.id);
            exp.seenStep = stepCounter;
            alive.push(exp);
        }
    }

    for (let h = 0; h < armies.length; h++) {
        const exp = armies[h];
        if (exp && exp.seenStep !== stepCounter) unregister(exp);
    }

    // Pořadí se střídá, aby o volné buňky mezi dvěma armádami nevyhrával pořád tentýž
    const offset = alive.length > 0 ? stepCounter % alive.length : 0;
    for (let i = 0; i < alive.length; i++) {
        flood(alive[(i + offset) % alive.length]);
    }

    alive.forEach(computeContacts);
    return alive;
}
