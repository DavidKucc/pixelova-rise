// Krajina. Každý zápas má jinou: vylosuje se druh kraje (řeky, hory, jezera, pobřeží…), namaluje se a náhodně otočí,
// najdou se v něm místa pro hrady, ze kterých to mají všichni stejně dobré, a nakonec se rozdá železo, vzácná místa a nálezy.
import { N, terrain, MEADOW, FOREST, WATER, ROCK, ORE, FORD, inside, isGround, countGround } from './map.js';
import { random, setSeed } from './state.js';
import { NODES, nodeOf, nodeX, nodeY, preparePaths, costsFrom, wallDistance } from './paths.js';

const E = N - 1, between = (a, b) => a + random() * (b - a), pick = (list) => list[Math.floor(random() * list.length)];
const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// === ŠTĚTCE === kreslí se v základní poloze, na mapu se to položí jednou z osmi možností otočení a zrcadlení
let turned = 0;
const place = (x, y) => { if (turned & 1) x = E - x; if (turned & 2) y = E - y; return turned & 4 ? x * N + y : y * N + x; };
const paint = (x, y, value, only) => { if (!inside(x, y)) return; const i = place(x, y); if (!only || only.includes(terrain[i])) terrain[i] = value; };
function disc(cx, cy, r, fn) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) fn(x, y, d); }
}

// Hladký šum od nuly do jedné. Každý je jinak pootočený, ať okraje lesů a hor nejsou rovnoběžné s okrajem mapy.
const TILE = 32;
function noiseOf(size) {
    const v = Float32Array.from({ length: TILE * TILE }, random), turn = random() * 6.28, c = Math.cos(turn) / size, s = Math.sin(turn) / size, ease = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
        const fx = x * c - y * s + 900, fy = x * s + y * c + 900, ix = Math.floor(fx), iy = Math.floor(fy), a = ease(fx - ix), b = ease(fy - iy), at = (dx, dy) => v[((iy + dy) % TILE) * TILE + (ix + dx) % TILE];
        return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
    };
}
let detail, shape, broad;

/** Plynulá čára přes zadané body (v dílech strany mapy), rozvlněná do stran. Vrací [x, y, délka od začátku]. */
function curve(points, sway) {
    const p = points.map(([x, y]) => [x * N, y * N]), phase = random() * 6.28, slow = between(0.03, 0.05), quick = between(0.09, 0.14), out = [];
    let along = 0, last = null;
    for (let k = 0; k < p.length - 1; k++) {
        const a = p[k - 1] || p[k], b = p[k], c = p[k + 1], d = p[k + 2] || p[k + 1], steps = Math.ceil(gap(b, c) * 2);
        for (let s = 0; s < steps; s++) {
            const t = s / steps, t2 = t * t, t3 = t2 * t, at = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t2 + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t3);
            const x = at(0), y = at(1), dx = c[0] - b[0], dy = c[1] - b[1], l = Math.hypot(dx, dy) || 1;
            if (last) along += Math.hypot(x - last[0], y - last[1]);
            last = [x, y];
            const side = sway * (Math.sin(along * slow + phase) * 0.7 + Math.sin(along * quick + phase * 3) * 0.3);
            out.push([x - dy / l * side, y + dx / l * side, along]);
        }
    }
    return out;
}
/** Místa na čáře po zhruba stejných kusech: brody na řece, průsmyky v horách. */
function stops(length, every) { const list = []; for (let at = every * between(0.3, 0.8); at < length - 9; at += every * between(0.7, 1.35)) list.push(at); return list; }

