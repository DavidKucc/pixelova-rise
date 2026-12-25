console.log('[DEBUG] game.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState, viewportState } from './state.js?v=240';
import { updateUI, updateExpeditionsPanel, updateActionPanel, logMessage, createContextMenu, removeContextMenu } from './ui.js?v=240';
import { createStructure, findPath } from './utils.js?v=240';
import { drawBoard, initRendererCache, rebuildArmyTexture } from './renderer.js?v=240';
import * as G from './grid.js?v=240';
import { stepArmies, resetArmies, armyRadius, moveArmyTo, allArmies, isArmyNear } from './armies.js?v=240';
import { generateMatchWorld } from './world.js?v=240';
import { startTerritory, updateTerritory } from './territory.js?v=240';
import { startMatch, updateMatch, structurePrice, findBase } from './match.js?v=240';
import { nextWaypoint, routeLeft, nearestStandable, swampSpeed, isRockBetween } from './paths.js?v=240';
import { runAIDecision } from './ai.js?v=240';
import { resolveFrontCombat, forestCover } from './combat.js?v=240';
import { guardsOf, removeFallenGuards } from './guards.js?v=240';
import { recruitCost, affordableRecruits, armySize, supplyLimit } from './supply.js?v=240';
import { startNetwork, isClient, isWaitingForPlayers, askHost, followHost, publish, tell } from './multiplayer.js?v=240';

export async function initGame(hostStatus = false, playerId = 'local_player', lobbyId = null, playersData = null, seed = null) {
    gameState.isHost = hostStatus;
    gameState.myPlayerId = playerId;
    gameState.currentLobbyId = lobbyId;

    if (lobbyId) {
        console.log(`[GAME] Start v180 (Lobby: ${lobbyId}, Player: ${playerId}, Host: ${hostStatus})`);
    } else {
        console.log("[GAME] Start v180 (Local Mode)");
    }
    console.log("[GAME] Konfigurace:", { INITIAL_GOLD: C.INITIAL_GOLD, INITIAL_UNITS: C.INITIAL_UNITS });

    // Reset a inicializace stavu
    if (gameState.logicIntervals) {
        gameState.logicIntervals.forEach(clearInterval);
    }

    // Vyčištění logu přes UI modul
    const logEl = document.getElementById('log-container');
    if (logEl) logEl.innerHTML = '';

    removeContextMenu();

    // INICIALIZACE HRÁČŮ Z LOBBY DATA (ROZDÁVÁNÍ KARET)
    gameState.players = {};

    if (playersData) {
        // Seřadit hráče konzistentně (abecedně podle klíče = pořadí připojení do Firebase)
        // v233: AI hráči až za lidmi, aby člověk v lokální hře dostal první roh a první barvu
        const isAiId = (id) => id.startsWith('ai_');
        const playerIds = Object.keys(playersData).sort((a, b) => (isAiId(a) - isAiId(b)) || (a < b ? -1 : (a > b ? 1 : 0)));

        playerIds.forEach((id, index) => {
            if (index >= C.MAX_PLAYERS) return; // Záchrana proti přeplnění mapy

            const colorCard = C.PLAYER_COLORS[index];
            const pData = playersData[id];

            gameState.players[id] = {
                id: id,
                name: pData.name || `Hráč ${index + 1}`,
                color: colorCard.color,
                baseColor: colorCard.baseColor,
                borderColor: colorCard.borderColor,
                type: isAiId(id) ? 'ai' : 'human',
                index: index, // Pořadí slouží pro výpočet rohů základny

                // Ekonomické "karty"
                gold: C.INITIAL_GOLD,
                units: C.INITIAL_UNITS,
                income: C.BASE_INCOME,
                activeExpeditions: [],
                expeditionCounter: 0,
                fractionalUnits: 0,
            };
        });
    }

    console.log("[GAME] Hráči inicializováni (v170):", gameState.players);

    G.resetGrid();
    resetArmies();
    gameState.structures.clear();
    gameState.selectedStructureId = null;
    gameState.selectedExpeditionIds = [];
    gameState.selectionBox = { startX: 0, startY: 0, endX: 0, endY: 0, active: false };
    gameState.matchTime = 0;
    gameState.matchOver = null;
    gameState.activeExpeditions = [];
    gameState.expeditionCounter = 0;
    gameState.fractionalUnits = 0;

    // v238: Celý svět vznikne z jednoho čísla. V síti ho určí hostitel, takže mají všichni stejnou mapu.
    gameState.worldSeed = seed ?? Math.floor(Math.random() * 4294967296);
    armyCounter = 0;
    generateStructures();

    // Vracíme Promise, která se vyřeší, až se dokončí finishInit
    return new Promise(finishInit);
}

function generateStructures() {
    console.log(`[DEBUG] generateStructures: Generuji základny pro ${Object.keys(gameState.players).length} hráčů.`);

    Object.values(gameState.players).forEach((p) => {
        const basePos = C.BASE_POSITIONS[p.index];
        console.log(`[DEBUG] - Hráč ${p.id} (index: ${p.index}, jméno: ${p.name}) -> pozice: ${JSON.stringify(basePos)}`);

        if (basePos) {
            const baseSize = 6;
            createStructure('base', basePos.x, basePos.y, baseSize, baseSize, { name: 'Hlavní stan - ' + p.name, income: 10 }, p.id);
            console.log(`[DEBUG]   -> Základna vytvořena pro ${p.id}`);
        } else {
            console.error(`[CRITICAL] Pro hráče ${p.id} s indexem ${p.index} nebyla nalezena startovní pozice!`);
        }
    });

    // v236: Souměrná mapa se vzácnými doly a krystalovými místy, od v238 i s horami, lesy a bažinami
    generateMatchWorld(Object.keys(gameState.players).length, gameState.worldSeed);
}

function finishInit(resolveCallback) {
    // ÚVODNÍ ODHALENÍ MAPY (aby nebyla černá obrazovka!)
    // Objevíme mapy všech aktivních hráčů okolo jejich základen, ale jen do jejich pohledu
    Object.values(gameState.players).forEach((p) => {
        const base = findBase(p.id);
        if (!base) return;
        const { x, y } = G.centreOf(base); // v240: od středu, ne od rohu, jinak vidí každý jinam
        revealMapAround(x, y, 25, p.id); // v185: Zvýšen radius odhalení na 25
    });

    // Viewport: Zacílit kameru hráče na JEHO základnu
    viewportState.scale = 0.5;
    // v184: Přidán malý delay, aby se stihl vykreslit DOM a viewport měl správné rozměry
    setTimeout(() => {
        centerCameraOnBase();
    }, 100);

    // attachEventListeners(initGame); // VOLÁ MAIN.JS kvuli závislostem

    gameState.logicIntervals = [];

    // POJISTKA UI
    gameState.logicIntervals.push(setInterval(updateUI, 500));

    // Inicializujeme příjem, aby hráči začali správně
    Object.keys(gameState.players).forEach(pId => {
        recalculatePlayerIncome(pId);
    });

    startTerritory();
    startMatch();

    updateUI();
    updateExpeditionsPanel();
    logMessage(`Vyhraje ten, kdo první nasbírá ${C.MATCH_POINTS_TO_WIN} bodů z krystalových míst 💎, nebo dobude soupeřovu základnu. Vojáci doma ji brání.`, 'win');
    logMessage(`Vítej v Pixelové říši! Verze 240 aktivní. Hraješ jako ${gameState.players[gameState.myPlayerId]?.name || gameState.myPlayerId}.`, 'win');

    gameState.needsRedraw = true;
    initRendererCache(); // V218 Offscreen Canvas Vygenerování mapy
    lastPhysicsTime = performance.now();
    startNetwork();
    requestAnimationFrame(physicsLoop);

    // NYNÍ JE HRA KOMPLETNĚ PŘIPRAVENÁ A MŮŽEME ODKRÝT UI
    window.showScreen('game-ui');

    // Zapojení vstupních listenerů (mouse/keyboard events)
    import('../main.js?v=240').then(m => {
        if (window.attachEventListeners) window.attachEventListeners(); // v main.js attach fn wrapper
    });

    // Pojistka překreslení plátna přesně poté, co dom odryl CSS vrstvu DIVu
    setTimeout(() => {
        const vp = document.getElementById('game-viewport');
        const canvas = document.getElementById('game-canvas');
        if (vp && canvas) {
            canvas.width = vp.clientWidth;
            canvas.height = vp.clientHeight;
        }
        if (gameState) gameState.needsRedraw = true;
        if (resolveCallback) resolveCallback();
    }, 100);
}

export function recalculatePlayerIncome(playerId) {
    const player = gameState.players[playerId];
    if (!player) return;

    // Pasivní příjem v177: Pouze základna (+5) a vesnice
    let income = C.BASE_INCOME;
    gameState.structures.forEach(s => {
        if (s && s.ownerId === playerId && s.data && s.data.income) {
            // Pouze budovy typu base nebo village mají pasivní příjem
            if (s.type.includes('base') || s.type.includes('village')) {
                income += s.data.income;
            }
        }
    });
    player.income = income;
}

// --- HERNÍ SMYČKY ---
const AI_INTERVAL = 3; // jak často AI rozhoduje (v sekundách)
const AI_FILLER_INTERVAL = 24; // v online hře tří hráčů má počítač čtvrtý roh jen držet, ne vyhrávat (v240)
let lastPhysicsTime = performance.now();
let armySimAccumulator = 0, secondTimer = 0, aiTimer = 0;

// v233: Jedna smyčka na snímek: pohyb -> (10x za sekundu) obsazení buněk a boj -> kreslení.
export function physicsLoop(timestamp) {
    advanceGame(timestamp);
    if (gameState.needsRedraw) {
        drawBoard();
        gameState.needsRedraw = false;
    }
    requestAnimationFrame(physicsLoop);
}

// v239: Krok hry bez kreslení. Podle herního času jede i příjem a rozhodování AI, takže hostitel
// síťové hry může mít kartu schovanou: místo kreslení tenhle krok volá časovač z multiplayer.js.
export function advanceGame(now) {
    // Ochrana proti obřím skokům při návratu z neaktivního tabu
    const dt = Math.min(0.25, Math.max(0, (now - lastPhysicsTime) / 1000));
    lastPhysicsTime = now;

    // v236: Po konci zápasu svět stojí, mapu si jde jen prohlížet
    if (gameState.matchOver) return;

    if (!isWaitingForPlayers()) {
        const movedAny = isClient() ? followHost(dt) : moveExpeditions(dt);

        armySimAccumulator += dt;
        if (armySimAccumulator >= 1 / C.ARMY_SIM_RATE) {
            // Při propadu FPS se kroky nedohání, jen se boji započítá skutečně uběhlý čas
            simulateArmies(armySimAccumulator);
            armySimAccumulator = 0;
        }

        // --- AKTUALIZACE DĚLNÍKŮ (v175) ---
        updateWorkers(dt);

        if (movedAny || gameState.workers.length > 0) gameState.needsRedraw = true;

        secondTimer += dt;
        if (secondTimer >= 1) {
            secondTimer -= 1;
            gameTick();
        }
        aiTimer += dt;
        const interval = gameState.currentLobbyId ? AI_FILLER_INTERVAL : AI_INTERVAL;
        if (aiTimer >= interval) {
            aiTimer -= interval;
            if (!isClient()) decideForAI();
        }
    }
    publish(dt);
}

/** Odkryje mlhu podél úseku, který armáda ušla. Jen při přechodu na další buňku, ne každý snímek. */
export function revealAlong(playerId, fromX, fromY, toX, toY, units) {
    if (G.cellOf(toX) === G.cellOf(fromX) && G.cellOf(toY) === G.cellOf(fromY)) return;
    const radius = Math.max(5, 2 + Math.floor(Math.sqrt(units) / 2));
    const steps = Math.max(1, Math.ceil(Math.hypot(toX - fromX, toY - fromY)));
    for (let s = 1; s <= steps; s++) {
        revealMapAround(G.cellOf(fromX + (toX - fromX) * (s / steps)), G.cellOf(fromY + (toY - fromY) * (s / steps)), radius, playerId);
    }
}

/** V cíli armáda odkryje o něco víc než cestou. */
export function revealArrival(playerId, exp) {
    revealMapAround(exp.targetX, exp.targetY, Math.max(7, 4 + Math.floor(Math.sqrt(exp.unitsLeft) / 2)), playerId);
}

// Posune armádu o krok k bodu: o nepřítele se opře a podél překážek klouže
function walkTowards(exp, x, y, step) {
    const toX = x - exp.x, toY = y - exp.y;
    const remaining = Math.hypot(toX, toY);
    if (remaining === 0) return;
    let vx = toX / remaining, vy = toY / remaining;
    // Opřená o nepřítele: čím delší fronta, tím víc armáda brzdí, až zůstane stát.
    // Než se zastaví, tlačí se střed dál a blob se o nepřítele rozlije do šířky.
    // Malý oddíl velkou armádu nezastaví - ta ho obteče a obklíčí.
    const towardsEnemy = exp.contactN > 0 ? vx * exp.contactNX + vy * exp.contactNY : 0;
    if (exp.contactN > 0 && towardsEnemy < 0.5) {
        // v237: Kdo se z boje odpoutává (i stranou), jde pomaleji. Útěk ani úhyb
        // z kleští pak nejsou zadarmo.
        vx *= C.DISENGAGE_SPEED;
        vy *= C.DISENGAGE_SPEED;
    }
    if (towardsEnemy > 0) {
        // Zaokrouhlení dolů: i oddíl o jedné dvou buňkách se zastaví o první dotykovou hranu
        const fullFront = Math.max(1, Math.floor(C.ARMY_FRONT_FULL * 2 * armyRadius(exp)));
        const free = Math.max(0, 1 - exp.contactN / fullFront);
        vx *= free;
        vy *= free;
    }
    // v235: Střed nesmí do cizí armády ani na druhou stranu zdi, místo toho klouže podél nich
    const nextX = exp.x + vx * step, nextY = exp.y + vy * step;
    if (!moveArmyTo(exp, nextX, nextY) && !moveArmyTo(exp, nextX, exp.y)) {
        moveArmyTo(exp, exp.x, nextY);
    }
}

/**
 * Políčko nepřítele, do kterého se pustí armáda, co už je na místě a nedrží pozici, nebo null (v240).
 * Dvě armády na opačných stranách jedné budovy by jinak stály vedle sebe a boj by nikdy neskončil.
 * Měří se od cíle armády, takže se nenechá odlákat dál. Strážci ji zajímají, jen když jde přímo na ně.
 */
export function foeNextTo(exp) {
    const { targetX, targetY } = exp, reach = armyRadius(exp) + C.ARMY_ENGAGE_RANGE;
    let foe = null, closest = reach * reach;
    for (const other of allArmies()) {
        if (!other || other.ownerId === exp.ownerId || !other.cells) continue;
        if (Math.hypot(other.x - targetX, other.y - targetY) > reach + 2 * armyRadius(other) + C.ARMY_OBSTACLE_DEPTH) continue;
        if (other.post !== undefined && !isWithin(gameState.structures.get(other.post), targetX, targetY, 3)) continue;
        for (const idx of other.cells) {
            const x = idx % G.N, y = (idx / G.N) | 0;
            const dist = (x - targetX) * (x - targetX) + (y - targetY) * (y - targetY);
            if (dist < closest) { closest = dist; foe = { x, y }; }
        }
    }
    return foe && !isRockBetween(targetX, targetY, foe.x, foe.y) ? foe : null;
}

// Leží bod v budově nebo nejvýš o margin políček vedle?
function isWithin(struct, x, y, margin) {
    return x >= struct.x - margin && x < struct.x + struct.w + margin && y >= struct.y - margin && y < struct.y + struct.h + margin;
}

function moveExpeditions(dt) {
    let movedAny = false;

    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (!player || !player.activeExpeditions) continue;

        for (let i = player.activeExpeditions.length - 1; i >= 0; i--) {
            const exp = player.activeExpeditions[i];
            if (exp.isHolding) continue;

            const prevX = exp.x, prevY = exp.y;
            // Bažina zdržuje podle toho, jaká část armády v ní je, a velkou armádu víc
            const step = C.EXPEDITION_SPEED * (1 - (exp.inSwamp || 0) * (1 - swampSpeed(exp.unitsLeft))) * dt;

            if (exp.arrived || exp.besieging) {
                const foe = forestCover(exp) > 0.5 ? null : foeNextTo(exp); // z lesa se nevybíhá, přišlo by se o krytí
                if (foe) walkTowards(exp, foe.x, foe.y, step);
                else if (exp.arrived && Math.hypot(exp.targetX - exp.x, exp.targetY - exp.y) > step) walkTowards(exp, exp.targetX, exp.targetY, step);
                if (exp.x !== prevX || exp.y !== prevY) {
                    movedAny = true;
                    exp.standing = 0;
                    revealAlong(playerId, prevX, prevY, exp.x, exp.y, exp.unitsLeft);
                }
                if (exp.arrived || foe) continue;
            }

            // v238: Jde se po bodech cesty kolem hor, poslední z nich je cíl
            const goal = nextWaypoint(exp);
            const isLastLeg = exp.route.points.length === 1;
            const remaining = Math.hypot(goal.x - exp.x, goal.y - exp.y);

            if (isLastLeg && remaining <= step && moveArmyTo(exp, exp.targetX, exp.targetY)) {
                exp.progress = 1;
            } else if (remaining > 0) {
                walkTowards(exp, goal.x, goal.y, step);

                // Stojí u překážky a nikdo na ni neútočí: dál to nejde, ať to hráč (i AI) ví
                const isStuck = exp.contactN === 0 && Math.hypot(exp.x - prevX, exp.y - prevY) < step * 0.1;
                exp.blockedFor = isStuck ? (exp.blockedFor || 0) + dt : 0;
                if (!isStuck) exp.replanned = false;
                else if (exp.blockedFor > 1 && !exp.replanned) {
                    // Něco ji odtlačilo z cesty: jednou zkusí najít novou z místa, kde je
                    exp.replanned = true;
                    exp.route = null;
                }
                if (exp.blockedFor >= C.ARMY_BLOCKED_AFTER) {
                    exp.blockedFor = 0;
                    exp.isHolding = true;
                    exp.blocked = true;
                    tell(playerId, `Expedice #${exp.id} nemůže dál, v cestě je překážka.`, 'warn');
                }

                if (exp.route) exp.progress = Math.max(0, Math.min(0.999, 1 - routeLeft(exp) / (exp.route.length || 1)));
            }

            if (exp.x !== prevX || exp.y !== prevY) {
                movedAny = true;
                revealAlong(playerId, prevX, prevY, exp.x, exp.y, exp.unitsLeft); // FOG OF WAR
            }

            if (exp.progress >= 1) {
                exp.progress = 1;
                // v234: Bráněnou základnu nejde zabrat pouhým dojezdem. Armáda u ní stojí
                // a bojuje; jakmile obránci padnou, dojezd se vyhodnotí sám.
                if (isDefendedBase(playerId, G.getStructureAt(exp.targetX, exp.targetY))) {
                    if (!exp.besieging) {
                        exp.besieging = true;
                        tell(playerId, `Základnu brání armáda, nejdřív ji musíš porazit!`, 'warn');
                    }
                    continue;
                }
                exp.arrived = true;
                if (!exp.garrison) handleExpeditionArrival(playerId, exp);
            }
        }
    }
    return movedAny;
}

