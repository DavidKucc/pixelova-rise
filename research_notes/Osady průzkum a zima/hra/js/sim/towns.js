// Osady: zakládání, osadníci na cestě, růst, opevnění, obléhání a co se stane, když je soupeř odřízne.
import * as C from './config.js';
import { S, newId, say, far, isSoldier, levelOf, random, byId } from './state.js';
import { terrain, land, at, isGround, inside } from './map.js';
import { findRoute, nearestStandable } from './paths.js';
import { plantLand, linkLand } from './land.js';
import { isExplored, canSee } from './vision.js';
import { removeSquad, radiusOf, leaveTown } from './squads.js';
import { isFed } from './crafts.js';

/** Kolik dřeva stojí další osada. Každá je dražší než ta před ní. */
export function townWood(player) {
    const count = S.towns.filter(t => t.owner === player && !t.isCastle).length + S.wagons.filter(w => w.owner === player).length;
    return C.TOWN_WOOD + C.TOWN_WOOD_MORE * count;
}

/** Proč na místě osada být nemůže, nebo null, když může. */
export function placeRefusal(player, x, y, self = null) {
    if (!inside(Math.round(x), Math.round(y))) return 'Tady mapa končí.';
    if (!isExplored(player, x, y)) return 'Tenhle kraj ještě nikdo neprozkoumal.';
    if (!isGround(terrain[at(x, y)])) return 'Ve skále ani ve vodě osada být nemůže.';
    const owner = land[at(x, y)];
    if (owner > 0 && owner !== player + 1) return 'Tahle země patří soupeři.';
    const place = { x, y };
    if (S.towns.some(t => far(t, place) < C.TOWN_GAP) || S.wagons.some(w => w !== self && w.owner === player && Math.hypot(w.tx - x, w.ty - y) < C.TOWN_GAP)) return 'Moc blízko jiné osady.';
    if (S.squads.some(q => q.owner !== player && isSoldier(q) && far(q, place) < 9 && canSee(player, q))) return 'Poblíž stojí nepřítel.';
    return null;
}

export function priceRefusal(player) {
    const p = S.players[player], wood = townWood(player);
    if (p.wood < wood) return `Osada stojí ${wood} dřeva, chybí ${Math.ceil(wood - p.wood)}.`;
    if (p.people < C.TOWN_PEOPLE) return `Na osadu je potřeba ${C.TOWN_PEOPLE} lidí.`;
    return null;
}

/** Pošle osadníky založit osadu. Vrací důvod, proč to nejde, nebo null. */
export function found(player, x, y) {
    const spot = nearestStandable(x, y, 1);
    if (Math.hypot(spot.x - x, spot.y - y) < 5) { x = spot.x; y = spot.y; }
    const refusal = placeRefusal(player, x, y) || priceRefusal(player);
    if (refusal) return refusal;
    const near = S.towns.filter(t => t.owner === player && t.linked).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 3);
    let best = null;
    for (const t of near) { const from = nearestStandable(t.x, t.y, 1), route = findRoute(from.x, from.y, x, y); if (!best || route.cost < best.route.cost) best = { from, route }; }
    if (!best || best.route.cost === Infinity) return 'Osadníci tam nemají kudy dojít.';
    const p = S.players[player], wood = townWood(player);
    p.wood -= wood; p.people -= C.TOWN_PEOPLE;
    S.wagons.push({ id: newId(), owner: player, x: best.from.x, y: best.from.y, tx: x, ty: y, points: best.route.points, wood, build: 0, facing: 1 });
    return null;
}

function updateWagons(dt) {
    for (const w of [...S.wagons]) {
        const gone = () => S.wagons.splice(S.wagons.indexOf(w), 1);
        const raider = S.squads.find(q => q.owner !== w.owner && !q.inTown && isSoldier(q) && far(q, w) < radiusOf(q) + 1.5);
        if (raider && !S.squads.some(q => q.owner === w.owner && isSoldier(q) && far(q, w) < 6)) {
            S.players[raider.owner].wood += w.wood / 2;
            say('robbed', w.owner, w.x, w.y, 'Soupeř přepadl osadníky', { by: raider.owner });
            gone(); continue;
        }
        const p = w.points[0], d = p ? Math.hypot(p.x - w.x, p.y - w.y) : 0;
        if (p && (d > 0.6 || w.points.length > 1)) {
            if (d < 0.6) { w.points.shift(); continue; }
            const pace = Math.min(d, C.WAGON_SPEED * dt);
            w.x += (p.x - w.x) / d * pace; w.y += (p.y - w.y) / d * pace;
            if (Math.abs(p.x - w.x) > 0.5) w.facing = p.x > w.x ? 1 : -1;
            continue;
        }
        if (w.build === 0) {
            const refusal = placeRefusal(w.owner, w.tx, w.ty, w);
            if (refusal) { S.players[w.owner].wood += w.wood; S.players[w.owner].people += C.TOWN_PEOPLE; say('back', w.owner, w.x, w.y, 'Osada tu nejde postavit: ' + refusal.toLowerCase()); gone(); continue; }
        }
        w.build += dt;
        if (w.build < C.BUILD_TIME) continue;
        gone();
        const town = addTown(w.owner, w.tx, w.ty);
        S.players[w.owner].founded = (S.players[w.owner].founded || 0) + 1;
        say('founded', w.owner, town.x, town.y, 'Nová osada stojí', { town });
    }
}

