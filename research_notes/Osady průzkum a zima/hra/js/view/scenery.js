// Stromy, hory, kameny a květiny, které se jednou domalují do obrázku krajiny.
import { S } from '../sim/state.js';
import { N, terrain, MEADOW, FOREST, WATER, ROCK, ORE, FORD } from '../sim/map.js';

let state = 1;
const rnd = () => { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];
const kindAt = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : terrain[Math.floor(y) * N + Math.floor(x)];

const blob = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const poly = (c, points, color) => { c.fillStyle = color; c.beginPath(); points.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
const shade = (c, x, y, rx, ry, a = .26) => { c.fillStyle = `rgba(22,32,26,${a})`; c.beginPath(); c.ellipse(x, y, rx, ry, -.12, 0, 7); c.fill(); };

const LEAVES = [['#3f6b36', '#568a43', '#7fae57'], ['#47733a', '#639549', '#91b95e'], ['#38633a', '#4d8046', '#74a45c'], ['#56783a', '#769a48', '#a3bf64']];
const NEEDLES = [['#264c3a', '#376a4c', '#548a5f'], ['#2b5540', '#3f7550', '#5f9668'], ['#234538', '#325f49', '#4b7f5a']];

function broadleaf(c, isWinter) {
    const [dark, mid, light] = pick(LEAVES), k = between(.9, 1.1);
    shade(c, .5, .02, 1.05, .38);
    c.fillStyle = '#5d412c'; c.fillRect(-.12, -.8, .24, .85);
    if (isWinter) {
        c.strokeStyle = '#6f5a4a'; c.lineCap = 'round';
        for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + between(-1.05, 1.05), l = between(.9, 1.7), bx = Math.cos(a) * l * .5, by = -.7 + Math.sin(a) * l * .5; c.lineWidth = .11; c.beginPath(); c.moveTo(0, -.6); c.quadraticCurveTo(bx * .6, by, Math.cos(a) * l * .8, -.7 + Math.sin(a) * l); c.stroke(); }
        for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + between(-1, 1), l = between(.8, 1.55); blob(c, Math.cos(a) * l * .75, -.85 + Math.sin(a) * l * .9, between(.14, .30), pick(['#ffffff', '#eaf1f7', '#d9e5ef'])); }
        return;
    }
    const lumps = [[0, -1.55, .92], [-.62, -1.15, .68], [.62, -1.18, .70], [0, -.95, .72]];
    for (const [x, y, r] of lumps) blob(c, x * k + .05, y * k + .10, r * k, dark);
    for (const [x, y, r] of lumps) blob(c, x * k - .04, y * k - .04, r * k * .88, mid);
    blob(c, -.28 * k, -1.86 * k, .46 * k, light); blob(c, -.80 * k, -1.36 * k, .28 * k, light); blob(c, .36 * k, -1.42 * k, .24 * k, light);
}

function conifer(c, isWinter) {
    const [dark, mid, light] = pick(NEEDLES), h = between(2.7, 3.4), w = between(.82, 1.0);
    shade(c, .5, .02, .95, .34);
    c.fillStyle = '#4c3627'; c.fillRect(-.11, -.45, .22, .5);
    for (let tier = 0; tier < 3; tier++) {
        const y = -.32 - tier * h * .25, half = w * (1 - tier * .24), top = y - h * .42;
        poly(c, [[-half, y], [0, y + .14], [half, y], [0, top]], dark);
        poly(c, [[-half, y], [-.05, y + .12], [.10, top], [0, top]], mid);
        poly(c, [[-half * .92, y - .06], [-half * .35, y + .02], [-.02, top + .15]], light);
        if (isWinter) { poly(c, [[-half, y - .02], [-half * .5, y - .16], [-half * .15, y - .02], [half * .25, y - .24], [half * .78, y - .08], [0, top]], '#f3f8fc'); poly(c, [[half * .25, y - .24], [half * .78, y - .08], [0, top], [half * .1, top + .3]], '#cddbe8'); }
    }
}

function bush(c, isWinter) {
    shade(c, .2, .02, .55, .2);
    const [dark, mid, light] = isWinter ? ['#b9c8d6', '#dfe9f1', '#ffffff'] : pick(LEAVES);
    for (const [x, r] of [[-.28, .32], [.26, .30], [0, .38]]) blob(c, x, -.26, r, dark);
    for (const [x, r] of [[-.30, .25], [.22, .24], [-.03, .30]]) blob(c, x, -.33, r, mid);
    blob(c, -.12, -.46, .15, light);
}

function boulder(c, s, colors) {
    const [dark, mid, light] = colors;
    shade(c, .25 * s, .02, .62 * s, .2 * s);
    poly(c, [[-.55 * s, 0], [-.45 * s, -.42 * s], [-.08 * s, -.66 * s], [.38 * s, -.50 * s], [.56 * s, -.08 * s], [.30 * s, .08 * s]], dark);
    poly(c, [[-.55 * s, 0], [-.45 * s, -.42 * s], [-.08 * s, -.66 * s], [.10 * s, -.34 * s], [-.05 * s, .05 * s]], mid);
    poly(c, [[-.45 * s, -.42 * s], [-.08 * s, -.66 * s], [.38 * s, -.50 * s], [.10 * s, -.34 * s]], light);
}

