// js/modules/paths.js
// Hledání cesty (v238): armády obcházejí hory a rozmyslí si, jestli jít bažinou, nebo kolem.
// Hledá se na hrubé mřížce (uzel = 4×4 políčka) a nalezená cesta se napne do rovných úseků.
// Malé budovy cestu neovlivňují, ty armáda obteče sama.
console.log('[DEBUG] paths.js loaded v=240');

import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';

const N = G.N;
const STEP = 4;
const W = N / STEP;
const DIAGONAL = Math.SQRT2;
const WALL_GAP = 3; // tak daleko od skály se cesta drží, uzly mřížky o políčko dál
const LINE_BIAS = 0.002; // o kolik políček dražší je krok za každý uzel stranou od přímé čáry
const GUARD_RANGE = 10, GUARD_PRICE = 4; // strážcům se armáda vyhne, když na ně nemíří a okolo je místo

const clearance = new Uint8Array(N * N);   // vzdálenost k nejbližší skále (0 = skála)
const nodeOpen = new Uint8Array(W * W);
const nodeSwamp = new Float32Array(W * W); // jaký díl uzlu zabírá bažina
const nodeTight = new Uint8Array(W * W);   // těsně u skály
const guardPrice = new Float32Array(N * N).fill(1); // v240: kolikrát dražší je jít kolem strážců
const nodeGuard = new Float32Array(W * W).fill(1);  // totéž pro uzly
let hasRock = false;
let hasObstacles = false;                  // rovná mapa bez hor a bažin cesty hledat nemusí

function cellAt(x, y) {
    return G.cellOf(y) * N + G.cellOf(x);
}

// Uzel leží přesně uprostřed svých 4×4 políček. O půl vedle by z jedné strany mapy vycházely cesty delší než z druhé (v240).
const nodeX = (node) => (node % W) * STEP + (STEP - 1) / 2;
const nodeY = (node) => ((node / W) | 0) * STEP + (STEP - 1) / 2;

// Čtyři políčka kolem středu uzlu
function middleCells(node) {
    const i = Math.floor(nodeY(node)) * N + Math.floor(nodeX(node));
    return [i, i + 1, i + N, i + N + 1];
}

/** Kolikrát pomaleji jde armáda dané velikosti bažinou. Malému oddílu vadí míň. */
export function swampSpeed(units) {
    const t = Math.max(0, Math.min(1, (units - C.SWAMP_SMALL_ARMY) / (C.SWAMP_LARGE_ARMY - C.SWAMP_SMALL_ARMY)));
    return C.SWAMP_SPEED_SMALL + (C.SWAMP_SPEED_LARGE - C.SWAMP_SPEED_SMALL) * t;
}

/** Kudy se dá projít kolem strážců. Zavolat, když vzniknou nebo někteří padnou. */
export function updateGuardZones(posts) {
    guardPrice.fill(1);
    for (const post of posts) {
        for (let y = Math.max(0, Math.ceil(post.y - GUARD_RANGE)); y <= Math.min(N - 1, post.y + GUARD_RANGE); y++) {
            for (let x = Math.max(0, Math.ceil(post.x - GUARD_RANGE)); x <= Math.min(N - 1, post.x + GUARD_RANGE); x++) {
                const near = 1 - Math.hypot(x - post.x, y - post.y) / GUARD_RANGE;
                if (near > 0) guardPrice[y * N + x] = Math.max(guardPrice[y * N + x], 1 + (GUARD_PRICE - 1) * near);
            }
        }
    }
    for (let node = 0; node < W * W; node++) nodeGuard[node] = middleCells(node).reduce((sum, i) => sum + guardPrice[i], 0) / 4;
}

