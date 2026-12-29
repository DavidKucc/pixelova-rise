// Zápas: začátek, krok po desetině sekundy, roční období a konec.
import * as C from './config.js';
import { S, setSeed, say, far } from './state.js';
import { N, freeze, land, linked, terrain, WATER, solid, at } from './map.js';
import { generate } from './generate.js';
import { preparePaths, useSeason, nearestStandable } from './paths.js';
import { prepareLand, updateZones, growLand, linkLand, findWeakSpots } from './land.js';
import { resetSquads, createSquad, stepSquads, interrupt, resumeOrders } from './squads.js';
import { stepCombat } from './combat.js';
import { addTown, updateTowns } from './towns.js';
import { updatePeople } from './people.js';
import { updatePlaces, spreadRumour, openTreasure, updateTreasure } from './places.js';
import { updateMarkets } from './crafts.js';
import { updateVision, explored, nextToExplore, knowsAll } from './vision.js';
import { think, prepareAI } from './ai.js';

let tick = 0;

/** players: [{ name, isAI, ...nastavení počítače }]. isEndless = hraje se, dokud nezbude jeden hrad. luck = jiná náhoda na stejné mapě (jen na měření). */
export function startGame({ seed = 1, luck = 0, players, isEndless = false }) {
    setSeed(seed);
    Object.assign(S, { time: 0, over: null, seed, isEndless, winter: false, year: 1, untilChange: C.SUMMER, towns: [], squads: [], wagons: [], shots: [], events: [], treasure: null, oldTreasures: [] });
    tick = 0;
    land.fill(0); linked.fill(0); explored.fill(0);
    resetSquads();
    S.players = players.map((p, id) => ({ id, color: C.COLORS[id], name: C.NAMES[id], ...C.START, land: 0, share: 0, queue: [], rally: null, holds: 0, out: false, ...p }));
    const { name, homes, finds, places } = generate(players.length);
    Object.assign(S, { region: name, homes, finds, places: places.map(p => ({ ...p, owner: -1 })) });
    if (luck) setSeed(seed * 97 + luck);
    freeze(false); preparePaths(); prepareLand();
    for (const p of S.players) {
        const { x, y } = homes[p.id], inward = x < N / 2 ? 1 : -1, down = y < N / 2 ? 1 : -1;
        addTown(p.id, x, y, true);
        createSquad(p.id, 'spear', x + 9 * inward, y + 3 * down);
        createSquad(p.id, 'spear', x + 3 * inward, y + 9 * down);
        createSquad(p.id, 'scout', x + 8 * inward, y + 8 * down).order = { type: 'explore' };
        if (p.isAI) prepareAI(p);
    }
    updateZones();
    for (let k = 0; k < 24; k++) growLand();
    linkLand(); updateVision(); findWeakSpots();
}

function changeSeason() {
    S.winter = !S.winter;
    S.untilChange = S.winter ? C.WINTER : C.SUMMER;
    if (!S.winter) S.year++;
    freeze(S.winter); useSeason(S.winter);
    for (const q of S.squads) { q.route = null; q.avoid = null; }
    for (const w of S.wagons) if (!S.winter && solid[at(w.x, w.y)]) Object.assign(w, nearestStandable(w.x, w.y, 1));
    if (S.winter) {
        say('winter', -1, 0, 0, 'Přišla zima: led unese vojáky, les neschová a v cizině mrzne');
        S.treasure = null;
        if (S.isEndless || S.year < C.YEARS) spreadRumour(); // po poslední zimě už hra končí
    } else {
        // Koho led nepustil včas, ten přijde o půlku lidí
        for (const q of S.squads) if (solid[at(q.x, q.y)]) { q.units /= 2; Object.assign(q, nearestStandable(q.x, q.y, 1)); say('drowned', q.owner, q.x, q.y, 'Pod oddílem praskl led', { squad: q }); }
        for (const q of S.squads) if (q.later) resumeOrders(q); // kdo sešel z ledu, pokračuje po souši
        say('spring', -1, 0, 0, `Led roztál, začíná ${S.year}. rok`);
        openTreasure();
    }
}

