// Počítačový hráč. Ví jen to, co vidí jeho lidé, a používá stejné rozkazy jako člověk.
import * as C from './config.js';
import { S, random, castleOf, townsOf, squadsOf, far, isSoldier, fullSize, byId, levelOf } from './state.js';
import { N, terrain, land, at, isGround, inside, FOREST, ORE } from './map.js';
import { distancesFrom } from './paths.js';
import { giveOrder } from './squads.js';
import { found, placeRefusal, townWood } from './towns.js';
import { recruit, recruitRefusal, priceOf } from './people.js';
import { craftRefusal, startCraft, craftPrice, craftsOf } from './crafts.js';
import { garrisonLimit } from './squads.js';
import { canSee, isSeen, isExplored } from './vision.js';

/**
 * Nastavení: slow = kolikrát pomaleji se rozhoduje, grow = chuť zakládat osady, fight = chuť útočit, wait = za kolik vteřin poprvé zaútočí,
 * fronts = kolik útoků vede najednou, wealth = násobek toho, co mu dává země, smart = 1 používá slabá místa, protitahy, obory osad, posádky, nájezdy a řetězí útoky, 0 jen staví a útočí na nejbližší osadu.
 */
export function prepareAI(p) {
    const smart = p.ai?.smart ?? 1;
    p.ai = { slow: 1, grow: 1, fight: 1, smart, forts: smart, market: smart, granary: smart, barracks: smart, hide: smart, raids: smart, treasure: 1, places: 1, forest: 0, counter: smart, hunts: smart, aims: smart, guards: smart, picks: smart, nets: smart, spears: 0, bows: 0, horses: 0, cuts: 0.6, lands: 0.6, alone: 250, fronts: 1 + smart, chain: smart, shelter: 12, retreat: smart, wait: 20, ...p.ai, next: 1 + random(), foes: new Map(), plans: [] };
    p.ai.planAt = p.ai.wait + random() * 10;
}

export function think(p) {
    const ai = p.ai;
    if (S.time < ai.next) return;
    ai.next = S.time + 2.5 * ai.slow;
    lookAround(p);
    expand(p);
    build(p);
    if (ai.smart) develop(p);
    defend(p);
    seekTreasure(p);
    chase(p);
    attack(p);
    raid(p);
    stand(p);
}

const foesOf = (p) => [...p.ai.foes.values()];
const soldiers = (p) => squadsOf(p.id).filter(isSoldier);
const enemyTowns = (p) => S.towns.filter(t => t.owner >= 0 && t.owner !== p.id && isExplored(p.id, t.x, t.y));

// Kde je soupeř, ví počítač až od chvíle, kdy ho najde. Do té doby se tlačí ke středu mapy.
function knownFoe(p) {
    const home = castleOf(p.id) || p, known = enemyTowns(p).sort((a, b) => far(a, home) - far(b, home)); // nejbližší napřed, jinak by se všichni tlačili na prvního hráče
    return known.find(t => t.isCastle) || known[0] || { x: N / 2, y: N / 2 };
}

function lookAround(p) {
    const { foes } = p.ai;
    for (const q of S.squads) if (q.owner !== p.id && isSoldier(q) && canSee(p.id, q)) foes.set(q.id, { id: q.id, owner: q.owner, kind: q.kind, units: q.units, x: q.x, y: q.y, at: S.time });
    for (const [id, f] of foes) {
        const alive = byId(S.squads, id);
        if (S.time - f.at > 75 || (!alive && S.time - f.at < 3) || (alive && f.at < S.time && isSeen(p.id, f.x, f.y) && S.time - f.at > 6)) foes.delete(id);
    }
}

// === OSADY ===
const RINGS = [[0, 1], [7, 6], [14, 10], [21, 14]];
function worthOf(p, x, y, needsIron) {
    let sum = 0, count = 0;
    for (const [r, n] of RINGS) for (let k = 0; k < n; k++) {
        const px = Math.round(x + Math.cos(k / n * 6.283) * r), py = Math.round(y + Math.sin(k / n * 6.283) * r);
        count++;
        if (!inside(px, py)) continue;
        const i = at(px, py);
        if (!isGround(terrain[i]) || land[i] !== 0) continue;
        sum += !isExplored(p.id, px, py) ? 0.7 : terrain[i] === ORE ? (needsIron ? 7 : 2) : terrain[i] === FOREST ? 1.15 : 1;
    }
    return sum / count;
}

