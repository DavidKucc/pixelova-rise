// Kresby všeho, co se na mapě hýbe nebo staví: vojáci, vozy, domy, hrad, nálezy. Jednotka kresby = jedno políčko.
const cache = new Map();

/** Zapomene hotové kresby. Když prohlížeči spadne grafika, zůstanou z nich prázdné obrázky. */
export const forgetSprites = () => cache.clear();

/** Kresba v potřebné velikosti. Pro každé přiblížení se vykreslí jednou, takže je vždycky ostrá. */
function sprite(key, box, scale, draw) {
    const step = Math.round(Math.log(scale) / Math.log(1.13)), real = Math.pow(1.13, step), id = key + '@' + step;
    let s = cache.get(id);
    if (!s) {
        if (cache.size > 2600) cache.clear();
        const can = document.createElement('canvas');
        can.width = Math.max(1, Math.ceil((box[2] - box[0]) * real)); can.height = Math.max(1, Math.ceil((box[3] - box[1]) * real));
        const c = can.getContext('2d');
        c.scale(real, real); c.translate(-box[0], -box[1]); c.lineJoin = c.lineCap = 'round';
        draw(c);
        cache.set(id, s = { can, box, real });
    }
    return s;
}
/** Otiskne kresbu tak, aby její bod [0, 0] ležel na [x, y] v pixelech. */
export function put(ctx, key, box, scale, x, y, draw, flip = false) {
    const s = sprite(key, box, scale, draw), k = scale / s.real, w = s.can.width * k, h = s.can.height * k;
    if (!flip) { ctx.drawImage(s.can, x + box[0] * scale, y + box[1] * scale, w, h); return; }
    ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(s.can, box[0] * scale, box[1] * scale, w, h); ctx.restore();
}

export const mix = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const poly = (c, points, color) => { c.fillStyle = color; c.beginPath(); points.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
const oval = (c, x, y, rx, ry, color, turn = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fill(); };
const line = (c, points, width, color) => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); points.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
const INK = '#141c26';

// Nejdřív tmavá silueta o kousek větší, pak kresba. Díky ní je voják vidět na každém podkladu.
function outlined(c, shapes, width = .17) {
    const plain = { fill: c.fill.bind(c), stroke: c.stroke.bind(c) };
    c.fill = () => { c.strokeStyle = INK; c.lineWidth = width; plain.stroke(); };
    c.stroke = () => { const w = c.lineWidth; c.strokeStyle = INK; c.lineWidth = w + width; plain.stroke(); };
    shapes();
    c.fill = plain.fill; c.stroke = plain.stroke;
    shapes();
}

const FIGHTS = 3; // čtvrtá poloha: nastavené kopí
const legs = (c, frame, color) => { const s = [0, .13, -.13, .18][frame]; line(c, [[-.13, -.42], [-.15 - s, -.03]], .17, color); line(c, [[.13, -.42], [.15 + s, -.03]], .17, color); };

function spearman(c, color, frame) {
    oval(c, .16, .02, .55, .17, 'rgba(10,16,20,.34)');
    outlined(c, () => {
        if (frame !== FIGHTS) { line(c, [[-.40, -.02], [-.40, -2.15]], .10, '#8a6539'); poly(c, [[-.52, -2.08], [-.40, -2.55], [-.28, -2.08]], '#f2f6f9'); }
        legs(c, frame, '#3d3029');
        poly(c, [[-.33, -1.22], [.33, -1.22], [.40, -.34], [-.40, -.34]], color);
        oval(c, 0, -1.50, .27, .28, '#e9bd92');
        poly(c, [[-.31, -1.50], [-.27, -1.74], [0, -1.92], [.27, -1.74], [.31, -1.50]], '#cbd5dd');
        oval(c, .30, -.80, .37, .40, '#ffffff');
        oval(c, .30, -.80, .28, .31, mix(color, '#ffffff', .22));
        oval(c, .30, -.80, .09, .10, '#ffffff');
        if (frame === FIGHTS) { line(c, [[-.75, -1.18], [1.75, -1.02]], .11, '#8a6539'); poly(c, [[1.70, -1.16], [2.22, -.99], [1.68, -.88]], '#f2f6f9'); }
    });
}

function archer(c, color, frame) {
    oval(c, .14, .02, .5, .16, 'rgba(10,16,20,.34)');
    outlined(c, () => {
        poly(c, [[-.48, -1.30], [-.30, -1.62], [-.12, -1.30], [-.24, -.72], [-.42, -.72]], '#9a6c3d');
        legs(c, frame, '#4a3a2c');
        poly(c, [[-.31, -1.20], [.29, -1.20], [.40, -.30], [-.42, -.30]], mix(color, '#ffffff', .12));
        poly(c, [[-.42, -.58], [.40, -.58], [.40, -.46], [-.42, -.46]], '#5a4028');
        poly(c, [[-.36, -1.22], [-.32, -1.66], [-.02, -1.96], [.26, -1.68], [.32, -1.22]], mix(color, '#0c1420', .32));
        oval(c, .10, -1.46, .19, .21, '#e9bd92');
        c.strokeStyle = '#a8703a'; c.lineWidth = .13; c.beginPath(); c.arc(.16, -.92, .74, -1.12, 1.12); c.stroke();
    });
    line(c, [[.48, -1.58], [.48, -.26]], .04, '#f4f1e6');
    line(c, [[-.02, -.92], [.98, -.92]], .06, '#f7f3df');
}

