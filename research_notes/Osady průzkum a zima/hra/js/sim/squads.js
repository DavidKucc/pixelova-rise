// Oddíly: rozkazy, pochod a kolik políček zabírají. Jeden oddíl je jeden druh vojáků.
import * as C from './config.js';
import { S, newId, byId, far, isSoldier, fullSize } from './state.js';
import { N, terrain, land, solid, squadAt, inside, at, cell, FOREST, FORD, WATER } from './map.js';
import { findRoute, nearestStandable } from './paths.js';
import { canSee } from './vision.js';

const slots = [];       // číslo na mapě -> oddíl
export const squadOnCell = (i) => squadAt[i] < 0 ? null : slots[squadAt[i]];

// Políčka kolem středu od nejbližšího
const AROUND = [];
for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (Math.hypot(x, y) <= 9) AROUND.push([x, y, Math.hypot(x, y)]);
AROUND.sort((a, b) => a[2] - b[2]);

export function resetSquads() { slots.length = 0; squadAt.fill(-1); }

export function createSquad(owner, kind, x, y, units = C.KINDS[kind].size) {
    const spot = nearestStandable(x, y, 1), q = {
        id: newId(), owner, kind, units, x: spot.x, y: spot.y, order: { type: 'idle' }, next: [], later: null, post: { x: spot.x, y: spot.y }, route: null,
        cells: [], contacts: [], contactN: 0, inTown: null, isTrained: false, still: 0, cover: 0, inForest: 0, isMoving: false, ambush: 0, quiet: 99, born: S.time, facing: 1
    };
    let slot = slots.indexOf(null);
    if (slot < 0) slot = slots.length;
    slots[slot] = q; q.slot = slot;
    S.squads.push(q);
    return q;
}

export function removeSquad(q) {
    release(q);
    slots[q.slot] = null;
    S.squads.splice(S.squads.indexOf(q), 1);
}

export const radiusOf = (q) => Math.sqrt(Math.max(1, q.units * C.KINDS[q.kind].cells) / Math.PI);

const hasEnd = (order) => ['move', 'attack', 'siege', 'garrison'].includes(order.type); // jen takové rozkazy jdou řadit za sebe
const CHAIN_MAX = 8;

/**
 * Rozkaz: { type: 'move', x, y } · { type: 'attack', id } · { type: 'siege', id } · { type: 'garrison', id } · { type: 'hold' } · { type: 'explore' } · { type: 'idle' }
 * isQueued ho přidá na konec řady: oddíl ho začne plnit, až splní ty před ním.
 */
export function giveOrder(q, order, isQueued = false) {
    if (order.type === 'move') { const spot = nearestStandable(order.x, order.y, 1); order = { ...order, x: spot.x, y: spot.y }; }
    if (isQueued && hasEnd(q.order) && !q.inTown) { if (q.next.length < CHAIN_MAX) q.next.push(order); return; }
    q.next = []; q.later = null;
    startOrder(q, order);
}
/** Přeruší rozkazy jedním pochodem a schová je, resumeOrders se k nim vrátí. */
export function interrupt(q, order) {
    const later = [q.order, ...q.next].filter(o => o.type !== 'idle'); // i zvěd pak objevuje dál a kdo držel místo, drží ho zas
    giveOrder(q, order);
    q.later = later;
}
export function resumeOrders(q) {
    const list = q.later;
    q.later = null;
    list?.forEach((order, k) => giveOrder(q, order, k > 0));
}
/** Splněno: oddíl začne další rozkaz z řady, a když žádný není, zůstane hlídat. */
function finishOrder(q) { startOrder(q, q.next.shift() || { type: 'idle' }); }

function startOrder(q, order) {
    if (q.inTown && !(order.type === 'garrison' && order.id === q.inTown)) leaveTown(q);
    q.order = order;
    q.route = null;
    q.guarding = null;
    q.leaves = q.contactN > 0 && order.type === 'move'; // odchází z boje, dostane do zad
    if (order.type === 'hold' || order.type === 'idle') q.post = { x: q.x, y: q.y };
    if (order.type === 'move') q.post = { x: order.x, y: order.y };
    if (order.type === 'explore') { q.goal = null; q.goalUntil = 0; }
}

/** Kopiníci se schovají do vlastní osady. Vrací false, když už je plná nebo oddíl není kopí. */
export const garrisonLimit = (t) => t.isCastle ? C.GARRISON_CASTLE : C.GARRISON;
function enterTown(q, t) {
    if (q.kind !== 'spear' || S.squads.filter(o => o.inTown === t.id).length >= garrisonLimit(t)) return false;
    release(q);
    Object.assign(q, { inTown: t.id, x: t.x, y: t.y, isMoving: false, route: null, guarding: null });
    q.contacts.length = 0; q.contactN = 0;
    return true;
}
export function leaveTown(q) {
    const spot = nearestStandable(q.x, q.y, 1);
    q.inTown = null; q.x = spot.x; q.y = spot.y; q.post = { ...spot };
    if (q.order.type === 'garrison') q.order = { type: 'idle' };
}