function expand(p) {
    const { ai } = p, price = townWood(p.id);
    if (p.wood < price + (ai.wantsBow ? C.KINDS.bow.wood : ai.saves || 0) || p.people < C.TOWN_PEOPLE) return;
    const mine = townsOf(p.id).filter(t => t.linked), foe = knownFoe(p), home = castleOf(p.id);
    if (!home || S.wagons.filter(w => w.owner === p.id).length >= 2 + mine.length / 5) return;
    const near = [...mine, ...S.wagons.filter(w => w.owner === p.id).map(w => ({ x: w.tx, y: w.ty }))], needsIron = (p.soil?.ore || 0) < 60;
    let best = null, bestScore = 0.3 / ai.grow;
    for (let k = 0; k < 26; k++) {
        const from = mine[Math.floor(random() * mine.length)], a = random() * Math.PI * 2, d = 33 + random() * 24;
        const spot = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
        if (placeRefusal(p.id, spot.x, spot.y)) continue;
        let score = worthOf(p, spot.x, spot.y, needsIron);
        const gaps = near.map(t => far(t, spot)).sort((a, b) => a - b);
        if (gaps[0] > 58) continue;
        if (gaps[0] < 43) score -= (43 - gaps[0]) * 0.032;
        if (ai.nets && gaps[1] < 59) score += 0.08; // dvě spojení se přetrhnou hůř než jedno
        score += 0.16 * (far(home, spot) - far(foe, spot)) / N; // kraj uprostřed je potřeba vzít dřív než soupeř
        if (foesOf(p).some(f => S.time - f.at < 30 && far(f, spot) < 24)) score -= 0.5;
        if (ai.places && S.places.some(pl => pl.owner !== p.id && far(pl, spot) < 26 && isExplored(p.id, pl.x, pl.y))) score += 0.5;
        if (score > bestScore) { bestScore = score; best = spot; }
    }
    if (best) found(p.id, best.x, best.y);
}

// === HRADBY, ZVĚDOVÉ A NÁBOR ===
function build(p) {
    const { ai } = p, mine = townsOf(p.id), horse = priceOf(p.id, 'horse').iron;
    if (p.queue.length > 1) return;
    const scouts = squadsOf(p.id).filter(q => q.kind === 'scout').length + p.queue.filter(i => i.kind === 'scout').length;
    // Že má každý soupeř hrad, ví i počítač. Dokud nezná všechny, posílá dalšího zvěda, jinak by neměl kam zaútočit.
    const seeks = S.time < 420 ? (p.made?.scout || 0) < 4 && scouts < (S.time < 150 ? 2 : 1) : scouts < 1 && S.towns.some(t => t.isCastle && t.owner !== p.id && !isExplored(p.id, t.x, t.y));
    if (seeks && !recruitRefusal(p.id, 'scout')) { recruit(p.id, 'scout'); return; }
    if (p.people < 24 + 8 * ai.grow) return;
    const count = { spear: 1, bow: 1, horse: 1 };
    for (const f of foesOf(p)) count[f.kind] += f.units / C.KINDS[f.kind].size; // počítají se oddíly, ne hlavy
    const total = count.spear + count.bow + count.horse, own = { spear: 0, bow: 0, horse: 0 };
    for (const q of soldiers(p)) own[q.kind]++;
    const sum = own.spear + own.bow + own.horse + 1;
    // Lidí je vždycky nejmíň. Kdo má železo nebo dřevo ladem, ušetří lidi jízdou nebo lučištníky.
    const counter = ai.counter * 2.2, spareIron = ai.counter * Math.min(1, Math.max(0, p.iron - 40) / 80), spareWood = ai.counter * Math.min(0.4, Math.max(0, p.wood - 200) / 400);
    const want = {
        spear: 1 + ai.spears + counter * count.horse / total - own.spear / sum,
        bow: 0.85 + spareWood + ai.bows + counter * count.spear / total - own.bow / sum,
        horse: 1.05 + spareIron + ai.horses + counter * count.bow / total - own.horse / sum
    };
    const order = Object.keys(want).sort((a, b) => want[b] - want[a]).filter(k => k !== 'horse' || p.iron >= horse);
    ai.wantsBow = order[0] === 'bow'; // na lučištníky si odloží dřevo z příští osady
    if (!recruitRefusal(p.id, order[0])) recruit(p.id, order[0]);
    // Nové oddíly ať se objevují blíž k soupeři, ve cvičišti jen tehdy, když to není o moc dál
    const foe = knownFoe(p), closer = (a, b) => far(a, foe) - far(b, foe), front = mine.filter(t => t.linked && t.reach > 12).sort(closer)[1], camp = craftsOf(p.id, 'barracks').sort(closer)[0];
    p.rally = (camp && (!front || far(camp, foe) < far(front, foe) + 45) ? camp : front)?.id ?? null;
}