function river(points, { width = 3, fords = 58, sway = 9 } = {}) {
    const line = curve(points, sway), crossings = stops(line[line.length - 1][2], fords), phase = random() * 6.28;
    for (const [x, y, along] of line) {
        const w = width * (0.92 + 0.22 * Math.sin(along * 0.06 + phase)), isFord = crossings.some(c => Math.abs(c - along) < 3);
        disc(x, y, isFord ? w + 1.6 : w, (px, py) => paint(px, py, isFord ? FORD : WATER, isFord ? [MEADOW, WATER, ROCK] : [MEADOW, ROCK]));
    }
    return line.map(([x, y]) => [x / N, y / N]);
}
function lake(cx, cy, r, rough = 0.55) {
    cx *= N; cy *= N;
    disc(cx, cy, r * 1.6, (x, y, d) => { if (d + ((shape(x, y) - 0.5) * 1.5 + (detail(x, y) - 0.5)) * r * rough < r) paint(x, y, WATER, [MEADOW, FORD]); });
}
function island(cx, cy, r) {
    cx *= N; cy *= N;
    disc(cx, cy, r * 1.5, (x, y, d) => { if (d + (detail(x, y) - 0.5) * r * 0.9 < r) paint(x, y, MEADOW, [WATER, FORD]); });
}
function ridge(points, { width = 5, passes = 58, sway = 7, isWhole = false } = {}) {
    const line = curve(points, sway), length = line[line.length - 1][2], open = passes ? stops(length, passes) : [];
    for (const [x, y, along] of line) {
        const k = 2 * along / length - 1, r = width * (0.35 + detail(x, y) * 0.6 + shape(x, y) * 0.65) * (isWhole ? 1 : 0.5 + 0.5 * Math.sqrt(1 - k * k));
        if (open.some(g => Math.abs(g - along) < 5.5 + r)) continue; // průsmyk je široký asi 11 políček
        disc(x, y, r, (px, py) => paint(px, py, ROCK, [MEADOW]));
    }
    return line.map(([x, y]) => [x / N, y / N]);
}
/** Kopec nebo krátký hřeben kdekoliv. */
function hill(x, y, size) { const a = random() * 3.14, l = size / N; ridge([[x - Math.cos(a) * l, y - Math.sin(a) * l], [x + between(-l, l) * 0.4, y + between(-l, l) * 0.4], [x + Math.cos(a) * l, y + Math.sin(a) * l]], { width: between(4.2, 7), passes: 0, sway: 3 }); }
/** Body rozházené po mapě tak, že žádné dva nejsou moc blízko. */
function scatter(count, apart, edge = 0.09) {
    const list = [];
    for (let k = 0; k < count * 60 && list.length < count; k++) { const p = [between(edge, 1 - edge), between(edge, 1 - edge)]; if (list.every(q => gap(p, q) > apart)) list.push(p); }
    return list;
}
const nearest = (p, list) => list.filter(q => q !== p).sort((a, b) => gap(a, p) - gap(b, p));
const midway = (a, b, off) => { const d = gap(a, b) || 1, s = between(-off, off); return [(a[0] + b[0]) / 2 - (b[1] - a[1]) / d * s, (a[1] + b[1]) / 2 + (b[0] - a[0]) / d * s]; };