const COATS = ['#8a5b39', '#5d4133', '#b18f68', '#e9e2d6'];
function mount(c, frame, coat, dark) {
    const s = [0, .20, -.20][frame];
    line(c, [[-.62, -.72], [-.70 - s, -.02]], .17, dark); line(c, [[-.40, -.70], [-.36 + s, -.02]], .17, dark);
    line(c, [[.48, -.70], [.42 - s, -.02]], .17, dark); line(c, [[.66, -.74], [.76 + s, -.02]], .17, dark);
    line(c, [[-.86, -1.05], [-1.12, -.80], [-1.08, -.45]], .17, dark);
    oval(c, 0, -.98, .90, .41, coat);
    poly(c, [[.44, -1.16], [.80, -1.86], [1.12, -1.74], [.90, -.92]], coat);
    poly(c, [[.44, -1.30], [.76, -1.98], [.92, -1.88], [.66, -1.16]], dark);
    poly(c, [[.80, -1.96], [1.02, -1.98], [1.42, -1.60], [1.32, -1.42], [.94, -1.56]], coat);
    poly(c, [[.84, -1.92], [.90, -2.14], [1.00, -1.94]], coat);
}

function rider(c, color, frame, coat) {
    oval(c, .15, .03, 1.02, .22, 'rgba(10,16,20,.34)');
    outlined(c, () => {
        mount(c, frame, coat, mix(coat, '#1b1310', .45));
        poly(c, [[-.52, -1.34], [.34, -1.34], [.40, -.86], [-.58, -.86]], mix(color, '#0c1420', .25));
        poly(c, [[-.32, -2.18], [.24, -2.18], [.30, -1.24], [-.38, -1.24]], color);
        oval(c, -.03, -2.44, .26, .27, '#e9bd92');
        poly(c, [[-.33, -2.44], [-.28, -2.70], [-.03, -2.88], [.23, -2.70], [.27, -2.44]], '#cbd5dd');
        line(c, [[-.62, -1.20], [1.55, -2.72]], .11, '#8a6539');
        poly(c, [[1.46, -2.80], [1.92, -2.98], [1.60, -2.60]], '#f2f6f9');
        oval(c, -.16, -1.70, .30, .34, '#ffffff'); oval(c, -.16, -1.70, .22, .26, mix(color, '#ffffff', .22));
    });
}

function scout(c, color, frame) {
    oval(c, .15, .03, 1.02, .22, 'rgba(10,16,20,.34)');
    outlined(c, () => {
        mount(c, frame, '#efe9dc', '#a89c88');
        poly(c, [[-.40, -2.12], [.22, -2.14], [.30, -1.22], [-.74, -1.04]], '#5d7a4a');
        oval(c, 0, -2.36, .25, .26, '#e9bd92');
        poly(c, [[-.40, -2.30], [-.22, -2.72], [.12, -2.74], [.46, -2.44], [.20, -2.50]], '#46603a');
        line(c, [[-.30, -1.30], [-.30, -3.30]], .09, '#8a6539');
        poly(c, [[-.28, -3.30], [-1.18, -3.02], [-.28, -2.72]], color);
    });
}

const FIGURES = { spear: [spearman, [-1, -2.8, 2.5, .3]], bow: [archer, [-.8, -2.3, 1.2, .3]], horse: [rider, [-1.4, -3.3, 2.2, .4]], scout: [scout, [-1.5, -3.6, 1.7, .4]] };
export function drawSoldier(ctx, kind, color, frame, look, x, y, scale, flip) {
    const [draw, box] = FIGURES[kind], coat = COATS[look % 4];
    put(ctx, kind + color + frame + (kind === 'horse' ? look % 4 : ''), box, scale, x, y, (c) => draw(c, color, frame, coat), flip);
}

