console.log('[DEBUG] game.js loaded v=234');

import { db } from '../firebase-config.js?v=234';
import { ref, set, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";
import * as C from './config.js?v=234';
import { gameState, viewportState } from './state.js?v=234';
import { ui, updateUI, updateExpeditionsPanel, updateActionPanel, logMessage, createContextMenu, removeContextMenu } from './ui.js?v=234';
import { getServerTime, getExpPos, createStructure, placeRandomStructure, findPath, canBuildAt } from './utils.js?v=234';
import { drawBoard, initRendererCache, rebuildArmyTexture } from './renderer.js?v=234';
import * as G from './grid.js?v=234';
import { stepArmies, resetArmies, armyRadius } from './armies.js?v=234';
import { runAIDecision } from './ai.js?v=234';
import { Logger } from './logger.js?v=234';

// --- MULTIPLAYER (V201 ODDELENO) ---
import { setupMultiplayerSync, syncExpeditionToFirebase, removeExpeditionFromFirebase, syncActionToFirebase } from './multiplayer.js?v=234';
import { resolveFrontCombat } from './combat.js?v=234';

// v190: Pomocná funkce pro získání synchronizovaného času


export async function initGame(hostStatus = false, playerId = 'local_player', lobbyId = null, playersData = null) {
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

    // Vy�i�t�n� logu p�es UI modul
    const logEl = document.getElementById('log-container');
    if (logEl) logEl.innerHTML = '';

    removeContextMenu();

    // INICIALIZACE HR��� Z LOBBY DATA (ROZD�V�N� KARET)
    gameState.players = {};

    if (playersData) {
        // Se�adit hr��e konzistentn� (nap��klad abecedn� podle kl��e = po�ad� p�ipojen� do Firebase)
        // v233: AI hráči až za lidmi, aby člověk v lokální hře dostal první roh a první barvu
        const isAiId = (id) => id.startsWith('ai_');
        const playerIds = Object.keys(playersData).sort((a, b) => (isAiId(a) - isAiId(b)) || (a < b ? -1 : (a > b ? 1 : 0)));

        playerIds.forEach((id, index) => {
            if (index >= C.MAX_PLAYERS) return; // Z�chrana proti p�epln�n� mapy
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
                crystals: C.INITIAL_CRYSTALS,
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
    gameState.activeExpeditions = [];
    gameState.expeditionCounter = 0;
    gameState.fractionalUnits = 0;

    // Vracíme Promise, která se vyřeší, až se dokončí finishInit
    return new Promise((resolve, reject) => {
        // Vytvoření herního pole - SYNCHRONIZOVANÉ
        if (gameState.currentLobbyId) {
            syncWorldGeneration(resolve).catch(reject);
        } else {
            generateLocalWorld(resolve);
        }
    });
}

function generateTerrain() {
    for (let i = 0; i < G.N * G.N; i++) {
        if (Math.random() < C.TERRAIN_DENSITY) {
            G.terrain[i] = Math.random() < 0.6 ? G.TERRAIN_FOREST : G.TERRAIN_ROAD;
        }
    }
}

function generateLocalWorld(resolve) {
    generateTerrain();
    generateStructures();
    finishInit(resolve);
}

async function syncWorldGeneration(resolve) {
    const worldRef = ref(db, `lobbies/${gameState.currentLobbyId}/world`);

    if (gameState.isHost) {
        console.log("[WORLD] Hostitel generuje svět...");
        generateTerrain();
        // String pro bezpečný přenos: '0' = nic, '1' = les, '2' = cesta (stejný formát jako dřív)
        const terrainString = Array.from(G.terrain, G.terrainToChar).join('');

        // VYGENEROVAT BUDOVY PRED ODESLANIM NA FIREBASE
        generateStructures();

        // Uložit do Firebase přes bezpečný JSON string
        console.log("[WORLD] Nahrávám data světa a budov na server (bezpečné stringifikace)...");
        const structureArray = Array.from(gameState.structures.values());

        await set(worldRef, {
            terrainStr: terrainString,
            structuresJSON: JSON.stringify(structureArray),
            seed: Math.random(),
            sessionToken: gameState.sessionToken || 'legacy'
        });
        console.log("[WORLD] Data světa nahrána.");
        finishInit(resolve);
    } else {
        console.log(`[WORLD] Klient (${gameState.myPlayerId}) čeká na data světa pro session ${gameState.sessionToken}...`);

        let unsubWORLD;
        let isResolvedWORLD = false;

        unsubWORLD = onValue(worldRef, (snapshot) => {
            if (isResolvedWORLD) return;

            const data = snapshot.val();
            if (snapshot.exists() && data && data.terrainStr && data.structuresJSON) {
                // Skutečně checkneme token, abychom nenatáhli starou mapu z minulé relace!
                if (data.sessionToken === gameState.sessionToken || gameState.sessionToken === 'legacy') {
                    console.log("[WORLD] Aktuální Data světa dorazila! (v170)");
                    const tStr = data.terrainStr;
                    const remoteStructures = JSON.parse(data.structuresJSON);

                    // 1. Rekonstrukce terénu
                    for (let i = 0; i < G.N * G.N; i++) {
                        G.terrain[i] = G.charToTerrain(tStr[i]);
                    }

                    // 2. Rekonstrukce budov
                    gameState.structures.clear();
                    console.log(`[DEBUG] syncWorldGeneration: Rekonstruuji ${remoteStructures.length} budov ze serveru.`);

                    remoteStructures.forEach((s, idx) => {
                        // Musíme použít typ bez "owned_", protože createStructure si ho tam přidá, pokud má ownerId
                        const cleanType = s.type.replace('owned_', '').replace('visible_', '').replace('hidden_', '');
                        createStructure(cleanType, s.x, s.y, s.w, s.h, s.data, s.ownerId, s.id);

                        if (s.type.includes('base')) {
                            const isMine = (s.ownerId === gameState.myPlayerId);
                            console.log(`[DEBUG]   [${idx}] Budova type=${s.type}, owner=${s.ownerId}, IS_MINE=${isMine}, pos=[${s.x},${s.y}]`);
                        }
                    });

                    isResolvedWORLD = true;
                    if (unsubWORLD) unsubWORLD();

                    finishInit(resolve); // Svět a budovy už máme stažené z Firebase, spouštíme klienta!
                } else {
                    console.log("[WORLD] Ignoruji starý svět z minulé session...");
                }
            }
        });
    }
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

    // Náhodné struktury
    for (let i = 0; i < C.NUM_STRUCTURES; i++) {
        const rand = Math.random();
        if (rand < 0.35) placeRandomStructure('mine', 2, { name: 'Důl', income: 5, cost: 100 });
        else if (rand < 0.70) placeRandomStructure('village', 3, { name: 'Vesnice', unit_bonus: 7, cost: 75 });
        else if (rand < 0.85) placeRandomStructure('crystal_mine', 2, { name: 'Krystalový důl', income: 1, cost: 300 });
        else if (rand < 0.95) placeRandomStructure('ancient_library', 4, { name: 'Prastará knihovna', reveal_radius: 15, cost: 250 });
        else placeRandomStructure('trading_post', 3, { name: 'Tržiště', cost: 150 });
    }
}

function finishInit(resolveCallback) {
    // MULTIPLAYER SYNC: Připojit se k odběru cizích expedic
    if (gameState.currentLobbyId) {
        setupMultiplayerSync();
    }

    // ÚVODNÍ ODHALENÍ MAPY (aby nebyla černá obrazovka!)
    // Objevíme mapy všech aktivních hráčů okolo jejich základen, ale jen do jejich pohledu
    Object.values(gameState.players).forEach((p) => {
        const basePos = C.BASE_POSITIONS[p.index];
        if (basePos) {
            revealMapAround(basePos.x, basePos.y, 25, p.id); // v185: Zvýšen radius odhalení na 25
        }
    });

    // POJISTKA v185: Explicitní odhalení pro MĚ (lokálního hráče) znovu, pro jistotu 
    const myPos = C.BASE_POSITIONS[gameState.players[gameState.myPlayerId]?.index || 0];
    if (myPos) {
        revealMapAround(myPos.x, myPos.y, 25, gameState.myPlayerId);
    }

    // Viewport: Zacílit kameru hráče na JEHO základnu
    viewportState.scale = 0.5;
    // v184: Přidán malý delay, aby se stihl vykreslit DOM a viewport měl správné rozměry
    setTimeout(() => {
        centerCameraOnBase();
    }, 100);

    // attachEventListeners(initGame); // VOLÁ MAIN.JS kvuli závislostem

    // Smyčky
    gameState.logicIntervals = [];
    gameState.logicIntervals.push(setInterval(gameTick, 1000));
    gameState.logicIntervals.push(setInterval(aiDecisionLoop, 3000));

    // POJISTKA UI
    gameState.logicIntervals.push(setInterval(updateUI, 500));

    // Inicializujeme příjem, aby hráči začali správně
    Object.keys(gameState.players).forEach(pId => {
        recalculatePlayerIncome(pId);
    });

    updateUI();
    updateExpeditionsPanel();
    logMessage(`Vítej v Pixelové říši! Verze 234 aktivní. Hraješ jako ${gameState.players[gameState.myPlayerId]?.name || gameState.myPlayerId}.`, 'win');

    gameState.needsRedraw = true;
    initRendererCache(); // V218 Offscreen Canvas Vygenerování mapy
    lastPhysicsTime = performance.now();
    requestAnimationFrame(physicsLoop);

    // NYNÍ JE HRA KOMPLETNĚ PŘIPRAVENÁ A MŮŽEME ODKRÝT UI
    window.showScreen('game-ui');

    // Zapojení vstupních listenerů (mouse/keyboard events)
    import('../main.js?v=234').then(m => {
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
let lastPhysicsTime = performance.now();

let armySimAccumulator = 0;

// v233: Jedna smyčka na snímek: pohyb -> (10x za sekundu) obsazení buněk a boj -> kreslení.
export function physicsLoop(timestamp) {
    // Ochrana proti obřím skokům při návratu z neaktivního tabu
    const dt = Math.min(0.25, Math.max(0, (timestamp - lastPhysicsTime) / 1000));
    lastPhysicsTime = timestamp;

    const movedAny = moveExpeditions(dt);

    armySimAccumulator += dt;
    const simStep = 1 / C.ARMY_SIM_RATE;
    if (armySimAccumulator >= simStep) {
        // Při propadu FPS se kroky nedohání, jen se boji započítá skutečně uběhlý čas
        simulateArmies(armySimAccumulator);
        armySimAccumulator = 0;
    }

    // --- AKTUALIZACE DĚLNÍKŮ (v175) ---
    updateWorkers(dt);

    if (movedAny || gameState.workers.length > 0) gameState.needsRedraw = true;

    if (gameState.needsRedraw) {
        drawBoard();
        gameState.needsRedraw = false;
    }

    requestAnimationFrame(physicsLoop);
}

// v233: Do herního logu jen zprávy o mně, AI soupeř by ho jinak zahltil
function logFor(playerId, message, type = 'info') {
    if (playerId === gameState.myPlayerId) logMessage(message, type);
}

// Hráči, jejichž svět vyhodnocuje tento klient: já a AI (pokud jsem hostitel)
function isSimulatedHere(playerId) {
    return playerId === gameState.myPlayerId || (playerId.startsWith('ai_') && gameState.isHost);
}

function moveExpeditions(dt) {
    let movedAny = false;
    // V síťové hře zatím pozici diktuje čas (startTime + duration), takže armádu nejde zastavit.
    // Obsazení buněk i tak zabrání vnoření; zastavování o nepřítele je zatím jen v lokální hře.
    const timeDriven = !!gameState.currentLobbyId;

    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (!player || !player.activeExpeditions) continue;

        for (let i = player.activeExpeditions.length - 1; i >= 0; i--) {
            const exp = player.activeExpeditions[i];
            if (exp.x === undefined) {
                const pos = getExpPos(exp);
                exp.x = pos.x;
                exp.y = pos.y;
            }

            if (exp.isHolding || exp.arrived) continue;

            const prevX = exp.x, prevY = exp.y;

            if (timeDriven && exp.startTime && exp.duration) {
                // v181: ABSOLUTNÍ SYNCHRONIZACE POHYBU (startTime + duration)
                const elapsed = getServerTime() - (exp.startTime || 0);
                exp.progress = Math.max(0, Math.min(1, elapsed / exp.duration));
                exp.x = exp.startX + (exp.targetX - exp.startX) * exp.progress;
                exp.y = exp.startY + (exp.targetY - exp.startY) * exp.progress;
            } else {
                const toX = exp.targetX - exp.x, toY = exp.targetY - exp.y;
                const remaining = Math.hypot(toX, toY);
                const step = C.EXPEDITION_SPEED * dt;

                if (remaining <= step) {
                    exp.x = exp.targetX;
                    exp.y = exp.targetY;
                    exp.progress = 1;
                } else {
                    let vx = toX / remaining, vy = toY / remaining;
                    // Opřená o nepřítele: čím delší fronta, tím víc armáda brzdí, až zůstane stát.
                    // Než se zastaví, tlačí se střed dál a blob se o nepřítele rozlije do šířky.
                    // Pohyb od nepřítele (ústup) ani podél fronty se nebrzdí. Malý oddíl velkou armádu
                    // nezastaví - ta ho obteče a obklíčí.
                    if (exp.contactN > 0 && vx * exp.contactNX + vy * exp.contactNY > 0) {
                        // Zaokrouhlení dolů: i oddíl o jedné dvou buňkách se zastaví o první dotykovou hranu
                        const fullFront = Math.max(1, Math.floor(C.ARMY_FRONT_FULL * 2 * armyRadius(exp)));
                        const free = Math.max(0, 1 - exp.contactN / fullFront);
                        vx *= free;
                        vy *= free;
                    }
                    exp.x += vx * step;
                    exp.y += vy * step;

                    const total = Math.hypot(exp.targetX - exp.startX, exp.targetY - exp.startY) || 1;
                    exp.progress = Math.max(0, Math.min(0.999, 1 - Math.hypot(exp.targetX - exp.x, exp.targetY - exp.y) / total));
                }
            }

            if (exp.x !== prevX || exp.y !== prevY) {
                movedAny = true;
                // FOG OF WAR: odkrývat jen při přechodu na další buňku, ne každý snímek
                if (isSimulatedHere(playerId) && (Math.round(exp.x) !== Math.round(prevX) || Math.round(exp.y) !== Math.round(prevY))) {
                    const moveRevealRadius = Math.max(5, 2 + Math.floor(Math.sqrt(exp.unitsLeft) / 2));
                    const steps = Math.max(1, Math.ceil(Math.hypot(exp.x - prevX, exp.y - prevY)));
                    for (let s = 1; s <= steps; s++) {
                        revealMapAround(Math.round(prevX + (exp.x - prevX) * (s / steps)), Math.round(prevY + (exp.y - prevY) * (s / steps)), moveRevealRadius, playerId);
                    }
                }
            }

            if (exp.progress >= 1) {
                exp.progress = 1;
                // v234: Bráněnou základnu nejde zabrat pouhým dojezdem. Armáda u ní stojí
                // a bojuje; jakmile obránci padnou, dojezd se vyhodnotí sám.
                if (!exp.isRemote && isDefendedBase(playerId, G.getStructureAt(exp.targetX, exp.targetY))) {
                    if (!exp.besieging) {
                        exp.besieging = true;
                        logFor(playerId, `Základnu brání armáda, nejdřív ji musíš porazit!`, 'warn');
                    }
                    continue;
                }
                exp.arrived = true;
                if (!exp.isRemote) {
                    handleExpeditionArrival(playerId, exp);
                }
            }
        }
    }
    return movedAny;
}

function simulateArmies(dt) {
    const fronts = stepArmies();
    const dead = resolveFrontCombat(fronts, dt);

    dead.forEach(({ playerId, exp }) => {
        removeExpedition(playerId, exp.id);
        if (gameState.currentLobbyId) removeExpeditionFromFirebase(playerId, exp.id);
    });
    if (dead.length > 0) {
        stepArmies(); // uvolnit buňky padlých hned, ať po nich nezůstane stín do dalšího kroku
        updateExpeditionsPanel();
    }

    captureMinesByProximity();
    rebuildArmyTexture();
}

// --- SKENOVÁNÍ DOLŮ (v175) ---
// v233: Místo všech 1000 staveb každý snímek se hledá jen v okně kolem armády, 10x za sekundu.
function captureMinesByProximity() {
    for (const playerId in gameState.players) {
        // v187: Proximity capture vyhodnocujeme POUZE pro mě a pro AI (pokud jsem HOST)
        if (!isSimulatedHere(playerId)) continue;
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
                    if (!isInReach(exp, s) || isGuarded(s)) continue;
                    captureStructure(playerId, s.id, false, true);

                    // v234: Armáda dosáhne o kousek dál, než odkrývá mlhu. Bez odkrytí by důl
                    // nebyl vidět a dělníci by z něj neměli cestu.
                    if (s.ownerId === playerId) {
                        const dist = Math.hypot(exp.x - (s.x + s.w / 2), exp.y - (s.y + s.h / 2));
                        revealMapAround(cx, cy, Math.ceil(dist) + 2, playerId);
                    }
                }
            }
        });
    }
}

function isInReach(exp, struct) {
    if (exp.x === undefined) return false;
    const dist = Math.hypot(exp.x - (struct.x + struct.w / 2), exp.y - (struct.y + struct.h / 2));
    return dist <= armyRadius(exp) + C.WORKER_PROXIMITY_RADIUS + Math.max(struct.w, struct.h) / 2;
}

// v234: Dokud u dolu nebo základny stojí armáda majitele, nejde je přebrat. U dolu by si ho
// jinak dvě armády přebíraly 10x za sekundu a oběma by zmizelo všechno zlato.
function isGuarded(struct) {
    const owner = gameState.players[struct.ownerId];
    return !!owner && owner.activeExpeditions.some(exp => isInReach(exp, struct));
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
        // v179: Dělníci jsou pouze pro doly a POUZE pro mé vlastní doly (aby je neviděli jiní hráči)
        if (s.ownerId === gameState.myPlayerId && s.type.includes('mine')) {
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
                const player = gameState.players[w.ownerId];
                if (player && w.ownerId === gameState.myPlayerId) {
                    const amount = w.type === 'crystal' ? 5 : 15;
                    if (w.type === 'crystal') player.crystals += amount;
                    else player.gold += amount;
                    if (window.syncPlayerState) window.syncPlayerState();
                    if (window.updateUI) window.updateUI();
                }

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
    const base = Array.from(gameState.structures.values()).find(s => s.ownerId === ownerId && s.type.includes('base'));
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
        type: mine.type.includes('crystal') ? 'crystal' : 'gold',
        startX: mineCenter.x,
        startY: mineCenter.y,
        route: route,
        path: route.slice(),
        progress: 0,
        isReturning: false,
        pulseOffset: Math.random() * Math.PI * 2
    });
}

function gameTick() {
    for (const playerId in gameState.players) {
        const player = gameState.players[playerId];
        if (!player) continue;

        // Příjem zlata (pasivní: base + village)
        player.gold += player.income;

        // Údržba budov
        gameState.structures.forEach(s => {
            if (s && s.ownerId === playerId && s.data && s.data.upkeep) {
                player.gold -= s.data.upkeep.gold;
            }
        });

        // Produkce krystalů z dolů (V v177 odstraněno ve prospěch dělníků)
        // Krystaly se nyní přičítají v updateWorkers při doručení.

        // v233: Boj běží v simulateArmies (10x za sekundu). Sem patří jen odeslání ztrát do sítě,
        // jednou za sekundu, aby Host nezahltil Firebase.
        if (player.activeExpeditions) {
            if (gameState.currentLobbyId && gameState.isHost) {
                player.activeExpeditions.forEach(exp => {
                    if (exp.unitsDirty && exp.unitsLeft > 0) syncExpeditionToFirebase(playerId, exp);
                    exp.unitsDirty = false;
                });
            }
            handleMergingBetweenExpeditions(playerId); // v188: Merge Pass
        }
    }
    updateUI();
    updateExpeditionsPanel();
    gameState.needsRedraw = true;
}

// v188: Funkce pro plynulé slučování expedic stejného hráče
function handleMergingBetweenExpeditions(playerId) {
    // VYZNAMNY FIX V228: Slučování letek zpracovává POUZE JEJICH MAJITEL. 
    // Tím zamezíme masivnímu Firebase Race Conditionu, kdy Host a Klient pálili 
    // syncExpeditionToFirebase současně (a Firebase na oplátku vracely přeškrtané smazané ghosty).
    if (gameState.currentLobbyId && playerId !== gameState.myPlayerId) return;

    const player = gameState.players[playerId];
    if (!player || !player.activeExpeditions || player.activeExpeditions.length < 2) return;

    // Merge probíhá pouze pokud obě expedice směřují na stejné místo a jsou u sebe
    for (let i = 0; i < player.activeExpeditions.length; i++) {
        for (let j = i + 1; j < player.activeExpeditions.length; j++) {
            const e1 = player.activeExpeditions[i];
            const e2 = player.activeExpeditions[j];

            if (!e1 || !e2) continue;
            if (e1.unitsLeft <= 0 || e2.unitsLeft <= 0) continue; // Neviditelní duchové z předchozích sessionů se nesmí slučovat

            // Musí mít stejný cíl
            if (e1.targetX !== e2.targetX || e1.targetY !== e2.targetY) continue;

            const p1 = getExpPos(e1), p2 = getExpPos(e2);
            const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);

            if (dist < 1.0) {
                // SLOUČENÍ!
                // Očištění starých dat kvůli Firebase JSON restrikcím (NaN by schodilo celý serverový update)
                const safeInitialE1 = isNaN(e1.initialUnits) || e1.initialUnits === undefined ? e1.unitsLeft : e1.initialUnits;
                const safeInitialE2 = isNaN(e2.initialUnits) || e2.initialUnits === undefined ? e2.unitsLeft : e2.initialUnits;

                // Ponecháme e1, přidáme k ní jednotky z e2
                e1.unitsLeft += e2.unitsLeft;
                e1.initialUnits = safeInitialE1 + safeInitialE2;

                logFor(playerId, `Expedice #${e2.id} se sloučila s #${e1.id}. Celkem ${Math.round(e1.unitsLeft)} jednotek.`, 'info');

                // Odstranit e2
                const e2Id = e2.id;
                removeExpedition(playerId, e2Id);

                // Host zapisuje výsledek slučování všech hráčů pro všechny
                if (gameState.currentLobbyId) {
                    removeExpeditionFromFirebase(playerId, e2Id);
                    syncExpeditionToFirebase(playerId, e1);
                }

                gameState.needsRedraw = true;
                return; // Pro jistotu vyskočíme, abychom nenarušili indexy pole uprostřed smyčky
            }
        }
    }
}