// Obory osad: pevnost na slabém místě, cvičiště a sýpka blízko soupeře, tržiště vzadu z přebytků
function develop(p) {
    const { ai } = p, foes = enemyTowns(p), near = (t) => foes.reduce((m, e) => Math.min(m, far(e, t)), 999), count = (kind) => S.towns.filter(t => t.owner === p.id && (t.craft === kind || t.work?.kind === kind)).length;
    for (const t of craftsOf(p.id, 'market')) t.trade = p.iron > 110 ? 2 : p.wood > 110 || p.iron > 60 ? 0 : 1;
    ai.saves = 0;
    if (S.time < 100) return;
    const free = townsOf(p.id).filter(t => !t.isCastle && !t.craft && !t.work && t.linked && levelOf(t) > 0 && !(t.siegeBy >= 0)), pays = (kind, spare) => { const c = craftPrice(p.id, kind); return p.wood >= c.wood + spare && p.iron >= c.iron; };
    if (free.length === 0) return;
    const build = (kind, t) => t && !craftRefusal(t, p.id, kind) && startCraft(t, p.id, kind) === null;
    // Cvičiště patří kousek za frontu, a když se fronta posune, vyplatí se další
    const camps = S.towns.filter(t => t.owner === p.id && (t.craft === 'barracks' || t.work?.kind === 'barracks'));
    if (ai.barracks && camps.length < 3 && free.length > 1 && !camps.some(t => near(t) < 110)) {
        const t = [...free].sort((a, b) => Math.abs(near(a) - 60) - Math.abs(near(b) - 60))[0];
        if (near(t) < 110) { if (pays('barracks', camps.length ? 60 : 0)) { if (build('barracks', t)) return; } else if (!camps.length) ai.saves = 40; }
    }
    if (ai.forts && pays('fort', 20)) { const t = free.filter(t => near(t) < 60 && t.cuts > 2200).sort((a, b) => b.cuts - a.cuts)[0]; if (build('fort', t)) return; }
    if (ai.granary && S.time > 300 && count('granary') < 1 && pays('granary', 40)) { const t = free.filter(t => near(t) < 75).sort((a, b) => b.cuts - a.cuts)[0]; if (build('granary', t)) return; }
    if (ai.market && count('market') < 1 + townsOf(p.id).length / 7 && pays('market', 60)) build('market', [...free].sort((a, b) => near(b) - near(a))[0]);
}

// === BOJ ===
const GOOD = { spear: 'horse', horse: 'bow', bow: 'spear' }; // na koho druh platí
const power = (q, against) => q.units * (against && GOOD[q.kind] === against ? 1.5 : 1) * (q.kind === 'spear' ? 1 : q.kind === 'bow' ? 1.2 : 1.6);
const isFree = (q) => !q.duty || q.duty.until < S.time;
function send(q, order, duty, time = 20) {
    const same = q.order.type === order.type && q.order.id === order.id && (order.x === undefined || Math.hypot(q.order.x - order.x, q.order.y - order.y) < 3);
    q.duty = { ...duty, until: S.time + time };
    if (!same && !(S.winter && q.fleesIce)) giveOrder(q, order); // na praskající led už nikoho nevrací
}

