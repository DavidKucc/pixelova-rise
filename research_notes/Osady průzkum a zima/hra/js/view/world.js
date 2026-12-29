// Všechno, co leží na krajině: cesty, pole, osady, vojáci, praporce, šípy, trasy a nápisy.
import { S, levelOf, isSoldier, fullSize, byId, far } from '../sim/state.js';
import { terrain, land, at, linked, MEADOW, openCells } from '../sim/map.js';
import * as C from '../sim/config.js';
import { canSee, isSeen, isExplored, isHidden } from '../sim/vision.js';
import { findRoute } from '../sim/paths.js';
import { radiusOf } from '../sim/squads.js';
import { militiaMax, garrisonOf } from '../sim/towns.js';
import { lastsFor } from '../sim/crafts.js';
import { view, toScreen, onScreen } from './camera.js';
import { drawTown, drawCastle, drawField, drawWagon, drawFlag, drawFind, drawCraft, drawPlace, drawCross, drawChest, planOf, besideTown } from './art.js';
import { drawIcon } from './icons.js';
import { moveTroops, listSoldiers, drawFallen, forgetTroops, troopOf } from './army.js';
import { places, townName } from './names.js';

const FONT = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif', TEXT = '"Segoe UI", system-ui, sans-serif';
const fades = new Map(), notes = [];
let roads = new Map(), viewer = 0, showAll = false;
export function resetWorld() { forgetTroops(); fades.clear(); notes.length = 0; roads = new Map(); lastSeen.clear(); }
export function setViewer(player, all) { viewer = player; showAll = all; }
const isShown = (q) => !q.inTown && (showAll || canSee(viewer, q));
export const timeText = (sec) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, '0')}`;

/** Krátký nápis, který na místě vyletí nahoru a zmizí. */
export function note(x, y, text, color = '#fff6dc', size = 1) { notes.push({ x, y, text, color, size, at: performance.now() }); if (notes.length > 40) notes.shift(); }

// Osady soupeře si hráč pamatuje tak, jak je viděl naposledy
const lastSeen = new Map();
function rememberTowns() {
    const here = new Set(S.towns);
    for (const t of S.towns) if (showAll || t.owner === viewer || isSeen(viewer, t.x, t.y)) lastSeen.set(t, { owner: t.owner, isCastle: t.isCastle, fort: t.fort, craft: t.craft, reach: t.reach, look: t.look, x: t.x, y: t.y, real: t });
    for (const t of lastSeen.keys()) if (!here.has(t) && (showAll || isSeen(viewer, t.x, t.y))) lastSeen.delete(t);
}
export const knownTowns = () => [...lastSeen.values()];
/** Osada, jak ji hráč zná. Bez průzkumu ji nevidí vůbec. */
export const knownTown = (t) => lastSeen.get(t);

// === CESTY A POLE ===
/** Z rovných úseků udělá pěšinu, která se klikatí. */
function pathOf(corners, seed) {
    const dots = [];
    for (let k = 1; k < corners.length; k++) {
        const a = corners[k - 1], b = corners[k], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, parts = Math.max(1, Math.round(d / 5));
        for (let p = k === 1 ? 0 : 1; p <= parts; p++) {
            const t = p / parts, isEnd = (k === 1 && p === 0) || (k === corners.length - 1 && p === parts), sway = isEnd ? 0 : Math.sin((dots.length + 1) * 1.9 + seed) * 0.75;
            dots.push([a.x + (b.x - a.x) * t - (b.y - a.y) / d * sway + 0.5, a.y + (b.y - a.y) * t + (b.x - a.x) / d * sway + 0.5]);
        }
    }
    const path = new Path2D();
    path.moveTo(...dots[0]);
    for (let k = 1; k < dots.length - 1; k++) path.quadraticCurveTo(...dots[k], (dots[k][0] + dots[k + 1][0]) / 2, (dots[k][1] + dots[k + 1][1]) / 2);
    path.lineTo(...dots[dots.length - 1]);
    return path;
}
function updateRoads() {
    const wanted = new Set();
    for (const t of S.towns) {
        if (t.owner < 0 || !lastSeen.has(t)) continue;
        for (const n of t.near) {
            if (n.owner !== t.owner || n.id < t.id || !lastSeen.has(n)) continue;
            const key = t.id + '-' + n.id;
            wanted.add(key);
            if (!roads.has(key)) {
                roads.set(key, { path: pathOf([t, ...findRoute(t.x, t.y, n.x, n.y).points, n], t.look + n.look) });
            }
            const road = roads.get(key);
            road.a = t; road.b = n;
        }
    }
    for (const key of roads.keys()) if (!wanted.has(key)) roads.delete(key);
}
export function forgetRoads() { roads.clear(); }

function drawRoads(ctx) {
    ctx.save();
    ctx.setTransform(view.cell, 0, 0, view.cell, -view.x * view.cell, -view.y * view.cell);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const { path, a, b } of roads.values()) {
        const isLinked = a.linked && b.linked;
        ctx.strokeStyle = S.winter ? 'rgba(110,115,125,.28)' : 'rgba(80,58,36,.26)'; ctx.lineWidth = 0.78; ctx.setLineDash([]); ctx.stroke(path);
        ctx.strokeStyle = isLinked ? (S.winter ? 'rgba(214,214,208,.9)' : 'rgba(208,180,128,.85)') : 'rgba(150,134,120,.9)'; ctx.lineWidth = 0.44; ctx.setLineDash(isLinked ? [] : [1.2, 1.4]); ctx.stroke(path);
    }
    ctx.restore();
}

function drawFields(ctx, t) {
    const level = levelOf(t), count = t.isCastle ? 5 : level === 0 ? 0 : level === 1 ? 3 : 5;
    if (view.cell < 4.5) return;
    planOf(t).fields.slice(0, count).forEach((f) => {
        const d = f.d + (t.isCastle ? 3.5 : 0), x = t.x + Math.cos(f.a) * d, y = t.y + Math.sin(f.a) * d * 0.85, i = at(x, y);
        if (terrain[i] !== MEADOW || land[i] !== t.owner + 1 || terrain[at(x + 1.6, y)] !== MEADOW || terrain[at(x - 1.6, y)] !== MEADOW) return;
        const [px, py] = toScreen(x, y);
        drawField(ctx, f.kind, f.turn, S.winter, px, py, view.cell);
    });
}

// === ŠTÍTKY ===
const plate = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

/** Praporec oddílu: druh, počet a jedna značka toho, co se s ním děje. Na obrazovce je pořád stejně velký. */
function bannerOf(q, now) {
    const k = view.ratio, isMine = q.owner === viewer, height = (isSoldier(q) ? 21 : 18) * k;
    const states = [];
    if (q.flank > 0.3) states.push(['swords', '#ff5b45']);
    else if (q.ambush > 0) states.push(['leaf', '#ffe066']);
    else if (isHidden(q)) states.push(['leaf', '#8fe07a']);
    if (q.isTrained && (isMine || showAll)) states.push(['barracks', '#ffd75e']);
    if (isMine && isSoldier(q) && S.winter && !q.home && q.contactN === 0 && land[at(q.x, q.y)] !== q.owner + 1) states.push(['snow', '#9fd8ff']);
    // V boji jde praporec za záda oddílu, takže soupeřovy a tvoje neleží přes sebe
    const t = troopOf(q.id), back = q.contactN > 0 && t ? 3.2 : 0, [x, y] = toScreen(q.x - Math.cos(t?.dir ?? 0) * back, Number.isFinite(t?.top) ? t.top : q.y), lift = (q.kind === 'spear' ? 2.9 : q.kind === 'bow' ? 2.4 : 3.6) * view.cell + height * 0.6;
    return { q, x, y: y - lift, bx: x, by: y - lift, w: (isSoldier(q) ? 46 : 24) * k + states.length * 17 * k, h: height, states, isMine, blink: q.contactN > 0 && Math.sin(now / 130) > 0 };
}

function pushApart(list) {
    for (let round = 0; round < 5; round++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], ox = (a.w + b.w) / 2 + 3 - Math.abs(a.x - b.x), oy = a.h + 4 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy * 1.4) { const s = (a.x < b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; } else { const s = (a.y < b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
    }
}

function drawBanner(ctx, b, isSelected, fade) {
    const { q } = b, k = view.ratio, color = S.players[q.owner].color, x = b.x - b.w / 2, y = b.y - b.h / 2, r = 5 * k;
    ctx.globalAlpha = fade;
    // Odsunutý praporec ukazuje čárkou, ke komu patří
    if (Math.hypot(b.x - b.bx, b.y - b.by) > 13 * k) { ctx.strokeStyle = color; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(b.x, b.y + (b.y < b.by ? b.h / 2 : 0)); ctx.lineTo(b.bx, b.by + b.h * 0.7); ctx.stroke(); }
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 5 * k; ctx.shadowOffsetY = 1.5 * k;
    plate(ctx, x, y, b.w, b.h, r); ctx.fillStyle = '#16202b'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.save(); plate(ctx, x, y, b.w, b.h, r); ctx.clip();
    ctx.fillStyle = color; ctx.fillRect(x, y, b.h * 1.08, b.h);
    if (isSoldier(q)) { // síla oddílu jako výplň pod číslem
        const full = q.units / fullSize(q);
        ctx.fillStyle = b.blink ? 'rgba(255,90,60,.55)' : full > 0.6 ? 'rgba(120,200,110,.34)' : full > 0.35 ? 'rgba(240,190,70,.40)' : 'rgba(240,90,60,.45)';
        ctx.fillRect(x + b.h * 1.08, y, (46 * k - b.h * 1.08) * full, b.h);
    }
    ctx.restore();
    drawIcon(ctx, q.kind, x + b.h * 0.54, b.y, b.h * 0.76, '#ffffff');
    if (isSoldier(q)) { ctx.fillStyle = '#fffaf0'; ctx.font = `700 ${13.5 * k}px ${TEXT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(Math.ceil(q.units), x + b.h * 1.08 + (46 * k - b.h * 1.08) / 2, b.y + 0.5 * k); }
    b.states.forEach(([icon, tone], n) => drawIcon(ctx, icon, x + (46 + 8 + n * 17) * k, b.y, 13 * k, tone));
    plate(ctx, x, y, b.w, b.h, r); ctx.lineWidth = (isSelected ? 2.4 : 1.2) * k; ctx.strokeStyle = isSelected ? '#ffd75e' : b.isMine ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.75)'; ctx.stroke();
    ctx.globalAlpha = 1;
}