function simulateArmies(dt) {
    const armies = stepArmies();
    const dead = resolveFrontCombat(armies, dt);

    if (!isClient()) {
        warnAboutFlanks(armies);
        dead.forEach(({ playerId, exp }) => {
            if (exp.post === undefined) {
                removeExpedition(playerId, exp.id);
                tell(playerId, `Expedice #${exp.id} padla v boji.`, 'warn');
            } else {
                removeFallenGuards();
                exp.touchedBy.forEach((units, id) => tell(id, `Strážci jsou poražení (${gameState.structures.get(exp.post).data.name}).`, 'win'));
            }
        });
        if (dead.length > 0) {
            stepArmies(); // uvolnit buňky padlých hned, ať po nich nezůstane stín do dalšího kroku
            updateExpeditionsPanel();
        }
        captureMinesByProximity();
    }

    // Klient si stopu armád barví sám, ať je plynulá, a jednou za čas ji srovná podle hostitele
    updateTerritory(allArmies(), dt);
    if (!isClient()) updateMatch(dt);
    rebuildArmyTexture();
}

// v237: Jednou za boj řekne hráči, že jeho armádu někdo napadl z boku
function warnAboutFlanks(armies) {
    for (const exp of armies) {
        if (exp.contactN === 0) exp.flankWarned = false;
        if (exp.flankWarned || exp.flank < 0.5) continue;
        exp.flankWarned = true;
        tell(exp.ownerId, `Expedici #${exp.id} napadli z boku! Ztrácí víc vojáků a zakopání jí tam nepomáhá.`, 'warn');
    }
}