// Kopiníci, kteří by venku padli, se stihnou schovat do nejbližší ohrožené osady
function takeCover(p, foe, helpers) {
    const town = townsOf(p.id).filter(t => t.linked && far(t, foe) < 45).sort((a, b) => far(a, foe) - far(b, foe))[0], hidden = new Set();
    let room = town ? garrisonLimit(town) - town.guards : 0;
    for (const q of helpers) {
        if (room <= 0) break;
        if (q.kind !== 'spear' || q.inTown || q.contactN > 0 || far(q, town) > far(foe, town) + 5) continue;
        send(q, { type: 'garrison', id: town.id }, { type: 'stand', town: town.id }, 20 + random() * 8); hidden.add(q); room--;
    }
    return hidden;
}
function defend(p) {
    const list = soldiers(p);
    for (const q of list) if (q.units < fullSize(q) * 0.4 && q.contactN === 0 && !q.home && q.duty?.type !== 'rest') goHome(p, q); // slabý oddíl se jde doplnit
    const threats = foesOf(p).filter(f => S.time - f.at < 4 && (land[at(f.x, f.y)] === p.id + 1 || S.towns.some(t => t.owner === p.id && far(t, f) < 14)));
    threats.sort((a, b) => b.units - a.units);
    for (const f of threats) {
        const helpers = list.filter(q => (isFree(q) || q.duty.type === 'stand' || (q.duty.type === 'attack' && far(q, f) < 30)) && q.units > 6 && far(q, f) < 90).sort((a, b) => far(a, f) / (GOOD[a.kind] === f.kind ? 1 + 0.6 * p.ai.picks : 1) - far(b, f) / (GOOD[b.kind] === f.kind ? 1 + 0.6 * p.ai.picks : 1));
        let need = power(f) * 1.35;
        const isHopeless = helpers.reduce((s, q) => s + power(q, f.kind), 0) < need * 0.75; // proti přesile zůstane posádka za ploty
        const hidden = isHopeless && p.ai.retreat ? takeCover(p, f, helpers) : null;
        for (const q of helpers) {
            if (need <= 0) break;
            if ((q.inTown && isHopeless) || hidden?.has(q)) continue;
            need -= power(q, f.kind);
            send(q, { type: 'attack', id: f.id, x: f.x, y: f.y }, { type: 'defend' }, 6);
        }
    }
}

function goHome(p, q) {
    const home = townsOf(p.id).filter(t => t.linked && t.siegeBy < 0).sort((a, b) => far(a, q) - far(b, q))[0];
    if (home) send(q, { type: 'move', x: home.x + (random() - 0.5) * 8, y: home.y + (random() - 0.5) * 8 }, { type: 'rest' }, 25);
}

// Jezdci loví osadníky, na které dohlédnou
function chase(p) {
    if (!p.ai.hunts) return;
    for (const w of S.wagons) {
        if (w.owner === p.id || !isSeen(p.id, w.x, w.y) || !townsOf(p.id).some(t => far(t, w) < 55)) continue; // daleko do cizí země se nežene
        const hunter = soldiers(p).filter(q => (isFree(q) || q.duty.type === 'stand') && far(q, w) < (q.kind === 'horse' ? 45 : 16)).sort((a, b) => far(a, w) - far(b, w))[0];
        if (hunter) send(hunter, { type: 'move', x: w.build ? w.x : (w.x + w.tx) / 2, y: w.build ? w.y : (w.y + w.ty) / 2 }, { type: 'hunt' }, 5);
    }
}

