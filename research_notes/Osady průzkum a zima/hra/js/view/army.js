// Vojáci na obrazovce: jedna postavička za dva muže, zato větší. Hra počítá jen s oddílem jako celkem,
// tady si muži hledají místo v řadě, dobíhají, tlačí se k nepříteli a padají.
import { S } from '../sim/state.js';
import { solid, at } from '../sim/map.js';
import { KINDS } from '../sim/config.js';
import { onScreen, toScreen, view } from './camera.js';
import { drawSoldier } from './art.js';

// jak se druh řadí: poměr šířky k hloubce, rozestup vedle sebe a za sebou
const RANKS = { spear: { wide: 1.4, side: 1.42, deep: 1.42 }, bow: { wide: 2.4, side: 1.7, deep: 1.75 }, horse: { wide: 1.8, side: 1.95, deep: 2.3 }, scout: { wide: 1, side: 1, deep: 1 } };
const MEN_PER_FIGURE = 2, SIZE = 1.16;
const troops = new Map(), fallen = [];
export function forgetTroops() { troops.clear(); fallen.length = 0; }
export const troopOf = (id) => troops.get(id);

/** Místa v řadách pro n mužů čelem ve směru dir. Řady jsou před středem od `front` dozadu. */
function ranks(kind, n, dir, front = null, widen = 1) {
    // Na obrazovce má být oddíl vždycky spíš široký než vysoký, jinak se postavičky překrývají
    const r = RANKS[kind], wide = front === null ? r.wide ** (Math.sin(dir) ** 2 - Math.cos(dir) ** 2) : r.wide * widen, columns = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * wide)))), rows = Math.ceil(n / columns), spots = [];
    const ux = Math.cos(dir), uy = Math.sin(dir), top = front ?? (rows - 1) * r.deep / 2;
    for (let k = 0; k < n; k++) {
        const row = (k / columns) | 0, inRow = row === rows - 1 ? n - row * columns : columns, side = (k % columns - (inRow - 1) / 2) * r.side + (row % 2 ? 0.22 : 0), deep = top - row * r.deep;
        spots.push({ x: ux * deep - uy * side, y: (uy * deep + ux * side) * 0.92, first: row === 0, dir });
    }
    return spots;
}

function plan(q, t, n) {
    if (q.contactN === 0) return ranks(q.kind, n, t.dir);
    // V boji se oddíl rozdělí proti každému nepříteli, který na něj tlačí
    const spots = [], contacts = [...q.contacts].sort((a, b) => b.edges - a.edges);
    let left = n;
    contacts.forEach((c, k) => {
        const count = k === contacts.length - 1 ? left : Math.min(left, Math.round(n * c.edges / q.contactN));
        if (count <= 0) return;
        left -= count;
        const dx = c.enemy.x - q.x, dy = c.enemy.y - q.y, reach = Math.hypot(dx, dy) / 2 - (q.kind === 'horse' || c.enemy.kind === 'horse' ? 1.7 : 1.4);
        spots.push(...ranks(q.kind, count, Math.atan2(dy, dx), reach, 1.7));
    });
    return spots;
}

function assign(q, t, n) {
    const spots = plan(q, t, n), free = [...t.men];
    for (const spot of spots) {
        let best = 0, bestDist = Infinity;
        for (let k = 0; k < free.length; k++) { const d = (q.x + spot.x - free[k].x) ** 2 + (q.y + spot.y - free[k].y) ** 2; if (d < bestDist) { bestDist = d; best = k; } }
        const man = free[best];
        free[best] = free[free.length - 1]; free.pop();
        man.spot = spot;
        if (free.length === 0) break;
    }
    t.plannedDir = t.dir; t.plannedAt = t.clock; t.plannedN = n; t.wasFighting = q.contactN > 0;
}

const turnBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Posune postavičky oddílů, které hráč vidí. dt je čas hry, takže při pauze stojí. */
export function moveTroops(dt, isShown) {
    const here = new Set(S.squads);
    for (const [id, t] of troops) {
        if (here.has(t.squad) && isShown(t.squad)) continue;
        if (!here.has(t.squad) && t.squad.units <= 0.5) t.men.forEach(m => drop(t.squad, m));
        troops.delete(id);
    }
    for (const q of S.squads) {
        if (!isShown(q)) continue;
        const n = Math.max(1, Math.ceil(q.units / MEN_PER_FIGURE - 0.02));
        let t = troops.get(q.id);
        if (!t) {
            t = { squad: q, men: [], dir: q.facing > 0 ? 0 : Math.PI, clock: 0, x: q.x, y: q.y, plannedAt: -9 };
            for (let k = 0; k < n; k++) t.men.push(newMan(q, k));
            troops.set(q.id, t);
            assign(q, t, n);
            for (const m of t.men) { m.x = q.x + m.spot.x; m.y = q.y + m.spot.y; }
        }
        t.clock += dt;
        const vx = q.x - t.x, vy = q.y - t.y;
        t.x += vx * Math.min(1, dt * 10); t.y += vy * Math.min(1, dt * 10);
        if (q.contactN === 0 && q.isMoving && Math.hypot(vx, vy) > 0.05) t.dir = Math.atan2(vy, vx);
        else if (q.target) t.dir = Math.atan2(q.target.y - q.y, q.target.x - q.x);
        else if (q.front && q.contactN > 0) t.dir = Math.atan2(q.front.y - q.y, q.front.x - q.x);
        while (t.men.length > n) { // padne ten, kdo je nepříteli nejblíž
            const foe = q.front || q.target, worst = foe && q.contactN > 0 ? t.men.reduce((a, m, k) => ((m.x - foe.x) ** 2 + (m.y - foe.y) ** 2 < (t.men[a].x - foe.x) ** 2 + (t.men[a].y - foe.y) ** 2 ? k : a), 0) : Math.floor(Math.random() * t.men.length);
            drop(q, t.men[worst]);
            t.men.splice(worst, 1);
        }
        while (t.men.length < n) { const m = newMan(q, t.men.length); m.x = q.x - Math.cos(t.dir) * 2.5; m.y = q.y - Math.sin(t.dir) * 2.5; t.men.push(m); }
        const isFighting = q.contactN > 0;
        if (t.plannedN !== n || isFighting !== t.wasFighting || turnBetween(t.dir, t.plannedDir) > 0.45 || (isFighting && t.clock - t.plannedAt > 0.8)) assign(q, t, n);
        const speed = 3.4 * KINDS[q.kind].speed;
        t.top = Infinity;
        for (const m of t.men) {
            let tx = t.x + m.spot.x, ty = t.y + m.spot.y;
            for (let k = 0.75; k > 0 && solid[at(tx, ty)]; k -= 0.25) { tx = t.x + m.spot.x * k; ty = t.y + m.spot.y * k; }
            const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy), pace = Math.min(d, dt * (speed + d * 2.2));
            m.moving = d > 0.12 && dt > 0;
            if (d > 0.001) { m.x += dx / d * pace; m.y += dy / d * pace; }
            m.walk += pace * 1.5;
            t.top = Math.min(t.top, m.y);
            if (Math.abs(dx) > 0.35 && !isFighting) m.flip = dx < 0;
            else if (d < 0.35 || isFighting) m.flip = Math.cos(m.spot.dir) < (m.flip ? 0.12 : -0.12);
        }
    }
}

const newMan = (q, k) => ({ x: q.x, y: q.y, walk: Math.random() * 2, look: (q.id * 7 + k * 13) % 97, flip: q.facing < 0, spot: { x: 0, y: 0, dir: 0 }, moving: false, beat: Math.random() * 6.28 });
function drop(q, m) {
    fallen.push({ kind: q.kind, color: S.players[q.owner].color, x: m.x, y: m.y, look: m.look, flip: m.flip, at: performance.now() });
    if (fallen.length > 160) fallen.shift();
}

/** Přidá postavičky do seznamu věcí, které se kreslí odzadu dopředu. */
export function listSoldiers(things, now, fade) {
    const scale = view.cell * SIZE;
    for (const t of troops.values()) {
        const q = t.squad;
        if (!onScreen(q.x, q.y, 8)) continue;
        const color = S.players[q.owner].color, alpha = fade(q);
        for (const m of t.men) things.push([m.y + 0.35, (ctx) => {
            let [x, y] = toScreen(m.x, m.y + 0.35);
            if (q.contactN > 0 && m.spot.first) { const hit = Math.max(0, Math.sin(now / 110 + m.beat)) * 0.34 * view.cell; x += Math.cos(m.spot.dir) * hit; y += Math.sin(m.spot.dir) * hit; }
            else if (q.target && !m.moving) y -= Math.max(0, Math.sin(now / 240 + m.beat)) * 0.06 * view.cell;
            if (alpha < 1) ctx.globalAlpha = alpha;
            drawSoldier(ctx, q.kind, color, q.contactN > 0 && q.kind === 'spear' ? 3 : m.moving ? 1 + ((m.walk | 0) % 2) : 0, m.look, x, y, scale, m.flip);
            if (alpha < 1) ctx.globalAlpha = 1;
        }]);
    }
}

/** Padlí leží chvíli na zemi a pak zmizí. */
export function drawFallen(ctx, now) {
    for (let k = fallen.length - 1; k >= 0; k--) {
        const f = fallen[k], age = (now - f.at) / 1000;
        if (age > 5) { fallen.splice(k, 1); continue; }
        if (!onScreen(f.x, f.y, 3)) continue;
        const [x, y] = toScreen(f.x, f.y + 0.3), tip = Math.min(1, age * 4) * Math.PI / 2 * (f.flip ? 1 : -1);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (5 - age) / 2.5) * 0.85;
        ctx.translate(x, y); ctx.rotate(tip);
        drawSoldier(ctx, f.kind, f.color, 0, f.look, 0, 0, view.cell * SIZE, f.flip);
        ctx.restore();
    }
}
