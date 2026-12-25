console.log('[DEBUG] renderer.js loaded v=240');

import { gameState, viewportState, sideOf } from './state.js?v=240';
import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { allArmies } from './armies.js?v=240';
import { forestCover, isHiddenFrom, isHiddenFromAll } from './combat.js?v=240';
import { knownVeins } from './vein.js?v=240';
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

const PIXEL_BLACK = hexToPixel('#000000'), PIXEL_WHITE = hexToPixel('#ffffff'), PIXEL_ALERT = hexToPixel('#fff3b0');
const PIXEL_HIDDEN = hexToPixel(CELL_COLORS['hidden']), PIXEL_HIDDEN_ROCK = hexToPixel(CELL_COLORS['hidden_rock']);

// v238: Každý povrch má čtyři odstíny, aby les, bažina a hory nebyly jednolité fleky.
// v236: Obarvené území = povrch smíchaný s barvou hráče.
// Index: ((hráč + 1) * 2 + spojené) * povrchů + povrch, a to celé krát odstín
const SURFACES = ['none', 'forest', 'road', 'swamp', 'rock'];
const SURFACE_CONTRAST = [0.25, 1.3, 0.5, 0.8, 1.6];
const SHADES = [0, 0.06, -0.06, -0.12];
const cellPixels = new Uint32Array((C.MAX_PLAYERS + 1) * 2 * SURFACES.length * SHADES.length);

function shadeOf(idx) {
    let h = Math.imul(idx ^ (idx >>> 7), 0x5bd1e995);
    h ^= h >>> 15;
    return h & 3;
}

function blendPixel(base, tint, amount) {
    let out = 255 << 24;
    for (let shift = 0; shift < 24; shift += 8) {
        const from = (base >>> shift) & 255, to = (tint >>> shift) & 255;
        out |= Math.round(from + (to - from) * amount) << shift;
    }
    return out >>> 0;
}

function prepareCellPixels() {
    SURFACES.forEach((name, surface) => SHADES.forEach((shade, s) => {
        const strength = shade * SURFACE_CONTRAST[surface];
        const plain = blendPixel(hexToPixel(CELL_COLORS[name]), strength > 0 ? PIXEL_WHITE : PIXEL_BLACK, Math.abs(strength));
        const set = (land, linked, pixel) => { cellPixels[((land * 2 + linked) * SURFACES.length + surface) * SHADES.length + s] = pixel; };
        set(0, 0, plain);
        set(0, 1, plain);
        // Odříznutá země je jen slabě nabarvená, protože se nepočítá
        // v240: Cizí země v lese není vidět, její barva by prozradila, kde se soupeř schoval
        Object.values(gameState.players).forEach(p => {
            const isSecret = name === 'forest' && p.id !== gameState.myPlayerId;
            set(p.index + 1, 0, isSecret ? plain : blendPixel(plain, hexToPixel(p.color), 0.18));
            set(p.index + 1, 1, isSecret ? plain : blendPixel(plain, hexToPixel(p.color), 0.5));
        });
    }));
}