// Poklad: chytřejší soupeř vyrazí tak, aby u něj stál, až se objeví. Když je tam přesila, nechá to být.
function seekTreasure(p) {
    const t = S.treasure, { ai } = p;
    if (!t || !ai.treasure || (!t.isOpen && !ai.smart)) return;
    const foes = foesOf(p).filter(f => S.time - f.at < 12 && far(f, t) < 24), need = foes.reduce((s, f) => s + power(f), 0) * 1.2 + 30, left = t.isOpen ? 0 : S.untilChange;
    const team = soldiers(p).filter(q => q.duty?.type === 'treasure' && !isFree(q)), able = soldiers(p).filter(q => (isFree(q) || q.duty.type === 'stand') && q.duty?.type !== 'treasure' && q.units > fullSize(q) * 0.6 && q.contactN === 0)
        .map(q => [q, far(q, t) * 1.3 / (C.SPEED * C.KINDS[q.kind].speed)]).filter(([, time]) => time < 70 && time + 10 > left).sort((a, b) => a[1] - b[1]);
    let have = team.reduce((s, q) => s + power(q), 0);
    for (const [q] of able) { if (have >= need || team.length >= 4) break; team.push(q); have += power(q); }
    if (have < need * 0.55 && foes.length) { for (const q of team) q.duty = null; return; }
    const foe = foes.filter(f => far(f, t) < 17).sort((a, b) => far(a, t) - far(b, t))[0];
    team.forEach((q, k) => send(q, foe ? { type: 'attack', id: foe.id, x: foe.x, y: foe.y } : { type: 'move', x: t.x + (k % 2 ? 3 : -3) * (k > 0), y: t.y + (k > 1 ? 3 : 0) }, { type: 'treasure' }, 15));
}

// Nájezdy: volní jezdci drancují osady, u kterých zrovna nikdo nestojí, a před přesilou ujedou
function raid(p) {
    if (!p.ai.raids || S.time < p.ai.wait + 60) return;
    for (const q of soldiers(p)) {
        if (q.kind !== 'horse' || q.contactN > 0) continue;
        if (q.duty?.type === 'raid' && !isFree(q)) { if (defendersAt(p, q, 24) > power(q) * 1.1 || q.units < 6) goHome(p, q); continue; }
        if (!(isFree(q) || q.duty.type === 'stand') || q.units < fullSize(q) * 0.75) continue;
        const target = enemyTowns(p).filter(t => !t.isCastle && far(t, q) < 95 && defendersAt(p, t, 30) < power(q) * 0.5 && !(t.fort && isSeen(p.id, t.x, t.y)) && !soldiers(p).some(o => o !== q && o.duty?.type === 'raid' && o.duty.town === t.id && !isFree(o))).sort((a, b) => far(a, q) - far(b, q))[0];
        if (target) send(q, { type: 'siege', id: target.id }, { type: 'raid', town: target.id }, 45);
    }
}

function defendersAt(p, spot, reach) { return foesOf(p).filter(f => far(f, spot) < reach).reduce((sum, f) => sum + power(f) * (S.time - f.at > 20 ? 0.6 : 1), 0); }

// Kolik obránců v osadě čeká: když na ni nevidí, odhadne to podle její velikosti. O schované posádce neví nikdo.
const guessMilitia = (p, t) => t.owner < 0 ? 0 : isSeen(p.id, t.x, t.y) ? t.militia : t.isCastle ? C.castleMilitia(S.year) : t.fort ? C.MILITIA_FORT : C.MILITIA[levelOf(t)];

function pickTarget(p, list, isMain) {
    const { ai } = p, aims = isMain ? 1 : 0, home = list.reduce((a, q) => ({ x: a.x + q.x / list.length, y: a.y + q.y / list.length }), { x: 0, y: 0 });
    const start = [...list].sort((a, b) => far(a, home) - far(b, home))[0], way = distancesFrom(start.x, start.y), strength = list.reduce((s, q) => s + power(q), 0);
    let best = null, bestScore = 0;
    const mine = townsOf(p.id).filter(t => t.linked);
    for (const t of [...enemyTowns(p), ...S.towns.filter(t => t.owner < 0 && isExplored(p.id, t.x, t.y))]) {
        const d = way(t.x, t.y);
        if (d > 330 || ai.plans.some(plan => plan.id === t.id)) continue;
        const guard = defendersAt(p, t, 26), militia = guessMilitia(p, t);
        const need = guard * 1.15 + militia * (t.isCastle ? 1.4 : 1.5) + 14;
        if (strength * ai.fight < need) continue;
        // Co nenaváže na vlastní zemi, to po dobytí hned zvadne, takže se vyplatí, jen když tím soupeř přijde o hodně
        const joins = mine.some(m => far(m, t) < C.AI_JOIN), prize = ai.places && t.owner >= 0 && S.places.some(pl => pl.owner === t.owner && far(pl, t) < 28) ? 250 : 0, value = prize + (t.owner < 0 ? (aims ? (joins ? 500 + ai.lands * 1000 : 500 - ai.alone) : 500) : t.isCastle ? 9000 : 400 + (aims ? (joins ? ai.lands * t.land : -ai.alone) + ai.cuts * t.cuts : 0));
        const score = value / (60 + d + need * 1.2);
        if (score > bestScore) { bestScore = score; best = { town: t, need, isMain }; }
    }
    return best;
}