// --- SKENOVÁNÍ DOLŮ (v175) ---
// v233: Místo všech 1000 staveb každý snímek se hledá jen v okně kolem armády, 10x za sekundu.
function captureMinesByProximity() {
    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (!player?.activeExpeditions) continue;

        player.activeExpeditions.forEach(exp => {
            if (exp.x === undefined) return;
            const reach = armyRadius(exp) + C.WORKER_PROXIMITY_RADIUS;
            const window = Math.ceil(reach) + 2;
            const cx = Math.round(exp.x), cy = Math.round(exp.y);
            const seen = new Set();

            for (let y = Math.max(0, cy - window); y <= Math.min(G.N - 1, cy + window); y++) {
                for (let x = Math.max(0, cx - window); x <= Math.min(G.N - 1, cx + window); x++) {
                    const handle = G.structAt[y * G.N + x];
                    if (handle < 0 || seen.has(handle)) continue;
                    seen.add(handle);

                    const s = G.getStructureByHandle(handle);
                    if (!s || !s.type.includes('mine') || s.ownerId === playerId) continue;
                    if (!isArmyNear(exp, s) || isGuarded(s)) continue;
                    captureStructure(playerId, s.id, true);

                    // v234: Armáda dosáhne o kousek dál, než odkrývá mlhu. Bez odkrytí by důl
                    // nebyl vidět a dělníci by z něj neměli cestu.
                    if (s.ownerId === playerId) {
                        const mine = G.centreOf(s), dist = Math.hypot(exp.x - mine.x, exp.y - mine.y);
                        revealMapAround(cx, cy, Math.ceil(dist) + 2, playerId);
                    }
                }
            }
        });
    }
}

