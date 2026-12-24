console.log('[DEBUG] combat.js loaded v=234');

import * as C from './config.js?v=234';
import { gameState } from './state.js?v=234';
import { getArmyByHandle } from './armies.js?v=234';

/**
 * Boj podle délky fronty. Vstupem jsou dotykové hrany ze stepArmies():
 * [handleA, handleB, váha, ...] - každá hrana znamená "buňka armády A sousedí s buňkou armády B".
 * Ztráty rostou s délkou fronty (úzký průsmyk = malé ztráty, obklíčení = velké) a větší armáda
 * ztrácí méně (COMBAT_MASS_EXPONENT).
 * KLÍČOVÉ V201: Výpočty poškození dělá POUZE Hostitel (nebo lokální hra).
 * Vrací seznam padlých expedic [{ playerId, exp }], odstranění a síť řeší game.js.
 */
export function resolveFrontCombat(fronts, dt) {
    const dead = [];
    if (fronts.length === 0) return dead;
    if (gameState.currentLobbyId && !gameState.isHost) return dead;

    const damage = new Map(); // exp -> ztráta v tomto kroku

    for (let i = 0; i < fronts.length; i += 3) {
        const me = getArmyByHandle(fronts[i]);
        const enemy = getArmyByHandle(fronts[i + 1]);
        if (!me || !enemy || me.unitsLeft <= 0 || enemy.unitsLeft <= 0) continue;

        const myMass = Math.pow(me.unitsLeft, C.COMBAT_MASS_EXPONENT);
        const enemyMass = Math.pow(enemy.unitsLeft, C.COMBAT_MASS_EXPONENT);
        const massFactor = 2 * enemyMass / (myMass + enemyMass);

        const loss = C.COMBAT_DAMAGE_PER_CONTACT * fronts[i + 2] * massFactor * dt;
        damage.set(me, (damage.get(me) || 0) + loss);
    }

    damage.forEach((loss, exp) => {
        exp.unitsLeft -= loss;
        exp.unitsDirty = true; // game.js pošle do sítě jednou za sekundu, ne 10x
        if (exp.unitsLeft <= 0) dead.push({ playerId: exp.ownerId, exp });
    });

    if (damage.size > 0) gameState.needsRedraw = true;
    return dead;
}