export function drawWagon(ctx, color, frame, x, y, scale, flip) {
    put(ctx, 'wagon' + color + frame, [-2.4, -2.5, 2.8, .5], scale, x, y, (c) => {
        oval(c, 0, .06, 2.1, .3, 'rgba(10,16,20,.32)');
        outlined(c, () => {
            c.save(); c.translate(1.35, 0); c.scale(.92, .92); mount(c, frame, '#8a6a4c', '#4d3a2b'); c.restore();
            poly(c, [[-1.95, -.98], [.35, -.98], [.25, -.42], [-1.80, -.42]], '#8a5f35');
            c.fillStyle = '#f3ead2'; c.beginPath(); c.moveTo(-1.95, -.98); c.bezierCurveTo(-2.05, -2.45, .30, -2.45, .35, -.98); c.closePath(); c.fill();
            poly(c, [[-1.05, -2.06], [-.62, -2.08], [-.58, -.98], [-1.05, -.98]], color);
            for (const wx of [-1.45, -.20]) { oval(c, wx, -.34, .37, .37, '#5a3d22'); oval(c, wx, -.34, .22, .22, '#c49a5e'); }
        });
    }, flip);
}

// === STAVBY ===
function house(c, w, roof, isWinter, tall = 1) {
    const h = .78 * tall, r = .82, light = mix(roof, '#ffffff', .18), dark = mix(roof, '#0a1018', .28);
    poly(c, [[w / 2, 0], [w / 2 + .75, .12], [w / 2 + .55, -.35], [w / 2, -.45]], 'rgba(16,22,24,.25)');
    outlined(c, () => {
        poly(c, [[-w / 2, -h], [w / 2, -h], [w / 2, 0], [-w / 2, 0]], '#eadfc6');
        poly(c, [[w * .16, -h], [w / 2, -h], [w / 2, 0], [w * .16, 0]], '#cdbd9e');
        poly(c, [[-w / 2 - .16, -h + .10], [-w / 2 + .22, -h - r], [w * .16, -h - r], [w * .30, -h + .10]], light);
        poly(c, [[w * .16, -h - r], [w / 2 + .16, -h + .06], [w * .26, -h + .10]], dark);
    }, .12);
    poly(c, [[-w * .14, 0], [-w * .14, -h * .62], [w * .04, -h * .62], [w * .04, 0]], '#6b4627');
    poly(c, [[-w * .38, -h * .62], [-w * .24, -h * .62], [-w * .24, -h * .30], [-w * .38, -h * .30]], '#55483a');
    if (isWinter) { poly(c, [[-w / 2 - .16, -h + .06], [-w / 2 + .22, -h - r - .06], [w * .16, -h - r - .06], [w * .24, -h - r * .45], [w * .02, -h - r * .30], [-w * .18, -h - .02], [-w * .34, -h - r * .28]], '#f6fafd'); }
}

function tent(c, color, isWinter) {
    poly(c, [[.6, 0], [1.25, .10], [.55, -.4]], 'rgba(16,22,24,.25)');
    outlined(c, () => { poly(c, [[-.72, 0], [0, -1.15], [.20, 0]], '#efe3c6'); poly(c, [[.20, 0], [0, -1.15], [.76, -.06]], mix(color, '#ffffff', .1)); }, .12);
    poly(c, [[-.34, 0], [-.08, -.62], [.06, 0]], '#5b4a38');
    if (isWinter) poly(c, [[-.40, -.52], [0, -1.18], [.42, -.55], [.12, -.72], [-.10, -.58]], '#f6fafd');
}

function church(c, roof, isWinter) {
    house(c, 1.5, roof, isWinter, 1.15);
    outlined(c, () => {
        poly(c, [[-1.22, 0], [-1.22, -1.95], [-.50, -1.95], [-.50, 0]], '#efe5cd');
        poly(c, [[-.78, 0], [-.78, -1.95], [-.50, -1.95], [-.50, 0]], '#cfc0a2');
        poly(c, [[-1.36, -1.90], [-.86, -3.25], [-.36, -1.90]], isWinter ? '#eef5fa' : mix(roof, '#ffffff', .12));
    }, .12);
    oval(c, -.90, -1.52, .13, .17, '#4a3d30');
}

/** Rozmístění domů: každá osada má svoje, ale pořád stejné. */
const plans = new Map();
export function planOf(town) {
    let plan = plans.get(town.look);
    if (plan) return plan;
    let s = town.look * 48271 + 11;
    const r = () => { s = (s * 16807 + 7) % 2147483647; return (s & 0xffff) / 0x10000; };
    plan = [{ x: 0, y: 0, w: 1.7 }];
    for (let k = 0; k < 200 && plan.length < 9; k++) {
        const a = r() * 6.283, d = 1.5 + plan.length * .22 + r() * .9, spot = { x: Math.cos(a) * d * 1.25, y: Math.sin(a) * d * .82, w: 1.15 + r() * .45 };
        if (plan.every(p => Math.hypot((p.x - spot.x) * .82, (p.y - spot.y) * 1.3) > 1.38)) plan.push(spot);
    }
    plan.fields = Array.from({ length: 5 }, (_, k) => ({ a: r() * 6.283, d: 5.2 + r() * 3.6, kind: k % 3, turn: Math.floor(r() * 4) }));
    if (plans.size > 300) plans.clear();
    plans.set(town.look, plan);
    return plan;
}