function goalOf(q) {
    const o = q.guarding || q.order;
    if (o.type === 'move') return { x: o.x, y: o.y, near: 0.6 };
    if (o.type === 'attack') {
        const foe = byId(S.squads, o.id);
        if (foe && canSee(q.owner, foe)) { o.x = foe.x; o.y = foe.y; return { x: foe.x, y: foe.y, near: 1 }; }
        return o.x === undefined || !foe ? null : { x: o.x, y: o.y, near: 3, isGuess: true };
    }
    if (o.type === 'siege') {
        const town = byId(S.towns, o.id);
        // Lučištníci zůstanou na dostřel, dokud se má kdo bránit
        return town && town.owner !== q.owner ? { x: town.x, y: town.y, near: q.kind === 'bow' && town.owner >= 0 && (town.militia > 0.5 || town.guards > 0) ? C.BOW_RANGE - 1 : 3 } : null;
    }
    if (o.type === 'garrison') {
        const town = byId(S.towns, o.id);
        return town && town.owner === q.owner ? { x: town.x, y: town.y, near: 4 } : null;
    }
    return null;
}

const speedOn = (q, i) => (terrain[i] === FOREST ? (q.kind === 'horse' ? 0.65 : 0.82) : terrain[i] === FORD ? 0.65 : terrain[i] === WATER ? 0.9 : 1);

function step(q, dx, dy) { // posun, který nesmí do skály, do vody ani do nepřítele
    for (const [mx, my] of [[dx, dy], [dx, 0], [0, dy]]) {
        const nx = q.x + mx, ny = q.y + my;
        if ((mx === 0 && my === 0) || nx < 0 || ny < 0 || nx > N - 1 || ny > N - 1) continue;
        const i = at(nx, ny), other = squadOnCell(i);
        if (solid[i] || (other && other.owner !== q.owner)) continue;
        q.x = nx; q.y = ny;
        return true;
    }
    return false;
}

function march(q, dt) {
    const goal = goalOf(q);
    q.isMoving = false;
    if (!goal) {
        if (q.guarding) q.guarding = null;
        else if (hasEnd(q.order)) finishOrder(q);
        return;
    }
    const left = Math.hypot(goal.x - q.x, goal.y - q.y);
    if (left <= goal.near) {
        q.leaves = false;
        if (q.guarding) { if (q.guarding.type === 'move') q.guarding = null; }
        else if (q.order.type === 'garrison') { if (q.next.length || !enterTown(q, byId(S.towns, q.order.id))) finishOrder(q); }
        else if (goal.isGuess || q.order.type === 'move') finishOrder(q);
        return;
    }
    if (!q.route || Math.hypot(q.route.x - goal.x, q.route.y - goal.y) > 2.5) {
        const { points, cost } = findRoute(q.x, q.y, goal.x, goal.y);
        q.route = { x: goal.x, y: goal.y, points };
        q.noWay = cost === Infinity;
    }
    const { points } = q.route;
    while (points.length > 1 && Math.hypot(points[0].x - q.x, points[0].y - q.y) < 1.2) points.shift();
    if (points.length === 0) return;
    const p = points[0], d = Math.hypot(p.x - q.x, p.y - q.y) || 1, pace = Math.min(d, C.SPEED * C.KINDS[q.kind].speed * speedOn(q, at(q.x, q.y)) * dt);
    q.isMoving = step(q, (p.x - q.x) / d * pace, (p.y - q.y) / d * pace);
    if (Math.abs(p.x - q.x) > 0.5) q.facing = p.x > q.x ? 1 : -1;
}

// V dotyku s nepřítelem oddíl nepochoduje, jen se o něj opře, ať vznikne pořádná řada
function press(q, dt) {
    let dx = 0, dy = 0;
    for (const c of q.contacts) { dx += (c.enemy.x - q.x) * c.edges; dy += (c.enemy.y - q.y) * c.edges; }
    const d = Math.hypot(dx, dy);
    if (d > 0 && !(q.order.type === 'hold')) step(q, dx / d * 0.5 * dt, dy / d * 0.5 * dt);
    if (Math.abs(dx) > 1) q.facing = dx > 0 ? 1 : -1;
}

