console.log('[DEBUG] combat.js loaded v=240');

import * as C from './config.js?v=240';
import { gameState } from './state.js?v=240';
import { armyRadius } from './armies.js?v=240';

// Boj podle délky fronty. Každá hrana, kterou se dvě armády dotýkají, stojí obě strany vojáky:
// úzký průsmyk znamená malé ztráty, obklíčení velké a větší armáda ztrácí méně.
// v235: Velikost se počítá za celou stranu, takže rozdělit se na dvě armády neprodělává.
// v237: Rozhoduje i to, odkud se útočí (útok z boku) a jestli se armáda stihla zakopat.

const FLANK_COS = Math.cos(C.FLANK_ANGLE * Math.PI / 180);

/** Jak moc armádu kryje les (0 až 1). Jen když v něm chvíli stojí, kdo z něj útočí, výhodu nemá. */
export function forestCover(exp) {
    return exp.standing >= C.FOREST_COVER_AFTER ? exp.inForest : 0;
}

/**
 * Je armáda před hráčem schovaná? Kdo chvíli stojí v lese a nebojuje, toho soupeř nevidí,
 * dokud k němu nepřijde jeho armáda skoro na dotek (v240).
 */
export function isHiddenFrom(exp, viewerId) {
    if (exp.ownerId === viewerId || exp.contactN > 0 || !(forestCover(exp) >= C.FOREST_HIDE_SHARE)) return false;
    const reach = armyRadius(exp) + C.FOREST_SIGHT;
    return !gameState.players[viewerId]?.activeExpeditions.some(e => e.x !== undefined && Math.hypot(e.x - exp.x, e.y - exp.y) - armyRadius(e) <= reach);
}

/** Je armáda schovaná před všemi soupeři? */
export function isHiddenFromAll(exp) {
    return forestCover(exp) >= C.FOREST_HIDE_SHARE
        && Object.keys(gameState.players).every(id => id === exp.ownerId || gameState.players[id].defeated || isHiddenFrom(exp, id));
}

/** Násobek ztrát podle místa, kde armáda stojí: les kryje, bažina škodí (v238). */
function groundLoss(exp) {
    return (1 - C.FOREST_COVER * forestCover(exp)) * (1 + C.SWAMP_LOSS * (exp.inSwamp || 0));
}

/** Násobek ztrát při čelním útoku. Pod 1 je armáda krytá, nad 1 stojí špatně. */
export function frontalLoss(exp) {
    return (1 - (exp.dug || 0)) * groundLoss(exp);
}

/**
 * Kolik vojáků na rovině by armádě při čelním útoku vyrovnalo síly. Oddíl se ztrátami k vydrží
 * proti (1/k)^(2/3)násobku, protože síla armády roste s počtem vojáků na 1,5 (naměřeno).
 */
export function battleWorth(exp) {
    return exp.unitsLeft * Math.pow(Math.max(1 / C.COMBAT_BONUS_CAP, frontalLoss(exp)), -2 / 3);
}

// Zakopává se jen armáda, která dostala povel Stát, a jen dokud na ni nikdo netlačí.
// Kdyby stačilo nehýbat se, zakopal by se i útočník, kterého zastavila fronta.
// V lese stačí stát, třeba i po dojití do cíle.
function updateStance(exp, dt) {
    if (!exp.isHolding && !exp.arrived) exp.standing = 0;
    else if (exp.contactN === 0) exp.standing = (exp.standing || 0) + dt;

    if (!exp.isHolding || exp.blocked) exp.dug = 0;
    else if (exp.contactN === 0) exp.dug = Math.min(C.DIG_MAX, (exp.dug || 0) + C.DIG_PER_SECOND * dt);
}

// Čelo armády je směr nejdelší fronty. Kdo tlačí z výrazně jiného směru, útočí jí do boku.
// Účinek roste se silou útočníka, takže pár vojáků vyslaných jako návnada nestačí.
function assessFlank(exp) {
    const contacts = exp.contacts;
    exp.flank = 0;
    if (contacts.length < 2) {
        exp.frontEnemy = contacts.length > 0 ? contacts[0].enemy : null;
        return;
    }
    let front = contacts[0], previous = null;
    for (const c of contacts) {
        c.isFlank = false;
        if (c.edges > front.edges) front = c;
        if (c.enemy === exp.frontEnemy) previous = c;
    }
    // Čelo se neotočí jen proto, že jiná fronta je zrovna o kousek delší
    if (previous && previous.edges >= front.edges / 2) front = previous;
    exp.frontEnemy = front.enemy;

    const frontLength = Math.hypot(front.dx, front.dy);
    let units = 0;
    for (const c of contacts) {
        if (c === front) continue;
        const cos = (c.dx * front.dx + c.dy * front.dy) / (Math.hypot(c.dx, c.dy) * frontLength || 1);
        if (cos >= FLANK_COS) continue;
        c.isFlank = true;
        units += Math.max(0, c.enemy.unitsLeft);
    }
    exp.flank = Math.min(1, units / (C.FLANK_FULL_SHARE * exp.unitsLeft));
}

/**
 * Jeden krok boje pro všechny armády na mapě (dotyky spočítal stepArmies()).
 * Vrací seznam padlých expedic [{ playerId, exp }], odstranění řeší game.js.
 * KLÍČOVÉ V201: Ztráty počítá POUZE Hostitel (nebo lokální hra).
 */
export function resolveFrontCombat(armies, dt) {
    const dead = [];
    armies.forEach(assessFlank);
    if (!gameState.isHost) return dead;

    // 1. Kolik jednotek kterého hráče se dotýká dané armády, a její násobek ztrát.
    //    Zakopání kryje jen čelo, útok z boku ho obejde.
    const fighting = armies.filter(exp => exp.contactN > 0 && exp.unitsLeft > 0);
    for (const exp of fighting) {
        const bySide = new Map();
        for (const { enemy } of exp.contacts) {
            bySide.set(enemy.ownerId, (bySide.get(enemy.ownerId) || 0) + Math.max(0, enemy.unitsLeft));
        }
        exp.touchedBy = bySide;
        exp.lossFactor = (1 - (exp.dug || 0) * (1 - exp.flank)) * groundLoss(exp) * (1 + (C.FLANK_LOSS - 1) * exp.flank);
    }

    // 2. Ztráty se nejdřív spočítají všem a pak teprve odečtou, ať nezáleží na pořadí
    for (const exp of fighting) {
        exp.loss = 0;
        for (const { enemy, edges } of exp.contacts) {
            if (enemy.unitsLeft <= 0) continue;
            const myMass = Math.pow(enemy.touchedBy.get(exp.ownerId), C.COMBAT_MASS_EXPONENT);
            const enemyMass = Math.pow(exp.touchedBy.get(enemy.ownerId), C.COMBAT_MASS_EXPONENT);
            const factor = Math.min(exp.lossFactor, C.COMBAT_BONUS_CAP * enemy.lossFactor);
            exp.loss += C.COMBAT_DAMAGE_PER_CONTACT * edges * factor * 2 * enemyMass / (myMass + enemyMass) * dt;
        }
    }
    for (const exp of fighting) {
        exp.unitsLeft -= exp.loss;
        if (exp.unitsLeft <= 0) dead.push({ playerId: exp.ownerId, exp });
    }

    armies.forEach(exp => updateStance(exp, dt));
    if (fighting.length > 0) gameState.needsRedraw = true;
    return dead;
}