const HOUSE_BOX = [-1.9, -3.5, 2.1, .4];
export function drawTown(ctx, town, level, color, isWinter, x, y, scale) {
    const plan = planOf(town), roof = town.owner < 0 ? '#8c8478' : mix(color, '#8a5a3c', .12), season = isWinter ? 'w' : 's', count = level === 0 ? 3 : level === 1 ? 5 : 8;
    const parts = plan.slice(0, count).map((p, k) => ({ ...p, k })).sort((a, b) => a.y - b.y);
    if (town.fort) drawWall(ctx, color, x, y, scale, true);
    for (const p of parts) {
        const px = x + p.x * scale, py = y + p.y * scale;
        if (level === 0) put(ctx, `tent${roof}${season}`, HOUSE_BOX, scale, px, py, (c) => tent(c, roof, isWinter), p.k % 2 === 1);
        else if (p.k === 0 && level === 2) put(ctx, `church${roof}${season}`, HOUSE_BOX, scale, px, py + .4 * scale, (c) => church(c, roof, isWinter));
        else { const w = Math.round(p.w * 6) / 6; put(ctx, `house${roof}${season}${w}`, HOUSE_BOX, scale, px, py, (c) => house(c, w, roof, isWinter), p.k % 2 === 1); }
    }
    if (town.fort) drawWall(ctx, color, x, y, scale, false);
}

function drawWall(ctx, color, x, y, scale, isBack) {
    put(ctx, `wall${color}${isBack}`, [-5.4, -4.6, 5.4, 4.4], scale, x, y, (c) => {
        const rx = 4.5, ry = 3.1, from = isBack ? Math.PI : 0;
        outlined(c, () => {
            for (let k = 0; k <= 22; k++) {
                const a = from + k / 22 * Math.PI, px = Math.cos(a) * rx, py = Math.sin(a) * ry;
                if (!isBack && Math.abs(px) < .6) continue; // brána
                poly(c, [[px - .24, py], [px - .24, py - 1.0], [px, py - 1.28], [px + .24, py - 1.0], [px + .24, py]], k % 2 ? '#a47d4e' : '#8d683d');
            }
            for (const px of isBack ? [] : [-rx, rx]) {
                poly(c, [[px - .55, .35], [px - .48, -1.75], [px + .48, -1.75], [px + .55, .35]], '#b08a58');
                poly(c, [[px - .78, -1.70], [px, -2.75], [px + .78, -1.70]], color);
            }
        }, .12);
    });
}

export function drawCastle(ctx, color, isWinter, x, y, scale) {
    put(ctx, `castle${color}${isWinter}`, [-5.6, -8.2, 6.6, 1.6], scale, x, y, (c) => {
        const stone = '#d3cbbb', dim = '#aaa08f', snow = '#f6fafd', roof = mix(color, '#ffffff', .10), roofDim = mix(color, '#0a1018', .28);
        const battlement = (x0, x1, y0) => { for (let px = x0; px < x1 - .1; px += .62) poly(c, [[px, y0], [px, y0 - .36], [px + .34, y0 - .36], [px + .34, y0]], stone); };
        const tower = (px, base, w, h, cone) => {
            poly(c, [[px - w, base], [px - w, base - h], [px + w, base - h], [px + w, base]], stone);
            poly(c, [[px + w * .25, base], [px + w * .25, base - h], [px + w, base - h], [px + w, base]], dim);
            poly(c, [[px - w * 1.32, base - h + .1], [px, base - h - cone], [px + w * 1.32, base - h + .1]], roof);
            poly(c, [[px + w * .2, base - h + .1], [px, base - h - cone], [px + w * 1.32, base - h + .1]], roofDim);
            if (isWinter) poly(c, [[px - w * .75, base - h - cone * .38], [px, base - h - cone - .04], [px + w * .7, base - h - cone * .42], [px + w * .2, base - h - cone * .30], [px - w * .2, base - h - cone * .45]], snow);
        };
        poly(c, [[2, 1.0], [6.4, 1.3], [5.6, -.8], [3.6, -1.6]], 'rgba(16,22,24,.26)');
        outlined(c, () => {
            tower(-2.3, -1.0, .72, 3.1, 1.6); tower(2.3, -1.0, .72, 3.1, 1.6);
            poly(c, [[-1.7, -.6], [-1.7, -4.9], [1.7, -4.9], [1.7, -.6]], stone); poly(c, [[.5, -.6], [.5, -4.9], [1.7, -4.9], [1.7, -.6]], dim);
            battlement(-1.75, 1.75, -4.85);
            poly(c, [[-1.35, -5.1], [0, -7.0], [1.35, -5.1]], roof); poly(c, [[.35, -5.1], [0, -7.0], [1.35, -5.1]], roofDim);
            poly(c, [[-3.7, .8], [-3.7, -1.6], [3.7, -1.6], [3.7, .8]], stone); poly(c, [[-3.7, .8], [-3.7, -.1], [3.7, -.1], [3.7, .8]], '#c0b7a5');
            battlement(-3.7, 3.7, -1.55);
            tower(-3.8, 1.0, .88, 3.3, 1.9); tower(3.8, 1.0, .88, 3.3, 1.9);
        }, .14);
        if (isWinter) { poly(c, [[-1.0, -5.6], [0, -7.05], [.9, -5.7], [.3, -5.9], [-.4, -5.5]], snow); poly(c, [[-2.9, -1.55], [-2.9, -1.78], [2.9, -1.78], [2.9, -1.55]], snow); }
        c.fillStyle = '#4b3423'; c.beginPath(); c.moveTo(-.85, .8); c.lineTo(-.85, -.35); c.arc(0, -.35, .85, Math.PI, 0); c.lineTo(.85, .8); c.closePath(); c.fill();
        line(c, [[-.42, .8], [-.42, -.95]], .07, '#2e2017'); line(c, [[0, .8], [0, -1.15]], .07, '#2e2017'); line(c, [[.42, .8], [.42, -.95]], .07, '#2e2017');
        for (const [px, py] of [[-.75, -3.6], [.75, -3.6], [-3.8, -1.3], [3.8, -1.3], [0, -2.5]]) { poly(c, [[px - .13, py], [px - .13, py - .5], [px, py - .66], [px + .13, py - .5], [px + .13, py]], '#4a4036'); }
    });
}