/** Zavolat po vygenerování mapy. */
export function preparePaths() {
    const queue = new Int32Array(N * N);
    let head = 0, tail = 0;
    clearance.fill(255);
    hasRock = hasObstacles = false;
    for (let i = 0; i < N * N; i++) {
        if (G.terrain[i] === G.TERRAIN_ROCK) { clearance[i] = 0; queue[tail++] = i; hasRock = true; }
        if (G.terrain[i] === G.TERRAIN_ROCK || G.terrain[i] === G.TERRAIN_SWAMP) hasObstacles = true;
    }
    while (head < tail) {
        const i = queue[head++], x = i % N;
        for (let k = 0; k < 4; k++) {
            if ((k === 0 && x === 0) || (k === 1 && x === N - 1)) continue;
            const next = i + (k === 0 ? -1 : k === 1 ? 1 : k === 2 ? -N : N);
            if (next < 0 || next >= N * N || clearance[next] !== 255) continue;
            clearance[next] = Math.min(254, clearance[i] + 1);
            queue[tail++] = next;
        }
    }
    for (let node = 0; node < W * W; node++) {
        const x0 = (node % W) * STEP, y0 = ((node / W) | 0) * STEP;
        let swamp = 0;
        for (let y = y0; y < y0 + STEP; y++) for (let x = x0; x < x0 + STEP; x++) if (G.terrain[y * N + x] === G.TERRAIN_SWAMP) swamp++;
        nodeSwamp[node] = swamp / (STEP * STEP);
        const room = Math.min(...middleCells(node).map(i => clearance[i]));
        nodeOpen[node] = room > WALL_GAP ? 1 : 0;
        nodeTight[node] = room < WALL_GAP + 4 ? 1 : 0;
    }
}

export function isRock(x, y) {
    return G.inBounds(x, y) && G.terrain[y * N + x] === G.TERRAIN_ROCK;
}

/** Může být do vzdálenosti range nějaká skála? (rychlý hrubý odhad, radši řekne ano) */
export function isRockNear(x, y, range) {
    return hasRock && clearance[cellAt(x, y)] <= 1.42 * range;
}

/** Leží na přímce mezi dvěma body skála? */
export function isRockBetween(ax, ay, bx, by) {
    if (!hasRock) return false;
    const length = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    if (clearance[cellAt(ax, ay)] > 2 * length) return false;
    const steps = Math.ceil(length);
    for (let s = 0; s <= steps; s++) {
        if (clearance[cellAt(ax + (bx - ax) * s / (steps || 1), ay + (by - ay) * s / (steps || 1))] === 0) return true;
    }
    return false;
}

/** Nejbližší místo, na kterém se dá stát (rozkaz může mířit do hor). */
export function nearestStandable(x, y) {
    x = Math.max(0, Math.min(N - 1, x));
    y = Math.max(0, Math.min(N - 1, y));
    if (!isRock(G.cellOf(x), G.cellOf(y))) return { x, y };
    x = G.cellOf(x);
    y = G.cellOf(y);
    let best = null, bestDist = Infinity;
    for (let r = 1; r < N && r * r <= bestDist; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx += (Math.abs(dy) === r ? 1 : 2 * r)) {
                if (!G.inBounds(x + dx, y + dy) || isRock(x + dx, y + dy)) continue;
                const d = dx * dx + dy * dy;
                if (d < bestDist) { bestDist = d; best = { x: x + dx, y: y + dy }; }
            }
        }
    }
    return best || { x, y };
}

let lineRisk = 0; // o kolik poslední čáru v lineCost() zdražili strážci

/**
 * Cena rovné čáry v políčkách pevné země, nebo Infinity, když vede přes skálu nebo těsně kolem ní.
 * U konců čáry smí být skála blíž: armáda může stát i mířit těsně k hoře.
 */
