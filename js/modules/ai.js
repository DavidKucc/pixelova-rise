// js/modules/ai.js
// Počítačový soupeř (v236). Hraje podle stejných pravidel jako člověk: vidí jen odkrytou mapu,
// platí stejné ceny a nemá žádný skrytý příjem. Rozhoduje se jednou za 3 sekundy.
console.log('[AI] ai.js loaded v=240');

import { gameState } from './state.js?v=240';
import { launchExpedition, redirectExpedition, splitExpedition, toggleHold, captureStructure, buyUnits, foeNextTo } from './game.js?v=240';
import { affordableRecruits, recruitCost, armySize, supplyLimit } from './supply.js?v=240';
import * as C from './config.js?v=240';
import * as G from './grid.js?v=240';
import { armyRadius, isArmyNear } from './armies.js?v=240';
import { findBase, allSites, structurePrice } from './match.js?v=240';
import { battleWorth, isHiddenFrom } from './combat.js?v=240';
import { distancesFrom, isOpenLine, isRockBetween, nearestStandable } from './paths.js?v=240';
import { guardsOf } from './guards.js?v=240';
import { knownVeins } from './vein.js?v=240';

const MAX_ARMIES = 8;
const ALARM_RANGE = 45;            // jak blízko základny začne nepřítel vadit
const PINCER_RANGE = 60;           // z jaké dálky se armády domluví na kleštích
const PINCER_ANGLE = 110 * Math.PI / 180;
const PINCER_TIME = 60;            // déle kleště nesvírá, soupeř mezitím nejspíš odešel
const BRACE_RANGE = 22;            // od jaké mezery čeká na blížícího se soupeře zakopaný
const BRACE_TIME = 12;             // jak dlouho na něj počká, než půjde dál po svém
const GUARD_MARGIN = 1.4;          // s jakou převahou jde na strážce

export function runAIDecision(playerId) {
    const me = gameState.players[playerId];
    const base = findBase(playerId);
    if (!me || me.defeated || !base || gameState.matchOver) return;

    // Každý soupeř je jinak odvážný a jindy zaútočí poprvé, ať zápasy nejsou stejné
    if (!me.mind) {
        me.mind = { boldness: 0.85 + Math.random() * 0.5, strikeFrom: C.BASE_SIEGE_FROM - 30 + Math.random() * 200, lurks: Math.random() < 0.5, pincers: [], seen: new Map() };
    }

    const view = lookAround(playerId, me, base);
    defendBase(playerId, view);
    spendGold(playerId, view);
    runPincers(playerId, view);
    commandArmies(playerId, view);
    // Podle minulé polohy příště pozná, kdo se k němu blíží
    me.mind.seen = new Map(view.enemies.map(e => [e, { x: e.x, y: e.y }]));
    sendNewArmies(playerId, view);
}

// --- CO POČÍTAČ VIDÍ ---
// Síla armád v okolí. Zakopaná nebo lesem krytá armáda vydá za víc vojáků, než kolik jich má
// (je to na ní vidět). Kdo je za hřebenem, ten se nepočítá.
function strengthNear(armies, x, y, range) {
    return armies.reduce((sum, e) => sum + (Math.hypot(e.x - x, e.y - y) - armyRadius(e) <= range && !isRockBetween(e.x, e.y, x, y) ? battleWorth(e) : 0), 0);
}

function lookAround(playerId, me, base) {
    const enemies = [], rivals = [];
    for (const otherId in gameState.players) {
        const other = gameState.players[otherId];
        if (otherId === playerId || other.defeated) continue;
        rivals.push(other);
        other.activeExpeditions.forEach(e => {
            if (e.x !== undefined && G.isVisible(G.cellOf(e.x), G.cellOf(e.y), playerId) && !isHiddenFrom(e, playerId)) enemies.push(e);
        });
    }
    const mines = [], villages = [], libraries = [];
    gameState.structures.forEach(s => {
        if (s.ownerId === playerId || !G.isStructureVisible(s, playerId)) return;
        if (s.type.includes('mine')) mines.push(s);
        else if (s.ownerId) return; // cizí vesnici ani knihovnu nejde koupit
        else if (s.type.includes('village')) { if (!s.data.drafted) villages.push(s); }
        else if (s.type.includes('library')) libraries.push(s);
    });

    const armies = me.activeExpeditions.filter(e => !e.garrison && e.x !== undefined);
    const garrison = me.activeExpeditions.filter(e => e.garrison).reduce((sum, e) => sum + e.unitsLeft, 0);
    const home = G.centreOf(base);
    return {
        me, home, enemies, rivals, mines, villages, libraries, armies,
        atHome: me.units + garrison,
        total: me.units + garrison + armies.reduce((sum, e) => sum + e.unitsLeft, 0),
        threat: strengthNear(enemies, home.x, home.y, ALARM_RANGE)
    };
}

