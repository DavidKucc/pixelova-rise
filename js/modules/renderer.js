console.log('[DEBUG] renderer.js loaded v=234');

import { gameState, viewportState } from './state.js?v=234';
import * as C from './config.js?v=234';
import * as G from './grid.js?v=234';
import { allArmies } from './armies.js?v=234';
const { GRID_SIZE, CELL_SIZE, GAP_SIZE, CELL_COLORS, STRUCTURE_ICONS } = C;

const N = G.N;

// v233: Mapa i armády jsou textury 400x400 (1 buňka = 1 pixel), které se při kreslení jen zvětší.
// Dřívější cache 4400x4400 px (2x) zabírala ~150 MB. Změna buňky = zápis jednoho pixelu.
let mapCanvas = null, mapCtx = null, mapImage = null, map32 = null;
let armyCanvas = null, armyCtx = null, armyImage = null, army32 = null;
let dirtyMinX = N, dirtyMinY = N, dirtyMaxX = -1, dirtyMaxY = -1;

// '#rrggbb' -> 32bit pixel pro ImageData (little-endian: ABGR)
function hexToPixel(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

const PIXEL_HIDDEN = hexToPixel(CELL_COLORS['hidden']);
const PIXEL_TERRAIN = [hexToPixel(CELL_COLORS['none']), hexToPixel(CELL_COLORS['forest']), hexToPixel(CELL_COLORS['road'])];

function cellPixel(idx, myBit) {
    return (G.visible[idx] & myBit) ? PIXEL_TERRAIN[G.terrain[idx]] : PIXEL_HIDDEN;
}

export function initRendererCache() {
    mapCanvas = document.createElement('canvas');
    mapCanvas.width = N;
    mapCanvas.height = N;
    mapCtx = mapCanvas.getContext('2d', { alpha: false });
    mapImage = mapCtx.createImageData(N, N);
    map32 = new Uint32Array(mapImage.data.buffer);

    armyCanvas = document.createElement('canvas');
    armyCanvas.width = N;
    armyCanvas.height = N;
    armyCtx = armyCanvas.getContext('2d');
    armyImage = armyCtx.createImageData(N, N);
    army32 = new Uint32Array(armyImage.data.buffer);

    const myBit = G.playerBit(gameState.myPlayerId);
    for (let i = 0; i < N * N; i++) map32[i] = cellPixel(i, myBit);
    mapCtx.putImageData(mapImage, 0, 0);
    dirtyMinX = N; dirtyMinY = N; dirtyMaxX = -1; dirtyMaxY = -1;

    G.setDirtyListener(markCellDirty);
    console.log('[RENDERER] Textura mapy 400x400 vygenerována.');
}

function markCellDirty(x, y) {
    if (!map32) return;
    map32[y * N + x] = cellPixel(y * N + x, G.playerBit(gameState.myPlayerId));
    if (x < dirtyMinX) dirtyMinX = x;
    if (y < dirtyMinY) dirtyMinY = y;
    if (x > dirtyMaxX) dirtyMaxX = x;
    if (y > dirtyMaxY) dirtyMaxY = y;
}

function flushMapTexture() {
    if (dirtyMaxX < 0) return;
    const w = dirtyMaxX - dirtyMinX + 1, h = dirtyMaxY - dirtyMinY + 1;
    mapCtx.putImageData(mapImage, 0, 0, dirtyMinX, dirtyMinY, w, h);
    dirtyMinX = N; dirtyMinY = N; dirtyMaxX = -1; dirtyMaxY = -1;
}

// Volá game.js po každém kroku simulace armád. Cizí armáda je vidět jen na odkrytých buňkách.
export function rebuildArmyTexture() {
    if (!army32) return;
    army32.fill(0);
    const myBit = G.playerBit(gameState.myPlayerId);
    const armies = allArmies();

    for (let h = 0; h < armies.length; h++) {
        const exp = armies[h];
        if (!exp || exp.cells.length === 0) continue;
        const player = gameState.players[exp.ownerId];
        if (!player) continue;
        const pixel = hexToPixel(player.color);
        const isMine = exp.ownerId === gameState.myPlayerId;
        const cells = exp.cells;
        for (let i = 0; i < cells.length; i++) {
            const idx = cells[i];
            if (isMine || (G.visible[idx] & myBit)) army32[idx] = pixel;
        }
    }
    armyCtx.putImageData(armyImage, 0, 0);
    gameState.needsRedraw = true;
}

export function drawBoard() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas || !mapCanvas) return;
    const ctx = canvas.getContext('2d');
    const { scale, gridPos } = viewportState;

    flushMapTexture();

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(gridPos.x, gridPos.y);
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;

    const fullCellSize = CELL_SIZE + GAP_SIZE;

    // 0. VIEWPORT CULLING: Analýza viditelné plochy pro ořez neviditelných buněk (s přesahem 1 buňky pro jistotu)
    const startX = Math.max(0, Math.floor(-gridPos.x / (scale * fullCellSize)) - 1);
    const endX = Math.min(GRID_SIZE, Math.ceil((canvas.width - gridPos.x) / (scale * fullCellSize)) + 1);
    const startY = Math.max(0, Math.floor(-gridPos.y / (scale * fullCellSize)) - 1);
    const endY = Math.min(GRID_SIZE, Math.ceil((canvas.height - gridPos.y) / (scale * fullCellSize)) + 1);
    const cols = endX - startX, rows = endY - startY;
    if (cols <= 0 || rows <= 0) { ctx.restore(); return; }

    // 1. TERÉN + FOG OF WAR (jedna textura, zvětšená bez vyhlazování)
    ctx.drawImage(mapCanvas, startX, startY, cols, rows,
        startX * fullCellSize, startY * fullCellSize, cols * fullCellSize, rows * fullCellSize);

    // 1b. SPÁRY MEZI BUŇKAMI - jen při přiblížení, kdy jsou vidět (při oddálení by dělaly jen moaré)
    if (scale * fullCellSize >= 5) {
        ctx.fillStyle = '#000';
        ctx.beginPath();
        for (let x = startX; x < endX; x++) {
            ctx.rect(x * fullCellSize + CELL_SIZE, startY * fullCellSize, GAP_SIZE, rows * fullCellSize);
        }
        for (let y = startY; y < endY; y++) {
            ctx.rect(startX * fullCellSize, y * fullCellSize + CELL_SIZE, cols * fullCellSize, GAP_SIZE);
        }
        ctx.fill();
    }

    // 2. VYKRESLENÍ BUDOV (s cullingem)
    gameState.structures.forEach(struct => {
        // Culling: Přeskočit budovy mimo obrazovku
        if (struct.x + struct.w < startX || struct.x > endX || struct.y + struct.h < startY || struct.y > endY) return;
        if (!G.isVisible(struct.x, struct.y, gameState.myPlayerId)) return;

        const structScreenX = struct.x * fullCellSize;
        const structScreenY = struct.y * fullCellSize;

        // Pokud je budova objevená, ale nikdo ji nevlastní, dáme jí "neutrální" barvu budovy
        const owner = struct.ownerId ? gameState.players[struct.ownerId] : null;
        ctx.fillStyle = owner ? owner.baseColor : '#78909C';

        // Abychom se vyvarovali asymetrickým překryvům, šířka a výška budov zapluje včetně gap
        const drawW = struct.w * fullCellSize - GAP_SIZE;
        const drawH = struct.h * fullCellSize - GAP_SIZE;

        ctx.fillRect(structScreenX, structScreenY, drawW, drawH);

        // Ikona
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const typeKey = struct.type.replace('owned_', '');
        const iconChar = STRUCTURE_ICONS[typeKey] || '??';

        ctx.font = `${struct.w * CELL_SIZE * 0.7}px Segoe UI Emoji`;
        ctx.fillText(iconChar, structScreenX + (struct.w * fullCellSize / 2), structScreenY + (struct.h * fullCellSize / 2));

        if (owner) {
            ctx.strokeStyle = owner.borderColor || '#fff';
            ctx.lineWidth = 3 / viewportState.scale;
            ctx.strokeRect(structScreenX, structScreenY, drawW, drawH);
        }
    });

    // 3. ARMÁDY
    // 3a. Bílý obrys vybraných armád podvrstvou (rozšířené bloky spolykají vnitřní linky)
    const me = gameState.players[gameState.myPlayerId];
    if (me?.activeExpeditions && gameState.selectedExpeditionIds.length > 0) {
        const pad = 2 / Math.max(scale, 0.35); // na oddálení ať obrys nezmizí
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        me.activeExpeditions.forEach(exp => {
            if (!exp.cells || !gameState.selectedExpeditionIds.includes(exp.id)) return;
            for (let i = 0; i < exp.cells.length; i++) {
                const idx = exp.cells[i];
                const x = idx % N, y = (idx / N) | 0;
                if (x < startX - 1 || x > endX || y < startY - 1 || y > endY) continue;
                ctx.rect(x * fullCellSize - pad, y * fullCellSize - pad, fullCellSize + 2 * pad, fullCellSize + 2 * pad);
            }
        });
        ctx.fill();
    }

    // 3b. Těla armád - jedna textura pro všechny hráče
    ctx.drawImage(armyCanvas, startX, startY, cols, rows,
        startX * fullCellSize, startY * fullCellSize, cols * fullCellSize, rows * fullCellSize);

    // 3c. Radar blízkého nepřítele ve tmě
    if (me?.activeExpeditions) {
        me.activeExpeditions.forEach(exp => {
            if (exp.x === undefined) return;
            if (exp.x < startX - 2 || exp.x > endX + 2 || exp.y < startY - 2 || exp.y > endY + 2) return;
            drawDustIndicators(ctx, exp.x, exp.y);
        });
    }

    // 4. VYKRESLENÍ DĚLNÍKŮ (v175)
    drawWorkers(ctx, startX, startY, endX, endY);

    // 5. VÝBĚROVÝ BOX
    if (gameState.selectionBox?.active && viewportState.didDrag) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.strokeStyle = 'rgba(3, 169, 244, 0.8)';
        ctx.fillStyle = 'rgba(3, 169, 244, 0.2)';
        ctx.lineWidth = 2;
        const { startX, startY, endX, endY } = gameState.selectionBox;
        ctx.fillRect(Math.min(startX, endX), Math.min(startY, endY), Math.abs(endX - startX), Math.abs(endY - startY));
        ctx.strokeRect(Math.min(startX, endX), Math.min(startY, endY), Math.abs(endX - startX), Math.abs(endY - startY));
    }

    ctx.restore();
}