function lineCost(ax, ay, bx, by, swampPrice) {
    const length = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(length));
    let ground = 0, risk = 0;
    for (let s = 0; s <= steps; s++) {
        const i = cellAt(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps);
        const fromEnd = Math.min(s, steps - s) * length / steps;
        if (clearance[i] < (fromEnd < 5 ? 1 : WALL_GAP)) return Infinity;
        const here = G.terrain[i] === G.TERRAIN_SWAMP ? swampPrice : 1;
        ground += here;
        risk += here * (guardPrice[i] - 1);
    }
    lineRisk = length * risk / (steps + 1);
    return length * ground / (steps + 1) + lineRisk;
}

// --- HLEDÁNÍ NA HRUBÉ MŘÍŽCE ---
const cost = new Float32Array(W * W);
const cameFrom = new Int32Array(W * W);
const closed = new Uint8Array(W * W);
const heapNode = new Int32Array(W * W * 8);
const heapKey = new Float32Array(W * W * 8);
let heapSize = 0;

function push(key, node) {
    let i = heapSize++;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heapKey[parent] <= key) break;
        heapKey[i] = heapKey[parent];
        heapNode[i] = heapNode[parent];
        i = parent;
    }
    heapKey[i] = key;
    heapNode[i] = node;
}

function pop() {
    const top = heapNode[0];
    const key = heapKey[--heapSize], node = heapNode[heapSize];
    let i = 0;
    for (;;) {
        let child = 2 * i + 1;
        if (child >= heapSize) break;
        if (child + 1 < heapSize && heapKey[child + 1] < heapKey[child]) child++;
        if (heapKey[child] >= key) break;
        heapKey[i] = heapKey[child];
        heapNode[i] = heapNode[child];
        i = child;
    }
    heapKey[i] = key;
    heapNode[i] = node;
    return top;
}

// Otevřené uzly, ke kterým se od bodu dá dojít rovně: ty nejbližší, a když žádný není, tak i vzdálenější.
// Na všechny strany se kouká stejně daleko, i když bod leží přesně mezi dvěma uzly jako místa na ose mapy.
function openNodesNear(x, y) {
    const found = [];
    for (let reach = 1.5 * STEP; reach < 5 * STEP && found.length === 0; reach += STEP) {
        const first = (v) => Math.max(0, Math.ceil((v - reach - nodeX(0)) / STEP));
        const last = (v) => Math.min(W - 1, Math.floor((v + reach - nodeX(0)) / STEP));
        for (let row = first(y); row <= last(y); row++) {
            for (let col = first(x); col <= last(x); col++) {
                const node = row * W + col;
                if (!nodeOpen[node] || lineCost(x, y, nodeX(node), nodeY(node), 1) === Infinity) continue;
                found.push({ node, dist: Math.hypot(nodeX(node) - x, nodeY(node) - y) });
            }
        }
    }
    return found;
}

// Nejbližší uzel k bodu, ze stejně vzdálených ten na straně, odkud armáda přijde
function openNodeNear(x, y, fromX, fromY) {
    const wayFrom = (node) => Math.hypot(nodeX(node) - fromX, nodeY(node) - fromY);
    let best = null;
    for (const near of openNodesNear(x, y)) {
        const gain = best ? best.dist - near.dist : Infinity;
        if (gain > 1e-6 || (gain > -1e-6 && wayFrom(near.node) < wayFrom(best.node))) best = near;
    }
    return best ? best.node : -1;
}

const price = (node, swampPrice) => (1 + (swampPrice - 1) * nodeSwamp[node]) * (nodeTight[node] ? 1.3 : 1) * nodeGuard[node];