// --- OBRANA ---
// Když posádka na útočníka nestačí, vrátí se domů nejbližší armády
function defendBase(playerId, view) {
    view.alarm = view.threat > 0 && gameState.matchTime > C.BASE_SIEGE_FROM - 30;
    if (!view.alarm) return;
    let missing = view.threat * 1.3 - view.atHome;
    const distance = (e) => Math.hypot(e.x - view.home.x, e.y - view.home.y);
    view.armies.slice().sort((a, b) => distance(a) - distance(b)).forEach(e => {
        if (missing <= 0 || distance(e) > 160) return;
        missing -= e.unitsLeft;
        giveOrder(playerId, e, { kind: 'home', key: 'home', ...view.home });
    });
}

// --- UTRÁCENÍ ---
function spendGold(playerId, view) {
    const { me } = view;
    // Na další důl si nechá stranou, ostatní zlato hned utratí za vojáky
    const prices = view.mines.map(m => structurePrice(playerId, m));
    const saved = view.alarm || prices.length === 0 ? 0 : Math.min(...prices);

    // Vesnice dá vojáky levněji než nábor
    // (jednu za rozhodnutí, víc by ani člověk nestíhal klikat)
    if (view.villages.length > 0) {
        const village = view.villages[0], price = structurePrice(playerId, village);
        if (me.gold - saved >= price && price < recruitCost(me, village.data.unit_bonus)) captureStructure(playerId, village.id);
    }
    if (me.gold > 1500 && view.libraries.length > 0) captureStructure(playerId, view.libraries[0].id);

    const recruits = affordableRecruits(me, me.gold - saved);
    if (recruits > 0) buyUnits(playerId, recruits);
}

// --- ROZKAZY ---
function giveOrder(playerId, exp, target) {
    target = { ...target, ...nearestStandable(target.x, target.y) };
    const sameWay = exp.order?.key === target.key && exp.targetX === target.x && exp.targetY === target.y;
    exp.order = target;
    if (sameWay && (!exp.isHolding || exp.arrived)) return;
    redirectExpedition(playerId, exp.id, target.x, target.y);
}

// Kdo má zůstat na místě, ten se zakope
function digIn(playerId, exp) {
    if (exp.arrived && !exp.isHolding && exp.contactN === 0 && !foeNextTo(exp)) toggleHold(playerId, exp.id);
}

// Míří podobně silný soupeř rovnou na nás? Pak je lepší počkat na něj zakopaný než mu běžet vstříc.
function braces(playerId, view, exp) {
    const now = gameState.matchTime, { mind } = view.me;
    if (exp.contactN > 0) return exp.isHolding; // zakopaný se během boje z místa nezvedá
    if (exp.blocked) return false;
    const coming = view.enemies.some(e => {
        const before = mind.seen.get(e);
        const dist = Math.hypot(e.x - exp.x, e.y - exp.y);
        if (!before || dist - armyRadius(e) - armyRadius(exp) > BRACE_RANGE || e.unitsLeft < exp.unitsLeft * 0.85) return false;
        const walked = Math.hypot(e.x - before.x, e.y - before.y);
        return walked > 2 && !isRockBetween(e.x, e.y, exp.x, exp.y) && Math.hypot(before.x - exp.x, before.y - exp.y) - dist > 0.9 * walked;
    });
    if (exp.braceUntil > now) return exp.isHolding;
    if (!coming || exp.braceUntil > now - 25) return false; // dvě armády na sebe nečekají donekonečna
    exp.braceUntil = now + BRACE_TIME;
    if (!exp.isHolding) toggleHold(playerId, exp.id);
    return true;
}