// v234: Dokud u dolu nebo základny stojí armáda majitele, nejde je přebrat. U dolu by si ho
// jinak dvě armády přebíraly 10x za sekundu a oběma by zmizelo všechno zlato. Stejně brání důl strážci.
function isGuarded(struct) {
    if (guardsOf(struct)) return true;
    const owner = gameState.players[struct.ownerId];
    return !!owner && owner.activeExpeditions.some(exp => isArmyNear(exp, struct));
}

function isDefendedBase(attackerId, struct) {
    return !!struct && struct.type.includes('base') && struct.ownerId !== attackerId && isGuarded(struct);
}

function updateWorkers(dt) {
    if (!gameState.workers) gameState.workers = [];

    // 1. Spawning nových dělníků (z aktivních dolů k hradům)
    const MAX_DT = 0.5; // Ochrana proti obřím skokům při návratu z backgroundu
    const effectiveDt = Math.min(dt, MAX_DT);

    gameState.structures.forEach(s => {
        // v235: Doly všech hráčů jedou podle stejných pravidel, jen se cizí dělníci nekreslí.
        // v239: Klient v síti si pohybuje jen svými, a jen na okrasu: zlato počítá hostitel.
        if (s.ownerId && s.type.includes('mine') && (!isClient() || s.ownerId === gameState.myPlayerId)) {
            if (!s.workerTimer) s.workerTimer = 0;
            s.workerTimer += dt; // Zde používáme plné dt pro catch-up

            // v183: Ochrana proti obřím ekonomik rázům (max 15s backlog = 5 dělníků)
            if (s.workerTimer > 15.0) {
                console.log(`[ECONOMY] Catch-up dělníků u dolu ${s.id} omezen na 15s.`);
                s.workerTimer = 15.0;
            }

            // Robustní spawning - vychrlí dělníky po návratu z neaktivního Tabu
            let safetyCounter = 0;
            // v183: Přidán náhodný rozptyl (jitter), aby nevybíhali všichni stejně
            const spawnInterval = 3.0 + (Math.random() * 0.4 - 0.2);
            while (s.workerTimer >= spawnInterval && safetyCounter < 5) {
                s.workerTimer -= spawnInterval;
                spawnWorker(s);
                safetyCounter++;
            }
        }
    });

    // 2. Pohyb dělníků (v179 s podporou cest)
    for (let i = gameState.workers.length - 1; i >= 0; i--) {
        const w = gameState.workers[i];

        if (w.path && w.path.length > 1) {
            const nextPoint = w.path[1];
            const dist = Math.hypot(nextPoint.x - w.startX, nextPoint.y - w.startY);
            if (dist > 0) {
                w.progress += (C.WORKER_SPEED * effectiveDt) / dist;
            } else {
                w.progress = 1;
            }

            if (w.progress >= 1) {
                w.startX = nextPoint.x;
                w.startY = nextPoint.y;
                w.path.shift(); // Odstranit dosažený bod
                w.progress = 0;
            }
        } else {
            // Cesta skončila -> Doručení nebo smazání
            if (!w.isReturning) {
                // DORUČENÍ NÁKLADU DO HRADU (v177)
                if (!isClient()) gameState.players[w.ownerId].gold += w.rich ? 30 : 15;

                // Došel k hradu -> zpět k dolu
                w.isReturning = true;
                const mine = gameState.structures.get(w.mineId);
                if (mine) {
                    // v234: Zpět k dolu stejnou cestou, kterou přišel
                    w.path = w.route.slice().reverse();
                    w.progress = 0;
                } else {
                    gameState.workers.splice(i, 1);
                }
            } else {
                // Vrátil se do dolu -> zmizet
                gameState.workers.splice(i, 1);
            }
        }
    }
}