function label(ctx, text, x, y, size, color = '#fff7e2', weight = 600, font = FONT) {
    ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.28; ctx.strokeStyle = 'rgba(20,16,10,.78)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
}

/** Slabé místo soupeře: zlatý štítek s nůžkami, který pomalu dýchá. */
function weakChip(ctx, text, x, y, now) {
    const k = view.ratio * (1 + 0.05 * Math.sin(now / 330)), h = 21 * k;
    ctx.font = `800 ${13.5 * k}px ${TEXT}`;
    const w = ctx.measureText(text).width + 31 * k;
    ctx.shadowColor = 'rgba(255,205,80,.9)'; ctx.shadowBlur = 9 * k;
    plate(ctx, x - w / 2, y - h / 2, w, h, 5 * k); ctx.fillStyle = '#ffcf4a'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3a2706'; ctx.lineWidth = 1.4 * k; ctx.stroke();
    drawIcon(ctx, 'cut', x - w / 2 + 14 * k, y, 14 * k, '#3a2706');
    ctx.fillStyle = '#2a1c04'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2 + 24 * k, y + 0.5 * k);
}

function drawTownLabel(ctx, known, now, isSelected, isHover) {
    const t = known.real, k = view.ratio, [x, y] = toScreen(t.x, t.y), isLive = showAll || t.owner === viewer || isSeen(viewer, t.x, t.y), below = y + (t.isCastle ? 3.2 : known.fort ? 4.4 : 3.1) * view.cell;
    const isNear = view.cell > 7 * k || isSelected || isHover;
    if (isNear) {
        const name = known.owner < 0 ? 'opuštěná osada' : townName(t);
        label(ctx, name, x, below, 12.5 * k, known.owner < 0 ? '#e0d8c8' : '#fff7e2');
        if (known.craft) drawIcon(ctx, known.craft, x - ctx.measureText(name).width / 2 - 11 * k, below - 0.5 * k, 13 * k, '#ffd98a');
    }
    let line = below + (isNear ? 15 * k : 2 * k);
    const chip = (icon, text, color, back = 'rgba(18,26,35,.90)', part = null) => {
        ctx.font = `700 ${11.5 * k}px ${TEXT}`;
        const w = ctx.measureText(text).width + 24 * k, h = 17 * k;
        plate(ctx, x - w / 2, line - h / 2, w, h, 4 * k); ctx.fillStyle = back; ctx.fill();
        if (part !== null) { ctx.save(); plate(ctx, x - w / 2, line - h / 2, w, h, 4 * k); ctx.clip(); ctx.fillStyle = color; ctx.globalAlpha *= 0.42; ctx.fillRect(x - w / 2, line - h / 2, w * part, h); ctx.restore(); }
        drawIcon(ctx, icon, x - w / 2 + 11 * k, line, 12 * k, color);
        ctx.fillStyle = '#fffaf0'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2 + 19.5 * k, line + 0.5 * k);
        line += 19 * k;
    };
    if (known.owner >= 0 && isLive) {
        const full = militiaMax(t);
        if (t.siegeBy >= 0 || t.isHungry) chip('shield', Math.ceil(t.militia) + '', Math.sin(now / 160) > 0 ? '#ff6a50' : '#ffb39f', 'rgba(60,16,12,.92)', t.militia / full);
        else if (isSelected || isHover || (isNear && (t.owner !== viewer || t.fort))) chip('shield', Math.ceil(t.militia) + '', t.fort || t.isCastle ? '#ffd98a' : '#c9d6e2');
        if (t.isHungry) chip('people', 'hladoví', '#ff8d6e', 'rgba(60,16,12,.92)');
        if (t.guards > 0 && (showAll || t.owner === viewer)) chip('helmet', Math.ceil(garrisonOf(t).reduce((n, q) => n + q.units, 0)) + '', '#bfe39a');
        if (t.work && (showAll || t.owner === viewer)) chip(t.work.kind, Math.ceil(t.work.left) + ' s', '#ffd98a', undefined, 1 - t.work.left / C.CRAFT_TIME);
        if (S.time - (t.plundered ?? -99) < 2) chip('horse', 'drancují', '#ffb39f', 'rgba(60,16,12,.92)');
        if (!t.linked && t.wasLinked !== false && t.isCut) chip('cut', t.supplies > 0 ? `zásoby ${lastsFor(t)} s` : 'pustne', '#ff8d6e', 'rgba(60,16,12,.92)', Math.max(0, t.supplies / C.SUPPLIES));
    }
    const share = t.cuts / openCells;
    if (known.owner >= 0 && known.owner !== viewer && share > 0.025) weakChip(ctx, `−${Math.round((t.cuts + t.land) / openCells * 100)} %`, x, line + 2 * k, now);
}

