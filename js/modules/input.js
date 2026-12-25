console.log('[INPUT] input.js loaded v=240');

import { ui, updateSliderLabel, logMessage, removeContextMenu } from './ui.js?v=240';
import { viewportState, gameState } from './state.js?v=240';
import * as C from './config.js?v=240';
import { gatherExpeditions, redirectExpedition, handleCellClick, captureStructure, showExpeditionMenu, showCaptureMenu, splitExpedition, toggleHold, centerCameraOnBase, buyUnits } from './game.js?v=240';
import * as G from './grid.js?v=240';
import { getArmyAt, armyRadius } from './armies.js?v=240';

// Stav klávesy Q
let isQPressed = false;

window.addEventListener('keydown', (e) => {
    // v240: Zkratky platí jen ve hře. V menu kvůli nim nešla do přezdívky napsat mezera.
    if (!gameState.players[gameState.myPlayerId] || e.target.closest?.('input[type="text"]')) return;

    if (e.code === 'Space') {
        e.preventDefault();
        centerCameraOnBase();
    }
    if (e.code === 'KeyQ') isQPressed = true;
    if (e.repeat) return; // podržená klávesa nesmí rozkaz vydávat pořád dokola

    // Klávesové zkratky
    if (e.code === 'KeyG') {
        const coords = viewportState.lastMouseGridCoords;
        if (coords) gatherExpeditions(gameState.myPlayerId, coords.x, coords.y);
    }

    if (e.code === 'KeyH') {
        const player = gameState.players[gameState.myPlayerId];
        if (player) {
            gameState.selectedExpeditionIds.forEach(id => toggleHold(gameState.myPlayerId, id));
            gameState.needsRedraw = true;
        }
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyQ') isQPressed = false;
});

let lastLeftClickTime = 0;
let isPanning = false;

function onMouseDown(e) {
    const rect = ui.viewport.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (e.button === 0) { // Levá myš -> Rozhodování mezi Tažením kamery (Pan), Box Selectem a Dvojklikem
        const now = Date.now();
        const isDoubleClick = (now - lastLeftClickTime) < 300;
        lastLeftClickTime = now;

        if (isDoubleClick) {
            const coords = getGridCoordsFromEvent(e);
            const struct = coords ? getSeenStructureAt(coords.x, coords.y) : null;

            if (struct && struct.ownerId !== gameState.myPlayerId) {
                // LEVÝ DVOJKLIK: Okamžité obsazení/nákup budovy!
                // v178: Doly nesmí jít označit/koupit dvojklikem (jen aktivací blízkostí)
                if (struct.type.includes('mine')) {
                    logMessage("Důl musíš aktivovat přiblížením jednotky!", "warn");
                } else {
                    captureStructure(gameState.myPlayerId, struct.id);
                }
                gameState.selectionBox.active = false;
                isPanning = false;
                viewportState.didDrag = false;
            } else {
                // Dvojklik & držení: Výběrový box (pokud neklikám na nepřátelskou budovu)
                gameState.selectionBox.active = true;
                gameState.selectionBox.startX = mouseX;
                gameState.selectionBox.startY = mouseY;
                gameState.selectionBox.endX = mouseX;
                gameState.selectionBox.endY = mouseY;
                viewportState.didDrag = false;
            }
        } else {
            // Jeden klik & držení: Pohyb mapou (Pan)
            isPanning = true;
            viewportState.didDrag = false;
            viewportState.startPos.x = e.clientX - viewportState.gridPos.x;
            viewportState.startPos.y = e.clientY - viewportState.gridPos.y;
        }
    }
}

function onMouseMove(e) {
    const rect = ui.viewport.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // VDY aktualizovat souadnice pod my
    viewportState.lastMouseGridCoords = getGridCoordsFromEvent(e);

    if (gameState.selectionBox.active) {
        // Logika pro box select (LMB - DoubleClick Hold)
        gameState.selectionBox.endX = mouseX;
        gameState.selectionBox.endY = mouseY;
        if (!viewportState.didDrag && Math.hypot(mouseX - gameState.selectionBox.startX, mouseY - gameState.selectionBox.startY) > 5) {
            viewportState.didDrag = true;
        }
        gameState.needsRedraw = true;
    } else if (isPanning) {
        // Logika pro panovn (LMB Single Hold - Taen kamery)
        if (!viewportState.didDrag && Math.hypot(e.clientX - (viewportState.startPos.x + viewportState.gridPos.x), e.clientY - (viewportState.startPos.y + viewportState.gridPos.y)) > 5) {
            viewportState.didDrag = true;
            removeContextMenu();
        }
        if (viewportState.didDrag) {
            viewportState.gridPos.x = e.clientX - viewportState.startPos.x;
            viewportState.gridPos.y = e.clientY - viewportState.startPos.y;
            gameState.needsRedraw = true;
        }
    }
}

function onMouseUp(e) {
    if (e.button === 0) {
        if (gameState.selectionBox.active) {
            // Ukonen vbrov box
            if (viewportState.didDrag) {
                performBoxSelection(e.shiftKey);
            }
            gameState.selectionBox.active = false;
        } else if (isPanning) {
            // Ukonen pan
            if (!viewportState.didDrag) {
                // Nebylo to taen, take to byl normln single-click!
                if (!e.shiftKey) {
                    gameState.selectedExpeditionIds = [];
                    gameState.selectedStructureId = null;
                }
                onGridClick(e);
            }
            isPanning = false;
        }
    }

    // Pojistka pro ppad ztrty focusu
    if (e.buttons === 0) {
        gameState.selectionBox.active = false;
        isPanning = false;
    }
    // v240: Tažení skončilo. Dřív to zůstalo zapnuté a pravé tlačítko pak po posunutí mapy nefungovalo.
    if (!gameState.selectionBox.active && !isPanning) viewportState.didDrag = false;

    gameState.needsRedraw = true;
}

function performBoxSelection(addToSelection) {
    const box = gameState.selectionBox;
    const x1 = Math.min(box.startX, box.endX);
    const y1 = Math.min(box.startY, box.endY);
    const x2 = Math.max(box.startX, box.endX);
    const y2 = Math.max(box.startY, box.endY);

    const selectedIds = [];
    const player = gameState.players[gameState.myPlayerId];
    if (!player) return;

    player.activeExpeditions.forEach(exp => {
        if (exp.x === undefined) return;
        // Převod herních souřadnic středu armády na obrazovkové
        const cellPx = (C.CELL_SIZE + C.GAP_SIZE) * viewportState.scale;
        const screenX = (exp.x + 0.5) * cellPx + viewportState.gridPos.x;
        const screenY = (exp.y + 0.5) * cellPx + viewportState.gridPos.y;

        // Hitbox: Expedice je vybrána, pokud se její blob (skutečný poloměr) dotkne boxu
        const margin = (armyRadius(exp) + 0.5) * cellPx;

        if (screenX + margin >= x1 && screenX - margin <= x2 &&
            screenY + margin >= y1 && screenY - margin <= y2) {
            selectedIds.push(exp.id);
        }
    });

    // v240: Se Shiftem se armády k výběru přidají
    gameState.selectedExpeditionIds = addToSelection ? [...new Set([...gameState.selectedExpeditionIds, ...selectedIds])] : selectedIds;
    if (selectedIds.length > 0) {
        gameState.selectedStructureId = null; // Zruit vbr budovy pi vbru armdy
    }
    console.log(`[INPUT] Vybrno ${selectedIds.length} expedic.`);
}

function onWheel(e) {
    e.preventDefault();

    // Pokud dr Q, mnme velikost expedice
    if (isQPressed) {
        let currentValue = parseInt(ui.slider.value, 10);
        const delta = e.deltaY > 0 ? -5 : 5; // Koleko dol = mn, nahoru = vce
        currentValue = Math.max(1, Math.min(100, currentValue + delta));
        ui.slider.value = currentValue;
        updateSliderLabel(); // Aktualizace textu
        return;
    }

    // Jinak klasick zoom
    const rect = ui.viewport.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const oldScale = viewportState.scale;

    let scaleChange = e.deltaY * -0.001;
    viewportState.scale += scaleChange * viewportState.scale;
    viewportState.scale = Math.max(C.MIN_SCALE, Math.min(C.MAX_SCALE, viewportState.scale));

    viewportState.gridPos.x = mouseX - (mouseX - viewportState.gridPos.x) * (viewportState.scale / oldScale);
    viewportState.gridPos.y = mouseY - (mouseY - viewportState.gridPos.y) * (viewportState.scale / oldScale);
    gameState.needsRedraw = true;
}

function getGridCoordsFromEvent(e) {
    const rect = ui.viewport.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const gridX = Math.floor((mouseX - viewportState.gridPos.x) / (viewportState.scale * (C.CELL_SIZE + C.GAP_SIZE)));
    const gridY = Math.floor((mouseY - viewportState.gridPos.y) / (viewportState.scale * (C.CELL_SIZE + C.GAP_SIZE)));
    if (gridX < 0 || gridX >= C.GRID_SIZE || gridY < 0 || gridY >= C.GRID_SIZE) return null;
    return { x: gridX, y: gridY };
}

// v234: Budova, kterou hráč na mapě opravdu vidí (stejné pravidlo jako při kreslení).
// Co je schované v mlze, nejde koupit a ovládání to nesmí prozradit.
function getSeenStructureAt(x, y) {
    const struct = G.getStructureAt(x, y);
    return struct && G.isStructureVisible(struct, gameState.myPlayerId) ? struct : null;
}

function onGridClick(e) {
    if (viewportState.didDrag) return;
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;

    const player = gameState.players[gameState.myPlayerId];
    if (!player) return;

    // Klik na vlastní armádu vybere jen tu jednu - trefa se pozná přesně podle obsazené buňky,
    // s malou tolerancí pro drobné oddíly
    let hitExp = null;
    for (let r = 0; r <= 1 && !hitExp; r++) {
        for (let dy = -r; dy <= r && !hitExp; dy++) {
            for (let dx = -r; dx <= r && !hitExp; dx++) {
                const army = getArmyAt(coords.x + dx, coords.y + dy);
                if (army && army.ownerId === gameState.myPlayerId) hitExp = army;
            }
        }
    }

    if (hitExp) {
        // v240: Shift armádu k výběru přidá, nebo ji z něj zase odebere
        const selected = gameState.selectedExpeditionIds;
        if (!e.shiftKey) gameState.selectedExpeditionIds = [hitExp.id];
        else if (selected.includes(hitExp.id)) gameState.selectedExpeditionIds = selected.filter(id => id !== hitExp.id);
        else gameState.selectedExpeditionIds = [...selected, hitExp.id];
        gameState.selectedStructureId = null;
        gameState.needsRedraw = true;
        return;
    }

    handleCellClick(getSeenStructureAt(coords.x, coords.y));
}

// Odstrann nativnho dvojkliku z canvasu (byl pesunut na 2x prav a 2x lev)
ui.viewport.addEventListener('click', (e) => {
    // Oeteno z onMouseUp (normln klik), nen poteba nativn listener 
});

// v194: Po pravém dvojkliku se nesmí otevřít kontextové menu. Prohlížeč ho podle systému ohlásí hned,
// nebo až po puštění tlačítka, proto značka platí do dalšího stisku myši (v240).
let justHandledDoubleClick = false;

function handleRightClick(e) {
    e.preventDefault();
    if (viewportState.didDrag || justHandledDoubleClick) return;
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;

    const struct = getSeenStructureAt(coords.x, coords.y);

    // v236: Důl, krystalové místo, základna ani cizí budova (v240) se nekupují z dálky, pravý klik k nim posílá armádu
    if (struct && !struct.ownerId && !/mine|crystal_site|base/.test(struct.type)) {
        showCaptureMenu(gameState.myPlayerId, struct, e);
    } else {
        showExpeditionMenu(gameState.myPlayerId, coords.x, coords.y, e);
    }
}

function handleRightDoubleClick(e) {
    e.preventDefault();
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;

    if (gameState.selectedExpeditionIds.length > 0) {
        // AKCE PRO VYBRAN EXPEDICE - POVEL K POCHODU (PRAV DVOJKLIK)
        removeContextMenu();
        const ids = [...gameState.selectedExpeditionIds];
        if (e.shiftKey) {
            // SHIFT + Right Double Click = 50% split
            ids.forEach(id => splitExpedition(gameState.myPlayerId, id, coords.x, coords.y, 50));
        } else if (e.ctrlKey) {
            // CTRL + Right Double Click = 10% split
            ids.forEach(id => splitExpedition(gameState.myPlayerId, id, coords.x, coords.y, 10));
        } else {
            // Jen Right Double Click = redirect 100%
            ids.forEach(id => redirectExpedition(gameState.myPlayerId, id, coords.x, coords.y));
        }
        gameState.needsRedraw = true;
    }
}

export function attachEventListeners(initGame) {
    if (ui.canvas.dataset.listenersAttached) return;

    ui.viewport.addEventListener('mouseenter', () => ui.viewport.focus());
    ui.viewport.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    ui.viewport.addEventListener('mouseleave', onMouseUp);
    ui.viewport.addEventListener('wheel', onWheel, { passive: false });
    ui.viewport.addEventListener('contextmenu', handleRightClick);

    // Globln pojistka proti probubln kontextovho menu z mousedown event
    document.addEventListener('contextmenu', (e) => {
        if (e.target.closest('#game-viewport') || e.target.closest('#game-canvas')) {
            e.preventDefault();
        }
    });

    // Vlastn logika pro odchycen pravho dvojkliku, kter prohle nativn moc dobe nepodporuje
    let rightClickTimeout = null;
    let rightClickCount = 0;

    window.addEventListener('mousedown', (e) => {
        justHandledDoubleClick = false;
        // v240: Druhý klik často padne na menu, které otevřel ten první
        if (e.button === 2 && e.target.closest('#game-viewport, .context-menu')) {
            e.preventDefault(); // Zabrauje vchozmu chovn pro jistotu
            rightClickCount++;
            if (rightClickCount === 1) {
                // Prvn klik se zpracuje nativn pes contextmenu event, ale nastavme si timeout na dvojklik
                rightClickTimeout = setTimeout(() => {
                    rightClickCount = 0;
                }, 250); // 250ms rozestup na RTS dvojklik
            } else if (rightClickCount === 2) {
                // Druh klik v asovm limitu!
                clearTimeout(rightClickTimeout);
                rightClickCount = 0;
                if (gameState.selectedExpeditionIds.length === 0) return; // není koho poslat, menu zůstane
                justHandledDoubleClick = true;
                removeContextMenu(); // Uklidme dialog z prvnho kliku!
                handleRightDoubleClick(e);
            }
        }
    });

    ui.slider.addEventListener('input', updateSliderLabel);
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.context-menu')) removeContextMenu();
    });
    ui.resetBtn.addEventListener('click', () => {
        if (confirm('Opravdu chcete hru ukončit a vrátit se do hlavní nabídky?')) {
            window.location.reload();
        }
    });
    ui.buyUnitBtn1.addEventListener('click', () => buyUnits(gameState.myPlayerId, 1));
    ui.buyUnitBtn10.addEventListener('click', () => buyUnits(gameState.myPlayerId, 10));
    ui.buyUnitBtnMax.addEventListener('click', () => buyUnits(gameState.myPlayerId, 'max'));

    const resizeObserver = new ResizeObserver(() => {
        ui.canvas.width = ui.viewport.clientWidth;
        ui.canvas.height = ui.viewport.clientHeight;
        gameState.needsRedraw = true;
    });
    resizeObserver.observe(ui.viewport);

    ui.canvas.width = ui.viewport.clientWidth;
    ui.canvas.height = ui.viewport.clientHeight;

    ui.canvas.dataset.listenersAttached = 'true';
}