/** Vylosuje tvar hory a vrátí, jak ji nakreslit. Na okraji dílu se kreslí víckrát a pokaždé musí vyjít stejně. */
function peak(w, h, isWinter) {
    const rock = isWinter ? [['#aebccb', '#76869a'], ['#b9c4cf', '#7f8b9b']] : [['#a79a8b', '#6d655f'], ['#b1a18d', '#756a5f'], ['#9b9389', '#645f5e']], [light, dark] = pick(rock), j = () => between(-.07, .07) * w;
    const top = [j(), -h], L = [-w / 2, .1], R = [w / 2, .12], leftSide = [[-w * .36 + j(), -h * .28], [-w * .23 + j(), -h * .55], [-w * .09 + j() * .5, -h * .84]], rightSide = [[w * .10 + j() * .5, -h * .80], [w * .25 + j(), -h * .50], [w * .38 + j(), -h * .22]];
    const spine = [[w * .05 + j() * .4, -h * .74], [-w * .04 + j() * .5, -h * .50], [w * .09 + j() * .5, -h * .26], [w * .02, .16]];
    const streaks = (count, from, to, side, near) => Array.from({ length: count }, () => { const t = between(from, to); return [side * (1 - t) * between(near, .95), -h * t]; });
    const dim = streaks(5, .30, .85, -w * .42, .3), lit = streaks(4, .25, .75, w * .40, .45), s = isWinter ? .72 : h > 3.4 ? .36 : .22; // sněhová čepice
    return (c) => {
        poly(c, [[-w * .2, .05], [w * .5, .12], [w * .98, .32], [w * .55, .42], [0, .3]], 'rgba(20,26,34,.22)');
        poly(c, [L, ...leftSide, top, ...rightSide, R, [w * .1, .32], [-w * .25, .28]], dark);
        poly(c, [L, ...leftSide, top, ...spine, [-w * .25, .28]], light);
        // tahy štětcem po svahu
        c.lineCap = 'round'; c.lineWidth = .10;
        for (const [list, color, lean] of [[dim, 'rgba(70,58,50,.20)', -.05], [lit, 'rgba(255,255,255,.10)', .05]]) for (const [x, y] of list) { c.strokeStyle = color; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * lean, y + h * .20); c.stroke(); }
        if (h > 2.4 || isWinter) {
            poly(c, [top, [-w * .5 * s * .98, -h * (1 - s)], [-w * .30 * s, -h * (1 - s * .80)], [-w * .16 * s, -h * (1 - s * 1.12)], [w * .04, -h * (1 - s * .72)], spine[0][1] < -h * (1 - s) ? spine[0] : [w * .03, -h * (1 - s * .5)]], '#fbfdff');
            poly(c, [top, [w * .03, -h * (1 - s * .72)], [w * .14 * s, -h * (1 - s * 1.05)], [w * .28 * s, -h * (1 - s * .72)], [w * .5 * s * .92, -h * (1 - s * .96)]], '#c9d8e6');
        }
    };
}

/** Nakreslí kresbu do malého obrázku, ať se nemusí tisíckrát kreslit znovu. */
function stampOf(size, up, draw, cell) {
    const can = document.createElement('canvas'), k = cell * 1.25;
    can.width = Math.ceil(size * 2 * k); can.height = Math.ceil((up + .6) * k);
    const c = can.getContext('2d');
    c.scale(k, k); c.translate(size, up);
    draw(c);
    return { can, size, up };
}