// --- KLEŠTĚ (v237) ---
// Útok z boku bere soupeři o polovinu víc vojáků. Dvě armády (nebo dvě půlky jedné) ho proto
// nejdřív obejdou a udeří až ve chvíli, kdy stojí každá na jiné straně.
function runPincers(playerId, view) {
    const { me, armies, enemies } = view, now = gameState.matchTime;
    const pincers = me.mind.pincers = me.mind.pincers.filter(p => now < p.until && enemies.includes(p.victim)
        && armies.includes(p.main) && armies.includes(p.side)
        && (p.main.unitsLeft + p.side.unitsLeft) * me.mind.boldness > strengthNear(enemies, p.victim.x, p.victim.y, 12) * 0.7);

    const busy = new Set(pincers.flatMap(p => [p.main, p.side, p.victim]));
    const canJoin = (e) => !busy.has(e) && e.unitsLeft >= 12 && e.order?.kind !== 'base'
        && !(e.order?.kind === 'home' && view.alarm);
    enemies.forEach(victim => {
        if (pincers.length >= 2 || busy.has(victim) || victim.unitsLeft < 15) return;
        const distance = (e) => Math.hypot(e.x - victim.x, e.y - victim.y);
        const near = armies.filter(e => canJoin(e) && distance(e) < PINCER_RANGE && isOpenLine(e.x, e.y, victim.x, victim.y))
            .sort((a, b) => b.unitsLeft - a.unitsLeft);
        if (near.length === 0 || !canGoAround(victim, near[0])) return;
        const worth = strengthNear(enemies, victim.x, victim.y, 12);
        const [main, second] = near;
        if (main.unitsLeft > worth * 2.5) return; // na slabého není potřeba nic vymýšlet

        // Dvě armády, nebo jedna rozdělená napůl. Druhá musí mít aspoň třetinu síly soupeře.
        const pairUnits = second && second.unitsLeft > victim.unitsLeft * C.FLANK_FULL_SHARE ? main.unitsLeft + second.unitsLeft : 0;
        if (pairUnits * me.mind.boldness > worth * 0.95) {
            pincers.push({ victim, main, side: second, until: now + PINCER_TIME });
        } else if (main.unitsLeft * me.mind.boldness > worth * 0.95 && main.contactN === 0 && armies.length < MAX_ARMIES + 2) {
            const before = me.activeExpeditions.length;
            splitExpedition(playerId, main.id, G.cellOf(main.x), G.cellOf(main.y), 50);
            const half = me.activeExpeditions[before];
            if (!half) return;
            armies.push(half);
            pincers.push({ victim, main, side: half, until: now + PINCER_TIME });
        } else return;
        const latest = pincers[pincers.length - 1];
        busy.add(victim).add(latest.main).add(latest.side);
    });
    pincers.forEach(p => squeeze(playerId, p));
}

// Obejít jde jen toho, kdo nemá záda krytá horami nebo krajem mapy
function canGoAround(victim, main) {
    const from = Math.atan2(main.y - victim.y, main.x - victim.x), r = 2 * armyRadius(victim) + 14;
    return [PINCER_ANGLE, -PINCER_ANGLE].some(side => {
        const x = victim.x + Math.cos(from + side) * r, y = victim.y + Math.sin(from + side) * r;
        return G.inBounds(x, y) && isOpenLine(victim.x, victim.y, x, y);
    });
}

function squeeze(playerId, p) {
    const { victim, main, side } = p;
    const angleOf = (e) => Math.atan2(e.y - victim.y, e.x - victim.x);
    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // úhel do rozsahu -180° až 180°
    const gap = (e) => Math.hypot(e.x - victim.x, e.y - victim.y) - armyRadius(victim) - armyRadius(e);
    const apart = turn(angleOf(side) - angleOf(main));
    if (main.contactN > 0 || side.contactN > 0 || (Math.abs(apart) > PINCER_ANGLE * 0.85 && gap(main) < 16 && gap(side) < 16)) p.strike = true;

    const goTo = (e, angle, room) => {
        const r = armyRadius(victim) + armyRadius(e) + room;
        const x = Math.max(4, Math.min(C.GRID_SIZE - 5, G.cellOf(victim.x + Math.cos(angle) * r)));
        const y = Math.max(4, Math.min(C.GRID_SIZE - 5, G.cellOf(victim.y + Math.sin(angle) * r)));
        giveOrder(playerId, e, { kind: 'pincer', key: 'pincer' + victim.id, x, y });
    };
    if (p.strike) {
        [main, side].forEach(e => giveOrder(playerId, e, { kind: 'pincer', key: 'pincer' + victim.id, x: G.cellOf(victim.x), y: G.cellOf(victim.y) }));
        return;
    }
    // Hlavní armáda čeká před soupeřem, druhá ho po částech obchází, aby do něj cestou nenarazila
    if (gap(main) > 14) goTo(main, angleOf(main), 10);
    const wanted = angleOf(main) + (apart >= 0 ? PINCER_ANGLE : -PINCER_ANGLE);
    const rest = turn(wanted - angleOf(side));
    goTo(side, angleOf(side) + Math.max(-0.9, Math.min(0.9, rest)), 10);
}