// === DRUHY KRAJE === woods = kolik louky zaroste lesem
const REGIONS = [
    { name: 'Velká řeka', woods: 0.27, draw() {
        const a = between(0.28, 0.72), b = between(0.28, 0.72), main = river([[-0.04, a], [0.26, a + between(-0.18, 0.18)], [0.5, between(0.36, 0.64)], [0.76, b + between(-0.18, 0.18)], [1.04, b]], { width: between(4.4, 6), sway: 14, fords: 60 });
        for (const top of shuffle([true, false]).slice(0, random() < 0.6 ? 2 : 1)) { const to = main[Math.floor(main.length * between(0.25, 0.75))], x = between(0.12, 0.88); river([[x, top ? -0.04 : 1.04], midway([x, top ? 0 : 1], to, 0.14), to], { width: 3 }); }
        for (const [x, y] of scatter(4, 0.25)) hill(x, y, between(14, 30));
        if (random() < 0.7) lake(between(0.15, 0.85), between(0.12, 0.3), between(8, 15));
    } },
    { name: 'Jezerní kraj', woods: 0.27, draw() {
        const lakes = scatter(8 + Math.floor(random() * 4), 0.21, 0.08);
        lakes.forEach(([x, y], k) => lake(x, y, k < 3 ? between(19, 29) : between(9, 18)));
        const joined = new Set();
        for (const p of lakes) { const q = nearest(p, lakes)[0], key = [lakes.indexOf(p), lakes.indexOf(q)].sort().join(); if (joined.has(key) || random() < 0.25) continue; joined.add(key); river([p, midway(p, q, 0.06), q], { width: 2.7, sway: 5, fords: 36 }); }
        for (const [x, y] of scatter(3, 0.3)) hill(x, y, between(12, 24));
    } },
    { name: 'Hraniční hory', woods: 0.28, draw() {
        const c = between(0.4, 0.6), y = () => c + between(-0.13, 0.13), main = ridge([[-0.03, y()], [0.25, y()], [0.5, c], [0.75, y()], [1.03, y()]], { width: between(9, 11.5), passes: 66, sway: 12, isWhole: true });
        for (let k = 0; k < 3; k++) { const from = main[Math.floor(main.length * between(0.1, 0.9))], up = random() < 0.5 ? -1 : 1, x = from[0] + between(-0.16, 0.16); ridge([from, [(from[0] + x) / 2 + between(-0.05, 0.05), from[1] + up * 0.12], [x, from[1] + up * between(0.2, 0.3)]], { width: 6.5, passes: 52 }); }
        for (const up of [-1, 1]) { const x = between(0.15, 0.85), y0 = c + up * 0.09; river([[x, y0], [x + between(-0.2, 0.2), c + up * 0.27], [x + between(-0.3, 0.3), up < 0 ? -0.04 : 1.04]], { width: 3 }); }
        if (random() < 0.6) lake(between(0.15, 0.85), random() < 0.5 ? between(0.1, 0.25) : between(0.75, 0.9), between(9, 16));
    } },
    { name: 'Pobřeží', woods: 0.25, draw() {
        const depth = between(0.13, 0.2), wave = [random() * 6.28, random() * 6.28], coast = (x) => N * (depth + 0.06 * Math.sin(x / N * between(6, 6.2) + wave[0]) + 0.03 * Math.sin(x / N * 15 + wave[1]));
        for (let x = 0; x < N; x++) for (let y = 0; y < N * 0.45; y++) if (y + (shape(x, y) - 0.5) * 40 + (detail(x, y) - 0.5) * 8 < coast(x)) paint(x, y, WATER);
        for (const [x] of scatter(3, 0.24)) { const y = between(0.05, 0.13); lake(x, y, 17); island(x, y, between(8, 14)); }
        for (const x of shuffle([between(0.12, 0.36), between(0.42, 0.6), between(0.66, 0.88)]).slice(0, 2)) river([[x + between(-0.2, 0.2), 1.04], [x + between(-0.14, 0.14), 0.7], [x + between(-0.06, 0.06), 0.4], [x, 0.1]], { width: 3.4, sway: 11 });
        for (const [x, y] of scatter(5, 0.22)) if (y > 0.34) hill(x, y, between(14, 34));
    } },
    { name: 'Říční delta', woods: 0.22, draw() {
        const parts = scatter(8 + Math.floor(random() * 3), 0.24, 0.05), wide = between(5, 6.5), warp = [noiseOf(38), noiseOf(38)], shores = new Map(), channel = new Map();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const wx = (x + (warp[0](x, y) - 0.5) * 46) / N, wy = (y + (warp[1](x, y) - 0.5) * 46) / N; let a = 0, b = 1, da = 9, db = 9;
            parts.forEach((p, k) => { const d = Math.hypot(p[0] - wx, p[1] - wy); if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; } });
            const edge = (db - da) * N, pair = Math.min(a, b) * 32 + Math.max(a, b);
            if (edge < wide * 1.6) channel.set(y * N + x, pair);
            if (edge < 1.5 && x > 14 && y > 14 && x < N - 14 && y < N - 14) { if (!shores.has(pair)) shores.set(pair, []); shores.get(pair).push([x, y]); }
        }
        // Každý delší kanál má uprostřed brod, ať se mezi ostrovy nechodí oklikou
        const fords = [...shores].filter(([, l]) => l.length > 34).map(([pair, l]) => { const mx = l.reduce((s, p) => s + p[0], 0) / l.length, my = l.reduce((s, p) => s + p[1], 0) / l.length; return [pair, l.reduce((best, p) => Math.hypot(p[0] - mx, p[1] - my) < Math.hypot(best[0] - mx, best[1] - my) ? p : best)]; });
        const isFord = (x, y, pair) => fords.some(([own, [fx, fy]]) => { // pás napříč kanálem, od břehu ke břehu
            if (own !== pair) return false;
            const a = parts[pair >> 5], b = parts[pair & 31], d = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, dx = x - fx, dy = y - fy;
            return Math.abs(dx * uy - dy * ux) < 6 && Math.abs(dx * ux + dy * uy) < 18;
        });
        for (const [i, pair] of channel) paint(i % N, (i / N) | 0, isFord(i % N, (i / N) | 0, pair) ? FORD : WATER);
        for (const [x, y] of scatter(4, 0.28)) hill(x, y, between(10, 20));
        if (random() < 0.5) lake(between(0.3, 0.7), between(0.3, 0.7), between(10, 17));
    } },
    { name: 'Horská kotlina', woods: 0.27, draw() {
        const cx = between(0.43, 0.57), cy = between(0.43, 0.57), r = between(0.22, 0.29), from = random() * 6.28, ring = Array.from({ length: 9 }, (_, k) => { const a = from + k / 8 * 6.28, d = r * (k === 8 ? 1 : between(0.84, 1.16)); return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; });
        ring[8] = ring[0];
        ridge(ring, { width: 8, passes: 62, sway: 5, isWhole: true });
        lake(cx + between(-0.05, 0.05), cy + between(-0.05, 0.05), between(12, 20));
        for (let k = 0; k < 3; k++) { const a = from + k * 2.1 + between(-0.5, 0.5), at = (d) => [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; river([at(r + 0.03), midway(at(r), at(0.75), 0.08), at(0.8)], { width: 3 }); }
        for (const [x, y] of scatter(5, 0.2)) if (Math.hypot(x - cx, y - cy) > r + 0.13) hill(x, y, between(12, 24));
    } },
    { name: 'Hluboký hvozd', woods: 0.5, draw() {
        for (let k = 0; k < 2; k++) { const x = between(0.15, 0.85), x2 = between(0.15, 0.85); river(k ? [[-0.04, x], [0.5, between(0.3, 0.7)], [1.04, x2]] : [[x, -0.04], [between(0.3, 0.7), 0.5], [x2, 1.04]], { width: 2.8, sway: 12, fords: 54 }); }
        for (const [x, y] of scatter(5, 0.2)) lake(x, y, between(6, 13));
        for (const [x, y] of scatter(4, 0.25)) hill(x, y, between(10, 22));
    } },
    { name: 'Soutok tří řek', woods: 0.27, draw() {
        const c = [between(0.4, 0.6), between(0.4, 0.6)], from = random() * 6.28;
        lake(...c, between(8, 15));
        for (let k = 0; k < 3; k++) { const a = from + k * 2.094 + between(-0.35, 0.35), end = [c[0] + Math.cos(a) * 0.8, c[1] + Math.sin(a) * 0.8]; river([c, midway(c, [c[0] + Math.cos(a) * 0.4, c[1] + Math.sin(a) * 0.4], 0.07), [c[0] + Math.cos(a) * 0.36, c[1] + Math.sin(a) * 0.36], end], { width: between(3.4, 4.6), sway: 13, fords: 56 }); }
        for (const [x, y] of scatter(6, 0.2)) hill(x, y, between(12, 28));
    } },
    { name: 'Skalní město', woods: 0.25, draw() {
        const lean = random() * 3.14;
        for (const [x, y] of scatter(17 + Math.floor(random() * 5), 0.155, 0.05)) { const a = lean + between(-0.7, 0.7), l = between(0.04, 0.085); ridge([[x - Math.cos(a) * l, y - Math.sin(a) * l], [x + between(-0.02, 0.02), y + between(-0.02, 0.02)], [x + Math.cos(a) * l, y + Math.sin(a) * l]], { width: between(4.5, 8), passes: 0, sway: 4 }); }
        for (const [x, y] of scatter(3, 0.3)) lake(x, y, between(7, 13));
        const a = between(0.2, 0.8); river([[-0.04, a], [0.5, between(0.25, 0.75)], [1.04, between(0.2, 0.8)]], { width: 2.8, sway: 10, fords: 48 });
    } },
    { name: 'Rybniční kraj', woods: 0.26, draw() {
        const ponds = scatter(26 + Math.floor(random() * 8), 0.115, 0.05);
        ponds.forEach(([x, y]) => lake(x, y, between(4.5, 11)));
        for (let k = 0; k < 9; k++) { const p = pick(ponds), q = nearest(p, ponds)[Math.floor(random() * 2)]; river([p, midway(p, q, 0.03), q], { width: 2.4, sway: 3, fords: 30 }); }
        for (const [x, y] of scatter(4, 0.28)) hill(x, y, between(12, 26));
    } },
    { name: 'Dvě řeky', woods: 0.27, draw() {
        const lean = between(-0.16, 0.16);
        for (const y of [between(0.24, 0.35), between(0.65, 0.76)]) river([[-0.04, y - lean], [0.3, y + between(-0.09, 0.09)], [0.68, y + between(-0.09, 0.09)], [1.04, y + lean]], { width: between(3.4, 4.8), sway: 13, fords: 58 });
        const x = between(0.3, 0.7); ridge([[x + between(-0.06, 0.06), 0.4], [x, 0.5], [x + between(-0.06, 0.06), 0.62]], { width: 7, passes: 46 });
        for (const [a, b] of scatter(5, 0.22)) if (Math.abs(b - 0.5) > 0.3 || Math.abs(a - x) > 0.2) hill(a, b, between(12, 24));
        if (random() < 0.6) lake(between(0.2, 0.8), between(0.42, 0.58), between(8, 14));
    } },
    { name: 'Horské údolí', woods: 0.3, draw() {
        const side = (y) => [[-0.03, y + between(-0.05, 0.05)], [0.25, y + between(-0.06, 0.06)], [0.5, y + between(-0.06, 0.06)], [0.75, y + between(-0.06, 0.06)], [1.03, y + between(-0.05, 0.05)]], a = between(0.25, 0.33), b = between(0.67, 0.75);
        ridge(side(a), { width: 8, passes: 60, sway: 9, isWhole: true }); ridge(side(b), { width: 8, passes: 60, sway: 9, isWhole: true });
        river([[-0.04, between(0.42, 0.58)], [0.35, between(0.42, 0.58)], [0.7, between(0.42, 0.58)], [1.04, between(0.42, 0.58)]], { width: 3.4, sway: 11, fords: 50 });
        for (const y of [0.12, 0.88]) if (random() < 0.75) lake(between(0.15, 0.85), y, between(8, 14));
    } }
];

