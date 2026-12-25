// js/modules/vein.js
// Zlatá žíla (v240): jednou za čas se na chvíli otevře zlato na dvou (u víc hráčů čtyřech) protilehlých
// místech, kam to mají soupeři stejně daleko. Všichni o ní vědí předem. Těží ten, kdo u ní stojí sám.
// Místa i časy vzniknou spolu s mapou, takže je v síťové hře znají všichni stejně.
console.log('[DEBUG] vein.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState } from './state.js?v=240';
import { armyRadius } from './armies.js?v=240';
import { isRockBetween } from './paths.js?v=240';
import { tell, tellAll } from './multiplayer.js?v=240';

/** Naplánuje žíly na celý zápas. pickPlaces() vylosuje souměrnou skupinu míst. */
export function planVeins(pickPlaces) {
    gameState.veins = [];
    if (C.VEIN_GOLD === 0) return;
    for (let round = 0, opensAt = C.VEIN_FIRST; opensAt + C.VEIN_TIME <= C.MATCH_END; round++, opensAt += C.VEIN_INTERVAL) {
        const places = pickPlaces();
        if (!places) continue;
        places.forEach(({ x, y }) => gameState.veins.push({
            x, y, round, opensAt, closesAt: opensAt + C.VEIN_TIME, gold: C.VEIN_GOLD + round * C.VEIN_GROWTH
        }));
    }
}

/** Žíly, o kterých už hráči vědí a které ještě mají zlato. */
export function knownVeins() {
    const now = gameState.matchTime;
    return gameState.veins.filter(v => v.gold > 0 && now >= v.opensAt - C.VEIN_WARNING && now < v.closesAt);
}

function isAtVein(exp, vein) {
    return exp.x !== undefined && exp.unitsLeft >= C.SITE_MIN_UNITS
        && Math.hypot(exp.x - vein.x, exp.y - vein.y) <= armyRadius(exp) + C.VEIN_REACH
        && !isRockBetween(exp.x, exp.y, vein.x, vein.y);
}

/** Jeden krok, volá match.js. */
export function updateVeins(dt) {
    const now = gameState.matchTime;
    for (const vein of gameState.veins) {
        if (now < vein.opensAt - C.VEIN_WARNING || now >= vein.closesAt || vein.gold <= 0) continue;
        if (!vein.announced) {
            vein.announced = true;
            if (gameState.veins.find(v => v.round === vein.round) === vein) {
                tellAll(`Za ${C.VEIN_WARNING} sekund se otevřou zlaté žíly. Kdo u některé stojí sám, vytěží z ní až ${vein.gold} zlata!`, 'win');
            }
        }
        if (now < vein.opensAt) continue;

        const present = Object.values(gameState.players).filter(p => p.activeExpeditions.some(e => isAtVein(e, vein)));
        vein.miner = present.length === 1 ? present[0].id : null;
        if (!vein.miner) continue; // o zlato se nejdřív musí poprat
        const mined = Math.min(vein.gold, C.VEIN_RATE * dt);
        vein.gold -= mined;
        present[0].gold += mined;
        if (vein.gold <= 0) tell(vein.miner, 'Zlatá žíla je vytěžená.', 'win');
    }
}