/** Tmavý štítek s ikonou, stejný pro vzácná místa i poklad. */
function tag(ctx, icon, text, x, y, color, back = 'rgba(18,26,35,.90)', size = 1) {
    const k = view.ratio * size, h = 20 * k;
    ctx.font = `700 ${12.5 * k}px ${TEXT}`;
    const w = text ? ctx.measureText(text).width + 31 * k : h * 1.15;
    plate(ctx, x - w / 2, y - h / 2, w, h, 5 * k); ctx.fillStyle = back; ctx.fill(); ctx.lineWidth = 1.3 * k; ctx.strokeStyle = color; ctx.stroke();
    drawIcon(ctx, icon, text ? x - w / 2 + 13 * k : x, y, 14 * k, color);
    if (text) { ctx.fillStyle = '#fffaf0'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2 + 23 * k, y + 0.5 * k); }
}
function drawPlaceLabel(ctx, p, towns) {
    const [x, y] = toScreen(p.x, p.y), isNear = view.cell > 6 * view.ratio, isCrowded = towns.some(t => Math.abs(t.x - p.x) < 11 && t.y - p.y > -9 && t.y - p.y < 5); // u osady jde popisek nahoru, ať se nekryjí
    tag(ctx, p.kind, isNear ? C.PLACES[p.kind].name : '', x, isCrowded ? y - 6.4 * view.cell : y + 2.9 * view.cell + 6 * view.ratio, p.owner < 0 ? '#e6d3a3' : lighter(S.players[p.owner].color));
}
const lighter = (hex) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.5 + 127).toString(16).padStart(2, '0')).join('');

