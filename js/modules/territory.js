// js/modules/territory.js
// Stopa armád (v236): políčka, přes která armáda prošla, zůstanou v barvě hráče.
// Území dává jen body, nikdy zlato ani vojáky, jinak by vedoucí hráč rostl čím dál rychleji.
console.log('[DEBUG] territory.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { gameState } from './state.js?v=240';

const N = G.N;

// Jak dlouho už cizí armáda stojí na obarveném políčku
const pressTime = new Float32Array(N * N);
const pressStep = new Uint32Array(N * N);
const pressBy = new Uint8Array(N * N);
let stepCounter = 1;

const linkedNow = new Uint8Array(N * N);
const queue = new Int32Array(N * N);
let checkTimer = 0;

function markDirty(idx) {
    G.markDirty(idx % N, (idx / N) | 0);
}

function findBase(playerId) {
    for (const s of gameState.structures.values()) {
        if (s.ownerId === playerId && s.type.includes('base')) return s;
    }
    return null;
}

export function startTerritory() {
    G.land.fill(0);
    G.landLinked.fill(0);
    pressBy.fill(0);
    checkTimer = 0;
    for (const playerId in gameState.players) {
        const base = findBase(playerId);
        if (!base) continue;
        const code = G.playerCode(playerId);
        const cx = base.x + (base.w - 1) / 2, cy = base.y + (base.h - 1) / 2, r = C.LAND_BASE_RADIUS;
        for (let y = Math.floor(cy - r); y <= cy + r; y++) {
            for (let x = Math.floor(cx - r); x <= cx + r; x++) {
                if (G.inBounds(x, y) && Math.hypot(x - cx, y - cy) <= r) G.land[y * N + x] = code;
            }
        }
    }
    updateLinks();
}

/** Jeden krok simulace: armády barví, co mají pod sebou. */
export function updateTerritory(armies, dt) {
    stepCounter++;
    for (const exp of armies) {
        if (!exp || !exp.cells || exp.unitsLeft < C.LAND_MIN_UNITS || !gameState.players[exp.ownerId]) continue; // strážci nebarví
        const code = G.playerCode(exp.ownerId);
        const cells = exp.cells;
        for (let i = 0; i < cells.length; i++) {
            const idx = cells[i];
            if (G.land[idx] === code) continue;
            if (G.land[idx] !== 0) {
                // Cizí země: přebarví se, až když na ní armáda chvíli stojí bez přestávky
                const continues = pressBy[idx] === code && pressStep[idx] === stepCounter - 1;
                pressTime[idx] = (continues ? pressTime[idx] : 0) + dt;
                pressStep[idx] = stepCounter;
                pressBy[idx] = code;
                if (pressTime[idx] < C.LAND_REPAINT_TIME) continue;
            }
            G.land[idx] = code;
            G.landLinked[idx] = 1; // do nejbližší kontroly ber jako spojené, ať barva nebliká
            markDirty(idx);
        }
    }

    checkTimer += dt;
    if (checkTimer >= C.LAND_CHECK_INTERVAL) {
        checkTimer = 0;
        updateLinks();
    }
}

// Počítá se jen země spojená se základnou. Odříznutá zůstane obarvená, ale bledá a bez bodů.
function updateLinks() {
    linkedNow.fill(0);
    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (gameState.isHost) player.land = 0;
        const base = player.defeated ? null : findBase(playerId);
        if (!base) continue;
        const code = G.playerCode(playerId);
        let head = 0, tail = 0;
        for (let y = base.y; y < base.y + base.h; y++) {
            for (let x = base.x; x < base.x + base.w; x++) {
                const idx = y * N + x;
                linkedNow[idx] = 1;
                queue[tail++] = idx;
            }
        }
        const baseCells = tail;
        while (head < tail) {
            const idx = queue[head++];
            const x = idx % N, y = (idx / N) | 0;
            for (let k = 0; k < 4; k++) {
                const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
                const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
                if (!G.inBounds(nx, ny)) continue;
                const nIdx = ny * N + nx;
                if (linkedNow[nIdx] || G.land[nIdx] !== code) continue;
                linkedNow[nIdx] = 1;
                queue[tail++] = nIdx;
            }
        }
        if (gameState.isHost) player.land = tail - baseCells; // v síti platí číslo od hostitele
    }
    for (let i = 0; i < linkedNow.length; i++) {
        if (linkedNow[i] === G.landLinked[i]) continue;
        G.landLinked[i] = linkedNow[i];
        if (G.land[i] !== 0) markDirty(i);
    }
}

/** Hráč s největším spojeným územím, nebo null při shodě. */
export function largestLandOwner() {
    let best = null, tie = false;
    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (player.defeated || !player.land) continue;
        if (!best || player.land > best.land) { best = player; tie = false; }
        else if (player.land === best.land) tie = true;
    }
    return best && !tie ? best.id : null;
}

export function clearLand(playerId) {
    const code = G.playerCode(playerId);
    for (let i = 0; i < G.land.length; i++) {
        if (G.land[i] !== code) continue;
        G.land[i] = 0;
        markDirty(i);
    }
    updateLinks();
}

// --- PŘENOS PO SÍTI (v239) ---

/** Celá stopa armád jako text: vždy majitel (A = nikdo) a počet políček za sebou v šestatřicítkové soustavě. */
export function packLand() {
    let out = '';
    for (let start = 0; start < G.land.length;) {
        let end = start;
        while (end < G.land.length && G.land[end] === G.land[start]) end++;
        out += String.fromCharCode(65 + G.land[start]) + (end - start).toString(36);
        start = end;
    }
    return out;
}

/** Přepíše stopu armád tou od hostitele. */
export function unpackLand(text) {
    let at = 0;
    for (const [, letter, count] of text.matchAll(/([A-Z])([0-9a-z]+)/g)) {
        const code = letter.charCodeAt(0) - 65;
        for (const end = Math.min(G.land.length, at + parseInt(count, 36)); at < end; at++) {
            if (G.land[at] === code) continue;
            G.land[at] = code;
            markDirty(at);
        }
    }
    updateLinks();
}