// Před přesilou počítač neustupuje (v240). Než se oddíl vrátil, přišel o místo i o čas: bez ústupu
// vyhrával 66 % zápasů proti počítači, který ustupoval, a líp se bránil i jedné velké armádě.
function commandArmies(playerId, view) {
    const { me, armies, home } = view;
    const now = gameState.matchTime;

    armies.forEach(exp => {
        const kind = exp.order?.kind;
        if (kind === 'home' && view.alarm) return;
        if (me.mind.pincers.some(p => p.main === exp || p.side === exp)) return;

        if (braces(playerId, view, exp)) return;

        // Zbytek rozbitého oddílu jde domů do zásoby
        if (exp.unitsLeft < 8 && now > 120) {
            giveOrder(playerId, exp, { kind: 'home', key: 'home', ...home });
            return;
        }

        if (exp.blocked && exp.order) {
            // Zastavila ji překážka: tenhle cíl chvíli nezkoušet
            exp.avoid = exp.order.key;
            exp.avoidUntil = now + 25;
        } else if (kind === 'base') {
            attackBase(playerId, view, exp);
            return;
        } else if (isStillGoing(playerId, exp)) {
            digIn(playerId, exp);
            return;
        }

        const target = chooseTarget(playerId, view, exp.x, exp.y, exp.unitsLeft, exp);
        if (target) giveOrder(playerId, exp, target);
        digIn(playerId, exp);
    });
}

// U základny jde nejdřív po obráncích, potom ji drží. Chodí jedním proudem: rozdělený útok
// prohrával, posádka stihla porazit každou půlku zvlášť (změřeno na 48 zápasech).
function attackBase(playerId, view, exp) {
    const { order } = exp;
    const target = nearest(view.enemies.filter(e => Math.hypot(e.x - order.baseX, e.y - order.baseY) < 25), exp);
    // Kdo už u základny stojí zakopaný, počká, až obránci přijdou k němu
    const waits = target && exp.dug > 0.15 && Math.hypot(target.x - order.baseX, target.y - order.baseY) > 10;
    if (waits) return;
    const goal = target ? { x: G.cellOf(target.x), y: G.cellOf(target.y) } : { x: order.baseX, y: order.baseY };
    giveOrder(playerId, exp, { ...order, ...goal });
    if (!target) digIn(playerId, exp);
}

function nearest(list, from) {
    let best = null, bestDist = Infinity;
    list.forEach(e => {
        const d = Math.hypot(e.x - from.x, e.y - from.y);
        if (d < bestDist) { bestDist = d; best = e; }
    });
    return best;
}

// Má rozkaz ještě smysl, nebo je čas na nový?
function isStillGoing(playerId, exp) {
    const order = exp.order;
    if (!order || order.kind === 'hunt' || order.kind === 'guard') return false;
    if (order.kind === 'mine' || order.kind === 'site') {
        const struct = gameState.structures.get(order.key);
        return struct.ownerId !== playerId; // důl čeká na zlato, místo na obsazení
    }
    if (order.kind === 'vein') return knownVeins().includes(order.vein);
    return !exp.arrived;
}

/**
 * Vybere armádě nejlepší cíl: užitek vydělený vzdáleností, s ohledem na nepřátele u cíle.
 * reserve = kolik vojáků by nová armáda mohla mít nejvýš, kdyby šla na strážce.
 */