/** Poklad: odpočet, dokud se neobjeví, a pak jak daleko je kopání. */
function drawTreasureLabel(ctx, now) {
    const t = S.treasure;
    if (!t || !onScreen(t.x, t.y, 8)) return;
    const [x, y] = toScreen(t.x, t.y), k = view.ratio, isDug = t.isOpen && t.digger >= 0 && t.dug > 0;
    if (isDug) { ctx.lineWidth = 6 * k; ctx.strokeStyle = 'rgba(12,18,26,.65)'; ctx.beginPath(); ctx.arc(x, y - 5.4 * view.cell, 13 * k, 0, 7); ctx.stroke(); ctx.lineWidth = 5 * k; ctx.strokeStyle = lighter(S.players[t.digger].color); ctx.beginPath(); ctx.arc(x, y - 5.4 * view.cell, 13 * k, -1.57, -1.57 + 6.283 * t.dug / C.TREASURE_TIME); ctx.stroke(); }
    tag(ctx, 'chest', !t.isOpen ? `poklad za ${timeText(S.untilChange)}` : t.isFought ? 'bojuje se o poklad' : isDug ? `kope ${t.digger === viewer && !showAll ? 'tvůj oddíl' : 'soupeř'}` : 'Poklad!', x, y + 2.2 * view.cell + 8 * k, '#ffd75e', 'rgba(58,38,8,.94)', t.isOpen ? 1.12 + 0.04 * Math.sin(now / 220) : 1.05);
}