function spawnWorker(mine) {
    const ownerId = mine.ownerId;
    const base = findBase(ownerId);
    if (!base) return;

    // CÍLENÍ NA OKRAJ HRADU (v177)
    const mineCenter = { x: mine.x + mine.w / 2, y: mine.y + mine.h / 2 };
    const targetX = Math.max(base.x, Math.min(mineCenter.x, base.x + base.w));
    const targetY = Math.max(base.y, Math.min(mineCenter.y, base.y + base.h));

    // v179: Hledání bezpečné cesty (nekráčí tmou)
    // v234: Cestu si pamatuje důl a dělníci ji sdílejí. Mlha se nevrací, takže platí dál;
    // jednou za půl minuty se přepočítá, aby využila nově odkrytou zkratku.
    const now = performance.now();
    const routeKey = `${ownerId}|${base.id}`;
    if (!mine.route || mine.route.key !== routeKey || now > mine.route.expires) {
        const found = findPath(mineCenter.x, mineCenter.y, targetX, targetY, ownerId);
        if (!found) return; // Nenašel cestu (skrze objevenou mapu) -> dělník nevyběhne
        mine.route = { key: routeKey, path: found, expires: now + 30000 + Math.random() * 10000 };
    }
    const route = mine.route.path;

    gameState.workers.push({
        ownerId,
        mineId: mine.id, // v179: Aby věděl kam se vrátit
        rich: !!mine.data.rich, // v236: Bohatý důl dává dvojnásobek
        startX: mineCenter.x,
        startY: mineCenter.y,
        route: route,
        path: route.slice(),
        progress: 0,
        isReturning: false,
        pulseOffset: Math.random() * Math.PI * 2
    });
}

