// Hledání cesty. Hledá se na hrubé mřížce (uzel = 4×4 políčka) a nalezená cesta se napne do rovných úseků.
// Pro léto a pro zimu je mřížka jiná, protože zamrzlou vodou se dá projít.
import { N, terrain, ROCK, WATER, cell } from './map.js';

const STEP = 4, W = N / STEP, DIAGONAL = Math.SQRT2, WALL_GAP = 2;
const PRICE = [1, 1.25, 1.1, Infinity, 1, 1.6]; // louka, les, led, skála, železo, brod
const grids = {};
let clearance, nodeOpen, nodePrice;

export const NODES = W * W;
export const nodeX = (node) => (node % W) * STEP + (STEP - 1) / 2;
export const nodeY = (node) => ((node / W) | 0) * STEP + (STEP - 1) / 2;
export const nodeOf = (x, y) => (cell(y) / STEP | 0) * W + (cell(x) / STEP | 0);
const cellAt = (x, y) => cell(y) * N + cell(x);

/** Jak daleko to má každé políčko k nejbližší překážce. */
export function wallDistance(isWinter) {
    const near = new Uint8Array(N * N).fill(255), queue = new Int32Array(N * N);
    let head = 0, tail = 0;
    for (let i = 0; i < N * N; i++) if (terrain[i] === ROCK || (terrain[i] === WATER && !isWinter)) { near[i] = 0; queue[tail++] = i; }
    while (head < tail) {
        const i = queue[head++], x = i % N;
        for (let k = 0; k < 4; k++) {
            if ((k === 0 && x === 0) || (k === 1 && x === N - 1)) continue;
            const next = i + (k === 0 ? -1 : k === 1 ? 1 : k === 2 ? -N : N);
            if (next < 0 || next >= N * N || near[next] !== 255) continue;
            near[next] = Math.min(254, near[i] + 1);
            queue[tail++] = next;
        }
    }
    return near;
}
function build(isWinter) {
    const near = wallDistance(isWinter), open = new Uint8Array(W * W), price = new Float32Array(W * W);
    for (let node = 0; node < W * W; node++) {
        let sum = 0, room = 255;
        for (let y = 1; y < 3; y++) for (let x = 1; x < 3; x++) {
            const i = (((node / W) | 0) * STEP + y) * N + (node % W) * STEP + x;
            room = Math.min(room, near[i]);
            sum += Math.min(9, PRICE[terrain[i]]);
        }
        open[node] = room > WALL_GAP ? 1 : 0;
        price[node] = sum / 4 * (room < WALL_GAP + 3 ? 1.2 : 1);
    }
    return { clearance: near, nodeOpen: open, nodePrice: price };
}

/** Zavolat po vytvoření mapy. */
export function preparePaths() { grids.summer = build(false); grids.winter = build(true); useSeason(false); }
export function useSeason(isWinter) { ({ clearance, nodeOpen, nodePrice } = isWinter ? grids.winter : grids.summer); }

/** Nejbližší místo, kde se dá stát (rozkaz může mířit do hor nebo do vody). */
export function nearestStandable(x, y, gap = 0) {
    x = Math.max(0, Math.min(N - 1, x)); y = Math.max(0, Math.min(N - 1, y));
    if (clearance[cellAt(x, y)] > gap) return { x, y };
    const cx = cell(x), cy = cell(y);
    for (let r = 1; r < N; r++) {
        let best = null, bestDist = Infinity;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= N || ny >= N || clearance[ny * N + nx] <= gap) continue;
            const d = dx * dx + dy * dy;
            if (d < bestDist) { bestDist = d; best = { x: nx, y: ny }; }
        }
        if (best) return best;
    }
    return { x, y };
}

/** Cena rovné čáry v políčkách louky, nebo Infinity, když vede přes překážku nebo těsně kolem ní. */
function lineCost(ax, ay, bx, by) {
    const length = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(length));
    let ground = 0;
    for (let s = 0; s <= steps; s++) {
        const i = cellAt(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps), fromEnd = Math.min(s, steps - s) * length / steps;
        if (clearance[i] < (fromEnd < 4 ? 1 : WALL_GAP)) return Infinity;
        ground += PRICE[terrain[i]];
    }
    return length * ground / (steps + 1);
}

const cost = new Float32Array(W * W), cameFrom = new Int32Array(W * W), closed = new Uint8Array(W * W);
const heapNode = new Int32Array(W * W * 8), heapKey = new Float32Array(W * W * 8);
let heapSize = 0;
function push(key, node) {
    let i = heapSize++;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heapKey[parent] <= key) break;
        heapKey[i] = heapKey[parent]; heapNode[i] = heapNode[parent]; i = parent;
    }
    heapKey[i] = key; heapNode[i] = node;
}
function pop() {
    const top = heapNode[0], key = heapKey[--heapSize], node = heapNode[heapSize];
    let i = 0;
    for (;;) {
        let child = 2 * i + 1;
        if (child >= heapSize) break;
        if (child + 1 < heapSize && heapKey[child + 1] < heapKey[child]) child++;
        if (heapKey[child] >= key) break;
        heapKey[i] = heapKey[child]; heapNode[i] = heapNode[child]; i = child;
    }
    heapKey[i] = key; heapNode[i] = node;
    return top;
}

