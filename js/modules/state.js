// js/modules/state.js
console.log('[DEBUG] state.js loaded v=240');
// Exportuje objekty, které drží veškerý měnitelný stav hry.

export const gameState = {
    // MULTIPLAYER STAV
    isHost: false,
    myPlayerId: 'human',
    currentLobbyId: null,
    sessionToken: null, // číslo zahájené hry, odliší ji od předchozí ve stejném lobby
    hostId: null,       // v239: kdo síťovou hru počítá
    players: {},

    // v233: Herní deska už není pole objektů - terén, vlastník, viditelnost a armády
    // jsou v typovaných polích v grid.js

    // Tyto proměnné jsou skutečně globální pro hru, zůstávají
    structures: new Map(),
    workers: [], // Seznam aktivních dělníků (vizuální efekt)
    selectedStructureId: null,
    selectedExpeditionIds: [], // Seznam ID vybraných expedic
    selectionBox: { startX: 0, startY: 0, endX: 0, endY: 0, active: false },
    logicIntervals: [],
    needsRedraw: true,

    worldSeed: 0,    // v238: číslo, ze kterého vznikla mapa
    guards: null,    // v240: strážci, armády bez hráče
    veins: [],       // v240: zlaté žíly { x, y, opensAt, closesAt, gold, miner }

    // v236: Zápas
    matchTime: 0,    // herní čas v sekundách
    matchOver: null, // výsledek { winnerId, reason, time, standings }
};

/** Čí je armáda: hráč, nebo strážci. */
export function sideOf(id) {
    return gameState.players[id] || (gameState.guards?.id === id ? gameState.guards : undefined);
}

export const viewportState = {
    isDragging: false,
    didDrag: false,
    startPos: { x: 0, y: 0 },
    gridPos: { x: 0, y: 0 },
    scale: 1.0,
};