function redirectExpeditionToHome(playerId, exp) {
    const base = Array.from(gameState.structures.values()).find(s => s.ownerId === playerId && s.type.includes('base'));
    if (base) {
        if (!exp.isReturning) {
            logFor(playerId, `Expedice #${exp.id} panikaří a ustupuje k základně!`, 'warn');
            exp.isReturning = true;
            redirectExpedition(playerId, exp.id, base.x + base.w / 2, base.y + base.h / 2);
        }
    }
}

export function removeExpedition(playerId, expId) {
    const player = gameState.players[playerId];
    if (player) {
        player.activeExpeditions = player.activeExpeditions.filter(e => e.id !== expId);

        // MULTIPLAYER SYNC: Pouze majitel maže z Firebase!
        if (playerId === gameState.myPlayerId && gameState.currentLobbyId) {
            removeExpeditionFromFirebase(playerId, expId);
        }

        logFor(playerId, `Expedice #${expId} dorazila nebo byla zničena.`, 'info');
    }
}

export function handleExpeditionArrival(playerId, exp) {
    const tx = exp.targetX;
    const ty = exp.targetY;
    const player = gameState.players[playerId];
    if (!player) return;
    // v233: Do logu jen moje expedice, AI soupeř by ho jinak zahltil
    const say = playerId === gameState.myPlayerId ? logMessage : () => { };

    // Dynamický rádius odhalení v cíli (výraznější pro větší armády)
    const arrivalRevealRadius = Math.max(7, 4 + Math.floor(Math.sqrt(exp.unitsLeft) / 2));

    if (isSimulatedHere(playerId)) {
        revealMapAround(tx, ty, arrivalRevealRadius, playerId);
    }

    const struct = G.getStructureAt(tx, ty);

    if (struct) {
        if (struct.ownerId === playerId) {
            // Posílení vlastní budovy (zatím jen log)
            say(`Expedice #${exp.id} dorazila k vlastní budově ${struct.data.name}.`, 'info');
        } else {
            // Boj o budovu
            if (isDefendedBase(playerId, struct)) return; // dojezd cizí armády ze sítě
            const defenderId = struct.ownerId;
            if (defenderId) {
                // TODO: Skutečný souboj, zatím automatické obsazení
                say(`Expedice #${exp.id} dobyla ${struct.data.name} pro ${player.name} !`, 'win');
                struct.ownerId = playerId;
                struct.type = 'owned_' + struct.type.replace('owned_', '').replace('visible_', '').replace('hidden_', '');
            } else {
                // Obsazení prázdné budovy
                say(`Expedice #${exp.id} obsadila opuštěnou ${struct.data.name}.`, 'win');
                struct.ownerId = playerId;
                struct.type = 'owned_' + struct.type.replace('owned_', '').replace('visible_', '').replace('hidden_', '');
            }
        }
    } else {
        // Pouze odhalujeme mapu, už nezabíráme území "flekem"
        say(`Expedice #${exp.id} dorazila na pozici [${tx}, ${ty}].`, 'info');
    }

    recalculatePlayerIncome(playerId);
    updateUI();
    updateActionPanel();
}