export function addTown(owner, x, y, isCastle = false) {
    const town = {
        id: newId(), owner, x: Math.round(x), y: Math.round(y), isCastle, reach: isCastle ? C.CASTLE_START : C.TOWN_START, militia: isCastle ? C.castleMilitia(S.year) : 2,
        craft: null, work: null, fort: false, guards: 0, linked: isCastle, isHungry: false, ringed: 0, supplies: C.SUPPLIES_NEW, land: 0, soil: null, cuts: 0, near: [], born: S.time, look: Math.floor(random() * 1e6), takeTime: 0
    };
    S.towns.push(town);
    S.hasNewTowns = true;
    if (owner >= 0) plantLand(town, isCastle ? 6 : 3);
    return town;
}

export function militiaMax(t) {
    const full = t.isCastle ? C.castleMilitia(S.year) : t.fort ? C.MILITIA_FORT : C.MILITIA[levelOf(t)];
    // Čerstvě dobytou osadu drží lidé dobyvatele, i když ještě není spojená s jeho hradem
    return Math.max(t.linked ? full : full / 2, S.time - (t.takenAt ?? -999) < C.SUPPLIES_TAKEN ? C.MILITIA_TAKEN : 0);
}
/** Kopiníci schovaní v osadě. Soupeř o nich neví, dokud ji nezačne dobývat. */
export const garrisonOf = (t) => t.guards > 0 ? S.squads.filter(q => q.inTown === t.id) : [];

function abandon(t, reason) {
    const from = t.owner;
    S.hasNewTowns = true;
    for (const q of garrisonOf(t)) leaveTown(q);
    t.owner = -1; t.reach = 0; t.militia = 0; t.craft = t.work = null; t.fort = false; t.linked = false; t.takeTime = 0; t.taker = -1; t.abandoned = S.time;
    if (reason) say('starved', from, t.x, t.y, reason, { town: t });
}

/** Osada přešla k novému pánovi. Spojení s jeho hradem teprve hledá, do té doby žije ze zásob. */
function handOver(t, by) {
    Object.assign(t, { owner: by, isCastle: false, isHungry: false, ringed: 0, militia: C.MILITIA_TAKEN, supplies: C.SUPPLIES_TAKEN, takenAt: S.time, linked: false, wasLinked: false, isCut: false, siegeBy: -1 });
    S.hasNewTowns = true;
}
function takeOver(t, by, how) {
    const from = t.owner, wasCastle = t.isCastle, by1 = S.players[by];
    handOver(t, by);
    t.craft = t.work = null; t.fort = false;
    t.reach = Math.max(C.TOWN_START, Math.min(C.TOWN_REACH, t.reach * 0.6));
    plantLand(t);
    by1[how] = (by1[how] || 0) + 1;
    say(how, by, t.x, t.y, how === 'conquered' ? 'Osada dobyta' : 'Opuštěná osada se přidala', { town: t, from, wasCastle });
    if (wasCastle) defeat(from, by, t);
}

/** Hráč přišel o hrad: oddíly se rozejdou a celou jeho říši, zem i osady s obory, převezme dobyvatel. */
export function defeat(player, by, castle) {
    const p = S.players[player], towns = S.towns.filter(t => t.owner === player);
    Object.assign(p, { out: true, beatenBy: by, queue: [], holds: 0 });
    S.players[by].castles = (S.players[by].castles || 0) + 1;
    say('defeat', player, castle.x, castle.y, `${p.name}: hrad padl`, { by, count: towns.length });
    if (!C.HEIR) towns.forEach(t => abandon(t));
    for (const q of [...S.squads]) if (q.owner === player) removeSquad(q);
    S.wagons = S.wagons.filter(w => w.owner !== player);
    if (!C.HEIR) return;
    for (let i = 0; i < land.length; i++) if (land[i] === player + 1) land[i] = by + 1;
    towns.forEach(t => handOver(t, by));
    linkLand();
}