// === OBORY OSAD === každý má svůj dům vedle osady, takže je poznat i z dálky
const CRAFT_HOUSES = {
    market: [[-2.6, -2.6, 2.9, .5], (c, color, isWinter) => {
        for (const [x, tone] of [[-1.15, color], [1.15, '#d9b04a']]) {
            line(c, [[x - .85, 0], [x - .85, -1.35]], .13, '#6b4a2b'); line(c, [[x + .85, 0], [x + .85, -1.35]], .13, '#6b4a2b');
            poly(c, [[x - .95, -.05], [x - .95, -.55], [x + .95, -.55], [x + .95, -.05]], '#a47d4e');
            for (let k = 0; k < 4; k++) oval(c, x - .6 + k * .4, -.62, .17, .15, ['#c8503a', '#e0b13e', '#7fa34a', '#c97b3a'][k]);
            for (let k = 0; k < 4; k++) poly(c, [[x - 1.05 + k * .525, -1.30], [x - .85 + k * .425, -2.05], [x - .85 + (k + 1) * .425, -2.05], [x - 1.05 + (k + 1) * .525, -1.30]], isWinter && k % 2 ? '#e3edf5' : k % 2 ? '#fff6df' : tone);
        }
    }],
    granary: [[-1.9, -3.9, 2.2, .5], (c, color, isWinter) => {
        poly(c, [[-1.05, 0], [-1.2, -1.75], [1.2, -1.75], [1.05, 0]], '#e8dcc0'); poly(c, [[.35, 0], [.40, -1.75], [1.2, -1.75], [1.05, 0]], '#c9b996');
        poly(c, [[-1.5, -1.6], [-.3, -3.4], [.3, -3.4], [1.5, -1.6]], isWinter ? '#f2f7fb' : '#dcb656'); poly(c, [[.2, -1.6], [.1, -3.4], [.3, -3.4], [1.5, -1.6]], isWinter ? '#d3dfe9' : '#b88f38');
        poly(c, [[-.3, 0], [-.3, -.95], [.3, -.95], [.3, 0]], '#6b4627');
        for (const [x, y] of [[-1.35, .05], [-.85, .15], [1.35, .1]]) { oval(c, x, y - .28, .32, .36, '#cfb27a'); line(c, [[x - .14, y - .56], [x + .14, y - .56]], .09, '#8a6a3c'); }
    }],
    barracks: [[-2.4, -3.1, 2.7, .5], (c, color, isWinter) => {
        poly(c, [[-.4, 0], [-.4, -1.1], [1.9, -1.1], [1.9, 0]], '#9b7650'); poly(c, [[1.2, 0], [1.2, -1.1], [1.9, -1.1], [1.9, 0]], '#7d5d3d');
        poly(c, [[-.65, -1.0], [-.1, -1.95], [1.6, -1.95], [2.15, -1.0]], isWinter ? '#f2f7fb' : mix(color, '#26303c', .15));
        line(c, [[.75, -1.95], [.75, -2.95]], .09, '#5a4028'); poly(c, [[.78, -2.95], [1.65, -2.72], [.78, -2.42]], color);
        line(c, [[-1.55, 0], [-1.55, -.9]], .15, '#6b4a2b'); oval(c, -1.55, -1.25, .68, .70, '#f3ead2'); oval(c, -1.55, -1.25, .46, .48, '#c8503a'); oval(c, -1.55, -1.25, .22, .23, '#f3ead2');
        line(c, [[-1.50, -1.27], [-.75, -1.62]], .09, '#5a4028');
    }]
};
/** Jak daleko vpravo od středu osady stojí dům jejího oboru, aby ho domky nezakryly. */
export const besideTown = (town) => planOf(town).slice(0, 8).reduce((far, p) => p.y > -2.6 && p.y < 2.4 ? Math.max(far, p.x + p.w / 2 + 1.9) : far, 4.4);
export function drawCraft(ctx, kind, color, isWinter, x, y, scale) {
    const [box, draw] = CRAFT_HOUSES[kind] || [];
    if (draw) put(ctx, `craft${kind}${color}${isWinter}`, box, scale, x, y, (c) => { oval(c, .2, .06, 1.9, .3, 'rgba(10,16,20,.26)'); outlined(c, () => draw(c, color, isWinter), .12); });
}