/** Vede rozjetý útok. Vrací false, když skončil. */
function lead(p, plan) {
    const town = byId(S.towns, plan.id), team = soldiers(p).filter(q => q.duty?.plan === plan);
    const strength = team.reduce((s, q) => s + power(q), 0), foes = town ? defendersAt(p, town, 20) : 0;
    if (!town || town.owner === p.id || team.length === 0 || strength < foes * 0.65 || S.time > plan.until) {
        // Dobyto a řada pokračuje: oddíly už k další osadě jdou samy
        const next = town?.owner === p.id && plan.next && byId(S.towns, plan.next), foesNext = next && next.owner !== p.id ? defendersAt(p, next, 26) * 1.15 + guessMilitia(p, next) * 1.5 + 10 : Infinity;
        if (strength > foesNext) {
            Object.assign(plan, { id: next.id, next: null, until: S.time + 100, isMain: false });
            queueNext(p, plan, next, team, strength);
            return true;
        }
        for (const q of team) { q.duty = null; if (q.next.length) giveOrder(q, { type: 'idle' }); if (q.units < fullSize(q) * 0.65) goHome(p, q); }
        return false;
    }
    if (plan.phase === 'gather') {
        const ready = team.filter(q => far(q, plan.meet) < 13).length;
        if (ready < team.length && S.time < plan.gatherUntil) return true;
        plan.phase = 'go';
        if (town.isCastle) { // na hrad se jde naráz, takže se oddíly ještě jednou seřadí kousek před ním
            const d = far(plan.meet, town) || 1;
            Object.assign(plan, { phase: 'near', spot: { x: town.x + (plan.meet.x - town.x) / d * 25, y: town.y + (plan.meet.y - town.y) / d * 25 }, nearUntil: S.time + d / 2 + 25 });
        }
    }
    if (plan.phase === 'near') {
        team.forEach((q, k) => { if (q.guarding?.type !== 'attack') send(q, { type: 'move', x: plan.spot.x + (k % 3 - 1) * 7, y: plan.spot.y + (Math.floor(k / 3) - 1) * 6 }, { type: 'attack', plan }, 40); });
        if (team.filter(q => far(q, plan.spot) < 14).reduce((s, q) => s + power(q), 0) < strength * 0.85 && S.time < plan.nearUntil) return true;
        if (strength < foes * 1.15 + guessMilitia(p, town) * 1.5) { for (const q of team) { q.duty = null; goHome(p, q); } return false; } // tohle by nevyšlo, radši domů
        plan.phase = 'go';
    }
    if (town.isCastle && strength < foes * 1.3 + guessMilitia(p, town) * 2.2) { // na útok je jich málo, tak hrad obklíčí a nechá vyhladovět
        team.forEach((q, k) => { const a = k / team.length * 6.283; send(q, { type: 'move', x: town.x + Math.cos(a) * 14, y: town.y + Math.sin(a) * 14 }, { type: 'attack', plan }, 30); });
        plan.until = Math.max(plan.until, S.time + 20);
        return true;
    }
    for (const q of team) if (!(q.guarding?.type === 'attack')) send(q, { type: 'siege', id: town.id }, { type: 'attack', plan }, 30);
    if (!plan.next) queueNext(p, plan, town, team, strength);
    return true;
}