let edgeSpot = null;
/** Když poklad není na obrazovce, ukazuje k němu šipka na okraji. */
function drawEdgeArrow(ctx, now) {
    edgeSpot = null;
    const t = S.treasure;
    if (!t || onScreen(t.x, t.y, -2)) return;
    const k = view.ratio, [tx, ty] = toScreen(t.x, t.y), cx = view.width / 2, cy = view.height / 2, a = Math.atan2(ty - cy, tx - cx), hx = view.width / 2 - 62 * k, up = cy - 150 * k, down = cy - 190 * k;
    const reach = Math.min(hx / Math.abs(Math.cos(a) || 1e-6), (Math.sin(a) < 0 ? up : down) / Math.abs(Math.sin(a) || 1e-6)), x = cx + Math.cos(a) * reach, y = cy + Math.sin(a) * reach, r = (19 + (t.isOpen ? 1.6 * Math.sin(now / 180) : 0)) * k;
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 7 * k;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = 'rgba(58,38,8,.94)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.lineWidth = 2.2 * k; ctx.strokeStyle = '#ffd75e'; ctx.stroke();
    drawIcon(ctx, 'chest', x, y, 20 * k, '#ffd75e');
    arrowHead(ctx, x + Math.cos(a) * (r + 9 * k), y + Math.sin(a) * (r + 9 * k), a, 8 * k, '#ffd75e');
    edgeSpot = { x, y, r: r + 12 * k };
}
/** Klikl hráč na šipku k pokladu? */
export const isEdgeArrow = (px, py) => !!edgeSpot && Math.hypot(px - edgeSpot.x, py - edgeSpot.y) < edgeSpot.r;

