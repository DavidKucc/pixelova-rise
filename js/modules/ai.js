console.log('[AI] ai.js loaded v=234');

import { gameState } from './state.js?v=234';
import { launchExpedition, redirectExpedition, buildStructure, captureStructure } from './game.js?v=234';
import * as C from './config.js?v=234';
import * as G from './grid.js?v=234';
import { isAreaClear, getExpPos } from './utils.js?v=234';

const MAX_AI_EXPEDITIONS = 4;

// Hlavní rozhodovací funkce pro AI
export function runAIDecision(playerId) {
    const aiPlayer = gameState.players[playerId];
    if (!aiPlayer) return;

    // 1. REKRUTOVÁNÍ JEDNOTEK
    // AI chce udržovat armádu úměrnou svému zlatu, ale nenechat se zruinovat.
    const desiredUnits = Math.min(200, Math.floor(aiPlayer.income * 10)); // Cíl: 10x příjem, max 200
    if (aiPlayer.units < desiredUnits && aiPlayer.gold >= C.UNIT_COST) {
        const unitsToBuy = Math.min(Math.floor(aiPlayer.gold / C.UNIT_COST), 5); // Max 5 zaráz
        aiPlayer.units += unitsToBuy;
        aiPlayer.gold -= unitsToBuy * C.UNIT_COST;
    }

    // 2. EXPEDICE
    // v233: Expedice, které dorazily, dostanou nový cíl (dřív zůstaly stát a AI po třech výpravách zamrzla)
    aiPlayer.activeExpeditions.forEach(exp => {
        // v234: Armáda, která stojí u bráněné základny (progress 1, ale nedorazila), jde po obráncích
        const besieging = !exp.arrived && exp.progress >= 1;
        if ((!exp.arrived && !besieging) || exp.unitsLeft < 5) return;
        const pos = getExpPos(exp);
        const target = pickTarget(playerId, pos.x, pos.y);
        if (target) redirectExpedition(playerId, exp.id, target.x, target.y);
    });

    if (aiPlayer.units > 15 && aiPlayer.activeExpeditions.length < MAX_AI_EXPEDITIONS) {
        const basePos = C.BASE_POSITIONS[aiPlayer.index];
        const target = pickTarget(playerId, basePos.x, basePos.y);
        const unitsToSend = Math.min(aiPlayer.units - 5, 25); // Nech si doma aspoň 5, pošli max 25

        if (target && unitsToSend > 5) {
            launchExpedition(playerId, target.x, target.y, unitsToSend);
        }
    }

    // 3. STAVBA BUDOV
    // Pokud máme hodně surovin, stavíme.
    if (aiPlayer.gold > 400 && aiPlayer.crystals > 100) {
        const typeToBuild = Math.random() < 0.6 ? 'mine' : 'barracks';
        const cost = C.BUILDINGS[typeToBuild].cost;
        if (aiPlayer.gold >= cost.gold && aiPlayer.crystals >= (cost.crystals || 0)) {
            const spot = findBuildSpot(playerId, C.BUILDINGS[typeToBuild].size);
            if (spot) buildStructure(playerId, spot.x, spot.y, typeToBuild);
        }
    }

    // 4. OBSAZOVÁNÍ (CAPTURE)
    // Pokud vidíme cizí strukturu a máme na ni, bereme ji. Doly se kupit nedají, jen aktivovat blízkostí.
    // v234: Základna také ne, tu musí dobýt armáda.
    for (const target of findKnownStructures(playerId)) {
        if (target.type.includes('mine') || target.type.includes('base')) continue;
        if (aiPlayer.gold >= (target.data.cost || 0)) {
            captureStructure(playerId, target.id);
            break; // Jednu za tick stačí
        }
    }
}

// Cíl výpravy: viditelná cizí armáda > nejbližší známá cizí/neutrální budova > průzkum směrem k nepříteli
function pickTarget(playerId, fromX, fromY) {
    const me = gameState.players[playerId];
    const alreadyTargeted = (x, y) => me.activeExpeditions.some(e => !e.arrived && Math.hypot(e.targetX - x, e.targetY - y) < 3);

    let best = null, bestDist = Infinity;

    for (const otherId in gameState.players) {
        if (otherId === playerId) continue;
        gameState.players[otherId].activeExpeditions.forEach(enemy => {
            const pos = getExpPos(enemy);
            if (!G.isVisible(Math.round(pos.x), Math.round(pos.y), playerId)) return;
            const d = Math.hypot(pos.x - fromX, pos.y - fromY);
            if (d < bestDist && d < 120) { bestDist = d; best = { x: Math.round(pos.x), y: Math.round(pos.y) }; }
        });
    }
    if (best) return best;

    findKnownStructures(playerId).forEach(s => {
        const tx = s.x + Math.floor(s.w / 2), ty = s.y + Math.floor(s.h / 2);
        if (alreadyTargeted(tx, ty)) return;
        const d = Math.hypot(tx - fromX, ty - fromY);
        if (d < bestDist) { bestDist = d; best = { x: tx, y: ty }; }
    });
    if (best) return best;

    // Průzkum: náhodný bod, zpola tažený k základně některého soupeře
    const rivals = Object.values(gameState.players).filter(p => p.id !== playerId);
    const rival = rivals[Math.floor(Math.random() * rivals.length)];
    const rivalBase = rival ? C.BASE_POSITIONS[rival.index] : { x: C.GRID_SIZE / 2, y: C.GRID_SIZE / 2 };
    const pull = 0.3 + Math.random() * 0.4;
    const clamp = (v) => Math.max(2, Math.min(C.GRID_SIZE - 3, Math.round(v)));
    return {
        x: clamp(fromX + (rivalBase.x - fromX) * pull + (Math.random() - 0.5) * 80),
        y: clamp(fromY + (rivalBase.y - fromY) * pull + (Math.random() - 0.5) * 80)
    };
}

// Najde volné místo vedle existujícího území
function findBuildSpot(playerId, size) {
    // Projdeme herní pole a hledáme buňky tohoto hráče
    // Je to drahé, takže to děláme jen občas (AI loop je co 3s)
    const candidates = [];
    const myCode = G.playerCode(playerId);

    for (let y = 1; y < C.GRID_SIZE - size - 1; y += 2) {
        for (let x = 1; x < C.GRID_SIZE - size - 1; x += 2) {
            if (G.owner[y * G.N + x] !== myCode) continue;
            // Zkusíme najít místo v okolí
            for (let dy = -5; dy <= 5; dy += 2) {
                for (let dx = -5; dx <= 5; dx += 2) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx >= 0 && ny >= 0 && isAreaClear(nx, ny, size, size)) {
                        candidates.push({ x: nx, y: ny });
                        if (candidates.length > 5) break;
                    }
                }
                if (candidates.length > 5) break;
            }
        }
        if (candidates.length > 5) break;
    }

    if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
    }
    return null;
}

// Cizí nebo neutrální budovy, o kterých AI ví (leží na odkryté mapě)
function findKnownStructures(playerId) {
    const targets = [];
    gameState.structures.forEach(s => {
        if (s.ownerId !== playerId && G.isVisible(s.x, s.y, playerId)) targets.push(s);
    });
    return targets;
}