// Než led povolí, oddíly z něj samy sejdou. Kdo na něm bojuje, nestihne to.
function leaveIce() {
    for (const q of S.squads) {
        if (terrain[at(q.x, q.y)] !== WATER || q.contactN > 0 || q.fleesIce || q.inTown) continue;
        useSeason(false);
        const goal = q.order.x !== undefined ? q.order : q, a = nearestStandable(q.x, q.y, 1), b = nearestStandable(q.x + (goal.x - q.x) * 0.3, q.y + (goal.y - q.y) * 0.3, 1);
        useSeason(true);
        const spot = Math.hypot(b.x - q.x, b.y - q.y) < 12 ? b : a;
        interrupt(q, { type: 'move', x: spot.x, y: spot.y });
        q.fleesIce = true;
    }
}

function explore() {
    for (const q of S.squads) {
        if (q.order.type !== 'explore' || q.contactN > 0) continue;
        const { goal } = q, isStuck = goal && (q.noWay || far(q, goal) <= 5);
        if (!isStuck && S.time < q.goalUntil) continue;
        q.avoid ??= new Set();
        if (isStuck && !(explored[goal.node] & (1 << q.owner))) q.avoid.add(goal.node); // nevede tam cesta, nebo došel, ale nedohlédne tam
        const next = nextToExplore(q);
        q.goal = next && { ...nearestStandable(next.x, next.y, 1), node: next.node };
        q.goalUntil = S.time + (next ? 25 : 6); q.noWay = false; q.route = null; // když teď není kam, za chvíli to zkusí znovu, v zimě třeba povede cesta po ledu
        if (next) q.guarding = { type: 'move', x: q.goal.x, y: q.goal.y };
        else if (knowsAll(q.owner)) q.order = { type: 'idle' };
    }
}

/** Jaký díl země stačí k výhře. Čím míň hráčů zbývá, tím větší, takže pád jednoho hradu zápas hned neukončí. */
export const winShare = () => C.WIN_SHARE[S.players.filter(p => !p.out).length] || C.WIN_SHARE[2];
function checkEnd() {
    const alive = S.players.filter(p => !p.out);
    if (alive.length === 1) return finish(alive[0], 'castle');
    if (S.isEndless) return;
    const need = winShare(), best = [...alive].sort((a, b) => b.share - a.share);
    for (const p of alive) {
        p.holds = p.share >= need ? p.holds + 1 : 0;
        if (p.holds === 1) say('holding', p.id, 0, 0, `${p.name} drží ${Math.round(need * 100)} % země`);
    }
    if (best[0].holds >= C.WIN_HOLD) return finish(best[0], 'land');
    if (S.year > C.YEARS) return finish(best[0], 'time');
}

export function finish(winner, reason) {
    S.over = { winner: winner.id, reason, time: S.time, shares: S.players.map(p => p.share) };
    say('over', winner.id, 0, 0, `${winner.name} vyhráli`);
}

/** Jeden krok hry, desetina sekundy. */
export function step() {
    if (S.over) return;
    const dt = C.DT;
    tick++;
    S.time = tick * dt;
    S.untilChange -= dt;
    if (S.untilChange <= 0) changeSeason();
    if (S.winter && S.untilChange < C.THAW_WARNING) { if (S.untilChange + dt >= C.THAW_WARNING) say('cracks', -1, 0, 0, 'Led praská, za chvíli roztaje'); if (tick % 5 === 0) leaveIce(); }
    else if (!S.winter && tick % 50 === 0) for (const q of S.squads) q.fleesIce = false;

    for (const p of S.players) if (p.isAI && !p.out) think(p);
    if (tick % 5 === 0) explore();
    stepSquads(dt);
    stepCombat(dt);
    updateTowns(dt);
    updateTreasure(dt);
    if (tick % 2 === 0) { updatePeople(2 * dt); updateMarkets(2 * dt); }
    if (tick % 4 === 0) updateVision();
    if (tick % 20 === 0 || S.hasNewTowns) updateZones();
    if (tick % 3 === 2) growLand();
    if (tick % 10 === 4) { linkLand(); updatePlaces(); }
    if (tick % 20 === 9) findWeakSpots();
    if (tick % 10 === 0) checkEnd();
    if (S.shots.length > 60) S.shots.splice(0, S.shots.length - 60);
}