// === KRESLENÍ ===
let lastNow = 0, lastRoads = 0;
/** Nakreslí všechno nad krajinou. scene = { selected: Set, hover, orders, ghost, drag, line, time } */
export function drawWorld(ctx, now, gameDt, scene) {
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    rememberTowns();
    if (now - lastRoads > 700) { updateRoads(); lastRoads = now; }
    moveTroops(gameDt, isShown);
    for (const q of S.squads) { const had = fades.get(q.id) ?? 0, want = isShown(q) ? 1 : 0; if (had !== want) fades.set(q.id, want ? Math.min(1, had + dt * 4) : 0); }
    const fade = (q) => (fades.get(q.id) ?? 0) * (isHidden(q) ? 0.72 : 1);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    const towns = knownTowns().filter(t => onScreen(t.x, t.y, 12));
    for (const known of towns) if (known.owner >= 0) drawFields(ctx, known.real);
    drawRoads(ctx);
    drawNames(ctx);
    drawFallen(ctx, now);
    drawOrders(ctx, now, scene);

    const things = [];
    for (const known of towns) {
        const color = known.owner < 0 ? '#8c8478' : S.players[known.owner].color, t = known.real;
        things.push([known.y + 0.6, () => {
            const [x, y] = toScreen(known.x, known.y);
            if (scene.selected.has(t) || scene.hover === t) ring(ctx, x, y + 0.3 * view.cell, (t.isCastle ? 6.4 : 5) * view.cell, scene.selected.has(t) ? '#ffd75e' : 'rgba(255,255,255,.65)');
            if (known.isCastle) { drawCastle(ctx, color, S.winter, x, y, view.cell); drawFlag(ctx, color, x, y - 6.6 * view.cell, 1.3 * view.cell, now, known.look); }
            else { if (known.craft) drawCraft(ctx, known.craft, color, S.winter, x + besideTown(known) * view.cell, y + 0.5 * view.cell, view.cell); drawTown(ctx, known, levelOf(known), color, S.winter, x, y, view.cell); if (known.owner >= 0) drawFlag(ctx, color, x + 1.5 * view.cell, y - 1.2 * view.cell, 0.95 * view.cell, now, known.look); }
            if (known.owner >= 0 && view.cell > 6) smoke(ctx, x, y, known, now);
        }]);
    }
    for (const p of S.places) if ((showAll || isExplored(viewer, p.x, p.y)) && onScreen(p.x, p.y, 8)) things.push([p.y + 1.2, () => {
        const [x, y] = toScreen(p.x, p.y + 0.5);
        drawPlace(ctx, p.kind, S.winter, x, y, view.cell * 1.05);
        if (p.owner >= 0) drawFlag(ctx, S.players[p.owner].color, x + 3.9 * view.cell, y + 0.2 * view.cell, 1.3 * view.cell, now, p.x);
    }]);
    if (S.treasure && onScreen(S.treasure.x, S.treasure.y, 16)) things.push([S.treasure.y + 0.5, () => { const [x, y] = toScreen(S.treasure.x, S.treasure.y + 0.5); if (S.treasure.isOpen) drawChest(ctx, x, y, view.cell * 1.25, now); else drawCross(ctx, x, y, Math.max(view.cell * 1.15, 7 * view.ratio), now); }]);
    for (const f of S.finds) if ((showAll || isExplored(viewer, f.x, f.y)) && onScreen(f.x, f.y)) things.push([f.y + 0.5, () => { const [x, y] = toScreen(f.x, f.y + 0.5); drawFind(ctx, f.kind, x, y, view.cell * 0.95, now); }]);
    for (const w of S.wagons) if ((showAll || w.owner === viewer || isSeen(viewer, w.x, w.y)) && onScreen(w.x, w.y)) things.push([w.y + 0.5, () => {
        const [x, y] = toScreen(w.x, w.y + 0.5), color = S.players[w.owner].color;
        w.sx = w.sx === undefined ? x / view.cell + view.x : w.sx;
        const rolling = w.build === 0 && gameDt > 0 ? 1 + (Math.floor(now / 170) % 2) : 0;
        drawWagon(ctx, color, rolling, x, y, view.cell * 0.95, w.facing < 0);
        if (w.build > 0) { ctx.lineWidth = 4 * view.ratio; ctx.strokeStyle = 'rgba(12,18,26,.65)'; ctx.beginPath(); ctx.arc(x, y - 3.6 * view.cell, 9 * view.ratio, 0, 7); ctx.stroke(); ctx.strokeStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(x, y - 3.6 * view.cell, 9 * view.ratio, -1.57, -1.57 + 6.283 * w.build / C.BUILD_TIME); ctx.stroke(); }
    }]);
    listSoldiers(things, now, fade);
    things.sort((a, b) => a[0] - b[0]);
    for (const q of S.squads) if (scene.selected.has(q) || scene.hover === q) { const [x, y] = toScreen(q.x, q.y + 0.3); if (fade(q) > 0) ring(ctx, x, y, (isSoldier(q) ? 1.1 + radiusOf(q) : 2) * view.cell, scene.selected.has(q) ? '#ffd75e' : q.owner === viewer ? 'rgba(255,255,255,.7)' : 'rgba(255,110,90,.85)'); }
    for (const [, draw] of things) draw(ctx);
    drawShots(ctx, scene.time);

    for (const p of S.places) if ((showAll || isExplored(viewer, p.x, p.y)) && onScreen(p.x, p.y, 8)) drawPlaceLabel(ctx, p, towns);
    drawTreasureLabel(ctx, now);
    for (const known of towns) drawTownLabel(ctx, known, now, scene.selected.has(known.real), scene.hover === known.real);
    const banners = S.squads.filter(q => !q.inTown && fade(q) > 0 && onScreen(q.x, q.y, 3)).map(q => bannerOf(q, now));
    pushApart(banners);
    for (const b of banners) drawBanner(ctx, b, scene.selected.has(b.q), Math.min(1, fades.get(b.q.id)));
    lastBanners = banners;
    drawNotes(ctx, now);
    if (S.winter) drawSnow(ctx, now);
    drawEdgeArrow(ctx, now);
    if (scene.drag) { const { x0, y0, x1, y1 } = scene.drag; ctx.fillStyle = 'rgba(255,215,94,.13)'; ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.5 * view.ratio; ctx.beginPath(); ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.fill(); ctx.stroke(); }
}

let lastBanners = [];
/** Praporec pod myší, ať jde oddíl vybrat i kliknutím na štítek. */
export const bannerAt = (px, py) => lastBanners.findLast(b => Math.abs(px - b.x) < b.w / 2 && Math.abs(py - b.y) < b.h / 2)?.q || null;

function ring(ctx, x, y, r, color) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, 0, 7);
    ctx.lineWidth = 3.4 * view.ratio; ctx.strokeStyle = 'rgba(12,18,26,.35)'; ctx.stroke();
    ctx.lineWidth = 1.7 * view.ratio; ctx.strokeStyle = color; ctx.stroke();
}

