// js/modules/match.js
// Pravidla zápasu (v236): krystalová místa, body, dobytí základny, obrana z domova a konec hry.
// Počítá je lokální hra nebo hostitel síťové hry (v239), ostatní od něj dostávají hotový stav.
console.log('[DEBUG] match.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { gameState } from './state.js?v=240';
import { armyRadius, isArmyNear } from './armies.js?v=240';
import { showMatchResult } from './ui.js?v=240';
import { largestLandOwner, clearLand } from './territory.js?v=240';
import { recalculatePlayerIncome, revealMapAround, createExpedition } from './game.js?v=240';
import { tell, tellAll } from './multiplayer.js?v=240';
import { guardsOf } from './guards.js?v=240';
import { updateVeins } from './vein.js?v=240';
import { countVillages } from './supply.js?v=240';

/** Kolik hráč za budovu zaplatí. Volný důl i vesnice zdražují s počtem vlastních, cizí důl stojí vždy stejně. */
export function structurePrice(playerId, struct) {
    if (struct.type.includes('village')) return struct.data.cost + C.VILLAGE_PRICE_STEP * countVillages(playerId);
    if (!struct.type.includes('mine')) return struct.data.cost || 0;
    if (struct.ownerId) return C.MINE_CAPTURE_PRICE;
    return C.MINE_BASE_PRICE + C.MINE_PRICE_STEP * countMines(playerId);
}

let pointTimer = 0;
let announced = new Set();

export function findBase(playerId) {
    for (const s of gameState.structures.values()) {
        if (s.ownerId === playerId && s.type.includes('base')) return s;
    }
    return null;
}

export function allSites() {
    return Array.from(gameState.structures.values()).filter(s => s.type.includes('crystal_site'));
}

function announceOnce(key, message, type = 'win') {
    if (announced.has(key)) return;
    announced.add(key);
    tellAll(message, type);
}

function setOwner(struct, playerId) {
    struct.ownerId = playerId;
    const plain = struct.type.replace('owned_', '');
    struct.type = playerId ? 'owned_' + plain : plain;
}

export function startMatch() {
    pointTimer = 0;
    announced = new Set();
    gameState.matchTime = 0;
    gameState.matchOver = null;
    Object.values(gameState.players).forEach(p => { p.points = 0; p.defeated = false; });
    // Krystalová místa vidí od začátku všichni
    allSites().forEach(site => {
        const c = G.centreOf(site);
        for (const playerId in gameState.players) revealMapAround(c.x, c.y, C.SITE_REVEAL_RADIUS, playerId);
    });
}

/** Násobek bodů podle času: ke konci má každé místo větší váhu. */
export function pointMultiplier(time = gameState.matchTime) {
    if (time < C.MATCH_POINTS_FROM) return 0;
    if (time >= C.MATCH_TRIPLE_FROM) return 3;
    return time >= C.MATCH_DOUBLE_FROM ? 2 : 1;
}

/** Jeden krok pravidel, 10x za sekundu herního času. */
export function updateMatch(dt) {
    if (gameState.matchOver) return;
    gameState.matchTime += dt;

    for (const playerId in gameState.players) {
        if (!gameState.players[playerId].defeated) updateHome(playerId, dt);
    }
    updateSites(dt);
    updateVeins(dt);
    updateSieges(dt);
    if (!gameState.matchOver) updatePoints(dt);
}

// --- KRYSTALOVÁ MÍSTA ---
// Místo získá ten, kdo u něj chvíli stojí sám. Zůstane mu, i když odejde, ale kdokoli mu ho může vzít.
function updateSites(dt) {
    allSites().forEach(site => {
        if (guardsOf(site)) return; // v240: nejdřív se musí porazit strážci
        const present = [];
        for (const playerId in gameState.players) {
            if (gameState.players[playerId].activeExpeditions.some(e => e.unitsLeft >= C.SITE_MIN_UNITS && isArmyNear(e, site))) present.push(playerId);
        }
        const capture = site.capture;
        if (present.length > 1) return; // přetahovaná: čeká se, kdo zbude

        const visitor = present[0];
        if (!visitor || visitor === site.ownerId) {
            if (capture) {
                capture.time -= dt * 2;
                if (capture.time <= 0) site.capture = null;
            }
            return;
        }
        if (!capture || capture.by !== visitor) {
            site.capture = { by: visitor, time: 0 };
            tell(site.ownerId, `${gameState.players[visitor].name} ti bere krystalové místo!`, 'warn');
        }
        site.capture.time += dt;
        if (site.capture.time < C.SITE_CAPTURE_TIME) return;

        tell(site.ownerId, `Krystalové místo je ztracené!`, 'warn');
        setOwner(site, visitor);
        site.capture = null;
        tell(visitor, `Krystalové místo je tvoje. Drž ho, dává body k vítězství!`, 'win');
        gameState.needsRedraw = true;
    });
}

// --- BODY ---
function updatePoints(dt) {
    const time = gameState.matchTime;
    if (time >= C.MATCH_POINTS_FROM) announceOnce('start', `Krystalová místa začala dávat body. Kdo má první ${C.MATCH_POINTS_TO_WIN}, vyhrává!`);
    if (time >= C.MATCH_DOUBLE_FROM) announceOnce('double', 'Body se teď počítají dvojnásobně!');
    if (time >= C.MATCH_TRIPLE_FROM) announceOnce('triple', 'Body se teď počítají trojnásobně!');

    const multiplier = pointMultiplier(time);
    if (multiplier > 0) {
        pointTimer += dt;
        if (pointTimer >= C.MATCH_POINT_INTERVAL) {
            pointTimer -= C.MATCH_POINT_INTERVAL;
            allSites().forEach(site => {
                const owner = gameState.players[site.ownerId];
                if (owner) owner.points += multiplier;
            });
            const landLeader = gameState.players[largestLandOwner()];
            if (landLeader) landLeader.points += multiplier;
        }
    }

    const ranking = rankPlayers();
    if (ranking[0].points >= C.MATCH_POINTS_TO_WIN) endMatch(winnerOf(ranking), 'points');
    else if (time >= C.MATCH_END) endMatch(winnerOf(ranking), 'time');
}

function rankPlayers() {
    return Object.values(gameState.players).filter(p => !p.defeated)
        .sort((a, b) => (b.points - a.points) || (b.land - a.land));
}

function winnerOf(ranking) {
    const [first, second] = ranking;
    return second && first.points === second.points && first.land === second.land ? null : first.id;
}

// --- DOMOV: vojáci doma brání základnu a armáda, která dojde domů, se vrátí do zásoby ---
function updateHome(playerId, dt) {
    const player = gameState.players[playerId];
    const base = findBase(playerId);
    if (!base) return;
    const home = G.centreOf(base);

    // Kdo ohrožuje základnu
    let threat = 0, nearest = null, nearestDist = Infinity;
    for (const otherId in gameState.players) {
        if (otherId === playerId) continue;
        for (const enemy of gameState.players[otherId].activeExpeditions) {
            if (enemy.x === undefined || enemy.garrison) continue;
            const dist = Math.hypot(enemy.x - home.x, enemy.y - home.y) - armyRadius(enemy);
            if (dist > base.w / 2 + C.GARRISON_RANGE) continue;
            threat += enemy.unitsLeft;
            if (dist < nearestDist) { nearestDist = dist; nearest = enemy; }
        }
    }

    let garrison = player.activeExpeditions.find(e => e.garrison);
    if (nearest) {
        // Vyběhne jen tolik obránců, kolik je potřeba. Pár otravných vojáků tak nezaměstná celou zálohu.
        const wanted = Math.ceil(threat * C.GARRISON_RATIO) + 5 - (garrison ? garrison.unitsLeft : 0);
        const called = Math.min(player.units, Math.max(0, Math.floor(wanted)));
        if (called >= 1) {
            player.units -= called;
            if (!garrison) {
                garrison = createExpedition(playerId, home.x, home.y, home.x, home.y, 0);
                garrison.garrison = true;
                tell(playerId, 'Nepřítel je u základny, posádka vyráží na obranu!', 'warn');
            }
            garrison.unitsLeft += called;
            garrison.initialUnits = Math.max(garrison.initialUnits, garrison.unitsLeft);
        }
        if (garrison) sendGarrison(garrison, G.cellOf(nearest.x), G.cellOf(nearest.y));
    } else if (garrison && (garrison.targetX !== home.x || garrison.targetY !== home.y)) {
        sendGarrison(garrison, home.x, home.y);
    }

    // Návrat do zásoby
    for (const exp of player.activeExpeditions.slice()) {
        const isHome = exp.arrived && exp.contactN === 0 && G.getStructureAt(exp.targetX, exp.targetY) === base;
        exp.homeFor = isHome ? (exp.homeFor || 0) + dt : 0;
        if (exp.homeFor < C.HOME_RETURN_TIME) continue;
        player.units += Math.floor(exp.unitsLeft + 1e-6);
        player.activeExpeditions = player.activeExpeditions.filter(e => e !== exp);
        gameState.selectedExpeditionIds = gameState.selectedExpeditionIds.filter(id => id !== exp.id);
        tell(playerId, `${exp.garrison ? 'Posádka' : 'Armáda'} se vrátila domů (+${Math.floor(exp.unitsLeft + 1e-6)} vojáků).`);
    }
}

function sendGarrison(garrison, x, y) {
    garrison.targetX = x;
    garrison.targetY = y;
    garrison.progress = 0;
    garrison.arrived = false;
    garrison.isHolding = false;
}

// --- DOBYTÍ ZÁKLADNY ---
function updateSieges(dt) {
    for (const victimId in gameState.players) {
        const victim = gameState.players[victimId];
        const base = victim.defeated ? null : findBase(victimId);
        if (!base) continue;

        let attackerId = null, attackerUnits = 0;
        for (const otherId in gameState.players) {
            if (otherId === victimId) continue;
            const units = gameState.players[otherId].activeExpeditions
                .filter(e => e.unitsLeft >= C.SITE_MIN_UNITS && isArmyNear(e, base))
                .reduce((sum, e) => sum + e.unitsLeft, 0);
            if (units > attackerUnits) { attackerUnits = units; attackerId = otherId; }
        }
        const defended = victim.activeExpeditions.some(e => isArmyNear(e, base));

        if (!attackerId || defended || gameState.matchTime < C.BASE_SIEGE_FROM) {
            if (base.siege) {
                base.siege.time -= dt * 2;
                if (base.siege.time <= 0) base.siege = null;
            }
            continue;
        }
        if (!base.siege || base.siege.by !== attackerId) {
            base.siege = { by: attackerId, time: 0 };
            tell(victimId, `POPLACH! Základna padne za ${C.BASE_SIEGE_TIME} sekund, pokud ji nikdo neubrání!`, 'warn');
            tell(attackerId, `Dobýváš základnu hráče ${victim.name}. Vydrž ${C.BASE_SIEGE_TIME} sekund!`, 'win');
        }
        base.siege.time += dt;
        if (base.siege.time >= C.BASE_SIEGE_TIME) {
            defeatPlayer(victimId, attackerId);
            if (gameState.matchOver) return;
        }
    }
}

function defeatPlayer(victimId, conquerorId) {
    const victim = gameState.players[victimId], conqueror = gameState.players[conquerorId];
    tellAll(`${conqueror.name} dobyl základnu hráče ${victim.name}!`, 'win');
    conqueror.gold += Math.floor(victim.gold * C.BASE_LOOT);
    eliminate(victimId, 'base');
}

/** Hráč odešel ze síťové hry (v239). */
export function forfeit(playerId) {
    tellAll(`Hráč ${gameState.players[playerId].name} odešel ze hry.`, 'warn');
    eliminate(playerId, 'left');
}

// Vyřadí hráče. Když zbude jediný soupeř, zápas tím končí.
function eliminate(victimId, reason) {
    const victim = gameState.players[victimId];
    const survivors = Object.values(gameState.players).filter(p => !p.defeated && p.id !== victimId);
    if (survivors.length === 1) {
        findBase(victimId).siege = null;
        endMatch(survivors[0].id, reason); // ještě s vojáky a doly poraženého, ať jsou ve výsledku
        victim.defeated = true;
        return;
    }

    victim.gold = 0;
    victim.units = 0;
    victim.defeated = true;
    victim.activeExpeditions = [];
    // Doly i místa poraženého jsou zase volné pro všechny, dobyvatel je nedostane zadarmo
    gameState.structures.forEach(s => {
        if (s.ownerId !== victimId) return;
        setOwner(s, null);
        s.siege = null;
    });
    clearLand(victimId);
    recalculatePlayerIncome(victimId);
}

// --- KONEC ---
export function countMines(playerId) {
    let count = 0;
    gameState.structures.forEach(s => { if (s.ownerId === playerId && s.type.includes('mine')) count++; });
    return count;
}

function endMatch(winnerId, reason) {
    closeMatch({
        winnerId, reason, time: gameState.matchTime,
        standings: Object.values(gameState.players).map(p => ({
            id: p.id, name: p.name, color: p.borderColor, points: p.points,
            sites: allSites().filter(s => s.ownerId === p.id).length,
            land: p.land / (G.N * G.N), mines: countMines(p.id),
            units: Math.round(p.units + p.activeExpeditions.reduce((sum, e) => sum + e.unitsLeft, 0))
        })).sort((a, b) => (b.id === winnerId) - (a.id === winnerId) || b.points - a.points)
    });
}

/** Zastaví hru a ukáže výsledek. */
export function closeMatch(result) {
    gameState.matchOver = result;
    gameState.logicIntervals.forEach(clearInterval);
    gameState.needsRedraw = true;
    showMatchResult(result);
}