function chooseTarget(playerId, view, x, y, units, exp = null, reserve = units) {
    const { me, armies, enemies } = view;
    const now = gameState.matchTime;
    const wayTo = distancesFrom(x, y, units); // v238: kolik je to opravdu cesty kolem hor
    const isHungry = armySize(me) > supplyLimit(me) * 0.9;
    let best = null, bestScore = 0;
    const consider = (target, value, guards = 0, post = null) => {
        if (exp && exp.avoid === target.key && exp.avoidUntil > now) return;
        if (post) {
            // Na strážce jde jen s převahou, po malých kouscích by u nich padla celá armáda
            target.need = forceAgainst(post);
            if (reserve < target.need) return;
        }
        // Trocha náhody: mezi stejně dobrými cíli by jinak vyhrával vždy první v seznamu
        let score = value / (wayTo(target.x, target.y) + 25) * (1 + 0.1 * Math.random());
        if (guards * 1.1 > units * me.mind.boldness) score *= 0.1;
        if (score > bestScore) { bestScore = score; best = target; }
    };
    const taken = (key) => armies.some(e => e !== exp && e.order?.key === key);

    // Krystalová místa: čím blíž začátku bodování, tím důležitější
    const siteValue = 60 + 90 * Math.min(1, now / C.MATCH_POINTS_FROM);
    allSites().forEach(site => {
        const m = G.centreOf(site);
        const guards = strengthNear(enemies, m.x, m.y, 14);
        if (site.ownerId !== playerId) {
            if (!taken(site.id) || guards > 0) consider({ kind: 'site', key: site.id, ...m }, siteValue, guards, guardsOf(site));
        } else if (!armies.some(e => e !== exp && (e.order?.key === 'guard' + site.id || isArmyNear(e, site)))) {
            // Místo hlídá buď přímo u něj, nebo číhá v nejbližším lese, kde ho soupeř nevidí
            const lair = me.mind.lurks ? forestNear(m, units) : null;
            consider({ kind: 'guard', key: 'guard' + site.id, ...(lair || m) }, 30, guards);
        }
    });

    // Doly, na které bude mít zlato, než k nim armáda dojde
    view.mines.forEach(mine => {
        if (taken(mine.id)) return;
        const m = G.centreOf(mine);
        const eta = wayTo(m.x, m.y) / C.EXPEDITION_SPEED;
        if (me.gold + me.income * eta < structurePrice(playerId, mine)) return;
        consider({ kind: 'mine', key: mine.id, ...m }, mine.data.rich ? 120 : 75, strengthNear(enemies, m.x, m.y, 10), guardsOf(mine));
    });

    // Ohlášené zlaté žíly: dorazit krátce před otevřením, nebo dokud je v nich dost zlata
    knownVeins().forEach(vein => {
        const key = 'vein' + vein.x + ',' + vein.y;
        const arrival = now + wayTo(vein.x, vein.y) / C.EXPEDITION_SPEED;
        if (taken(key) || arrival < vein.opensAt - 30 || arrival > vein.closesAt - 20) return;
        consider({ kind: 'vein', key, x: vein.x, y: vein.y, vein }, 130, strengthNear(enemies, vein.x, vein.y, 14));
    });

    // Slabší armáda nablízku
    enemies.forEach(e => {
        if (e.unitsLeft * 1.2 > units || Math.hypot(e.x - x, e.y - y) > 50 || wayTo(e.x, e.y) > 80) return;
        consider({ kind: 'hunt', key: 'hunt' + e.id, x: G.cellOf(e.x), y: G.cellOf(e.y) }, 60, strengthNear(enemies, e.x, e.y, 12));
    });

    // Průzkum: nejbližší z několika náhodných neodkrytých míst
    for (let i = 0; i < 12; i++) {
        const sx = 5 + Math.floor(Math.random() * (C.GRID_SIZE - 10)), sy = 5 + Math.floor(Math.random() * (C.GRID_SIZE - 10));
        if (!G.isVisible(sx, sy, playerId)) consider({ kind: 'scout', key: 'scout', x: sx, y: sy }, 25);
        // Když vojáky neuživí, jde obarvit další kus mapy
        else if (isHungry && units >= C.LAND_MIN_UNITS && G.land[sy * G.N + sx] !== G.playerCode(playerId)) {
            consider({ kind: 'paint', key: 'paint', x: sx, y: sy }, 35, strengthNear(enemies, sx, sy, 14));
        }
    }
    return best;
}

// Nejbližší místo v lese, kam se u bodu vejde celá armáda, nebo null
function forestNear(point, units) {
    const r = armyRadius({ unitsLeft: units }) + 1;
    const first = Math.floor(Math.random() * 16); // od pevného směru by jeden číhal vždy před místem a druhý za ním
    for (let dist = C.SITE_CLEAR_RADIUS + r; dist <= 34; dist += 4) {
        for (let a = first; a < first + 16; a++) {
            const x = G.cellOf(point.x + Math.cos(a * Math.PI / 8) * dist), y = G.cellOf(point.y + Math.sin(a * Math.PI / 8) * dist);
            let inside = 0;
            for (let k = 0; k < 13; k++) {
                const px = Math.round(x + (k === 0 ? 0 : Math.cos(k) * r * (k % 2 ? 1 : 0.6))), py = Math.round(y + (k === 0 ? 0 : Math.sin(k) * r * (k % 2 ? 1 : 0.6)));
                if (G.inBounds(px, py) && G.terrain[py * G.N + px] === G.TERRAIN_FOREST) inside++;
            }
            if (inside >= 12 && isOpenLine(x, y, point.x, point.y)) return { x, y };
        }
    }
    return null;
}

