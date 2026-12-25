// js/modules/state.js
console.log('[DEBUG] state.js loaded v=234');
// Exportuje objekty, které drží veškerý měnitelný stav hry.

export const gameState = {
    // MULTIPLAYER STAV
    isHost: false,
    myPlayerId: 'human',
    currentLobbyId: null,
    serverTimeOffset: 0, // v190: Rozdíl mezi lokálním časem a Firebase časem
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
};

export const viewportState = {
    isDragging: false,
    didDrag: false,
    startPos: { x: 0, y: 0 },
    gridPos: { x: 0, y: 0 },
    scale: 1.0,
};