/** Obklíčený hrad hladoví: ubývá domobrana a po ní posádka. Zlomí to vlastní vojsko, které přijde hradu na pomoc. */
function starve(t, dt) {
    const near = S.squads.filter(q => !q.inTown && isSoldier(q) && far(q, t) < C.RING_REACH), men = (isOwn) => near.reduce((n, q) => n + ((q.owner === t.owner) === isOwn ? q.units : 0), 0), foes = men(false);
    t.ringed = C.HUNGER && foes > C.RING_MEN && foes > men(true) * C.RING_OVER ? t.ringed + dt : 0;
    const was = t.isHungry;
    t.isHungry = t.ringed > C.RING_TIME;
    if (!t.isHungry) return;
    if (!was && S.time - (t.hungrySaid ?? -99) > 25) { t.hungrySaid = S.time; say('hungry', t.owner, t.x, t.y, 'Hrad je obklíčený a hladoví', { town: t, by: near.find(q => q.owner !== t.owner).owner }); }
    const hurt = C.HUNGER * dt, first = Math.min(t.militia, hurt), inside = garrisonOf(t);
    t.militia -= first;
    for (const q of inside) { q.units -= (hurt - first) / inside.length; if (q.units <= 0.5) loseGuard(q); }
}

/** Dobývání: kopiníci a jezdci těsně u osady, lučištníci i na dostřel. Jezdci k tomu drancují. */
function besiege(t, dt) {
    const power = new Map(), ring = [], archers = [];
    let load = 0;
    for (const q of S.squads) {
        if (q.owner === t.owner || q.inTown || !isSoldier(q) || q.contactN > 0) continue;
        const d = far(q, t), isAimed = q.order.type === 'siege' && q.order.id === t.id;
        if (q.kind === 'bow' && d < C.BOW_RANGE + 1 && !q.target && (isAimed || !q.isMoving)) archers.push(q);
        else if (d > C.SIEGE_REACH + radiusOf(q) * 0.5 || (q.isMoving && !isAimed)) continue;
        const isNear = d <= C.SIEGE_REACH + radiusOf(q) * 0.5;
        power.set(q.owner, (power.get(q.owner) || 0) + q.units * (isNear ? C.KINDS[q.kind].siege : C.SHOOT_TOWN));
        if (isNear) { ring.push(q); load += q.kind === 'horse' ? C.RIDER_RISK : 1; }
    }
    // Hrad a pevnost střílejí na každého, na koho dohlédnou
    if (t.fort || t.isCastle) {
        let target = null, best = C.FORT_RANGE + 1;
        for (const q of S.squads) { const d = far(q, t); if (q.owner !== t.owner && isSoldier(q) && d < best && canSee(t.owner, q)) { best = d; target = q; } }
        if (target) {
            target.units -= C.FORT_SHOT * (t.isCastle ? 1.6 : 1) * dt; target.shotAt = S.time;
            t.volley = (t.volley || 0) - dt;
            if (t.volley <= 0) { t.volley = 1.2; S.shots.push({ x: t.x, y: t.y - 1.5, tx: target.x, ty: target.y, n: 4, at: S.time, owner: t.owner }); }
        }
    }
    if (power.size === 0) {
        t.siegeBy = -1;
        if (t.isHungry) return;
        t.militia = Math.min(militiaMax(t), t.militia + C.MILITIA_HEAL * dt * (t.linked ? 1 : 0.4));
        return;
    }
    const [by, sum] = [...power].sort((a, b) => b[1] - a[1])[0], inside = garrisonOf(t), defenders = t.militia + inside.reduce((n, q) => n + q.units, 0);
    if (t.siegeBy !== by) { t.siegeBy = by; say('siege', t.owner, t.x, t.y, t.isCastle ? 'Soupeř útočí na tvůj hrad!' : 'Soupeř útočí na osadu', { town: t, by }); }
    for (const q of ring) {
        q.units -= C.SIEGE_LOSS * defenders * dt * (q.kind === 'horse' ? C.RIDER_RISK : 1) * (q.isTrained ? C.TRAINED : 1) / Math.max(1, load);
        q.sieging = S.time;
        if (q.kind === 'horse') plunder(t, q, dt);
    }
    for (const q of archers) {
        q.sieging = S.time; q.volley = (q.volley || 0) - dt;
        if (q.volley <= 0) { q.volley = 1.1; S.shots.push({ x: q.x, y: q.y, tx: t.x, ty: t.y, n: Math.ceil(q.units / 3), at: S.time, owner: q.owner }); }
    }
    // Nejdřív padá domobrana, pak posádka, která se kryje za ploty
    let hurt = C.SIEGE_RATE * sum * dt;
    const first = Math.min(t.militia, hurt);
    t.militia -= first; hurt -= first;
    for (const q of inside) { q.units -= hurt * C.GARRISON_LOSS * (q.isTrained ? C.TRAINED : 1) / inside.length; if (q.units <= 0.5) loseGuard(q); }
    if (t.militia <= 0 && ring.length > 0 && !inside.some(q => q.units > 0.5)) takeOver(t, ring.find(q => q.owner === by) ? by : ring[0].owner, 'conquered');
}
function loseGuard(q) {
    say('fallen', q.owner, q.x, q.y, 'Posádka padla', { squad: q });
    S.players[q.owner].lost = (S.players[q.owner].lost || 0) + 1;
    removeSquad(q);
}
/** Jezdci berou z osady, co unesou, a odříznuté osadě tak rychleji dojdou zásoby. */
function plunder(t, q, dt) {
    const from = S.players[t.owner], to = S.players[q.owner];
    for (const [k, each] of Object.entries(C.LOOT)) { const take = Math.min(from[k], each * q.units * dt); from[k] -= take; to[k] += take; if (k === 'wood') to.loot = (to.loot || 0) + take; }
    if (!t.linked) t.supplies -= 2 * dt;
    if (S.time - (t.plundered ?? -99) > 20) say('plunder', t.owner, t.x, t.y, 'Jezdci drancují osadu', { town: t, by: q.owner });
    t.plundered = S.time;
}