function nodesNear(x, y) {
    const found = [];
    for (let reach = 1.5 * STEP; reach < 6 * STEP && found.length === 0; reach += STEP) {
        const from = (v) => Math.max(0, Math.ceil((v - reach - 1.5) / STEP)), to = (v) => Math.min(W - 1, Math.floor((v + reach - 1.5) / STEP));
        for (let row = from(y); row <= to(y); row++) for (let col = from(x); col <= to(x); col++) {
            const node = row * W + col;
            if (nodeOpen[node] && lineCost(x, y, nodeX(node), nodeY(node)) < Infinity) found.push({ node, dist: Math.hypot(nodeX(node) - x, nodeY(node) - y) });
        }
    }
    return found;
}

// Nejlevnější cesty z bodu. S cílem skončí, jakmile ho najde, bez cíle (-1) spočítá celou mapu.
function search(fromX, fromY, goal) {
    const gx = goal % W, gy = (goal / W) | 0;
    const estimate = (node) => {
        if (goal < 0) return 0;
        const dx = Math.abs(node % W - gx), dy = Math.abs(((node / W) | 0) - gy);
        return STEP * (Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy));
    };
    cost.fill(Infinity); closed.fill(0); heapSize = 0;
    for (const { node, dist } of nodesNear(fromX, fromY)) { cost[node] = dist; cameFrom[node] = -1; push(dist + estimate(node), node); }
    while (heapSize > 0) {
        const node = pop();
        if (closed[node]) continue;
        closed[node] = 1;
        if (node === goal) return true;
        const x = node % W, y = (node / W) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy, next = ny * W + nx;
            if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= W || ny >= W || closed[next] || !nodeOpen[next]) continue;
            if (dx !== 0 && dy !== 0 && (!nodeOpen[y * W + nx] || !nodeOpen[ny * W + x])) continue;
            const c = cost[node] + STEP * (dx !== 0 && dy !== 0 ? DIAGONAL : 1) * (nodePrice[node] + nodePrice[next]) / 2;
            if (c >= cost[next]) continue;
            cost[next] = c; cameFrom[next] = node; push(c + estimate(next), next);
        }
    }
    return goal < 0;
}

/** Cesta jako body, poslední je cíl: { points, cost }. Když žádná není, cost je Infinity. */
export function findRoute(fromX, fromY, toX, toY) {
    const target = { x: toX, y: toY }, direct = lineCost(fromX, fromY, toX, toY);
    if (direct <= Math.hypot(toX - fromX, toY - fromY) * 1.02) return { points: [target], cost: direct };
    let goal = null;
    for (const near of nodesNear(toX, toY)) if (!goal || near.dist < goal.dist - 1e-6) goal = near;
    if (!goal || !search(fromX, fromY, goal.node)) return direct < Infinity ? { points: [target], cost: direct } : { points: [], cost: Infinity };
    const raw = [];
    for (let node = goal.node; node >= 0; node = cameFrom[node]) raw.push({ x: nodeX(node), y: nodeY(node), cost: cost[node] });
    raw.push({ x: fromX, y: fromY, cost: 0 });
    raw.reverse();
    raw.push({ ...target, cost: raw[raw.length - 1].cost + goal.dist });
    const points = [];
    let total = 0;
    for (let i = 0; i < raw.length - 1;) { // z bodu vždy rovnou k nejvzdálenějšímu, kam vede volná a ne dražší čára
        let reach = i + 1, reachCost = Math.hypot(raw[i + 1].x - raw[i].x, raw[i + 1].y - raw[i].y);
        for (let j = i + 2; j < raw.length; j++) {
            const c = lineCost(raw[i].x, raw[i].y, raw[j].x, raw[j].y);
            if (c === Infinity) break;
            if (c <= (raw[j].cost - raw[i].cost) * 1.03 + 1) { reach = j; reachCost = c; }
        }
        points.push({ x: raw[reach].x, y: raw[reach].y });
        total += reachCost;
        i = reach;
    }
    return direct <= total ? { points: [target], cost: direct } : { points, cost: total };
}

/** Délka cesty z bodu do všech uzlů najednou (nedostupné mají nekonečno). */
export function costsFrom(x, y) { search(x, y, -1); return cost.slice(); }

/** Funkce (x, y) -> délka cesty od daného bodu. Na mnoho cílů najednou stačí jedno hledání. */
export function distancesFrom(x, y) {
    search(x, y, -1);
    const field = cost.slice();
    return (tx, ty) => {
        let way = Infinity;
        for (const { node, dist } of nodesNear(tx, ty)) way = Math.min(way, field[node] + dist);
        return Math.hypot(tx - x, ty - y) < 8 ? Math.hypot(tx - x, ty - y) : way;
    };
}