// Jednou za sekundu herního času
function gameTick() {
    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (isClient()) {
            // Trasu vybrané armády klient jen kreslí, stačí mu ji občas spočítat znovu
            player.activeExpeditions.forEach(exp => { exp.route = null; });
        } else if (!player.defeated) {
            player.gold += player.income; // pasivní příjem, zlato z dolů nosí dělníci
            handleMergingBetweenExpeditions(playerId); // v188: Merge Pass
        }
    }
    updateUI();
    updateExpeditionsPanel();
    gameState.needsRedraw = true;
}

// v188: Funkce pro plynulé slučování expedic stejného hráče
function handleMergingBetweenExpeditions(playerId) {
    const armies = gameState.players[playerId].activeExpeditions;

    // Merge probíhá pouze pokud obě expedice směřují na stejné místo a jsou u sebe
    for (let i = 0; i < armies.length; i++) {
        for (let j = i + 1; j < armies.length; j++) {
            const e1 = armies[i], e2 = armies[j];
            if (e1.garrison || e2.garrison) continue; // posádku základny řídí match.js
            if (e1.targetX !== e2.targetX || e1.targetY !== e2.targetY) continue;
            if (Math.hypot(e1.x - e2.x, e1.y - e2.y) >= 1.0) continue;

            // Ponecháme e1, přidáme k ní jednotky z e2
            e1.unitsLeft += e2.unitsLeft;
            e1.initialUnits += e2.initialUnits;
            removeExpedition(playerId, e2.id);
            tell(playerId, `Expedice #${e2.id} se sloučila s #${e1.id}. Celkem ${Math.round(e1.unitsLeft)} jednotek.`, 'info');
            return; // Pro jistotu vyskočíme, abychom nenarušili indexy pole uprostřed smyčky
        }
    }
}

export function removeExpedition(playerId, expId) {
    const player = gameState.players[playerId];
    player.activeExpeditions = player.activeExpeditions.filter(e => e.id !== expId);
}

export function handleExpeditionArrival(playerId, exp) {
    const player = gameState.players[playerId];
    revealArrival(playerId, exp);

    const struct = G.getStructureAt(exp.targetX, exp.targetY);
    if (!struct) {
        // Pouze odhalujeme mapu, už nezabíráme území "flekem"
        tell(playerId, `Expedice #${exp.id} dorazila na pozici [${exp.targetX}, ${exp.targetY}].`, 'info');
    } else if (struct.ownerId === playerId) {
        // Posílení vlastní budovy (zatím jen log)
        tell(playerId, `Expedice #${exp.id} dorazila k vlastní budově ${struct.data.name}.`, 'info');
    } else if (/mine|crystal_site|base/.test(struct.type)) {
        // v236: Samotný dojezd důl, krystalové místo ani základnu nezabere. Důl se platí
        // a místo i základnu je potřeba chvíli držet, obojí se vyhodnocuje podle blízkosti armády.
        const price = structurePrice(playerId, struct);
        if (struct.type.includes('mine') && player.gold < price) {
            tell(playerId, `Na ${struct.data.name} zatím nemáš dost zlata (stojí ${price}). Armáda u něj počká.`, 'warn');
        } else if (struct.type.includes('base') && gameState.matchTime < C.BASE_SIEGE_FROM) {
            tell(playerId, `Základnu jde dobýt až od ${C.BASE_SIEGE_FROM / 60}. minuty.`, 'warn');
        }
    } else if (struct.ownerId) {
        // v240: Cizí budovu nejde koupit, armáda ji ale vezme zadarmo
        tell(struct.ownerId, `${player.name} ti dobyl budovu ${struct.data.name}!`, 'warn');
        tell(playerId, `Expedice #${exp.id} dobyla budovu ${struct.data.name}.`, 'win');
        takeStructure(playerId, struct);
    } else {
        // Volná budova stojí stejně, ať ji hráč koupí na dálku, nebo k ní pošle armádu
        const price = structurePrice(playerId, struct);
        if (player.gold < price) {
            tell(playerId, `Na budovu ${struct.data.name} nemáš dost zlata (stojí ${price}).`, 'warn');
        } else {
            player.gold -= price;
            tell(playerId, `Expedice #${exp.id} koupila za ${price} zlata budovu ${struct.data.name}.`, 'win');
            takeStructure(playerId, struct);
        }
    }
    updateUI();
}

/** Budova přejde na hráče, ať ji koupil, nebo dobyl. */
function takeStructure(playerId, struct) {
    struct.ownerId = playerId;
    struct.type = 'owned_' + struct.type.replace('owned_', '');
    if (struct.type === 'owned_village' && !struct.data.drafted) {
        struct.data.drafted = true; // v240: vojáci z vesnice se přidají jen jednou za zápas
        gameState.players[playerId].units += struct.data.unit_bonus;
    }
    if (struct.type === 'owned_ancient_library') {
        const { x, y } = G.centreOf(struct);
        revealMapAround(x, y, struct.data.reveal_radius, playerId);
    }
    recalculatePlayerIncome(playerId);
    updateActionPanel();
    gameState.needsRedraw = true;
}

function decideForAI() {
    for (const pid in gameState.players) {
        if (gameState.players[pid].type === 'ai') {
            runAIDecision(pid);
        }
    }
}

// --- AKCE HRÁČE ---