// === VZÁCNÁ MÍSTA ===
const PLACE_ART = {
    pasture: (c, isWinter) => {
        const rail = '#8d683d';
        for (const [x, y] of [[-3.4, -1.2], [-1.7, -1.75], [0, -1.95], [1.7, -1.75], [3.4, -1.2]]) line(c, [[x, y], [x, y - .85]], .17, rail);
        line(c, [[-3.4, -1.75], [-1.7, -2.3], [0, -2.5], [1.7, -2.3], [3.4, -1.75]], .13, '#a47d4e');
        for (const [x, y, k, coat, dark, flip] of [[-1.35, -.55, .92, '#b18f68', '#5d4133', 1], [1.45, -.75, .86, '#e9e2d6', '#9a8c78', -1], [.35, .55, 1, '#8a5b39', '#3f2a20', -1]]) { c.save(); c.translate(x, y); c.scale(k * flip, k); mount(c, 0, coat, dark); c.restore(); }
        for (const [x, y] of [[-3.5, .55], [-2.1, 1.05], [2.1, 1.05], [3.5, .55]]) line(c, [[x, y], [x, y - .85]], .17, rail);
        line(c, [[-3.5, 0], [-2.1, .5]], .13, '#a47d4e'); line(c, [[2.1, .5], [3.5, 0]], .13, '#a47d4e');
        if (isWinter) line(c, [[-3.4, -1.82], [-1.7, -2.37], [0, -2.57], [1.7, -2.37], [3.4, -1.82]], .08, '#f6fafd');
    },
    quarry: (c, isWinter) => {
        const top = isWinter ? '#f3f8fc' : '#d6d0c2';
        poly(c, [[-3.4, .4], [-3.1, -1.5], [-1.6, -2.5], [.4, -2.7], [2.0, -1.9], [3.3, -.9], [3.5, .4]], '#8f897c');
        poly(c, [[-3.1, -1.5], [-1.6, -2.5], [.4, -2.7], [2.0, -1.9], [1.0, -1.5], [-1.0, -1.7], [-2.2, -1.1]], top);
        poly(c, [[-2.2, -1.1], [-1.0, -1.7], [1.0, -1.5], [2.3, -.9], [1.9, .3], [-1.9, .3]], '#aaa495');
        for (const [x, y, w] of [[-1.5, .75, 1.0], [-.3, 1.05, 1.15], [1.1, .8, 1.0], [-.75, .35, .95]]) { poly(c, [[x - w / 2, y], [x - w / 2, y - .6], [x + w / 2, y - .6], [x + w / 2, y]], '#c9c2b2'); poly(c, [[x - w / 2, y - .6], [x - w / 2 + .22, y - .85], [x + w / 2 + .22, y - .85], [x + w / 2, y - .6]], '#e7e1d3'); poly(c, [[x + w / 2, y], [x + w / 2, y - .6], [x + w / 2 + .22, y - .85], [x + w / 2 + .22, y - .25]], '#9a9384'); }
        line(c, [[2.3, .9], [2.3, -3.3]], .20, '#7a5733'); line(c, [[2.3, -3.2], [.2, -3.9]], .17, '#7a5733'); line(c, [[2.3, -2.0], [1.2, -3.5]], .12, '#7a5733'); line(c, [[.35, -3.85], [.35, -2.3]], .06, '#3d3029'); poly(c, [[-.1, -1.75], [-.1, -2.3], [.8, -2.3], [.8, -1.75]], '#d8d1c1');
    },
    spring: (c, isWinter) => {
        oval(c, 0, 0, 2.7, 1.45, '#9c968a'); oval(c, 0, -.10, 2.7, 1.40, '#c7c0b1');
        oval(c, 0, -.12, 2.05, .98, isWinter ? '#9fd0ea' : '#3f9fd0'); oval(c, -.3, -.28, 1.35, .52, isWinter ? '#d5eefa' : '#79cbea');
        for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + .2, x = Math.cos(a) * 2.45, y = Math.sin(a) * 1.25 - .05; oval(c, x, y, .46, .34, k % 2 ? '#b4ad9f' : '#dcd6c8'); if (isWinter) oval(c, x, y - .16, .34, .16, '#f6fafd'); }
        poly(c, [[-.75, -.7], [-.55, -2.5], [.55, -2.5], [.75, -.7]], '#b4ad9f'); poly(c, [[.15, -.7], [.12, -2.5], [.55, -2.5], [.75, -.7]], '#928b7d'); poly(c, [[-.8, -2.4], [0, -3.1], [.8, -2.4]], isWinter ? '#f6fafd' : '#dcd6c8');
        line(c, [[0, -1.7], [-.05, -.35]], .26, '#a9e2f7');
        for (const [x, h] of [[-2.9, 1.3], [-2.6, 1.7], [2.8, 1.5]]) line(c, [[x, .2], [x + .15, -h]], .11, '#5d7a3a');
    }
};
export function drawPlace(ctx, kind, isWinter, x, y, scale) {
    put(ctx, `place${kind}${isWinter}`, [-4.2, -4.6, 4.2, 1.7], scale, x, y, (c) => { oval(c, .2, .35, 3.6, 1.0, 'rgba(10,16,20,.22)'); outlined(c, () => PLACE_ART[kind](c, isWinter), .13); });
}