function drawWorkers(ctx, startX, startY, endX, endY) {
    if (!gameState.workers) return;
    const fullCellSize = CELL_SIZE + GAP_SIZE;
    const time = performance.now() / 1000;

    gameState.workers.forEach(w => {
        // v179: Cílový bod pro aktuální úsek cesty
        const targetX = (w.path && w.path.length > 1) ? w.path[1].x : w.startX;
        const targetY = (w.path && w.path.length > 1) ? w.path[1].y : w.startY;

        const curX = w.startX + (targetX - w.startX) * w.progress;
        const curY = w.startY + (targetY - w.startY) * w.progress;

        // Culling pro workery
        if (curX < startX - 1 || curX > endX + 1 || curY < startY - 1 || curY > endY + 1) return;

        const screenX = curX * fullCellSize;
        const screenY = curY * fullCellSize;
        const size = (CELL_SIZE + GAP_SIZE) * C.WORKER_SIZE_RATIO;

        const owner = gameState.players[w.ownerId];
        if (!owner) return;

        // Vykreslit pozadí dělníka (barva hráče)
        ctx.fillStyle = owner.color;
        ctx.fillRect(screenX + (CELL_SIZE - size) / 2, screenY + (CELL_SIZE - size) / 2, size, size);

        // Pulzující efekt (pouze pokud nese náklad)
        if (!w.isReturning) {
            const pulse = 0.5 + 0.5 * Math.sin(time * 10 + w.pulseOffset);
            ctx.fillStyle = w.type === 'gold' ? C.WORKER_PULSE_COLOR_GOLD : C.WORKER_PULSE_COLOR_CRYSTAL;
            ctx.globalAlpha = pulse;
            ctx.fillRect(screenX + (CELL_SIZE - size) / 2, screenY + (CELL_SIZE - size) / 2, size, size);
            ctx.globalAlpha = 1.0;
        }

        // Malý okraj
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 0.5 / viewportState.scale;
        ctx.strokeRect(screenX + (CELL_SIZE - size) / 2, screenY + (CELL_SIZE - size) / 2, size, size);
    });
}