/** Vybere budovu, na kterou hráč klikl, nebo výběr zruší (null). */
export function handleCellClick(struct) {
    gameState.selectedStructureId = struct ? struct.id : null;
    updateActionPanel();
    gameState.needsRedraw = true;
}

export function showExpeditionMenu(playerId, targetX, targetY, event) {
    const player = gameState.players[playerId];
    if (!player) return;
    const menu = createContextMenu(event.clientX, event.clientY);

    const sliderPercent = document.getElementById('expedition-slider').value;
    const units = Math.max(1, Math.ceil(player.units * (sliderPercent / 100)));

    const btn = document.createElement('button');
    btn.textContent = `Vyslat expedici (${units} jednotek)`;
    btn.onclick = () => {
        launchExpedition(playerId, targetX, targetY, units);
        removeContextMenu();
    };
    menu.appendChild(btn);
}

export function showCaptureMenu(playerId, struct, event) {
    const menu = createContextMenu(event.clientX, event.clientY);
    const player = gameState.players[playerId];
    if (!player) return;

    const price = structurePrice(playerId, struct);
    const btn = document.createElement('button');
    btn.textContent = `Obsadit ${struct.data.name} (${price} zlata)`;
    btn.onclick = () => {
        captureStructure(playerId, struct.id);
        removeContextMenu();
    };
    if (player.gold < price) btn.disabled = true;
    menu.appendChild(btn);
}


// v239: Všechny povely hráče začínají dotazem askHost(). V síťové hře ho pošle hostiteli a tady skončí,
// v lokální hře a u hostitele se povel provede rovnou.

let armyCounter = 0;

/** Postaví na mapu novou armádu. Čísla rozdává jen ten, kdo hru počítá, takže se dvě stejná nepotkají. */
export function createExpedition(playerId, x, y, targetX, targetY, units) {
    const exp = {
        id: ++armyCounter, x, y, targetX, targetY,
        unitsLeft: units, initialUnits: units, progress: 0, isHolding: false, arrived: false
    };
    gameState.players[playerId].activeExpeditions.push(exp);
    return exp;
}

export function launchExpedition(playerId, targetX, targetY, units) {
    if (askHost('launch', targetX, targetY, units)) return;
    const player = gameState.players[playerId];
    if (!player || player.units < units) return;
    const base = findBase(playerId);
    if (!base) {
        tell(playerId, "Nemůžeš vyslat jednotky, tvoje základna byla zničena nebo chybí!", 'warn');
        return;
    }
    ({ x: targetX, y: targetY } = nearestStandable(targetX, targetY)); // v238: do hor dojít nejde

    player.units -= units;
    const start = G.centreOf(base);
    const exp = createExpedition(playerId, start.x, start.y, targetX, targetY, units);
    updateExpeditionsPanel();
    updateUI();
    tell(playerId, `Expedice #${exp.id} vyslána na [${targetX}, ${targetY}] s ${units} jednotkami.`);
}

export function redirectExpedition(playerId, expId, targetX, targetY) {
    if (askHost('redirect', expId, targetX, targetY)) return;
    const exp = gameState.players[playerId]?.activeExpeditions.find(e => e.id === expId);
    if (!exp) return;
    ({ x: targetX, y: targetY } = nearestStandable(targetX, targetY));

    exp.targetX = targetX;
    exp.targetY = targetY;
    exp.progress = 0;
    exp.arrived = false;
    exp.besieging = false;
    exp.isHolding = false;
    exp.blocked = false;
    exp.dug = 0; // v237: Kdo se zvedne z místa, o zakopání přijde
    exp.garrison = false; // v236: Posádka, které hráč dá rozkaz, je dál obyčejná armáda
    exp.route = null;
    gameState.needsRedraw = true;

    tell(playerId, `Expedice #${exp.id} přesměrována na [${targetX}, ${targetY}].`);
}

// v237: Povel Stát. Armáda se zastaví a zakopává se, druhé zmáčknutí ji zase pošle dál.
export function toggleHold(playerId, expId) {
    if (askHost('hold', expId)) return;
    const exp = gameState.players[playerId]?.activeExpeditions.find(e => e.id === expId);
    if (!exp) return;
    exp.isHolding = !exp.isHolding;
    exp.blocked = false;
    exp.dug = 0;
    gameState.needsRedraw = true;
    if (exp.isHolding) {
        tell(playerId, `Expedice #${exp.id} stojí a zakopává se. Čelní útok jí pak ublíží o čtvrtinu míň.`, 'info');
    }
}

export function splitExpedition(playerId, expId, targetX, targetY, percent) {
    if (askHost('split', expId, targetX, targetY, percent)) return;
    const exp = gameState.players[playerId]?.activeExpeditions.find(e => e.id === expId);
    if (!exp || exp.unitsLeft < 2) return;
    ({ x: targetX, y: targetY } = nearestStandable(targetX, targetY));

    const splitUnits = Math.max(1, Math.floor(exp.unitsLeft * (percent / 100)));
    exp.unitsLeft -= splitUnits;
    exp.initialUnits = exp.unitsLeft; // Reset vizulu pro zbytek

    // Vytvoření nové expedice z odštěpených jednotek
    const newExp = createExpedition(playerId, exp.x, exp.y, targetX, targetY, splitUnits);
    newExp.anchor = exp.anchor; // v235: Odštěpený oddíl stojí tam, kde původní armáda (ne třeba za zdí)
    tell(playerId, `Expedice #${exp.id} rozdělena! Nová expedice #${newExp.id} vyslána s ${splitUnits} jednotkami.`);
}