// === ÚKLID === smítka pryč, uzavřené kapsy ve skalách zasypat, oddělené kraje spojit
function regionsOf(isIn) {
    const label = new Int32Array(N * N).fill(-1), queue = new Int32Array(N * N), sizes = [], firsts = [];
    for (let start = 0; start < N * N; start++) {
        if (label[start] >= 0 || !isIn(start)) continue;
        const id = sizes.length; let tail = 0;
        label[start] = id; queue[tail++] = start;
        for (let head = 0; head < tail; head++) {
            const i = queue[head], x = i % N;
            for (const n of [x > 0 ? i - 1 : -1, x < E ? i + 1 : -1, i - N, i + N]) if (n >= 0 && n < N * N && label[n] < 0 && isIn(n)) { label[n] = id; queue[tail++] = n; }
        }
        sizes.push(tail); firsts.push(start);
    }
    return { label, sizes, main: sizes.indexOf(Math.max(...sizes)) };
}
function tidy() {
    const change = (isIn, isWrong, value) => { const { label, sizes, main } = regionsOf(isIn); for (let i = 0; i < N * N; i++) if (label[i] >= 0 && isWrong(sizes[label[i]], label[i] === main)) terrain[i] = value; };
    change(i => terrain[i] === ROCK, (size) => size < 16, MEADOW);
    change(i => terrain[i] === WATER || terrain[i] === FORD, (size) => size < 24, MEADOW);
    change(i => terrain[i] !== ROCK, (size, isMain) => !isMain && size < 1500, ROCK);
}
const WALK = 2, WORTH = 900; // tak daleko od překážky vedou cesty; menší kraj může zůstat ostrovem, na který se chodí jen v zimě
/** Kam se v létě nedá dojít, tam udělá brod nebo průsmyk v nejužším místě. */
function joinLands() {
    for (let round = 0; round < 16; round++) {
        const room = wallDistance(false), { label, sizes, main } = regionsOf(i => room[i] > WALK), lost = sizes.map((s, k) => [s, k]).filter(([s, k]) => k !== main && s >= WORTH).sort((a, b) => a[0] - b[0])[0];
        if (!lost) return { room, label, main };
        const from = new Int32Array(N * N).fill(-2), queue = [];
        for (let i = 0; i < N * N; i++) if (label[i] === lost[1]) { from[i] = -1; queue.push(i); }
        let end = -1;
        for (let head = 0; head < queue.length && end < 0; head++) {
            const i = queue[head], x = i % N;
            for (const n of [x > 3 ? i - 1 : -1, x < E - 3 ? i + 1 : -1, i - N, i + N]) {
                if (n < 3 * N || n >= N * N - 3 * N || from[n] !== -2) continue;
                from[n] = i; queue.push(n);
                if (label[n] >= 0 && label[n] !== lost[1] && sizes[label[n]] >= WORTH) { end = n; break; }
            }
        }
        if (end < 0) return null;
        for (let i = end; i >= 0; i = from[i]) disc(i % N, (i / N) | 0, 5.2, (x, y) => { if (!inside(x, y)) return; const k = y * N + x; if (terrain[k] === WATER) terrain[k] = FORD; else if (terrain[k] === ROCK) terrain[k] = MEADOW; });
    }
    return null;
}

