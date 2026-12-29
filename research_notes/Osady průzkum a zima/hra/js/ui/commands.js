// Co má hráč vybrané a co poroučí. Volají to klávesy, myš i tlačítka, takže se všechno chová stejně.
import { S, byId, isSoldier, squadsOf } from '../sim/state.js';
import { giveOrder, garrisonLimit } from '../sim/squads.js';
import { recruit } from '../sim/people.js';
import { found, placeRefusal, priceRefusal } from '../sim/towns.js';
import { startCraft, setTrade } from '../sim/crafts.js';
import { previewTown } from '../sim/land.js';
import { nearestStandable } from '../sim/paths.js';
import { canSee, isExplored } from '../sim/vision.js';
import { lookAt } from '../view/camera.js';

export const ui = {
    me: 0, isWatching: false, selected: new Set(), hover: null, isFounding: false, ghost: null, drag: null, line: null,
    orders: [], groups: {}, speed: 1, isPaused: false, isRunning: false, say: () => {}, lastPlace: null
};

export const mySquads = () => [...ui.selected].filter(o => S.squads.includes(o) && o.owner === ui.me);
export const selectedTown = () => { const [o] = ui.selected; return ui.selected.size === 1 && S.towns.includes(o) ? o : null; };
/** Vyhodí z výběru, co mezitím padlo. */
export function cleanSelection() { for (const o of ui.selected) if (!S.squads.includes(o) && !S.towns.includes(o)) ui.selected.delete(o); }

export function select(list, isAdding = false) {
    if (!isAdding) ui.selected.clear();
    for (const o of list) if (isAdding && list.length === 1 && ui.selected.has(o)) ui.selected.delete(o); else ui.selected.add(o);
    // Oddíly a osady se dohromady nevybírají, stejně tak cizí a vlastní
    const own = [...ui.selected].filter(o => o.kind && o.owner === ui.me);
    if (own.length && ui.selected.size > own.length) { ui.selected.clear(); own.forEach(o => ui.selected.add(o)); }
}

const mark = (x, y, isAttack) => { ui.orders = [...ui.orders.slice(-8), { x, y, isAttack, at: performance.now() }]; };

/** Kam oddílu míří rozkaz, a kde tedy bude stát, až splní všechny. */
export const placeOf = (order) => order.type === 'siege' || order.type === 'garrison' ? byId(S.towns, order.id) : order.type === 'attack' ? byId(S.squads, order.id) || order : order.type === 'move' ? order : null;
const endOf = (q) => { const p = [q.order, ...q.next].map(placeOf).filter(p => p?.x !== undefined).pop() || q; return { q, kind: q.kind, x: p.x, y: p.y }; };

/** Rozestavění skupiny: kopí vpředu, jízda na krajích, luky a zvědové vzadu. Vychází z toho, kde oddíly jsou, nebo kde budou po předchozích rozkazech. */
function lineUp(squads, x, y, isQueued) {
    if (squads.length === 1) return [[squads[0], { x, y }]];
    const list = squads.map(q => isQueued ? endOf(q) : { q, kind: q.kind, x: q.x, y: q.y });
    const cx = list.reduce((s, q) => s + q.x, 0) / list.length, cy = list.reduce((s, q) => s + q.y, 0) / list.length, a = Math.hypot(x - cx, y - cy) > 6 ? Math.atan2(y - cy, x - cx) : Math.PI / 2;
    const rider = list.filter(q => q.kind === 'horse'), spear = list.filter(q => q.kind === 'spear'), half = Math.ceil(rider.length / 2);
    let front = [...rider.slice(0, half), ...spear, ...rider.slice(half)];
    const back = list.filter(q => q.kind === 'bow' || q.kind === 'scout'), rows = [];
    while (front.length > 6) { rows.push(front.slice(0, 6)); front = front.slice(6); }
    if (front.length) rows.push(front);
    for (let k = 0; k < back.length; k += 6) rows.push(back.slice(k, k + 6));
    const out = [];
    rows.forEach((row, r) => {
        const side = [...row].sort((p, q) => (-(p.x - cx) * Math.sin(a) + (p.y - cy) * Math.cos(a)) - (-(q.x - cx) * Math.sin(a) + (q.y - cy) * Math.cos(a)));
        const line = r === 0 && row.some(q => q.kind === 'horse') && row.some(q => q.kind === 'spear') ? row : side;
        line.forEach((q, k) => { const s = (k - (line.length - 1) / 2) * 7.5, d = -r * 6.5; out.push([q.q, { x: x + Math.cos(a) * d - Math.sin(a) * s, y: y + Math.sin(a) * d + Math.cos(a) * s }]); });
    });
    return out;
}

