// Proč se vyplatí držet zrovna tenhle kus mapy: vzácná místa a ohlášený poklad.
import * as C from './config.js';
import { S, say, far, random, isSoldier, castleOf } from './state.js';
import { N, land, linked, at, terrain, isGround } from './map.js';
import { costsFrom, nodeOf, nearestStandable, useSeason } from './paths.js';

// === VZÁCNÁ MÍSTA === patří tomu, čí země spojená s hradem je pod nimi
export const holds = (player, kind) => S.places.some(p => p.kind === kind && p.owner === player) && S.players[player].ai?.gifts !== 0; // gifts: 0 = nic z nich nemá (jen na měření)

/** Volá se jednou za vteřinu. Krátké přetržení země ještě nic neznamená. */
export function updatePlaces() {
    for (const place of S.places) {
        const i = at(place.x, place.y), now = land[i] > 0 && linked[i] ? land[i] - 1 : -1;
        if (now === place.owner) { place.wait = 0; continue; }
        place.wait = (place.wait || 0) + 1;
        if (place.wait < C.PLACE_HOLD) continue;
        const from = place.owner;
        place.owner = now; place.wait = 0;
        say('place', now, place.x, place.y, '', { place, from });
    }
}

// === POKLAD === v zimě se rozkřikne, kde je, a po tání ho může vykopat ten, kdo u něj s oddílem vydrží
/** Najde místo, kam to mají hráči od svých osad podobně daleko, a dá všem vědět. */
export function spreadRumour() {
    const alive = S.players.filter(p => !p.out), towns = alive.map(p => S.towns.filter(t => t.owner === p.id && t.linked)), before = S.oldTreasures;
    useSeason(false);
    const ways = alive.map(p => { const c = castleOf(p.id); return costsFrom(c.x, c.y); });
    let best = null, bestRate = Infinity;
    for (let k = 0; k < 700; k++) {
        const x = Math.round(12 + random() * (N - 25)), y = Math.round(12 + random() * (N - 25));
        if (!isGround(terrain[at(x, y)]) || ways.some(w => w[nodeOf(x, y)] === Infinity)) continue;
        const spot = { x, y }, away = towns.map(list => Math.min(...list.map(t => far(t, spot)))).sort((a, b) => a - b);
        if (away[0] < 13 || S.towns.some(t => far(t, spot) < 13) || before.slice(-3).some(b => far(b, spot) < 60) || S.places.some(p => far(p, spot) < 10)) continue;
        const rate = (away[1] ?? away[0]) - away[0] + 0.25 * away[away.length - 1] + random() * 9;
        if (rate < bestRate) { bestRate = rate; best = spot; }
    }
    if (best) best = nearestStandable(best.x, best.y, 4);
    useSeason(S.winter);
    if (!best) return;
    S.treasure = { ...best, isOpen: false, digger: -1, dug: 0 };
    before.push(best);
    say('rumour', -1, best.x, best.y, '');
}

export function openTreasure() {
    if (!S.treasure) return;
    S.treasure.isOpen = true;
    say('treasure', -1, S.treasure.x, S.treasure.y, '');
}

export function updateTreasure(dt) {
    const t = S.treasure;
    if (!t?.isOpen) return;
    const near = S.squads.filter(q => isSoldier(q) && !q.inTown && far(q, t) < C.TREASURE_FOE), diggers = near.filter(q => far(q, t) < C.TREASURE_REACH && q.contactN === 0);
    const owners = new Set(near.map(q => q.owner));
    t.isFought = owners.size > 1;
    if (diggers.length === 0 || t.isFought) return;
    const who = diggers[0].owner;
    if (who !== t.digger) { t.digger = who; t.dug = 0; say('digging', who, t.x, t.y, ''); }
    t.dug += dt;
    if (t.dug < C.TREASURE_TIME) return;
    const p = S.players[who];
    for (const [k, v] of Object.entries(C.TREASURE)) p[k] += v;
    p.treasures = (p.treasures || 0) + 1;
    S.treasure = null;
    say('dug', who, t.x, t.y, '');
}