export function gatherExpeditions(playerId, targetX, targetY) {
    if (gameState.selectedExpeditionIds.length === 0) return;

    // Tahle funkce armády jen nasměruje k sobě. Sloučí se samy v gameTick (Merge Pass), až se potkají.
    gameState.selectedExpeditionIds.forEach(id => redirectExpedition(playerId, id, targetX, targetY));
    logMessage(`Vydán rozkaz ke sjednocení u [${targetX}, ${targetY}].`, 'info');
}

/** Naverbuje vojáky do zásoby. count je počet, nebo 'max' za všechno zlato. */
export function buyUnits(playerId, count) {
    if (askHost('buy', count)) return;
    const player = gameState.players[playerId];
    if (!player) return;
    const affordable = affordableRecruits(player);
    const units = count === 'max' ? affordable : count;
    if (!Number.isInteger(units) || units < 1 || units > affordable) return;
    player.gold -= recruitCost(player, units);
    player.units += units;
    if (armySize(player) >= supplyLimit(player) && !player.knowsSupply) {
        player.knowsSupply = true;
        tell(playerId, `Víc než ${supplyLimit(player)} vojáků tvoje země neuživí, další stojí ${C.UNIT_COST_OVER_LIMIT} zlata místo ${C.UNIT_COST}. Zaber větší území.`, 'warn');
    }
    updateUI();
}

export function captureStructure(playerId, structId, isProximity = false) {
    if (askHost('capture', structId)) return;
    const struct = gameState.structures.get(structId);
    const player = gameState.players[playerId];
    // Povel z dvojkliku může přijít dvakrát, vlastní budovu znovu platit nejde
    if (!struct || !player || struct.ownerId === playerId) return;

    // v234: Koupit jde jen budova, kterou hráč na mapě vidí
    // v179: Doly, krystalová místa a základny se nekupují na dálku, k těm musí armáda
    if (!isProximity) {
        if (!G.isStructureVisible(struct, playerId)) return;
        let refusal = null;
        if (struct.type.includes('mine')) refusal = `Tento důl musíš aktivovat přiblížením jednotky!`;
        else if (struct.type.includes('base')) refusal = `Základnu nejde koupit, musíš ji dobýt armádou!`;
        else if (struct.type.includes('crystal_site')) refusal = `Krystalové místo nejde koupit, pošli k němu armádu!`;
        else if (struct.ownerId) refusal = `Cizí budovu nejde koupit, pošli k ní armádu!`;
        if (refusal) {
            tell(playerId, refusal, 'warn');
            return;
        }
    }

    const price = structurePrice(playerId, struct);
    if (player.gold < price) return;
    player.gold -= price;
    takeStructure(playerId, struct);
    updateUI();

    const isMine = struct.type.includes('mine');
    if (isMine) {
        const next = structurePrice(playerId, { type: 'mine', ownerId: null, data: {} });
        tell(playerId, `${struct.data.name} je tvůj za ${price} zlata. Další volný důl bude stát ${next}.`, 'win');
    }
    for (const otherId in gameState.players) {
        if (otherId === playerId ? isMine : !G.isStructureVisible(struct, otherId)) continue;
        tell(otherId, `Budova ${struct.data.name} byla obsazena hráčem ${player.name}!`, 'win');
    }
}

export function centerCameraOnBase() {
    const vp = document.getElementById('game-viewport');
    if (!vp) return;

    const myId = gameState.myPlayerId;
    const structures = Array.from(gameState.structures.values());
    const base = structures.find(s => s.ownerId === myId && s.type.includes('base'));

    if (base) {
        const centerX = base.x + base.w / 2;
        const centerY = base.y + base.h / 2;
        viewportState.gridPos.x = vp.clientWidth / 2 - (centerX * (C.CELL_SIZE + C.GAP_SIZE) * viewportState.scale);
        viewportState.gridPos.y = vp.clientHeight / 2 - (centerY * (C.CELL_SIZE + C.GAP_SIZE) * viewportState.scale);
    } else {
        const myIndex = gameState.players[myId]?.index || 0;
        const basePos = C.BASE_POSITIONS[myIndex];
        if (basePos) {
            viewportState.gridPos.x = vp.clientWidth / 2 - (basePos.x * (C.CELL_SIZE + C.GAP_SIZE) * viewportState.scale);
            viewportState.gridPos.y = vp.clientHeight / 2 - (basePos.y * (C.CELL_SIZE + C.GAP_SIZE) * viewportState.scale);
        }
    }
    gameState.needsRedraw = true;
}

export function revealMapAround(cx, cy, radius, playerId = gameState.myPlayerId) {
    const bit = G.playerBit(playerId);
    if (!bit) return;
    const isMe = playerId === gameState.myPlayerId;
    const r2 = radius * radius;

    for (let y = Math.max(0, Math.ceil(cy - radius)); y <= Math.min(C.GRID_SIZE - 1, cy + radius); y++) {
        for (let x = Math.max(0, Math.ceil(cx - radius)); x <= Math.min(C.GRID_SIZE - 1, cx + radius); x++) {
            if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r2) continue;
            const idx = y * G.N + x;
            if (G.visible[idx] & bit) continue;
            G.visible[idx] |= bit;
            // V218: Dynamický odpar mlhy v textuře pro lokálního hráče
            if (isMe) G.markDirty(x, y);
        }
    }
    if (isMe) gameState.needsRedraw = true;
}

export function revealMap(playerId = gameState.myPlayerId) {
    revealMapAround(Math.floor(C.GRID_SIZE / 2), Math.floor(C.GRID_SIZE / 2), C.GRID_SIZE, playerId);
    gameState.needsRedraw = true;
    logMessage('Mapa byla odhalena (Debug).');
}

// Export pro onclick v HTML
window.revealMap = revealMap;
window.initGame = initGame;
