// js/modules/utils.js
// Pomocné, znovupoužitelné funkce, které nejsou přímo vázané na herní logiku.
console.log('[DEBUG] utils.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState } from './state.js?v=240';
import * as G from './grid.js?v=240';

export function isAreaClear(x, y, w, h) {
    for (let i = y; i < y + h; i++) {
        for (let j = x; j < x + w; j++) {
            if (!G.inBounds(j, i) || G.solid[i * G.N + j]) {
                return false;
            }
        }
    }
    return true;
}

export function createStructure(type, x, y, w, h, data, ownerId, externalId = null) {
    // v238: Označení podle místa na mapě, takže ze stejné mapy vyjde každému stejné
    const id = externalId !== null ? externalId : `s${x}-${y}`;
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
            G.solid[idx] = 1;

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
            if (G.terrain[nIdx] === G.TERRAIN_ROCK) continue;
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