const woodAt = new Float32Array(N * N); let woodLimit = 0; // jak moc se kde lesu daří a od jaké hodnoty tam roste
function growForest(share) {
    const wood = noiseOf(27), wood2 = noiseOf(17), meadow = [];
    for (let i = 0; i < N * N; i++) if (terrain[i] === MEADOW) { const x = i % N, y = (i / N) | 0; woodAt[i] = wood(x, y) * 0.42 + wood2(x, y) * 0.3 + detail(x, y) * 0.13 + broad(x, y) * 0.26; if (i % 7 === 0) meadow.push(woodAt[i]); }
    meadow.sort((a, b) => b - a);
    woodLimit = meadow[Math.floor(meadow.length * share)];
    for (let i = 0; i < N * N; i++) if (terrain[i] === MEADOW && woodAt[i] > woodLimit) terrain[i] = FOREST;
}

/** Dřevo rozhoduje začátek, proto má každý u hradu stejně velký les: chudšímu kus doroste, bohatšímu ubude. Hned u hradu je mýtina. */
const NEAR = 45, FAR = 70, FADE = 25;
function evenForest(homes, places = []) {
    const around = homes.map(() => []);
    for (let i = 0; i < N * N; i++) {
        if (terrain[i] !== MEADOW && terrain[i] !== FOREST) continue;
        const x = i % N, y = (i / N) | 0, n = nodeOf(x, y);
        let who = 0;
        for (let k = 1; k < homes.length; k++) if (homes[k].ways[n] < homes[who].ways[n]) who = k;
        const h = homes[who], way = h.ways[n], d = Math.hypot(x - h.x, y - h.y);
        if ((d < 26 && d < 15 + detail(x, y) * 10) || places.some(p => Math.hypot(x - p.x, y - p.y) < 6)) terrain[i] = MEADOW;
        else if (way < FAR + FADE) around[who].push([i, way]);
    }
    // O kolik se posune hranice lesa: jinak těsně u hradu, jinak dál, a na okraji kraje posun plynule zmizí
    const moved = (way, [a, b]) => way < NEAR - 8 ? a : way < NEAR + 8 ? a + (b - a) * (way - NEAR + 8) / 16 : way < FAR ? b : b * (FAR + FADE - way) / FADE;
    const amount = (list, move, reach) => { let n = 0; for (const [i, way] of list) if (way < reach && woodAt[i] > woodLimit - moved(way, move)) n++; return n; };
    const moves = homes.map(() => [0, 0]), want = [NEAR, FAR].map(r => around.reduce((n, list) => n + amount(list, [0, 0], r), 0) / homes.length);
    around.forEach((list, p) => {
        for (let round = 0; round < 3; round++) for (const k of [0, 1]) {
            let low = -0.6, high = 0.6;
            for (let step = 0; step < 14; step++) { moves[p][k] = (low + high) / 2; if (amount(list, moves[p], k ? FAR : NEAR) < want[k]) low = moves[p][k]; else high = moves[p][k]; }
        }
        for (const [i, way] of list) terrain[i] = woodAt[i] > woodLimit - moved(way, moves[p]) ? FOREST : MEADOW;
    });
}

