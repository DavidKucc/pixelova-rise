// js/modules/utils.js
// Pomocné, znovupoužitelné funkce, které nejsou přímo vázané na herní logiku.
console.log('[DEBUG] utils.js loaded v=234');

import * as C from './config.js?v=234';
import { gameState } from './state.js?v=234';
import * as G from './grid.js?v=234';

// v201: Přesunuto z game.js pro centrální použití včetně multiplayer.js
export function getServerTime() {
    return Date.now() + (gameState.serverTimeOffset || 0);
}

// Skutečná pozice expedice na mapě (střed armády)
export function getExpPos(exp) {
    if (exp.x !== undefined) return { x: exp.x, y: exp.y };
    return {
        x: exp.startX + (exp.targetX - exp.startX) * (exp.progress || 0),
        y: exp.startY + (exp.targetY - exp.startY) * (exp.progress || 0)
    };
}

export function isAreaClear(x, y, w, h) {
    for (let i = y; i < y + h; i++) {
        for (let j = x; j < x + w; j++) {
            if (!G.inBounds(j, i) || G.structAt[i * G.N + j] >= 0) {
                return false;
            }
        }
    }
    return true;
}

export function createStructure(type, x, y, w, h, data, ownerId, externalId = null) {
    const id = externalId !== null ? externalId : `struct_${Date.now()}_${Math.random().toString(36).substring(2, 8)}_${gameState.structures.size}`;
    const newStructure = { id, type, x, y, w, h, data, ownerId: ownerId, upkeep: data.upkeep || null };

    if (type.includes('base') || type.includes('village')) {
        console.log(`[DEBUG] createStructure: Generuji klíčovou budovu! ID=${id}, type=${type}, owner=${ownerId}`);
    }

    // Navrácení automatického prefixu vlastnictví
    if (ownerId && !type.includes('owned_')) {
        newStructure.type = 'owned_' + type;
    }

    gameState.structures.set(id, newStructure);
    const handle = G.registerStructure(id);
    const ownerCode = ownerId ? G.playerCode(ownerId) : 0;
    const ownerBit = ownerId ? G.playerBit(ownerId) : 0;

    for (let i = y; i < y + h; i++) {
        for (let j = x; j < x + w; j++) {
            if (!G.inBounds(j, i)) continue;
            const idx = i * G.N + j;
            // Toto je klíčové: každá buňka, kterou struktura zabírá,
            // musí dostat handle této struktury.
            G.structAt[idx] = handle;

            // Pokud je struktura vytvářena s vlastníkem (např. startovní základna),
            // rovnou mu přiřadíme i buňky pod ní.
            if (ownerId) {
                G.owner[idx] = ownerCode;
                G.visible[idx] |= ownerBit;
                G.markDirty(j, i);
            }
        }
    }
    gameState.needsRedraw = true;
}

export function placeRandomStructure(type, size, data) {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 500) {
        const x = Math.floor(Math.random() * (C.GRID_SIZE - size));
        const y = Math.floor(Math.random() * (C.GRID_SIZE - size));
        if (isAreaClear(x, y, size, size)) {
            createStructure(type, x, y, size, size, data, null);
            placed = true;
        }
        attempts++;
    }
}

// Pracovní paměť hledání cesty (bez alokací pro každého dělníka)
const pathDist = new Int32Array(G.N * G.N);
const pathStamp = new Uint32Array(G.N * G.N);
const pathQueue = new Int32Array(G.N * G.N);
let pathStampValue = 0;

// v234: Cesta pro dělníky jen po objevené mapě. Prohledává do šířky od cíle, takže vždy najde
// nejkratší cestu bez ohledu na vzdálenost (dřívější A* to po 1000 krocích vzdal a doly
// dál od základny nic nedoručily). Když cesta neexistuje, vrátí null a dělník počká.
export function findPath(sx, sy, tx, ty, playerId) {
    const N = G.N;
    sx = Math.round(sx); sy = Math.round(sy);
    tx = Math.round(tx); ty = Math.round(ty);

    if (sx === tx && sy === ty) return [{ x: tx, y: ty }];
    if (!G.inBounds(sx, sy) || !G.inBounds(tx, ty)) return null;

    const bit = G.playerBit(playerId);
    const startIdx = sy * N + sx, targetIdx = ty * N + tx;
    let head = 0, tail = 0;
    pathStampValue++;
    pathStamp[targetIdx] = pathStampValue;
    pathDist[targetIdx] = 0;
    pathQueue[tail++] = targetIdx;

    while (head < tail && pathStamp[startIdx] !== pathStampValue) {
        const idx = pathQueue[head++];
        const x = idx % N, y = (idx / N) | 0;
        for (let k = 0; k < 4; k++) {
            const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
            const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
            if (!G.inBounds(nx, ny)) continue;
            const nIdx = ny * N + nx;
            if (pathStamp[nIdx] === pathStampValue) continue;
            if (nIdx !== startIdx && !(G.visible[nIdx] & bit)) continue;
            pathStamp[nIdx] = pathStampValue;
            pathDist[nIdx] = pathDist[idx] + 1;
            pathQueue[tail++] = nIdx;
        }
    }
    if (pathStamp[startIdx] !== pathStampValue) return null;

    // Zpětný průchod: ze stejně krátkých cest vybírat tu, která se drží přímky k cíli
    const path = [{ x: sx, y: sy }];
    let x = sx, y = sy;
    while (Math.hypot(x - tx, y - ty) >= 1.5) {
        const nextDist = pathDist[y * N + x] - 1;
        let bestX = x, bestY = y, bestOff = Infinity;
        for (let k = 0; k < 4; k++) {
            const nx = k === 0 ? x + 1 : (k === 1 ? x - 1 : x);
            const ny = k === 2 ? y + 1 : (k === 3 ? y - 1 : y);
            if (!G.inBounds(nx, ny)) continue;
            const nIdx = ny * N + nx;
            if (pathStamp[nIdx] !== pathStampValue || pathDist[nIdx] !== nextDist) continue;
            const off = Math.abs((tx - sx) * (ny - sy) - (ty - sy) * (nx - sx));
            if (off < bestOff) { bestOff = off; bestX = nx; bestY = ny; }
        }
        x = bestX; y = bestY;
        path.push({ x, y });
    }
    return path;
}

// v234: Stavět jde v okolí vlastních budov, na odkrytém a volném místě
export function canBuildAt(playerId, x, y, size = 1) {
    if (!isAreaClear(x, y, size, size) || !G.isVisible(x, y, playerId)) return false;
    for (const s of gameState.structures.values()) {
        if (s.ownerId !== playerId) continue;
        const dx = Math.max(s.x - x, 0, x - (s.x + s.w - 1));
        const dy = Math.max(s.y - y, 0, y - (s.y + s.h - 1));
        if (Math.hypot(dx, dy) <= C.BUILD_RADIUS) return true;
    }
    return false;
}