// Nejlevnější cesty z bodu. S cílem (uzlem) skončí, jakmile ho najde; bez cíle (-1) spočítá celou mapu.
function search(fromX, fromY, goal, swampPrice) {
    const gx = goal < 0 ? 0 : goal % W, gy = goal < 0 ? 0 : (goal / W) | 0;
    // Ze stejně dlouhých cest ta blíž přímé čáře. Bez toho by rozhodoval směr, ze kterého armáda jde (v240).
    const sx = (fromX - nodeX(0)) / STEP, sy = (fromY - nodeX(0)) / STEP, length = Math.hypot(gx - sx, gy - sy) || 1;
    const aside = (x, y) => goal < 0 ? 0 : LINE_BIAS * Math.abs((x - sx) * (gy - sy) - (y - sy) * (gx - sx)) / length;
    const estimate = (node) => {
        if (goal < 0) return 0;
        const dx = Math.abs(node % W - gx), dy = Math.abs(((node / W) | 0) - gy);
        return STEP * (Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy));
    };
    cost.fill(Infinity);
    closed.fill(0);
    heapSize = 0;
    for (const { node, dist } of openNodesNear(fromX, fromY)) {
        cost[node] = dist;
        cameFrom[node] = -1;
        push(dist + estimate(node), node);
    }
    if (heapSize === 0) return false;
    while (heapSize > 0) {
        const node = pop();
        if (closed[node]) continue;
        closed[node] = 1;
        if (node === goal) return true;
        const x = node % W, y = (node / W) | 0, here = price(node, swampPrice);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy;
                if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
                const next = ny * W + nx;
                if (closed[next] || !nodeOpen[next]) continue;
                if (dx !== 0 && dy !== 0 && (!nodeOpen[y * W + nx] || !nodeOpen[ny * W + x])) continue; // neřezat roh skály
                const c = cost[node] + STEP * (dx !== 0 && dy !== 0 ? DIAGONAL : 1) * (here + price(next, swampPrice)) / 2 + aside(nx, ny);
                if (c >= cost[next]) continue;
                cost[next] = c;
                cameFrom[next] = node;
                push(c + estimate(next), next);
            }
        }
    }
    return goal < 0;
}

// Uzly jsou po čtyřech políčkách, takže v průsmyku můžou vést zbytečně blízko strážcům. Body cesty
// se proto odsunou o kousek stranou, kam to skála dovolí. U cíle ne, tam se na strážce jde schválně.
function keepOffGuards(raw) {
    const target = raw[raw.length - 1];
    for (let i = 1; i < raw.length - 1; i++) {
        const p = raw[i];
        let best = guardPrice[cellAt(p.x, p.y)];
        if (best === 1 || Math.hypot(p.x - target.x, p.y - target.y) < GUARD_RANGE + STEP) continue;
        let aside = null;
        for (let dy = 1 - STEP; dy < STEP; dy++) {
            for (let dx = 1 - STEP; dx < STEP; dx++) {
                const x = p.x + dx, y = p.y + dy;
                if (!G.inBounds(x, y) || clearance[cellAt(x, y)] <= WALL_GAP) continue;
                const value = guardPrice[cellAt(x, y)] + 0.02 * Math.hypot(dx, dy);
                if (value >= best || lineCost(raw[i - 1].x, raw[i - 1].y, x, y, 1) === Infinity
                    || lineCost(x, y, raw[i + 1].x, raw[i + 1].y, 1) === Infinity) continue;
                best = value;
                aside = { x, y };
            }
        }
        if (aside) Object.assign(p, aside);
    }
}

/**
 * Cesta armády o daném počtu vojáků: body, přes které má jít, poslední je cíl.
 * Vrací { points, cost }, kde cost je délka v políčkách pevné země (čas = cost / rychlost).
 */
