// js/modules/grid.js
// Datová vrstva mapy: jedna buňka = jeden prvek v typovaném poli (index = y * GRID_SIZE + x).
// Nahrazuje původní gameBoard (160 000 objektů s polem visibleTo).
console.log('[DEBUG] grid.js loaded v=240');

import { GRID_SIZE } from './config.js?v=240';
import { gameState, sideOf } from './state.js?v=240';

export const N = GRID_SIZE;
export const TERRAIN_NONE = 0, TERRAIN_FOREST = 1, TERRAIN_ROAD = 2, TERRAIN_SWAMP = 3, TERRAIN_ROCK = 4;

export const terrain = new Uint8Array(N * N);   // TERRAIN_*
export const owner = new Uint8Array(N * N);     // 0 = nikdo, jinak index hráče + 1
export const visible = new Uint8Array(N * N);   // bitová maska: bit = index hráče
export const structAt = new Int32Array(N * N);  // -1 = nic, jinak handle do structHandles
export const solid = new Uint8Array(N * N);     // 1 = budova nebo skála, tam armáda nestojí
export const armyOwner = new Uint8Array(N * N); // 0 = nic, jinak index hráče + 1 (strážci mají číslo za hráči)
export const armyAt = new Int32Array(N * N);    // -1 = nic, jinak handle armády (exp.handle)

export const land = new Uint8Array(N * N);      // stopa armád: 0 = nikdo, jinak index hráče + 1
export const landLinked = new Uint8Array(N * N); // 1 = políčko je spojené se základnou, počítá se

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
    solid.fill(0);
    armyOwner.fill(0);
    armyAt.fill(-1);
    land.fill(0);
    landLinked.fill(0);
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
    const p = sideOf(playerId);
    return p ? p.index + 1 : 0;
}

export function isVisible(x, y, playerId) {
    if (!inBounds(x, y)) return false;
    return (visible[y * N + x] & playerBit(playerId)) !== 0;
}

/**
 * Políčko, ve kterém bod leží. Bod přesně mezi dvěma políčky patří k tomu blíž středu mapy,
 * ať to z protějších stran vychází stejně. Math.round by vždycky vybral to vpravo dole (v240).
 */
export function cellOf(v) {
    return Math.max(0, Math.min(N - 1, v < N / 2 ? Math.floor(v + 0.5) : Math.ceil(v - 0.5)));
}

/** Střed budovy v políčkách, u sudé šířky vychází mezi dvě. Zaokrouhlení by nadržovalo jedné straně mapy (v240). */
export function centreOf(struct) {
    return { x: struct.x + (struct.w - 1) / 2, y: struct.y + (struct.h - 1) / 2 };
}

/** Vidí hráč některý roh budovy? Podle jediného rohu by ji z jedné strany mapy objevil dřív než z druhé (v240). */
export function isStructureVisible(struct, playerId) {
    const right = struct.x + struct.w - 1, bottom = struct.y + struct.h - 1;
    return isVisible(struct.x, struct.y, playerId) || isVisible(right, bottom, playerId)
        || isVisible(right, struct.y, playerId) || isVisible(struct.x, bottom, playerId);
}

export function registerStructure(id) {
    structHandles.push(id);
    return structHandles.length - 1;
}

export function getStructureAt(x, y) {
    if (!inBounds(x, y)) return null;
    x = cellOf(x); // střed budovy může ležet mezi dvěma políčky
    y = cellOf(y);
    const h = structAt[y * N + x];
    return h < 0 ? null : (gameState.structures.get(structHandles[h]) || null);
}

export function getStructureByHandle(h) {
    return h < 0 ? null : (gameState.structures.get(structHandles[h]) || null);
}

/** Projde budovy v pořadí, v jakém vznikly. Všichni v síťové hře je mají ve stejném pořadí. */
export function forEachStructure(fn) {
    structHandles.forEach((id, handle) => fn(gameState.structures.get(id), handle));
}