function cellPixel(idx, myBit) {
    // v238: Hřebeny jsou na mapě i v mlze, jinak by hráč nevěděl, proč armáda obchází
    if (!(G.visible[idx] & myBit)) return G.terrain[idx] === G.TERRAIN_ROCK ? PIXEL_HIDDEN_ROCK : PIXEL_HIDDEN;
    return cellPixels[((G.land[idx] * 2 + G.landLinked[idx]) * SURFACES.length + G.terrain[idx]) * SHADES.length + shadeOf(idx)];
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

    prepareCellPixels();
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

const ringStamp = new Uint32Array(N * N);
let ringStampValue = 0;

// v237: Buňky armády do hloubky depth od okraje, u kterých platí isEdge(sousední buňka)
function edgeCells(exp, depth, isEdge) {
    const ring = [];
    ringStampValue++;
    for (const idx of exp.cells) {
        const x = idx % N, y = (idx / N) | 0;
        if ((x > 0 && isEdge(idx - 1)) || (x < N - 1 && isEdge(idx + 1)) || (y > 0 && isEdge(idx - N)) || (y < N - 1 && isEdge(idx + N))) {
            ringStamp[idx] = ringStampValue;
            ring.push(idx);
        }
    }
    for (let level = 1, from = 0; level < depth; level++) {
        const to = ring.length;
        for (; from < to; from++) {
            const idx = ring[from], x = idx % N;
            for (const next of [x > 0 ? idx - 1 : -1, x < N - 1 ? idx + 1 : -1, idx - N, idx + N]) {
                if (next < 0 || next >= N * N || G.armyAt[next] !== exp.handle || ringStamp[next] === ringStampValue) continue;
                ringStamp[next] = ringStampValue;
                ring.push(next);
            }
        }
    }
    return ring;
}

// v237: Zakopaná armáda má tlustý tmavý okraj, napadený bok svítí
function drawStance(exp, bodyPixel, canSee) {
    if (exp.dug > 0) {
        const done = exp.dug / C.DIG_MAX;
        const pixel = blendPixel(bodyPixel, PIXEL_BLACK, 0.25 + 0.4 * done);
        const depth = done >= 1 && exp.cells.length > 60 ? 2 : 1;
        for (const idx of edgeCells(exp, depth, n => G.armyAt[n] !== exp.handle)) if (canSee(idx)) army32[idx] = pixel;
    }
    if (exp.flank > 0.05) {
        const attackers = new Set(exp.contacts.filter(c => c.isFlank).map(c => c.enemy.handle));
        const blink = 0.55 + 0.45 * Math.sin(performance.now() / 120);
        const pixel = blendPixel(bodyPixel, PIXEL_ALERT, (0.35 + 0.65 * exp.flank) * blink);
        for (const idx of edgeCells(exp, 2, n => attackers.has(G.armyAt[n]))) if (canSee(idx)) army32[idx] = pixel;
    }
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
        const pixel = hexToPixel(sideOf(exp.ownerId).color);
        const isMine = exp.ownerId === gameState.myPlayerId;
        if (!isMine && isHiddenFrom(exp, gameState.myPlayerId)) continue;
        const cells = exp.cells;
        for (let i = 0; i < cells.length; i++) {
            const idx = cells[i];
            if (isMine || (G.visible[idx] & myBit)) army32[idx] = pixel;
        }
        if (exp.dug > 0 || exp.flank > 0) drawStance(exp, pixel, idx => isMine || (G.visible[idx] & myBit) !== 0);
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
        if (!G.isStructureVisible(struct, gameState.myPlayerId)) return;

        const structScreenX = struct.x * fullCellSize;
        const structScreenY = struct.y * fullCellSize;

        // Pokud je budova objevená, ale nikdo ji nevlastní, dáme jí "neutrální" barvu budovy
        const owner = struct.ownerId ? gameState.players[struct.ownerId] : null;
        if (struct.type.includes('crystal_site')) drawSiteGlow(ctx, struct, owner);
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
        } else if (struct.data.rich) {
            // v236: Bohatý důl má zlatý rámeček
            ctx.strokeStyle = '#ffd54f';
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

    // 3c. Kudy půjdou vybrané armády a které kryje les (v238)
    if (me?.activeExpeditions) {
        me.activeExpeditions.forEach(exp => { if (gameState.selectedExpeditionIds.includes(exp.id)) drawRoute(ctx, exp); });
    }
    drawCoverShields(ctx);
    drawGuardCounts(ctx);
    drawVeins(ctx);

    // 3d. Radar blízkého nepřítele ve tmě
    if (me?.activeExpeditions) {
        me.activeExpeditions.forEach(exp => {
            if (exp.x === undefined) return;
            if (exp.x < startX - 2 || exp.x > endX + 2 || exp.y < startY - 2 || exp.y > endY + 2) return;
            drawDustIndicators(ctx, exp.x, exp.y);
        });
    }

    // 4. VYKRESLENÍ DĚLNÍKŮ (v175)
    drawWorkers(ctx, startX, startY, endX, endY);

    // 4b. Průběh obsazování krystalových míst a obléhání základen (v236)
    gameState.structures.forEach(struct => {
        if (struct.capture) drawCaptureRing(ctx, struct, struct.capture, C.SITE_CAPTURE_TIME);
        if (struct.siege) drawCaptureRing(ctx, struct, struct.siege, C.BASE_SIEGE_TIME);
    });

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

// v238: Trasa vybrané armády, ať je vidět, kterým průsmykem půjde
function drawRoute(ctx, exp) {
    if (!exp.route || exp.arrived || exp.isHolding) return;
    const size = CELL_SIZE + GAP_SIZE, unit = 1 / viewportState.scale;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo((exp.x + 0.5) * size, (exp.y + 0.5) * size);
    exp.route.points.forEach(p => ctx.lineTo((p.x + 0.5) * size, (p.y + 0.5) * size));
    ctx.setLineDash([8 * unit, 6 * unit]);
    ctx.lineWidth = 2 * unit;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.stroke();
    ctx.setLineDash([]);
    const end = exp.route.points[exp.route.points.length - 1];
    ctx.beginPath();
    ctx.arc((end.x + 0.5) * size, (end.y + 0.5) * size, 5 * unit, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
}

// v238: Štít u armády, kterou kryje les. v240: Lístek znamená, že ji navíc žádný soupeř nevidí.
function drawCoverShields(ctx) {
    const size = CELL_SIZE + GAP_SIZE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    for (const exp of allArmies()) {
        if (!exp || !(forestCover(exp) > 0.25)) continue;
        if (exp.ownerId !== gameState.myPlayerId && (!G.isVisible(Math.round(exp.x), Math.round(exp.y), gameState.myPlayerId) || isHiddenFrom(exp, gameState.myPlayerId))) continue;
        ctx.font = `${Math.max(16 / viewportState.scale, Math.sqrt(exp.cells.length) * size * 0.45)}px Segoe UI Emoji`;
        ctx.fillText(isHiddenFromAll(exp) ? '🌿' : '🛡️', (exp.x + 0.5) * size, (exp.y + 0.5) * size);
    }
}

// Popisek na mapě, který zůstane čitelný i při oddálení
function drawLabel(ctx, cellX, cellY, text, color) {
    const size = CELL_SIZE + GAP_SIZE, height = Math.max(13 / viewportState.scale, size);
    ctx.save();
    ctx.font = `bold ${height}px Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = height / 4;
    ctx.strokeStyle = '#000';
    ctx.fillStyle = color;
    ctx.strokeText(text, (cellX + 0.5) * size, cellY * size);
    ctx.fillText(text, (cellX + 0.5) * size, cellY * size);
    ctx.restore();
}

// v240: Kolik strážců místo hlídá, ať hráč ví, kolik vojáků má poslat
function drawGuardCounts(ctx) {
    for (const exp of gameState.guards.activeExpeditions) {
        if (G.isVisible(Math.round(exp.x), Math.round(exp.y), gameState.myPlayerId)) drawLabel(ctx, exp.x, exp.y - 5, `⚔ ${Math.ceil(exp.unitsLeft)}`, gameState.guards.color);
    }
}

// v240: Ohlášené zlaté žíly vidí všichni i přes mlhu, dokud nejsou otevřené, odpočítává se čas
function drawVeins(ctx) {
    const size = CELL_SIZE + GAP_SIZE;
    for (const vein of knownVeins()) {
        const wait = vein.opensAt - gameState.matchTime, isOpen = wait <= 0;
        const x = (vein.x + 0.5) * size, y = (vein.y + 0.5) * size;
        const radius = Math.max(C.VEIN_REACH * size, 16 / viewportState.scale);
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = `rgba(255, 193, 7, ${isOpen ? 0.45 + 0.2 * Math.sin(performance.now() / 200) : 0.2})`;
        ctx.fill();
        ctx.lineWidth = 3 / viewportState.scale;
        ctx.strokeStyle = gameState.players[vein.miner]?.borderColor || '#ffd54f';
        ctx.setLineDash(isOpen ? [] : [6 / viewportState.scale, 5 / viewportState.scale]);
        ctx.stroke();
        ctx.setLineDash([]);
        const label = isOpen ? `💰 ${Math.ceil(vein.gold)}` : `💰 za ${Math.ceil(wait)} s`;
        drawLabel(ctx, vein.x, vein.y - radius / size, label, '#ffd54f');
    }
}

function structCentre(struct) {
    const size = CELL_SIZE + GAP_SIZE;
    return { x: (struct.x + struct.w / 2) * size, y: (struct.y + struct.h / 2) * size, r: Math.max(struct.w, struct.h) / 2 * size };
}

// v236: Záře krystalového místa v barvě držitele. Při oddálení se nezmenší pod viditelnou velikost.
function drawSiteGlow(ctx, struct, owner) {
    const { x, y, r } = structCentre(struct);
    const radius = Math.max(r * 2.4, 22 / viewportState.scale);
    const color = owner ? owner.color : '#4dd0e1';
    const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, radius);
    glow.addColorStop(0, color + 'cc');
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 / viewportState.scale;
    ctx.stroke();
}

function drawCaptureRing(ctx, struct, progress, fullTime) {
    if (!G.isStructureVisible(struct, gameState.myPlayerId)) return;
    const taker = gameState.players[progress.by];
    if (!taker) return;
    const { x, y, r } = structCentre(struct);
    const done = Math.max(0, Math.min(1, progress.time / fullTime));
    const radius = Math.max(r * 1.6, 16 / viewportState.scale);
    ctx.lineWidth = 7 / viewportState.scale;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.lineWidth = 5 / viewportState.scale;
    ctx.strokeStyle = taker.borderColor;
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + done * 2 * Math.PI);
    ctx.stroke();
}

function drawWorkers(ctx, startX, startY, endX, endY) {
    if (!gameState.workers) return;
    const fullCellSize = CELL_SIZE + GAP_SIZE;
    const time = performance.now() / 1000;

    gameState.workers.forEach(w => {
        if (w.ownerId !== gameState.myPlayerId) return; // Dělníky soupeře hráč nevidí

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
            ctx.fillStyle = C.WORKER_PULSE_COLOR_GOLD;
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
            if (G.isVisible(Math.round(enemy.x), Math.round(enemy.y), gameState.myPlayerId) || isHiddenFrom(enemy, gameState.myPlayerId)) return;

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