/** Pravé tlačítko: podle toho, co je pod myší, oddíly jdou, útočí, nebo obléhají. Se Shiftem se rozkaz přidá za ty předchozí. */
export function orderAt(x, y, target, isQueued) {
    const list = mySquads();
    if (!list.length) return;
    const isFoe = target && target.owner !== ui.me, soldiers = list.filter(isSoldier);
    if (isFoe && target.kind && soldiers.length) {
        soldiers.forEach(q => giveOrder(q, { type: 'attack', id: target.id, x: target.x, y: target.y }, isQueued));
        mark(target.x, target.y, true);
    } else if (isFoe && !target.kind && target.owner >= 0 && soldiers.length) {
        soldiers.forEach(q => giveOrder(q, { type: 'siege', id: target.id }, isQueued));
        mark(target.x, target.y, true);
    } else {
        // Kopiníci poslaní do vlastní osady se v ní schovají, dokud je místo. Ostatní se postaví k ní.
        const isOwnTown = target && !target.kind && target.owner === ui.me;
        let room = isOwnTown ? garrisonLimit(target) - S.squads.filter(q => !list.includes(q) && (q.inTown === target.id || (q.owner === ui.me && q.order.type === 'garrison' && q.order.id === target.id))).length : 0;
        const rest = list.filter(q => { if (q.kind !== 'spear' || room <= 0) return true; room--; giveOrder(q, { type: 'garrison', id: target.id }, isQueued); return false; });
        if (rest.length && isOwnTown) x += (rest.reduce((s, q) => s + q.x, 0) / rest.length < target.x ? -1 : 1) * (target.isCastle ? 12 : 10); // vedle, ať ji štítek nezakryje
        for (const [q, spot] of rest.length ? lineUp(rest, x, y, isQueued) : []) giveOrder(q, { type: 'move', ...spot }, isQueued);
        mark(isOwnTown && rest.length < list.length ? target.x : x, isOwnTown && rest.length < list.length ? target.y : y, false);
    }
}

/** Tažení pravým tlačítkem: oddíly se rozestaví do řady. */
export function lineSpots(x0, y0, x1, y1) {
    const n = mySquads().length;
    return Array.from({ length: n }, (_, k) => { const t = n === 1 ? 0.5 : k / (n - 1); return nearestStandable(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1); });
}
export function orderLine(line, isQueued) {
    const dx = line.x1 - line.x0, dy = line.y1 - line.y0, list = mySquads().sort((a, b) => (a.x * dx + a.y * dy) - (b.x * dx + b.y * dy));
    list.forEach((q, k) => { const p = line.spots[k]; giveOrder(q, { type: 'move', x: p.x, y: p.y }, isQueued); mark(p.x, p.y, false); });
}

export const stop = () => mySquads().forEach(q => giveOrder(q, { type: 'idle' }));
export const hold = () => mySquads().forEach(q => giveOrder(q, { type: 'hold' }));
export const explore = () => mySquads().filter(q => q.kind === 'scout').forEach(q => giveOrder(q, { type: 'explore' }));