function aiDecisionLoop() {
    for (const pid in gameState.players) {
        if (gameState.players[pid].type === 'ai') {
            runAIDecision(pid);
        }
    }
}

// --- AKCE HRÁČE ---

export function handleCellClick(x, y) {
    const struct = G.getStructureAt(x, y);
    gameState.selectedStructureId = struct ? struct.id : null;
    updateActionPanel();
    gameState.needsRedraw = true;
}

export function showExpeditionMenu(playerId, targetX, targetY, event) {
    addExpeditionButton(createContextMenu(event.clientX, event.clientY), playerId, targetX, targetY);
}

function addExpeditionButton(menu, playerId, targetX, targetY) {
    const player = gameState.players[playerId];
    if (!player) return;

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

export function showBuildMenu(playerId, x, y, event) {
    const menu = createContextMenu(event.clientX, event.clientY);
    const types = ['mine', 'barracks', 'watchtower'];

    // v234: Stavební menu se otevírá i kolem základny, vyslat armádu tam musí jít pořád
    addExpeditionButton(menu, playerId, x, y);

    types.forEach(type => {
        const def = C.BUILDINGS[type];
        if (!def) return;
        const crystals = def.cost.crystals || 0;
        const hasRoom = canBuildAt(playerId, x, y, def.size);
        const btn = document.createElement('button');
        btn.textContent = `Postavit ${def.name} (${def.cost.gold} zlata${crystals ? `, ${crystals} krystalů` : ''})${hasRoom ? '' : ' - málo místa'}`;
        btn.onclick = () => {
            buildStructure(playerId, x, y, type);
            removeContextMenu();
        };
        const player = gameState.players[playerId];
        if (!hasRoom || (player && (player.gold < (def.cost.gold || 0) || player.crystals < crystals))) btn.disabled = true;
        menu.appendChild(btn);
    });
}

export function showCaptureMenu(playerId, struct, event) {
    const menu = createContextMenu(event.clientX, event.clientY);
    const player = gameState.players[playerId];
    if (!player) return;

    const btn = document.createElement('button');
    btn.textContent = `Obsadit ${struct.data.name} (${struct.data.cost} zlata)`;
    btn.onclick = () => {
        captureStructure(playerId, struct.id);
        removeContextMenu();
    };
    if (player.gold < (struct.data.cost || 0)) btn.disabled = true;
    menu.appendChild(btn);
}


export function launchExpedition(playerId, targetX, targetY, units, sourceX = null, sourceY = null) {
    const player = gameState.players[playerId];
    if (!player || player.units < units) return;

    // Dynamické určení startu - buď z parametru, nebo z hlavní základny hráče
    let finalSourceX = sourceX;
    let finalSourceY = sourceY;

    if (finalSourceX === null || finalSourceY === null) {
        // Hledáme základnu podle ID hráče
        const structures = Array.from(gameState.structures.values());
        console.log(`[DEBUG] launchExpedition: Hledám základnu pro ${playerId}. Celkem budov: ${structures.length}`);

        const base = structures.find(s => {
            const match = (s.ownerId === playerId && s.type.includes('base'));
            if (s.type.includes('base')) {
                console.log(`[DEBUG] - Kontrola budovy ${s.id}: type=${s.type}, owner=${s.ownerId}, match=${match}`);
            }
            return match;
        });

        if (base) {
            finalSourceX = base.x + Math.floor(base.w / 2);
            finalSourceY = base.y + Math.floor(base.h / 2);
        } else {
            console.error(`[CRITICAL] Hráč ${playerId} nemá na mapě žádnou základnu! Jednotky nevyslány.`);
            logMessage("Nemůžeš vyslat jednotky, tvoje základna byla zničena nebo chybí!", 'error');
            return;
        }
    }

    player.units -= units;
    const dist = Math.hypot(targetX - finalSourceX, targetY - finalSourceY);
    const duration = (dist / C.EXPEDITION_SPEED) * 1000; // ms

    const exp = {
        id: 'exp_' + Date.now() + '_' + Math.floor(Math.random() * 10000), // Bezpečné unikátní ID (řeší kolize po F5)
        startX: finalSourceX,
        startY: finalSourceY,
        targetX,
        targetY,
        unitsLeft: units,
        initialUnits: units,
        x: finalSourceX,
        y: finalSourceY,
        progress: 0,
        startTime: getServerTime(), // v190 Sync
        duration: duration,
        isHolding: false,
        arrived: false
    };
    player.activeExpeditions.push(exp);
    updateExpeditionsPanel();
    updateUI();
    logFor(playerId, `Expedice #${exp.id} vyslána na [${targetX}, ${targetY}] s ${units} jednotkami.`);

    // MULTIPLAYER SYNC
    if (gameState.currentLobbyId && (playerId === gameState.myPlayerId || (playerId.startsWith('ai_') && gameState.isHost))) {
        syncExpeditionToFirebase(playerId, exp);
    }
}


export function redirectExpedition(playerId, expId, targetX, targetY) {
    const player = gameState.players[playerId];
    if (!player) return;
    const exp = player.activeExpeditions.find(e => e.id === expId);
    if (!exp) return;

    // Aktuální pozice se stává novým startem
    const { x: curX, y: curY } = getExpPos(exp);

    exp.startX = curX;
    exp.startY = curY;
    exp.targetX = targetX;
    exp.targetY = targetY;
    exp.progress = 0;
    exp.arrived = false;
    exp.besieging = false;
    exp.isHolding = false;

    // Přepočet času pro synchronizaci k pohybu
    const newDist = Math.hypot(targetX - curX, targetY - curY);
    exp.duration = (newDist / C.EXPEDITION_SPEED) * 1000;
    exp.startTime = getServerTime(); // v190 Sync

    gameState.needsRedraw = true;

    logFor(playerId, `Expedice #${exp.id} přesměrována na [${Math.round(targetX)}, ${Math.round(targetY)}].`);

    // MULTIPLAYER SYNC PESMROVN
    // Pokud použijeme partialUpdate = true, pošle to do Firebase přes příkaz update()
    // pouze souřadnice. Nepošle se proměnná `unitsLeft`.
    if (gameState.currentLobbyId && (playerId === gameState.myPlayerId || (playerId.startsWith('ai_') && gameState.isHost))) {
        syncExpeditionToFirebase(playerId, exp, true);
    }
}

export function splitExpedition(playerId, expId, targetX, targetY, percent) {
    const player = gameState.players[playerId];
    if (!player) return;
    const exp = player.activeExpeditions.find(e => e.id === expId);
    if (!exp || exp.unitsLeft < 2) return;

    const splitUnits = Math.max(1, Math.floor(exp.unitsLeft * (percent / 100)));
    exp.unitsLeft -= splitUnits;
    exp.initialUnits = exp.unitsLeft; // Reset vizulu pro zbytek

    const { x: curX, y: curY } = getExpPos(exp);

    // Vytvoření nové expedice z odštěpených jednotek
    const dist = Math.hypot(targetX - curX, targetY - curY);
    const duration = (dist / C.EXPEDITION_SPEED) * 1000;

    const newExp = {
        id: 'exp_' + Date.now() + '_' + Math.floor(Math.random() * 10000), // Fix F5 kolizí u odštěpených
        startX: curX,
        startY: curY,
        targetX,
        targetY,
        unitsLeft: splitUnits,
        initialUnits: splitUnits,
        x: curX,
        y: curY,
        progress: 0,
        startTime: getServerTime(), // v191 Sync
        duration: duration,
        isHolding: false
    };
    player.activeExpeditions.push(newExp);
    logFor(playerId, `Expedice #${exp.id} rozdělena! Nová expedice #${newExp.id} vyslána s ${splitUnits} jednotkami.`);

    // MULTIPLAYER SYNC ROZDLEN A ZMENEN PVODN
    if (gameState.currentLobbyId && (playerId === gameState.myPlayerId || (playerId.startsWith('ai_') && gameState.isHost))) {
        syncExpeditionToFirebase(playerId, exp);
        syncExpeditionToFirebase(playerId, newExp);
    }
}

export function gatherExpeditions(playerId, targetX, targetY) {
    const player = gameState.players[playerId];
    if (!player) return;

    const selectedIds = gameState.selectedExpeditionIds;
    if (selectedIds.length === 0) return;

    // Tato funkce nov� pouze nasm�ruje jednotky k sob�. 
    // Fyzick� slou�en� prob�hne plynule v gameTick (Merge Pass), a� se k sob� arm�dy p�ibl��.
    selectedIds.forEach(id => {
        redirectExpedition(playerId, id, targetX, targetY);
    });

    logMessage(`Vyd�n rozkaz ke sjednocen� u [${targetX}, ${targetY}].`, 'info');
}

export function buildStructure(playerId, x, y, type, isRemoteAction = false, remoteId = null) {
    const structDef = C.BUILDINGS[type];
    const player = gameState.players[playerId];
    if (!structDef || !player) return;

    if (!isRemoteAction) {
        const { gold = 0, crystals = 0 } = structDef.cost;
        if (player.gold < gold || player.crystals < crystals) return;
        if (!canBuildAt(playerId, x, y, structDef.size)) return;
        player.gold -= gold;
        player.crystals -= crystals;
    }

    // Cena musí být číslo jako u budov z mapy, jinak by obsazení nepřítelem udělalo ze zlata NaN
    const data = { ...structDef, cost: structDef.cost.gold };
    const id = remoteId || `build_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    createStructure('owned_' + type, x, y, structDef.size, structDef.size, data, playerId, id);
    updateUI();

    // MULTIPLAYER SYNC: bez toho by postavenou budovu viděl jen její majitel
    if (!isRemoteAction && gameState.currentLobbyId) {
        syncActionToFirebase({ type: 'build', structureId: id, buildingType: type, x, y, playerId });
    }
}

export function captureStructure(playerId, structId, isRemoteAction = false, isProximity = false) {
    const struct = gameState.structures.get(structId);
    const player = gameState.players[playerId];
    if (!struct || !player) return;

    // v179: Doly se nesmí dát "koupit" přes UI. Pouze blízkostí.
    if (struct.type.includes('mine') && !isProximity && !isRemoteAction) {
        logMessage(`Tento důl musíš aktivovat přiblížením jednotky!`, 'warn');
        return;
    }

    // v234: Koupit jde jen budova, kterou hráč na mapě vidí, a nikdy ne základna
    if (!isRemoteAction && !isProximity) {
        if (!G.isVisible(struct.x, struct.y, playerId)) return;
        if (struct.type.includes('base')) {
            logFor(playerId, `Základnu nejde koupit, musíš ji dobýt armádou!`, 'warn');
            return;
        }
    }

    if (!isRemoteAction && player.gold < (struct.data.cost || 0)) return;

    if (!isRemoteAction) player.gold -= (struct.data.cost || 0);
    struct.ownerId = playerId;

    // v187: Agresivní normalizace typu budovy (odstranění všech prefixů před přidáním owned_)
    // Dříve se stávalo, že typ byl např. 'owned_owned_mine', což rozbíjelo ikony (otazníky ??).
    const baseType = struct.type.replace('owned_', '').replace('visible_', '').replace('hidden_', '');
    struct.type = 'owned_' + baseType;

    if (struct.type === 'owned_village') player.units += struct.data.unit_bonus;
    if (struct.type === 'owned_ancient_library') revealMapAround(struct.x, struct.y, struct.data.reveal_radius, playerId);

    updateUI();
    updateActionPanel();
    recalculatePlayerIncome(playerId);
    gameState.needsRedraw = true;
    if (playerId === gameState.myPlayerId || G.isVisible(struct.x, struct.y, gameState.myPlayerId)) {
        logMessage(`Budova ${struct.data.name} byla obsazena hráčem ${player.name}!`, 'win');
    }

    // MULTIPLAYER SYNC
    if (!isRemoteAction && gameState.currentLobbyId) {
        syncActionToFirebase({
            type: 'capture',
            structureId: structId,
            playerId: playerId
        });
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

    for (let y = Math.max(0, cy - radius); y <= Math.min(C.GRID_SIZE - 1, cy + radius); y++) {
        for (let x = Math.max(0, cx - radius); x <= Math.min(C.GRID_SIZE - 1, cx + radius); x++) {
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
window.captureStructure = captureStructure;
window.revealMap = revealMap;
window.initGame = initGame;
