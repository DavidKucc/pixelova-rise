// js/modules/supply.js
// Kolik vojáků hráče uživí jeho země (v240) a co stojí další. Strop není tvrdý: nad ním je nábor
// o polovinu dražší, takže hromadit vojáky doma se nevyplatí a obarvit další kus mapy ano.
console.log('[DEBUG] supply.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState } from './state.js?v=240';

/** Všichni vojáci hráče, doma i na mapě. */
export function armySize(player) {
    return Math.round(player.units + player.activeExpeditions.reduce((sum, e) => sum + e.unitsLeft, 0));
}

export function countVillages(playerId) {
    let count = 0;
    gameState.structures.forEach(s => { if (s.ownerId === playerId && s.type.includes('village')) count++; });
    return count;
}

/** Kolik jich uživí spojené území a vesnice. */
export function supplyLimit(player) {
    return Math.round(C.SUPPLY_BASE + C.SUPPLY_PER_LAND * Math.sqrt(player.land || 0) + C.SUPPLY_PER_VILLAGE * countVillages(player.id));
}

/** Kolik zlata stojí nábor daného počtu vojáků. */
export function recruitCost(player, count) {
    const cheap = Math.max(0, Math.min(count, supplyLimit(player) - armySize(player)));
    return cheap * C.UNIT_COST + (count - cheap) * C.UNIT_COST_OVER_LIMIT;
}

/** Kolik vojáků si hráč může dovolit za dané zlato. */
export function affordableRecruits(player, gold = player.gold) {
    const cheap = Math.max(0, supplyLimit(player) - armySize(player));
    if (gold < cheap * C.UNIT_COST) return Math.max(0, Math.floor(gold / C.UNIT_COST));
    return Math.max(0, cheap + Math.floor((gold - cheap * C.UNIT_COST) / C.UNIT_COST_OVER_LIMIT));
}