/** Rozmístí stromy, hory a kameny a vrátí funkci, která je dokreslí do jednoho dílu mapy (čtverec side × side od left, top). */
export function dressMap(cell, isWinter) {
    state = S.seed * 7919 + 13;
    const seedStamps = (draw, count, size, up) => Array.from({ length: count }, () => stampOf(size, up, (c) => draw(c, isWinter), cell));
    const leafy = seedStamps(broadleaf, 9, 1.9, 2.9), pines = seedStamps(conifer, 8, 1.7, 3.9), bushes = seedStamps(bush, 5, .9, .9);
    const put = (ctx, s, x, y, k = 1) => ctx.drawImage(s.can, (x - s.size * k) * cell, (y - s.up * k) * cell, s.size * 2 * k * cell, (s.up + .6) * k * cell);
    const inCells = (draw, x, y) => (ctx) => { ctx.save(); ctx.translate(x * cell, y * cell); ctx.scale(cell, cell); draw(ctx); ctx.restore(); };
    state = S.seed * 104729 + 7;

    // drobnosti pod stromy
    const flowers = [], things = [], add = (x, y, draw) => things.push({ x, y, draw });
    for (let k = 0; k < N * N / 26; k++) {
        const x = rnd() * N, y = rnd() * N, kind = kindAt(x, y), roll = rnd(), color = pick(['#f6f1dc', '#f0cf5a', '#e58a6b', '#d9d4f2']);
        if (kind !== MEADOW || isWinter || roll > .5) continue;
        for (let i = 0; i < 5; i++) flowers.push([x + (rnd() - .5) * 1.3, y + (rnd() - .5) * .8, color]);
    }
    for (let y = .5; y < N; y += 1.32) for (let x = .5; x < N; x += 1.45) {
        const px = x + (rnd() - .5) * 1.1, py = y + (rnd() - .5) * .8, kind = kindAt(px, py), roll = rnd(), kin = rnd(), size = between(.80, 1.18), which = rnd();
        if (kind === FOREST) { const grove = Math.sin(px * .09 + S.seed) + Math.cos(py * .11 - S.seed) + (kin - .5) * 1.2; add(px, py, (ctx) => put(ctx, grove > 0 ? pines[Math.floor(which * 8)] : leafy[Math.floor(which * 9)], px, py, size)); }
        else if (kind === MEADOW && roll < .012) add(px, py, (ctx) => put(ctx, kin < .3 ? pines[Math.floor(which * 8)] : leafy[Math.floor(which * 9)], px, py, size * .95));
        else if (kind === MEADOW && roll < .036) add(px, py, (ctx) => put(ctx, bushes[Math.floor(which * 5)], px, py, size));
        else if (kind === FORD && roll < .55) add(px, py, inCells((ctx) => boulder(ctx, .55 + kin * .35, isWinter ? ['#8b98a6', '#c4d0db', '#f4f8fb'] : ['#76736c', '#a19d92', '#c5c0b1']), px, py));
        else if (kind === ORE && roll < .42) add(px, py, inCells((ctx) => { const s = .7 + kin * .8; boulder(ctx, s, isWinter ? ['#6b5a55', '#a07b66', '#eef3f7'] : ['#5b4038', '#8d5b41', '#b57a50']); if (which < .7) { poly(ctx, [[-.10 * s, -.62 * s], [.06 * s, -.95 * s], [.20 * s, -.58 * s], [.05 * s, -.48 * s]], '#f0a24b'); poly(ctx, [[.06 * s, -.95 * s], [.20 * s, -.58 * s], [.05 * s, -.48 * s]], '#c9702b'); } }, px, py));
        else if (kind === WATER && roll < .05 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => kindAt(px + dx * 1.3, py + dy * 1.3) === MEADOW)) add(px, py, (ctx) => { ctx.strokeStyle = isWinter ? '#a89a72' : '#6f8a45'; ctx.lineWidth = .09 * cell; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo((px + i * .14 - .4) * cell, py * cell); ctx.lineTo((px + i * .14 - .4 + (i % 2 ? .1 : -.1)) * cell, (py - .8 - (i % 3) * .25) * cell); ctx.stroke(); } });
    }
    // hory: od nejhlubšího místa hřebene největší
    const deep = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) deep[i] = terrain[i] === ROCK ? 99 : 0;
    for (let round = 0; round < 2; round++) for (let k = 0; k < N * N; k++) { const i = round ? N * N - 1 - k : k, d = round ? 1 : -1; if (!deep[i]) continue; deep[i] = Math.min(deep[i], (deep[i + d] ?? 0) + 1, (deep[i + d * N] ?? 0) + 1); }
    const cells = [];
    for (let i = 0; i < N * N; i++) if (deep[i] > 0) cells.push([i, deep[i] + rnd() * 1.4]);
    cells.sort((a, b) => b[1] - a[1]);
    const peaks = [];
    for (const [i] of cells) {
        const x = i % N + .5, y = ((i / N) | 0) + .5, d = Math.min(deep[i], 6), h = 1.5 + d * .82, w = h * 1.12 + .5;
        if (peaks.some(p => Math.hypot((p.x - x) * 1, (p.y - y) * 1.25) < (p.h + h) * .30)) continue;
        peaks.push({ x, y: y + h * .30, h, w });
    }
    things.push(...peaks);
    things.sort((a, b) => a.y - b.y);
    for (const t of things) if (t.h) t.draw = inCells(peak(t.w, t.h, isWinter), t.x, t.y);
    return (ctx, left, top, side) => {
        const isNear = (x, y, west, east, north, south) => x > left - east && x < left + side + west && y > top - south && y < top + side + north; // kam až kresba sahá od svého bodu
        ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.translate(-left * cell, -top * cell);
        for (const [x, y, color] of flowers) if (isNear(x, y, 1, 1, 1, 1)) blob(ctx, x * cell, y * cell, .085 * cell, color);
        for (const t of things) if (isNear(t.x, t.y, 5, 9, 8, 2)) t.draw(ctx);
        ctx.restore();
    };
}