function drawDustIndicators(ctx, x, y) {
    const RANGE = 20;

    Object.keys(gameState.players).forEach(pId => {
        if (pId === gameState.myPlayerId) return; // Nekreslit radar pro sebe

        const enemyPlayer = gameState.players[pId];
        if (!enemyPlayer.activeExpeditions) return;

        enemyPlayer.activeExpeditions.forEach(enemy => {
            if (enemy.x === undefined) return;
            const dist = Math.hypot(x - enemy.x, y - enemy.y);
            if (dist >= RANGE) return;

            // Kresli radar jen, dokud expedice není zasažena mým rozhledem
            if (G.isVisible(Math.round(enemy.x), Math.round(enemy.y), gameState.myPlayerId)) return;

            const angle = Math.atan2(enemy.y - y, enemy.x - x);
            const radius = 30;
            ctx.beginPath();
            ctx.arc(x * (CELL_SIZE + GAP_SIZE), y * (CELL_SIZE + GAP_SIZE), radius, angle - 0.4, angle + 0.4);
            // Vykreslí prach v barvě nepřítele
            const r = parseInt(enemyPlayer.color.slice(1, 3), 16);
            const g = parseInt(enemyPlayer.color.slice(3, 5), 16);
            const b = parseInt(enemyPlayer.color.slice(5, 7), 16);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${1 - (dist / RANGE)})`;
            ctx.lineWidth = 5;
            ctx.stroke();
        });
    });
}