/** town = osada, u které se má oddíl objevit. Karty dole a klávesy ji neurčují, z nabídky u osady ano. */
export function train(kind, town = null) {
    const refusal = recruit(ui.me, kind, town);
    if (refusal) ui.say(refusal);
}
/** Obor osady: pevnost, tržiště, sýpka, nebo cvičiště. */
export function craft(kind) {
    const t = selectedTown();
    if (!t || t.owner !== ui.me) return ui.say('Nejdřív klikni na svou osadu, které chceš dát obor.');
    const refusal = startCraft(t, ui.me, kind);
    if (refusal) ui.say(refusal);
}
export const trade = (n) => setTrade(selectedTown(), ui.me, n);
/** Vybere posádku osady, takže ji jde hned poslat ven. */
export function callGuards() {
    const t = selectedTown(), inside = S.squads.filter(q => q.inTown === t?.id && q.owner === ui.me);
    if (inside.length) select(inside);
}
/** Oddíly, které jsou v osadě schované, nebo do ní právě jdou. */
export const guardsOf = (t) => S.squads.filter(q => q.owner === ui.me && (q.inTown === t.id || (q.order.type === 'garrison' && q.order.id === t.id)));
/** Schová do osady nejbližší volné kopiníky. Kdo zrovna něco dělá, jde až naposled. */
export function sendGuards(t) {
    if (guardsOf(t).length >= garrisonLimit(t)) return ui.say('Víc oddílů se dovnitř nevejde.');
    const wait = (q) => Math.hypot(q.x - t.x, q.y - t.y) + (q.order.type === 'idle' || q.order.type === 'hold' ? 0 : 60);
    const [q] = squadsOf(ui.me).filter(q => q.kind === 'spear' && !q.inTown && q.contactN === 0 && q.order.type !== 'garrison').sort((a, b) => wait(a) - wait(b));
    if (!q) return ui.say('Nemáš volné kopiníky. Naverbuj je a pak je sem pošli.');
    giveOrder(q, { type: 'garrison', id: t.id });
    mark(t.x, t.y, false);
}
export function rally() {
    const t = selectedTown();
    if (!t || t.owner !== ui.me) return ui.say('Nejdřív klikni na svou osadu, kde se mají noví vojáci objevovat.');
    S.players[ui.me].rally = t.id;
}

// === ZAKLÁDÁNÍ ===
export function startFounding(isOn = !ui.isFounding) { ui.isFounding = isOn; ui.ghost = null; }
let ghostKey = '', ghostAt = 0;
export function aimTown(x, y, now) {
    if (!ui.isFounding) return;
    x = Math.round(x); y = Math.round(y);
    const key = x + ',' + y;
    if (key === ghostKey && now - ghostAt < 700 && ui.ghost) return;
    ghostKey = key; ghostAt = now;
    const refusal = placeRefusal(ui.me, x, y), price = priceRefusal(ui.me);
    ui.ghost = { x, y, refusal, price, ...(refusal ? { mask: null } : previewTown(ui.me, x, y, (nx, ny) => isExplored(ui.me, nx, ny))) };
}
export function placeTown(isKeeping) {
    if (!ui.ghost) return;
    const { x, y } = ui.ghost, refusal = found(ui.me, x, y);
    if (refusal) return ui.say(refusal);
    mark(x, y, false);
    if (!isKeeping) startFounding(false); else ghostKey = '';
}

// === SKUPINY A SKOKY ===
export function saveGroup(n) { ui.groups[n] = mySquads(); }
let lastGroup = null, lastGroupAt = 0;
export function callGroup(n) {
    const list = (ui.groups[n] || []).filter(q => S.squads.includes(q));
    if (!list.length) return;
    select(list);
    if (lastGroup === n && performance.now() - lastGroupAt < 400) lookAt(list.reduce((s, q) => s + q.x, 0) / list.length, list.reduce((s, q) => s + q.y, 0) / list.length);
    lastGroup = n; lastGroupAt = performance.now();
}
export function nextIdle() {
    const idle = squadsOf(ui.me).filter(q => isSoldier(q) && !q.inTown && q.order.type === 'idle' && q.contactN === 0 && !q.guarding);
    if (!idle.length) return ui.say('Žádný oddíl nezahálí.');
    const [now] = ui.selected, next = idle[(idle.indexOf(now) + 1) % idle.length];
    select([next]); lookAt(next.x, next.y);
}

/** Co je pod myší: nejdřív oddíl, pak osada. */
export function thingAt(x, y, viewer, isWatching) {
    let best = null, bestDist = 4.2;
    for (const q of S.squads) { if (q.inTown || (!isWatching && !canSee(viewer, q))) continue; const d = Math.hypot(q.x - x, q.y - 0.6 - y); if (d < bestDist) { bestDist = d; best = q; } }
    return best || townAt(x, y);
}
export function townAt(x, y) {
    return S.towns.find(t => Math.hypot(t.x - x, (t.y - (t.isCastle ? 1.5 : 0.3)) - y) < (t.isCastle ? 5.5 : 4.2)) || null;
}