export function updateTowns(dt) {
    updateWagons(dt);
    for (const t of S.towns) t.guards = 0;
    for (const q of S.squads) if (q.inTown) byId(S.towns, q.inTown).guards++;
    for (const t of S.towns) {
        if (t.owner < 0) {
            // Opuštěná osada připadne tomu, čí země ji pohltí, nebo čí oddíl k ní první dojde
            const around = land[at(t.x, t.y)] - 1, visitor = S.squads.find(q => isSoldier(q) && !q.inTown && q.contactN === 0 && far(q, t) < C.SIEGE_REACH);
            const who = visitor ? visitor.owner : around;
            if (who < 0 || S.players[who].out) { t.takeTime = 0; continue; }
            if (t.taker !== who) { t.taker = who; t.takeTime = 0; }
            t.takeTime += dt;
            if (t.takeTime >= C.TAKE_TIME) takeOver(t, who, 'joined');
            continue;
        }
        if (t.isCastle) starve(t, dt);
        besiege(t, dt);
        if (t.owner < 0) continue;
        if (t.work && t.siegeBy < 0) {
            t.work.left -= dt;
            if (t.work.left <= 0) { t.craft = t.work.kind; t.work = null; t.fort = t.craft === 'fort'; if (t.fort) t.militia += 6; say('craft', t.owner, t.x, t.y, '', { town: t, craft: t.craft }); }
        }
        const full = t.isCastle ? C.CASTLE_REACH : C.TOWN_REACH;
        const grows = () => { if (!S.winter && !(t.siegeBy >= 0) && t.reach < full) t.reach = Math.min(full, t.reach + C.TOWN_GROWTH * (t.isCastle ? 1.6 : 1) * dt); };
        if (t.linked) {
            t.wasLinked = true; t.isCut = false;
            if (t.supplies < C.SUPPLIES) t.supplies += dt;
            grows();
        } else {
            // Odříznutá osada žije ze zásob. Když dojdou, země se jí stahuje, až zpustne úplně.
            if (!t.isCut && t.wasLinked) { t.isCut = true; say('cut', t.owner, t.x, t.y, 'Osada je odříznutá od hradu', { town: t }); }
            t.supplies -= isFed(t.owner, t) ? dt / C.GRANARY_SUPPLIES : dt;
            if (t.supplies > 0) { if (!t.wasLinked) grows(); }
            else if (C.CUT) t.reach -= C.CUT_SHRINK * dt;
            if (t.reach <= C.CUT_FALL) { S.players[t.owner].starved = (S.players[t.owner].starved || 0) + 1; abandon(t, 'Odříznutá osada zpustla'); }
        }
    }
    // Opuštěná místa, o která nikdo nestojí, časem zarostou
    S.towns = S.towns.filter(t => t.owner >= 0 || S.time - t.abandoned < 120);
}
