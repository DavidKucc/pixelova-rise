// js/modules/grid.js
// Datová vrstva mapy: jedna buňka = jeden prvek v typovaném poli (index = y * GRID_SIZE + x).
// Nahrazuje původní gameBoard (160 000 objektů s polem visibleTo).
console.log('[DEBUG] grid.js loaded v=234');

import { GRID_SIZE } from './config.js?v=234';
import { gameState } from './state.js?v=234';

export const N = GRID_SIZE;
export const TERRAIN_NONE = 0, TERRAIN_FOREST = 1, TERRAIN_ROAD = 2;

export const terrain = new Uint8Array(N * N);   // TERRAIN_*
export const owner = new Uint8Array(N * N);     // 0 = nikdo, jinak index hráče + 1
export const visible = new Uint8Array(N * N);   // bitová maska: bit = index hráče
export const structAt = new Int32Array(N * N);  // -1 = nic, jinak handle do structHandles
export const armyOwner = new Uint8Array(N * N); // 0 = nic, jinak index hráče + 1
export const armyAt = new Int32Array(N * N);    // -1 = nic, jinak handle armády (exp.handle)

const structHandles = []; // handle -> id struktury v gameState.structures

// Renderer si sem zapíše, kam hlásit změněné buňky (aby grid nezávisel na rendereru)
let dirtyListener = null;
export function setDirtyListener(fn) { dirtyListener = fn; }
export function markDirty(x, y) { if (dirtyListener) dirtyListener(x, y); }

export function resetGrid() {
    terrain.fill(TERRAIN_NONE);
    owner.fill(0);
    visible.fill(0);
    structAt.fill(-1);
    armyOwner.fill(0);
    armyAt.fill(-1);
    structHandles.length = 0;
}

export function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < N && y < N;
}

export function playerBit(playerId) {
    const p = gameState.players[playerId];
    return p ? (1 << p.index) : 0;
}

export function playerCode(playerId) {
    const p = gameState.players[playerId];
    return p ? p.index + 1 : 0;
}

export function isVisible(x, y, playerId) {
    if (!inBounds(x, y)) return false;
    return (visible[y * N + x] & playerBit(playerId)) !== 0;
}

export function registerStructure(id) {
    structHandles.push(id);
    return structHandles.length - 1;
}

export function getStructureAt(x, y) {
    if (!inBounds(x, y)) return null;
    const h = structAt[y * N + x];
    return h < 0 ? null : (gameState.structures.get(structHandles[h]) || null);
}

export function getStructureByHandle(h) {
    return h < 0 ? null : (gameState.structures.get(structHandles[h]) || null);
}

export function terrainToChar(t) { return String(t); }
export function charToTerrain(ch) { return ch === '1' ? TERRAIN_FOREST : (ch === '2' ? TERRAIN_ROAD : TERRAIN_NONE); }