// === HRADY === vzdálenosti se měří po cestách v létě
const EDGE = 40, EARLY = 64;
function chooseHomes(count, { room, label, main }, limit) {
    const soil = new Float32Array(NODES), wood = new Float32Array(NODES), spots = [];
    for (let i = 0; i < N * N; i++) { const n = nodeOf(i % N, (i / N) | 0); if (isGround(terrain[i])) soil[n]++; if (terrain[i] === FOREST) wood[n]++; }
    for (let k = 0; k < 2500 && spots.length < (count > 2 ? 60 : 44); k++) {
        const x = Math.round(between(EDGE, E - EDGE)), y = Math.round(between(EDGE, E - EDGE)), i = y * N + x;
        if (room[i] > 13 && label[i] === main && spots.every(s => Math.hypot(s.x - x, s.y - y) > 17)) spots.push({ x, y });
    }
    if (spots.length < count * 4) return null;
    for (const s of spots) {
        s.ways = costsFrom(s.x, s.y); s.soil = s.wood = s.round = 0;
        for (let n = 0; n < NODES; n++) {
            if (s.ways[n] < EARLY) { s.soil += soil[n]; s.wood += wood[n]; }
            if (Math.hypot(nodeX(n) - s.x, nodeY(n) - s.y) < EARLY) s.round += soil[n];
        }
    }
    const apart = { 2: [0.78, 1.15], 3: [0.62, 1.15], 4: [0.5, 1.15] }[count], spread = (list) => (Math.max(...list) - Math.min(...list)) / (list.reduce((a, b) => a + b, 0) / list.length + 1);
    const rate = (set) => {
        for (let a = 0; a < set.length; a++) for (let b = a + 1; b < set.length; b++) { const d = Math.hypot(set[a].x - set[b].x, set[a].y - set[b].y); if (d < apart[0] * N || d > apart[1] * N || set[a].ways[nodeOf(set[b].x, set[b].y)] > d * 1.75) return Infinity; }
        const early = spread(set.map(s => s.soil)) + spread(set.map(s => s.round)) + 0.2 * spread(set.map(s => s.wood)) + 0.5 * spread(set.map(s => Math.hypot(s.x - E / 2, s.y - E / 2) / N + 0.5));
        if (early > 0.6) return Infinity;
        const near = set.map(() => 0);
        for (let n = 0; n < NODES; n++) { let who = 0; for (let k = 1; k < set.length; k++) if (set[k].ways[n] < set[who].ways[n]) who = k; if (set[who].ways[n] < Infinity) near[who] += soil[n]; }
        return early + 1.4 * spread(near);
    };
    const sets = [];
    if (count === 2) { for (let a = 0; a < spots.length; a++) for (let b = a + 1; b < spots.length; b++) sets.push([spots[a], spots[b]]); }
    else for (let k = 0; k < 2600; k++) {
        if (k % 4 === 0) { sets.push(shuffle([...spots]).slice(0, count)); continue; }
        // Hrady zhruba proti sobě: první kdekoliv, další otočené kolem středu, vždy na jednom z nejbližších vhodných míst
        const first = pick(spots), set = [first], start = Math.atan2(first.y - E / 2, first.x - E / 2), far = Math.hypot(first.x - E / 2, first.y - E / 2);
        for (let j = 1; j < count; j++) {
            const a = start + j * Math.PI * 2 / count, x = E / 2 + Math.cos(a) * far, y = E / 2 + Math.sin(a) * far;
            const near = spots.filter(s => !set.includes(s)).map(s => [Math.hypot(s.x - x, s.y - y), s]).sort((p, q) => p[0] - q[0]);
            set.push(near[Math.floor(random() * 4)][1]);
        }
        sets.push(set);
    }
    const good = sets.map(set => [rate(set), set]).filter(([r]) => r < limit).sort((a, b) => a[0] - b[0]).slice(0, 10);
    if (good.length === 0) return null;
    const [score, homes] = pick(good);
    return { homes: shuffle(homes), score };
}