/** Najde nečinnému oddílu práci: nepřítele, který útočí na zemi kolem něj. */
function findThreat(q) {
    let best = null, bestDist = C.GUARD_REACH;
    for (const foe of S.squads) {
        if (foe.owner === q.owner || !isSoldier(foe)) continue;
        const d = far(foe, q.post);
        if (d >= bestDist || land[at(foe.x, foe.y)] !== q.owner + 1 || !canSee(q.owner, foe)) continue;
        best = foe; bestDist = d;
    }
    return best;
}

function release(q) {
    for (const i of q.cells) if (squadAt[i] === q.slot) squadAt[i] = -1;
    q.cells.length = 0;
}

// Oddíl se rozestoupí na nejbližší volná políčka. Mezi vlastními oddíly zůstává mezera, ať jde poznat, který je který.
function flood(q) {
    release(q);
    if (q.inTown) return;
    const want = Math.max(1, Math.ceil(q.units * C.KINDS[q.kind].cells)), cx = cell(q.x), cy = cell(q.y);
    const isFree = (x, y) => {
        if (!inside(x, y)) return false;
        const i = y * N + x;
        if (solid[i] || squadAt[i] >= 0) return false;
        for (const n of [i - 1, i + 1, i - N, i + N]) { const other = n >= 0 && n < N * N ? squadOnCell(n) : null; if (other && other !== q && other.owner === q.owner) return false; }
        return true;
    };
    let start = null;
    for (const [x, y] of AROUND) if (isFree(cx + x, cy + y)) { start = [cx + x, cy + y]; break; }
    if (!start) return;
    let forest = 0;
    for (const [dx, dy, d] of AROUND) {
        if (q.cells.length >= want) break;
        const x = start[0] + dx, y = start[1] + dy, i = y * N + x;
        if (!isFree(x, y)) continue;
        if (d > 0 && ![i - 1, i + 1, i - N, i + N].some(n => squadAt[n] === q.slot)) continue;
        squadAt[i] = q.slot;
        q.cells.push(i);
        if (terrain[i] === FOREST) forest++;
    }
    q.inForest = forest / Math.max(1, q.cells.length);
}

function findContacts(q) {
    q.contacts.length = 0; q.contactN = 0;
    for (const i of q.cells) for (const n of [i - 1, i + 1, i - N, i + N]) {
        if (n < 0 || n >= N * N) continue;
        const foe = squadOnCell(n);
        if (!foe || foe.owner === q.owner) continue;
        let c = q.contacts.find(c => c.enemy === foe);
        if (!c) q.contacts.push(c = { enemy: foe, edges: 0 });
        c.edges++; q.contactN++;
    }
}

// Vlastní oddíly, které stojí přes sebe, se pomalu rozestoupí
function spreadOut(dt) {
    const list = S.squads;
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
        const p = list[a], q = list[b];
        if (p.owner !== q.owner || p.isMoving !== q.isMoving || p.inTown || q.inTown) continue;
        const need = radiusOf(p) + radiusOf(q) + 1.6, dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d >= need) continue;
        const push = Math.min(2.2 * dt, (need - d) / 2), ux = d > 0.01 ? dx / d : (p.id % 2 ? 1 : -1), uy = d > 0.01 ? dy / d : 0;
        if (p.contactN === 0) step(p, -ux * push, -uy * push);
        if (q.contactN === 0) step(q, ux * push, uy * push);
    }
}

let turn = 0;
export function stepSquads(dt) {
    for (const q of S.squads) {
        if (q.inTown) { q.quiet += dt; q.still += dt; continue; }
        if (q.contactN > 0) { q.quiet = 0; if (q.leaves) march(q, dt * 0.8); else press(q, dt); }
        else {
            q.quiet += dt;
            if (q.quiet > 1.5) q.leaves = false;
            if (q.order.type === 'idle' && isSoldier(q) && (turn + q.id) % 5 === 0) {
                const threat = q.units >= fullSize(q) * 0.35 ? findThreat(q) : null;
                if (threat) { if (q.guarding?.id !== threat.id) { q.guarding = { type: 'attack', id: threat.id }; q.route = null; } }
                else if (q.guarding?.type === 'attack') { q.guarding = { type: 'move', ...q.post }; q.route = null; }
            }
            // Lučištníci nechodí blíž, než musí
            const shoots = q.kind === 'bow' && q.target && (q.order.type !== 'move' || q.guarding);
            if (shoots) q.isMoving = false; else march(q, dt);
        }
        q.still = q.isMoving ? 0 : q.still + dt;
    }
    spreadOut(dt);
    turn++;
    const first = S.squads.length ? turn % S.squads.length : 0; // kdo vybírá políčka první, se střídá
    for (let k = 0; k < S.squads.length; k++) flood(S.squads[(k + first) % S.squads.length]);
    for (const q of S.squads) findContacts(q);
}