// --- NOVÉ ARMÁDY ---
function forceAgainst(post) {
    return Math.ceil(battleWorth(post) * GUARD_MARGIN);
}

// Nejbližší krystalové místo, které ještě drží strážci a nikdo na ně nejde
function nextGuardedSite(playerId, view) {
    const wayTo = distancesFrom(view.home.x, view.home.y, 50);
    return allSites().filter(s => guardsOf(s) && !view.armies.some(e => e.order?.key === s.id)).map(s => {
        const m = G.centreOf(s);
        return { kind: 'site', key: s.id, ...m, need: forceAgainst(guardsOf(s)), way: wayTo(m.x, m.y) * (1 + 0.1 * Math.random()) };
    }).sort((a, b) => a.way - b.way)[0];
}

function sendNewArmies(playerId, view) {
    const { me, total } = view;
    if (view.alarm) return; // všichni doma brání

    // Než jde základny dobývat, není proč nechávat doma posádku
    // Soupeř má za chvíli vyhráno na body: zbývá vsadit všechno na jeho základnu
    const leader = view.rivals.reduce((a, b) => (b.points > a.points ? b : a), view.rivals[0]);
    const desperate = !!leader && leader.points > C.MATCH_POINTS_TO_WIN * 0.65 && leader.points > me.points * 1.15;
    const guard = gameState.matchTime < C.BASE_SIEGE_FROM - 30 ? 0 : Math.max(5, Math.round(total * (desperate ? 0.1 : 0.2)));
    let free = Math.floor(me.units - guard);
    let count = view.armies.length;

    // Velký útok na základnu, když se doma nahromadí dost vojáků
    if (gameState.matchTime > me.mind.strikeFrom && free >= 40) {
        const targets = view.rivals.map(rival => {
            const m = G.centreOf(findBase(rival.id));
            // Kolik má soupeř doma, není vidět. Počítá s tím, že je celkově stejně silný,
            // takže malý útok nemá smysl: buď velkou silou, nebo vůbec.
            const expected = Math.max(strengthNear(view.enemies, m.x, m.y, 40) * 1.3, total * 0.5);
            const needed = expected * (desperate ? 0.7 : 1) / me.mind.boldness;
            return { rival, m, needed, luck: Math.random() };
        }).sort((a, b) => (a.needed - b.needed) || (a.luck - b.luck));
        if (targets.length > 0 && free >= targets[0].needed) {
            const { rival, m } = targets[0];
            launch(playerId, { kind: 'base', key: 'base' + rival.id, ...m, baseX: m.x, baseY: m.y }, free);
            return;
        }
    }

    // Na strážce je potřeba jeden větší oddíl. Jakmile má pár armád venku, šetří si vojáky na něj.
    const fort = count >= 4 ? nextGuardedSite(playerId, view) : null;
    if (fort) {
        if (free < fort.need) return;
        const exp = launch(playerId, fort, Math.max(fort.need, Math.round(free * 0.4)));
        if (!exp) return;
        view.armies.push(exp);
        free = Math.floor(me.units - guard);
        count++;
    }

    // Čím víc vojáků doma čeká, tím větší oddíly vyrážejí
    const squad = Math.max(8, Math.round(total * 0.12), Math.round(free * 0.4));
    for (let i = 0; i < 2 && count < MAX_ARMIES && free >= squad; i++) {
        const target = chooseTarget(playerId, view, view.home.x, view.home.y, squad, null, free);
        if (!target) return;
        const units = Math.max(squad, target.need || 0);
        const exp = launch(playerId, target, units);
        if (!exp) return;
        view.armies.push(exp);
        free -= units;
        count++;
    }
}

function launch(playerId, target, units) {
    const me = gameState.players[playerId];
    const before = me.activeExpeditions.length;
    launchExpedition(playerId, target.x, target.y, units);
    const exp = me.activeExpeditions[before];
    if (exp) exp.order = target;
    return exp;
}