// === CO NA MAPĚ LEŽÍ ===
export const PLACE_KINDS = ['pasture', 'quarry', 'spring'];
function furnish(count, homes, land) {
    const ores = [], places = [], finds = [], far = (list, x, y, d) => list.every(o => Math.hypot(o.x - x, o.y - y) > d);
    /** Z náhodných míst vezme to s nejmenší známkou, false místo vyřadí. ways = jak daleko to má každý od hradu */
    const seek = (rate, room = 6, tries = 700, isIsland = false) => {
        let best = null, bestRate = Infinity;
        for (let k = 0; k < tries; k++) {
            const x = Math.round(between(9, E - 9)), y = Math.round(between(9, E - 9)), i = y * N + x;
            if (isIsland ? !isGround(terrain[i]) || land.label[i] === land.main || homes.some(h => h.ways[nodeOf(x, y)] < Infinity) : land.room[i] < room || land.label[i] !== land.main) continue;
            const r = rate(x, y, homes.map(h => h.ways[nodeOf(x, y)]));
            if (r !== false && r < bestRate) { bestRate = r; best = { x, y }; }
        }
        return best;
    };
    const lean = (ways) => { const [a, b] = [...ways].sort((p, q) => p - q); return (b - a) / (a + b); }; // 0 = dva nejbližší to mají stejně daleko
    const owns = (ways, p) => ways.every((w, k) => k === p || w > ways[p] * 1.08);

    // Železo: každý má jedno ložisko u hradu, druhé dál a o další se bude přetahovat
    const ore = (rate) => { const at = seek(rate, 7); if (!at) return false; ores.push(at); disc(at.x, at.y, 8, (x, y, d) => { if (inside(x, y) && d + detail(x, y) * 4 - 2 < 5.8 && (terrain[y * N + x] === MEADOW || terrain[y * N + x] === FOREST)) terrain[y * N + x] = ORE; }); return true; };
    for (const want of [between(33, 41), between(66, 86)]) for (let p = 0; p < count; p++) {
        const isPlaced = [6, 16].some(slack => ore((x, y, ways) => owns(ways, p) && Math.abs(ways[p] - want) < slack && far(ores, x, y, 26) ? Math.abs(ways[p] - want) + random() * 4 : false));
        if (!isPlaced) return null;
    }
    for (let k = 0; k < 3; k++) ore((x, y, ways) => Math.min(...ways) > 60 && far(ores, x, y, 42) ? lean(ways) * 30 + random() * 6 : false);

    // Vzácná místa leží tam, kam to mají dva hráči podobně daleko
    const kinds = count > 2 ? [...shuffle([...PLACE_KINDS]), ...shuffle([...PLACE_KINDS])] : shuffle([...PLACE_KINDS]), favour = homes.map(() => 0);
    for (const kind of kinds) {
        let at = null;
        for (const apart of [72, 54, 40]) if (!at) at = seek((x, y, ways) => {
            if (Math.min(...ways) < 58 || lean(ways) > 0.22 || !far(places, x, y, apart) || !far(ores, x, y, 15)) return false;
            const first = ways.indexOf(Math.min(...ways));
            return Math.abs(favour[first] + lean(ways) - Math.min(...favour)) * 60 + random() * 10;
        }, 8, 900);
        if (!at) return null;
        const ways = homes.map(h => h.ways[nodeOf(at.x, at.y)]);
        favour[ways.indexOf(Math.min(...ways))] += lean(ways);
        places.push({ kind, ...at });
        disc(at.x, at.y, 5.5, (x, y) => { if (inside(x, y) && terrain[y * N + x] === FOREST) terrain[y * N + x] = MEADOW; });
    }

    // Nálezy: každý má stejné a stejně daleko, pár jich leží mezi nimi a na ostrovech
    const free = (x, y) => far(finds, x, y, 17) && far(ores, x, y, 9) && far(places, x, y, 11), all = ['wood', 'people', 'iron', 'squad', 'map'];
    for (const kind of count > 2 ? [...all, 'people'] : [...all, ...all]) {
        const want = between(46, 125);
        for (let p = 0; p < count; p++) { const at = [10, 24, 50].reduce((got, slack) => got || seek((x, y, ways) => owns(ways, p) && Math.abs(ways[p] - want) < slack && free(x, y) ? Math.abs(ways[p] - want) + random() * 8 : false, 4), null); if (at) finds.push({ kind, ...at }); }
    }
    for (const kind of shuffle([...all, 'people'])) { const at = seek((x, y, ways) => Math.min(...ways) > 70 && free(x, y) ? lean(ways) * 40 + random() * 12 : false, 4); if (at) finds.push({ kind, ...at }); }
    for (const kind of ['squad', 'iron', 'wood']) { const at = seek((x, y) => free(x, y) ? random() : false, 0, 500, true); if (at) finds.push({ kind, ...at }); }
    return { places, finds };
}