function drawNames(ctx) {
    if (view.cell < 4.2 * view.ratio) return;
    const alpha = Math.min(0.75, (view.cell / view.ratio - 4.2) / 4);
    for (const p of places) {
        if (!onScreen(p.x, p.y, 12) || !(showAll || isExplored(viewer, p.x, p.y))) continue;
        const [x, y] = toScreen(p.x, p.y), size = Math.max(12 * view.ratio, Math.min(26 * view.ratio, Math.sqrt(p.size) * view.cell * 0.075));
        ctx.globalAlpha = alpha; ctx.letterSpacing = size * 0.10 + 'px';
        ctx.font = `italic 600 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.22; ctx.strokeStyle = S.winter ? 'rgba(235,243,250,.75)' : 'rgba(240,232,205,.62)'; ctx.strokeText(p.name, x, y);
        ctx.fillStyle = S.winter ? '#35506b' : '#3b2f20'; ctx.fillText(p.name, x, y);
        ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
    }
}

const arrowHead = (ctx, x, y, a, size, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * size, y + Math.sin(a) * size); ctx.lineTo(x + Math.cos(a + 2.5) * size, y + Math.sin(a + 2.5) * size); ctx.lineTo(x + Math.cos(a - 2.5) * size, y + Math.sin(a - 2.5) * size); ctx.closePath(); ctx.fill(); };

function drawOrders(ctx, now, scene) {
    const k = view.ratio;
    for (const q of S.squads) {
        if (q.owner !== viewer || !scene.selected.has(q)) continue;
        const o = q.order;
        if (q.inTown || !['move', 'attack', 'siege', 'garrison'].includes(o.type)) continue;
        const target = o.type === 'siege' || o.type === 'garrison' ? byId(S.towns, o.id) : o.type === 'attack' ? byId(S.squads, o.id) : o;
        if (!target) continue;
        const color = o.type === 'move' || o.type === 'garrison' ? '#d9f7a8' : '#ff8a6b', points = [[q.x, q.y], ...(q.route?.points || []).map(p => [p.x, p.y])].map(p => toScreen(p[0], p[1] + 0.3)), end = toScreen(target.x, target.y + 0.3);
        if (o.type !== 'move' || points.length === 1) points.push(end);
        ctx.setLineDash([7 * k, 7 * k]); ctx.lineDashOffset = -now / 45 * k; ctx.lineCap = 'round';
        for (const [w, tone] of [[4.5, 'rgba(12,18,26,.45)'], [2.2, color]]) { ctx.lineWidth = w * k; ctx.strokeStyle = tone; ctx.beginPath(); points.forEach(([x, y], n) => n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
        ctx.setLineDash([]);
        const [lx, ly] = points[points.length - 1], [bx, by] = points[points.length - 2] || [lx, ly - 1];
        arrowHead(ctx, lx, ly, Math.atan2(ly - by, lx - bx), 7 * k, color);
        // Další rozkazy v řadě: rovné čárky od cíle k cíli
        let from = [lx, ly];
        for (const next of q.next) {
            const to = next.type === 'siege' || next.type === 'garrison' ? byId(S.towns, next.id) : next.type === 'attack' ? byId(S.squads, next.id) || next : next;
            if (to?.x === undefined) continue;
            const spot = toScreen(to.x, to.y + 0.3), tone = next.type === 'move' || next.type === 'garrison' ? '#d9f7a8' : '#ff8a6b', a = Math.atan2(spot[1] - from[1], spot[0] - from[0]);
            ctx.setLineDash([3 * k, 6 * k]); ctx.lineWidth = 2.2 * k; ctx.strokeStyle = tone; ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...spot); ctx.stroke(); ctx.setLineDash([]);
            arrowHead(ctx, spot[0], spot[1], a, 7 * k, tone);
            from = spot;
        }
    }
    for (const o of scene.orders) { // potvrzení rozkazu
        const age = (now - o.at) / 550; if (age > 1) continue;
        const [x, y] = toScreen(o.x, o.y + 0.3);
        ctx.globalAlpha = 1 - age; ctx.lineWidth = 3 * k; ctx.strokeStyle = o.isAttack ? '#ff6a50' : '#d9f7a8';
        ctx.beginPath(); ctx.ellipse(x, y, (22 - 14 * age) * k, (16 - 10 * age) * k, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (scene.line) { // řada, do které se oddíly postaví
        ctx.strokeStyle = '#d9f7a8'; ctx.lineWidth = 2 * k; ctx.setLineDash([5 * k, 5 * k]);
        const [a, b] = [toScreen(scene.line.x0, scene.line.y0), toScreen(scene.line.x1, scene.line.y1)];
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]);
        for (const p of scene.line.spots) { const [x, y] = toScreen(p.x, p.y); ring(ctx, x, y, 2.6 * view.cell, '#d9f7a8'); }
    }
    if (scene.ghost) {
        const g = scene.ghost, [x, y] = toScreen(g.x, g.y);
        for (const t of S.towns) if ((lastSeen.has(t)) && far(t, g) < 62) { const [tx, ty] = toScreen(t.x, t.y); ctx.setLineDash([4 * k, 6 * k]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.arc(tx, ty, C.TOWN_GAP * view.cell, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
        ctx.globalAlpha = 0.85;
        if (g.refusal) { ctx.strokeStyle = '#ff6a50'; ctx.lineWidth = 4 * k; const s = 9 * k; ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke(); }
        else drawTown(ctx, { owner: viewer, look: 7, reach: 25, fort: false }, 1, S.players[viewer].color, S.winter, x, y, view.cell);
        ctx.globalAlpha = 1;
    }
}

function smoke(ctx, x, y, t, now) {
    const level = levelOf(t), chimneys = t.isCastle ? [[-2.3, -5.6]] : level === 0 ? [[0.8, -0.6]] : planOf(t).slice(1, level + 2).map(p => [p.x + 0.2, p.y - 1.5]);
    chimneys.forEach(([cx, cy], n) => {
        for (let k = 0; k < 4; k++) {
            const a = ((now / 3200 + k / 4 + (t.look + n * 31) % 10 / 10) % 1), px = x + (cx + Math.sin(a * 5 + n) * 0.25 + a * 0.9) * view.cell, py = y + (cy - a * 2.4) * view.cell;
            ctx.fillStyle = `rgba(240,240,238,${0.30 * (1 - a)})`; ctx.beginPath(); ctx.arc(px, py, (0.16 + a * 0.42) * view.cell, 0, 7); ctx.fill();
        }
    });
}

function drawShots(ctx, time) {
    const FLIGHT = 0.75;
    ctx.lineCap = 'round';
    for (const s of S.shots) {
        const age = (time - s.at) / FLIGHT;
        if (age < 0 || age > 1.6 || !(showAll || isSeen(viewer, s.tx, s.ty) || isSeen(viewer, s.x, s.y))) continue;
        const d = Math.hypot(s.tx - s.x, s.ty - s.y), high = 1 + d * 0.22;
        for (let k = 0; k < Math.min(7, s.n); k++) {
            const h = Math.sin(k * 78.2 + s.at * 13.7), g = Math.cos(k * 41.7 + s.at * 7.3), t = age - Math.abs(h) * 0.22, sx = s.x + h * 1.6, sy = s.y + g * 1.3 - 1, ex = s.tx + g * 1.7, ey = s.ty + h * 1.4 - 0.2;
            if (t < 0 || t > 1.25) continue;
            const point = (q) => toScreen(sx + (ex - sx) * q, sy + (ey - sy) * q - Math.sin(Math.min(1, q) * Math.PI) * high), p = Math.min(1, t), [x1, y1] = point(p), [x0, y0] = point(Math.max(0, p - 0.09));
            const l = Math.hypot(x1 - x0, y1 - y0) || 1, len = 0.95 * view.cell, bx = x1 - (x1 - x0) / l * len, by = y1 - (y1 - y0) / l * len;
            ctx.globalAlpha = t > 1 ? Math.max(0, 1 - (t - 1) * 4) : 1;
            ctx.strokeStyle = 'rgba(20,16,12,.7)'; ctx.lineWidth = Math.max(1.6, view.cell * 0.17); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x1, y1); ctx.stroke();
            ctx.strokeStyle = '#f6efdc'; ctx.lineWidth = Math.max(0.8, view.cell * 0.075); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x1, y1); ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
}

function drawNotes(ctx, now) {
    for (let k = notes.length - 1; k >= 0; k--) {
        const n = notes[k], age = (now - n.at) / 2400;
        if (age > 1) { notes.splice(k, 1); continue; }
        if (!onScreen(n.x, n.y, 4)) continue;
        const [x, y] = toScreen(n.x, n.y - 5);
        ctx.globalAlpha = age < 0.1 ? age * 10 : Math.min(1, (1 - age) * 2.2);
        label(ctx, n.text, x, y - age * 34 * view.ratio, 16 * n.size * view.ratio, n.color, 700);
        ctx.globalAlpha = 1;
    }
}

const flakes = Array.from({ length: 170 }, (_, k) => ({ x: Math.random(), y: Math.random(), s: 0.5 + (k % 7) / 7, v: 0.6 + Math.random() * 0.8 }));
function drawSnow(ctx, now) {
    ctx.fillStyle = 'rgba(255,255,255,.80)';
    for (const f of flakes) {
        const y = (f.y + now / 26000 * f.v + 1 - (view.y * 0.004 * f.s) % 1) % 1, x = (f.x + Math.sin(now / 2600 + f.y * 20) * 0.012 + now / 90000 + 1 - (view.x * 0.004 * f.s) % 1) % 1;
        ctx.beginPath(); ctx.arc(x * view.width, y * view.height, (0.8 + f.s * 1.5) * view.ratio, 0, 7); ctx.fill();
    }
}