export function findRoute(fromX, fromY, toX, toY, units) {
    const target = { x: toX, y: toY };
    const swampPrice = 1 / swampSpeed(units);
    const straight = Math.hypot(toX - fromX, toY - fromY);
    const direct = hasObstacles ? lineCost(fromX, fromY, toX, toY, swampPrice) : straight;
    if (direct <= straight * 1.001) return { points: [target], cost: direct };
    const directRisk = lineRisk;

    const goal = openNodeNear(toX, toY, fromX, fromY);
    if (goal < 0 || !search(fromX, fromY, goal, swampPrice)) return { points: [target], cost: straight };

    const nodes = [];
    for (let node = goal; node >= 0; node = cameFrom[node]) nodes.push({ x: nodeX(node), y: nodeY(node), cost: cost[node] });
    nodes.reverse();
    const last = nodes[nodes.length - 1];
    const raw = [{ x: fromX, y: fromY, cost: 0 }, ...nodes, { ...target, cost: last.cost + Math.hypot(toX - last.x, toY - last.y) }];
    keepOffGuards(raw);
    raw[0].risk = 0;
    for (let i = 1; i < raw.length; i++) {
        const a = raw[i - 1], b = raw[i];
        b.risk = a.risk + Math.hypot(b.x - a.x, b.y - a.y) * ((guardPrice[cellAt(a.x, a.y)] + guardPrice[cellAt(b.x, b.y)]) / 2 - 1);
    }

    // Napnutí: z bodu vždy rovnou k nejvzdálenějšímu, kam vede volná a ne dražší čára,
    // která navíc nevede blíž ke strážcům
    const points = [];
    let total = 0, totalRisk = 0;
    for (let i = 0; i < raw.length - 1;) {
        let reach = i + 1, reachCost = Math.hypot(raw[i + 1].x - raw[i].x, raw[i + 1].y - raw[i].y), reachRisk = raw[i + 1].risk - raw[i].risk;
        for (let j = i + 2; j < raw.length; j++) {
            const c = lineCost(raw[i].x, raw[i].y, raw[j].x, raw[j].y, swampPrice);
            if (c === Infinity) break;
            if (c <= (raw[j].cost - raw[i].cost) * 1.02 + 1 && lineRisk <= raw[j].risk - raw[i].risk + 0.5) { reach = j; reachCost = c; reachRisk = lineRisk; }
        }
        points.push({ x: raw[reach].x, y: raw[reach].y });
        total += reachCost;
        totalRisk += reachRisk;
        i = reach;
    }
    if (direct <= total && directRisk <= totalRisk + 0.5) return { points: [target], cost: direct };
    return { points, cost: total };
}

/**
 * Bod, ke kterému má armáda zrovna jít. Cestu si spočítá sama, když ji ještě nemá
 * nebo se jí mezitím změnil cíl.
 */
export function nextWaypoint(exp) {
    let route = exp.route;
    if (!route || route.toX !== exp.targetX || route.toY !== exp.targetY) {
        const { points } = findRoute(exp.x, exp.y, exp.targetX, exp.targetY, exp.unitsLeft);
        route = exp.route = { toX: exp.targetX, toY: exp.targetY, points, length: 0 };
        route.length = routeLeft(exp);
    }
    const { points } = route;
    while (points.length > 1 && Math.hypot(points[0].x - exp.x, points[0].y - exp.y) < 1) points.shift();
    return points[0];
}

/** Kolik políček zbývá armádě do cíle. */
export function routeLeft(exp) {
    let left = 0, x = exp.x, y = exp.y;
    for (const p of exp.route.points) {
        left += Math.hypot(p.x - x, p.y - y);
        x = p.x;
        y = p.y;
    }
    return left;
}

/** Funkce (x, y) -> délka cesty od daného bodu. Pro výběr z mnoha cílů najednou stačí jedno hledání. */
export function distancesFrom(x, y, units) {
    if (!hasObstacles || !search(x, y, -1, 1 / swampSpeed(units))) return (tx, ty) => Math.hypot(tx - x, ty - y);
    const field = cost.slice();
    return (tx, ty) => {
        const straight = Math.hypot(tx - x, ty - y);
        if (straight < 2 * STEP) return straight;
        let way = Infinity;
        for (const { node, dist } of openNodesNear(tx, ty)) way = Math.min(way, field[node] + dist);
        return way === Infinity ? straight : Math.max(straight, way);
    };
}

/** Vede mezi dvěma body rovná cesta bez hor? */
export function isOpenLine(ax, ay, bx, by) {
    return lineCost(ax, ay, bx, by, 1) < Infinity;
}
