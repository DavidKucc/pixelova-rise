// js/modules/armies.js
// Armáda = skutečné obsazení buněk mapy. Každá expedice má střed (exp.x, exp.y) a z něj se
// rozlévá do N volných buněk. Buňku s budovou nebo cizí armádou zabrat nejde, takže se dvě
// armády do sebe nikdy nevnoří - opřou se o sebe a rozlijí se podél linie dotyku.
console.log('[DEBUG] armies.js loaded v=234');

import * as C from './config.js?v=234';
import * as G from './grid.js?v=234';
import { gameState } from './state.js?v=234';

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

// Pevný šum okraje - blob není dokonalý kruh a při pohybu se přelévá
const edgeNoise = new Float32Array(N * N);
for (let i = 0; i < edgeNoise.length; i++) edgeNoise[i] = Math.random();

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

function register(exp, playerId) {
    const h = freeHandles.length > 0 ? freeHandles.pop() : armies.length;
    armies[h] = exp;
    exp.handle = h;
    exp.ownerId = playerId;
    exp.cells = [];
    exp.contactN = 0;
    exp.contactNX = 0;
    exp.contactNY = 0;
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
    return G.structAt[idx] < 0 && G.armyAt[idx] < 0;
}

// Nejbližší volná buňka ke středu (střed může ležet na budově nebo v cizí armádě)
function findSeed(cx, cy) {
    const sx = Math.max(0, Math.min(N - 1, Math.round(cx)));
    const sy = Math.max(0, Math.min(N - 1, Math.round(cy)));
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

function flood(exp) {
    releaseCells(exp);
    if (exp.unitsLeft <= 0) return;

    const want = cellsForUnits(exp.unitsLeft);
    const cx = exp.x, cy = exp.y;
    const code = G.playerCode(exp.ownerId);
    const seed = findSeed(cx, cy);
    if (seed < 0) return;

    stampValue++;
    heapSize = 0;
    stamp[seed] = stampValue;
    heapPush(0, seed);

    const cells = exp.cells;
    while (heapSize > 0 && cells.length < want) {
        const idx = heapPop();
        G.armyAt[idx] = exp.handle;
        G.armyOwner[idx] = code;
        cells.push(idx);

        const x = idx % N, y = (idx / N) | 0;
        for (let k = 0; k < 4; k++) {
            const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
            const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
            if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const nIdx = ny * N + nx;
            if (stamp[nIdx] === stampValue) continue;
            stamp[nIdx] = stampValue;
            if (!isFree(nIdx)) continue;
            const d2 = (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy);
            heapPush(d2 * (1 + C.ARMY_EDGE_NOISE * edgeNoise[nIdx]), nIdx);
        }
    }
}

// Spočítá dotyk s nepřítelem: směr, kterým armáda naráží (pro zastavení pohybu),
// a váženou délku fronty proti každé cizí armádě (pro boj).
function computeContacts(exp, fronts) {
    exp.contactN = 0;
    let sumX = 0, sumY = 0;
    const myCode = G.armyOwner[exp.cells[0]];
    const cells = exp.cells;

    for (let i = 0; i < cells.length; i++) {
        const idx = cells[i];
        const x = idx % N, y = (idx / N) | 0;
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

            const inForest = G.terrain[idx] === G.TERRAIN_FOREST || G.terrain[nIdx] === G.TERRAIN_FOREST;
            const enemyHandle = G.armyAt[nIdx];
            fronts.push(exp.handle, enemyHandle, inForest ? C.COMBAT_FOREST_FACTOR : 1.0);
        }
    }

    const len = Math.hypot(sumX, sumY);
    exp.contactNX = len > 0 ? sumX / len : 0;
    exp.contactNY = len > 0 ? sumY / len : 0;
}

/**
 * Jeden krok simulace obsazení. Sám si dohledá nové a zaniklé expedice, takže ho nezajímá,
 * kde všude v kódu expedice vznikají (vyslání, dělení, síťová synchronizace).
 * Vrací plochý seznam dotykových hran [handleA, handleB, váha, ...] pro combat.js.
 */
export function stepArmies() {
    stepCounter++;
    const alive = [];

    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (!player?.activeExpeditions) continue;
        for (const exp of player.activeExpeditions) {
            if (exp.handle === undefined || armies[exp.handle] !== exp) register(exp, playerId);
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

    const fronts = [];
    for (const exp of alive) {
        if (exp.cells.length > 0) computeContacts(exp, fronts);
        else exp.contactN = 0;
    }
    return fronts;
}