// === POKLAD ===
/** Křížek jako na staré mapě: tady se poklad teprve objeví. */
export function drawCross(ctx, x, y, scale, now) {
    const k = 1 + .06 * Math.sin(now / 260);
    put(ctx, 'cross', [-2.4, -1.9, 2.4, 1.9], scale * k, x, y, (c) => {
        c.setLineDash([.5, .42]); c.strokeStyle = 'rgba(60,24,12,.75)'; c.lineWidth = .20; c.beginPath(); c.ellipse(0, 0, 2.05, 1.5, 0, 0, 7); c.stroke(); c.setLineDash([]);
        outlined(c, () => { line(c, [[-.95, -.72], [.95, .72]], .46, '#d8402a'); line(c, [[.95, -.72], [-.95, .72]], .46, '#d8402a'); }, .2);
    });
}
/** Truhla, od které jde světlo, aby se nedala přehlédnout. */
export function drawChest(ctx, x, y, scale, now) {
    const beam = ctx.createLinearGradient(0, y, 0, y - 15 * scale), wide = 1.25 + .12 * Math.sin(now / 300);
    beam.addColorStop(0, 'rgba(255,226,120,.62)'); beam.addColorStop(1, 'rgba(255,226,120,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(x - wide * scale, y); ctx.lineTo(x - 2.3 * wide * scale, y - 15 * scale); ctx.lineTo(x + 2.3 * wide * scale, y - 15 * scale); ctx.lineTo(x + wide * scale, y); ctx.closePath(); ctx.fill();
    const glow = ctx.createRadialGradient(x, y - .8 * scale, 0, x, y - .8 * scale, 3.6 * scale);
    glow.addColorStop(0, 'rgba(255,240,170,.85)'); glow.addColorStop(1, 'rgba(255,226,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - .8 * scale, 3.6 * scale, 0, 7); ctx.fill();
    put(ctx, 'chest', [-2.0, -2.9, 2.0, .5], scale, x, y, (c) => {
        oval(c, .1, .08, 1.7, .3, 'rgba(10,16,20,.34)');
        outlined(c, () => {
            poly(c, [[-1.45, -1.05], [-1.25, -2.25], [1.25, -2.25], [1.45, -1.05]], '#7a4e28'); poly(c, [[-1.2, -1.15], [-1.05, -2.0], [1.05, -2.0], [1.2, -1.15]], '#4a2d17');
            for (const [px, py, r] of [[-.85, -1.12, .30], [-.3, -1.26, .34], [.32, -1.22, .33], [.88, -1.10, .28], [0, -1.02, .30]]) oval(c, px, py, r, r * .85, '#f4c945');
            poly(c, [[-1.45, -1.05], [1.45, -1.05], [1.32, 0], [-1.32, 0]], '#9a6535'); poly(c, [[.75, -1.05], [1.45, -1.05], [1.32, 0], [.7, 0]], '#7d4f27');
            line(c, [[-1.45, -1.0], [1.45, -1.0]], .16, '#e2b13c'); line(c, [[-.95, -1.0], [-.88, 0]], .14, '#e2b13c'); line(c, [[.95, -1.0], [.88, 0]], .14, '#e2b13c');
            poly(c, [[-.26, -.95], [.26, -.95], [.22, -.42], [-.22, -.42]], '#f0cc5a');
        }, .15);
    });
}

const CROPS = [['#d9bd62', '#b99743'], ['#8f9d4a', '#6f7f38'], ['#a47b4e', '#86603a']];
export function drawField(ctx, kind, turn, isWinter, x, y, scale) {
    put(ctx, `field${kind}${turn}${isWinter}`, [-2.2, -1.8, 2.2, 1.8], scale, x, y, (c) => {
        const [light, dark] = isWinter ? ['#e9eff4', '#c5d1dc'] : CROPS[kind], a = [-.5, -.18, .22, .55][turn];
        c.rotate(a); c.globalAlpha = .88;
        poly(c, [[-1.55, -.95], [1.55, -.85], [1.45, .95], [-1.6, .85]], light);
        for (let k = 0; k < 6; k++) line(c, [[-1.45, -.70 + k * .29], [1.42, -.62 + k * .29]], .11, dark);
    });
}

/** Vlající vlajka. Kreslí se pokaždé znovu, ať se hýbe. */
export function drawFlag(ctx, color, x, y, size, now, phase = 0) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = '#4a3726'; ctx.lineWidth = Math.max(1.2, size * .09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -size * 1.5); ctx.stroke();
    const wave = (k) => Math.sin(now / 260 + phase - k * 2.6) * size * .09 * k;
    ctx.beginPath(); ctx.moveTo(0, -size * 1.5);
    for (let k = 0; k <= 1.001; k += .25) ctx.lineTo(size * 1.15 * k, -size * 1.5 + wave(k));
    ctx.lineTo(size * .92, -size * 1.18 + wave(.8));
    for (let k = 1; k >= 0; k -= .25) ctx.lineTo(size * 1.15 * k, -size * .85 + wave(k));
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = 'rgba(12,18,26,.65)'; ctx.lineWidth = Math.max(1, size * .06); ctx.stroke();
    ctx.restore();
}

const FINDS = {
    wood: (c) => { for (const [x, y] of [[-.6, 0], [.5, 0], [-.05, -.62]]) { poly(c, [[x - .15, y - .75], [x + 1.0, y - .75], [x + 1.0, y - .1], [x - .15, y - .1]], '#9b6a3b'); oval(c, x - .1, y - .42, .34, .34, '#e2bd83'); oval(c, x - .1, y - .42, .15, .15, '#b98849'); } },
    iron: (c) => { poly(c, [[-1.0, 0], [-.75, -.6], [.75, -.6], [1.0, 0]], '#8b98a5'); poly(c, [[-.75, -.6], [-.45, -.9], [1.0, -.9], [.75, -.6]], '#c5d0d9'); line(c, [[.2, -.9], [1.0, -2.0]], .16, '#8a6539'); poly(c, [[.65, -2.25], [1.45, -1.75], [1.25, -1.45], [.45, -1.95]], '#5f6b77'); },
    people: (c) => { for (const [x, color] of [[-.65, '#b86f4b'], [.65, '#5c8a6a'], [0, '#d6b35c']]) { poly(c, [[x - .34, 0], [x - .22, -1.05], [x + .22, -1.05], [x + .34, 0]], color); oval(c, x, -1.28, .25, .26, '#e9bd92'); } },
    squad: (c) => { line(c, [[-.55, 0], [-.55, -2.2]], .12, '#8a6539'); poly(c, [[-.5, -2.2], [1.05, -1.85], [.6, -1.55], [1.05, -1.2], [-.5, -1.1]], '#c9c2b4'); oval(c, .35, -.45, .5, .52, '#8d99a5'); oval(c, .35, -.45, .18, .18, '#e6ecf1'); },
    map: (c) => { poly(c, [[-1.1, -1.5], [-.35, -1.75], [.4, -1.5], [1.1, -1.75], [1.1, -.15], [.4, .1], [-.35, -.15], [-1.1, .1]], '#ecd9a8'); line(c, [[-.35, -1.7], [-.35, -.18]], .06, '#b99b62'); line(c, [[.4, -1.48], [.4, .06]], .06, '#b99b62'); line(c, [[-.85, -.55], [-.3, -.95], [.25, -.55], [.8, -1.1]], .11, '#b04a34'); }
};
export function drawFind(ctx, kind, x, y, scale, now) {
    const glow = 1.9 + Math.sin(now / 420 + x) * .18, g = ctx.createRadialGradient(x, y - .6 * scale, 0, x, y - .6 * scale, glow * scale);
    g.addColorStop(0, 'rgba(255,240,170,.75)'); g.addColorStop(1, 'rgba(255,230,140,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - .6 * scale, glow * scale, 0, 7); ctx.fill();
    put(ctx, 'find' + kind, [-1.6, -2.6, 1.7, .4], scale, x, y, (c) => { oval(c, .1, .05, 1.2, .24, 'rgba(10,16,20,.3)'); outlined(c, () => FINDS[kind](c), .14); });
}
