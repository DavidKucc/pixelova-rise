// Co kdo vidí: objevená mapa zůstává, ale cizí oddíly jsou vidět jen tam, kam zrovna dohlédneš.
import * as C from './config.js';
import { S, say, far, isSoldier } from './state.js';
import { N, land, cell, at } from './map.js';
import { createSquad, radiusOf } from './squads.js';
import { distancesFrom } from './paths.js';

export const V = N / 2;                              // dohled se počítá na mřížce 2×2 políčka
export const explored = new Uint8Array(V * V), seen = new Uint8Array(V * V); // bit = hráč
const discs = new Map();

function discOf(r) {
    if (!discs.has(r)) {
        const list = [];
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) list.push([x, y]);
        discs.set(r, list);
    }
    return discs.get(r);
}

function look(owner, x, y, sight) {
    const bit = 1 << owner, cx = cell(x) >> 1, cy = cell(y) >> 1;
    for (const [dx, dy] of discOf(Math.round(sight / 2))) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= V || ny >= V) continue;
        const n = ny * V + nx;
        seen[n] |= bit; explored[n] |= bit;
    }
}

export const nodeAt = (x, y) => (cell(y) >> 1) * V + (cell(x) >> 1);
export const isSeen = (owner, x, y) => (seen[nodeAt(x, y)] & (1 << owner)) !== 0;
export const isExplored = (owner, x, y) => (explored[nodeAt(x, y)] & (1 << owner)) !== 0;

/** Stojí oddíl schovaný v lese? V zimě les neschová. */
export function isHidden(q) {
    return !S.winter && !q.inTown && q.contactN === 0 && q.inForest > 0.7 && q.still >= C.HIDE_AFTER && !(q.target) && S.time - (q.shotAt ?? -9) > 2;
}

/** Vidí hráč cizí oddíl? */
export function canSee(viewer, q) {
    if (q.owner === viewer) return true;
    if (q.inTown || !isSeen(viewer, q.x, q.y)) return false;
    if (!isHidden(q)) return true;
    return S.squads.some(o => o.owner === viewer && far(o, q) - radiusOf(o) - radiusOf(q) < C.HIDE_SIGHT);
}

const GIFTS = {
    wood: ['Opuštěná pila', '+60 dřeva', p => { p.wood += 60; }], iron: ['Stará kovárna', '+30 železa', p => { p.iron += 30; }],
    people: ['Poutníci', '+20 lidí', p => { p.people += 20; }], squad: ['Ztracený oddíl', 'přidal se k tobě', (p, f) => { createSquad(p.id, 'spear', f.x, f.y); }],
    map: ['Stará mapa', 'odkryla kraj', (p, f) => { look(p.id, f.x, f.y, 70); }]
};
export const findName = (find) => GIFTS[find.kind][0];
export const findGift = (find) => GIFTS[find.kind][1];

function pickUp() {
    for (const f of [...S.finds]) {
        let who = S.squads.find(q => far(q, f) < 3.5)?.owner ?? S.wagons.find(w => far(w, f) < 3)?.owner;
        if (who === undefined && land[at(f.x, f.y)] > 0) who = land[at(f.x, f.y)] - 1; // pohltila ho něčí země
        if (who === undefined || S.players[who].out) continue;
        S.finds.splice(S.finds.indexOf(f), 1);
        const p = S.players[who], [name, gift, give] = GIFTS[f.kind];
        give(p, f);
        p.found = (p.found || 0) + 1;
        say('find', who, f.x, f.y, `${name}: ${gift}`, { find: f });
    }
}

export function updateVision() {
    seen.fill(0);
    for (const t of S.towns) if (t.owner >= 0) look(t.owner, t.x, t.y, Math.min(t.reach + 5, 37));
    for (const q of S.squads) look(q.owner, q.x, q.y, C.KINDS[q.kind].sight);
    for (const w of S.wagons) look(w.owner, w.x, w.y, 9);
    pickUp();
}

/** Kam má jít zvěd, který prozkoumává sám: nejbližší kraj neobjevené země, na který ještě nikdo nemíří. */
export function nextToExplore(q) {
    const bit = 1 << q.owner, way = q.noWay ? distancesFrom(q.x, q.y) : null, others = S.squads.filter(o => o !== q && o.owner === q.owner && o.kind === 'scout' && o.goal);
    let best = null, bestScore = Infinity;
    for (let y = 2; y < V - 2; y += 3) for (let x = 2; x < V - 2; x += 3) {
        const n = y * V + x;
        if (explored[n] & bit || q.avoid.has(n)) continue;
        const px = 2 * x + 1, py = 2 * y + 1, d = Math.hypot(px - q.x, py - q.y);
        const known = [n - 3, n + 3, n - 3 * V, n + 3 * V].filter(m => m >= 0 && m < V * V && explored[m] & bit).length;
        if (known === 0) continue;
        // Když minule cesta nevedla, projde se všechno najednou a kam se nedá dojít, to se do příští změny ročního období vynechá
        if (way && way(px, py) === Infinity) { q.avoid.add(n); continue; }
        const crowd = others.some(o => Math.hypot(o.goal.x - px, o.goal.y - py) < 45) ? 60 : 0;
        const foe = S.squads.some(o => o.owner !== q.owner && isSoldier(o) && canSee(q.owner, o) && Math.hypot(o.x - px, o.y - py) < 14) ? 50 : 0;
        const home = S.towns.find(t => t.isCastle && t.owner === q.owner), back = home ? Math.hypot(px - home.x, py - home.y) * 0.35 : 0; // nejdřív kraj kolem hradu
        const score = d + crowd + foe + back;
        if (score < bestScore) { bestScore = score; best = { x: px, y: py, node: n }; }
    }
    return best;
}
export const knowsAll = (player) => explored.every(e => e & (1 << player));