/** Vybere osadu, na kterou se půjde po téhle, a dá ji oddílům jako další rozkaz v řadě. */
function queueNext(p, plan, town, team, strength) {
    if (!p.ai.chain) return;
    const near = enemyTowns(p).filter(t => t !== town && !t.isCastle && far(t, town) < 61 && !p.ai.plans.some(o => o.id === t.id) && defendersAt(p, t, 26) * 1.15 + guessMilitia(p, t) * 1.5 + 14 < strength * 0.75).sort((a, b) => far(a, town) - far(b, town))[0];
    if (!near) return;
    plan.next = near.id;
    for (const q of team) if (q.order.type === 'siege') giveOrder(q, { type: 'siege', id: near.id }, true);
}

function attack(p) {
    const { ai } = p, running = ai.plans.length;
    ai.plans = ai.plans.filter(plan => lead(p, plan));
    if (ai.plans.length < running) ai.planAt = S.time + 4 * ai.slow;
    if (S.time < ai.planAt || ai.plans.length >= ai.fronts) return;
    ai.planAt = S.time + 5 * ai.slow;
    const list = soldiers(p).filter(q => (isFree(q) || q.duty.type === 'stand') && q.units > fullSize(q) * 0.75 && q.contactN === 0);
    if (list.length < 2) return;
    // První útok míří tam, kde to soupeře bolí nejvíc, druhý bere, co je blízko
    const target = pickTarget(p, list, ai.aims && !ai.plans.some(plan => plan.isMain));
    if (!target) return;
    const { town, need, isMain } = target;
    list.sort((a, b) => far(a, town) - far(b, town));
    const team = [];
    let sum = 0;
    for (const q of list) { if (sum > need * (town.isCastle ? 2.2 : 1.5) && team.length >= 2) break; team.push(q); sum += power(q); }
    // Jezdci sami osadu dobývají věčnost, ať s nimi jde aspoň jedno kopí nebo luk
    if (ai.smart && !team.some(q => q.kind !== 'horse')) { const foot = list.find(q => q.kind === 'spear') || list.find(q => q.kind === 'bow'); if (foot) team.push(foot); }
    if (sum < need) return;
    const mine = townsOf(p.id).filter(t => t.linked).sort((a, b) => far(a, town) - far(b, town))[0];
    if (!mine) return;
    const d = far(mine, town) || 1, meet = { x: mine.x + (town.x - mine.x) / d * 6, y: mine.y + (town.y - mine.y) / d * 6 };
    const plan = { id: town.id, phase: 'gather', meet, gatherUntil: S.time + 32, until: S.time + (town.isCastle ? 280 : 130), isMain };
    ai.plans.push(plan);
    team.forEach((q, k) => send(q, { type: 'move', x: meet.x + (k % 3 - 1) * 7, y: meet.y + (Math.floor(k / 3) - 0.5) * 7 }, { type: 'attack', plan }, 60));
}

// Kdo nemá co dělat, hlídá osadu na hranici, u které ještě nikdo nestojí
function stand(p) {
    const list = soldiers(p).filter(q => isFree(q) && q.contactN === 0 && !q.guarding);
    if (list.length === 0) return;
    const foes = enemyTowns(p), taken = soldiers(p).filter(q => q.duty?.type === 'stand' && !isFree(q)).map(q => q.duty.town);
    const posts = townsOf(p.id).filter(t => t.linked && !taken.includes(t.id)).map(t => {
        const near = foes.reduce((m, e) => Math.min(m, far(e, t)), 250);
        return { t, score: (near < 115 ? 115 - near : 0) + (p.ai.guards ? Math.min(30, t.cuts / 150) : 0) + (t.isCastle ? 12 : 0) };
    }).sort((a, b) => b.score - a.score);
    for (const q of list) {
        const post = posts.shift();
        if (!post) { q.duty = { type: 'stand', until: S.time + 15 }; continue; }
        if (p.ai.hide && q.kind === 'spear' && post.score > p.ai.shelter && (q.inTown === post.t.id || post.t.guards < garrisonLimit(post.t))) { send(q, { type: 'garrison', id: post.t.id }, { type: 'stand', town: post.t.id }, 25 + random() * 10); continue; }
        const mid = at(post.t.x, post.t.y), angle = random() * 6.28;
        send(q, { type: 'move', x: mid % N + Math.cos(angle) * 6, y: ((mid / N) | 0) + Math.sin(angle) * 6 }, { type: 'stand', town: post.t.id }, 18 + random() * 10);
    }
}