/** Vytvoří krajinu pro daný počet hráčů. Vrací { name, homes, finds, places }. */
/** Jaký kraj dostane mapa s tímhle číslem. */
export function regionOf(seed) { setSeed(seed); return pick(REGIONS).name; }

export function generate(count) {
    const region = pick(REGIONS);
    for (let attempt = 1; attempt < 120; attempt++) {
        turned = Math.floor(random() * 8);
        detail = noiseOf(9); shape = noiseOf(30); broad = noiseOf(80);
        terrain.fill(MEADOW);
        region.draw();
        tidy();
        if (!joinLands()) continue;
        tidy();
        growForest(region.woods);
        const land = joinLands();
        if (!land) continue;
        preparePaths();
        const found = chooseHomes(count, land, (count === 2 ? 0.34 : 0.95) + 0.03 * attempt);
        if (!found) continue;
        evenForest(found.homes);
        preparePaths();
        for (const h of found.homes) h.ways = costsFrom(h.x, h.y);
        const things = furnish(count, found.homes, land);
        if (!things) continue;
        evenForest(found.homes, things.places); // podruhé, protože kus lesa mohlo zabrat železo
        countGround();
        return { name: region.name, homes: found.homes.map(({ x, y }) => ({ x, y })), score: found.score, attempt, ...things };
    }
    throw new Error('Mapa se nepovedla');
}
