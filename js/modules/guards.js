// js/modules/guards.js
// Strážci (v240): krystalová místa a bohaté doly hlídají na začátku oddíly, které nepatří nikomu.
// Bojují podle stejných pravidel jako ostatní armády, ale nechodí, nedoplňují se a nikoho
// nepronásledují. Kdo chce, co hlídají, musí poslat dost vojáků, nebo počkat, až je porazí soupeř.
console.log('[DEBUG] guards.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { gameState } from './state.js?v=240';
import { updateGuardZones } from './paths.js?v=240';

/** Postaví strážce k budovám. Volá se po vygenerování mapy, v síti u všech hráčů stejně. */
export function placeGuards() {
    const posts = [];
    gameState.structures.forEach(s => {
        const isSite = s.type.includes('crystal_site');
        const units = isSite ? (s.data.centre ? C.GUARDS_CENTRE : C.GUARDS_SITE) : (s.data.rich ? C.GUARDS_RICH_MINE : 0);
        if (units === 0) return;
        const { x, y } = G.centreOf(s);
        posts.push({
            id: 'guards' + posts.length, post: s.id, x, y, targetX: x, targetY: y,
            unitsLeft: units, initialUnits: units, progress: 1, arrived: true, isHolding: true, dug: C.DIG_MAX
        });
    });
    gameState.guards = { id: 'guards', index: C.MAX_PLAYERS, color: '#cfd8dc', posts };
    removeFallenGuards();
}

/** Odstraní poražené strážce, cesta kolem nich je tím volná. */
export function removeFallenGuards() {
    gameState.guards.activeExpeditions = gameState.guards.posts.filter(e => e.unitsLeft > 0);
    updateGuardZones(gameState.guards.activeExpeditions);
}

/** Oddíl, který budovu ještě hlídá, nebo undefined. */
export function guardsOf(struct) {
    return gameState.guards?.activeExpeditions.find(e => e.post === struct.id);
}
