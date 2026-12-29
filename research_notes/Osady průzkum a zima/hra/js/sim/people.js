// Lidé, suroviny, nábor a doplňování. Suroviny dává sama země: louka lidi, les dřevo, ložisko železo.
import * as C from './config.js';
import { S, castleOf, soldiersOf, fullSize, say, byId, isSoldier } from './state.js';
import { N, linked, land, at } from './map.js';
import { createSquad } from './squads.js';
import { holds } from './places.js';
import { craftsOf, isFed } from './crafts.js';

/** Kolik čeho hráči za minutu přibude. */
export function incomeOf(p) {
    const soil = p.soil || { meadow: 0, forest: 0, ore: 0 }, wealth = p.ai?.wealth ?? 1; // klidný soupeř dostává všeho o něco míň
    const base = castleOf(p.id)?.isHungry ? C.HUNGER_INCOME : 1, ground = yieldOf(soil);
    return {
        people: (C.PEOPLE_BASE * base + ground.people) * wealth - C.UPKEEP * soldiersOf(p.id),
        wood: (C.WOOD_BASE * base + ground.wood) * wealth,
        iron: ground.iron * wealth
    };
}
/** Co za minutu dá půda: louka lidi, les dřevo, ložisko železo. */
export const yieldOf = (soil) => ({ people: C.PEOPLE_LAND * soil.meadow, wood: C.WOOD_LAND * soil.forest, iron: C.IRON_LAND * soil.ore });

/** Co stojí nový oddíl. Kdo drží pastviny, má levnější jezdce. */
export function priceOf(player, kind) {
    const { people, wood, iron } = C.KINDS[kind];
    return { people, wood, iron: kind === 'horse' && holds(player, 'pasture') ? iron - C.PASTURE_IRON : iron };
}

/** Proč oddíl nejde naverbovat, nebo null. */
export function recruitRefusal(player, kind) {
    const p = S.players[player], k = priceOf(player, kind);
    if (p.out) return 'Tvůj hrad padl, nikoho už nenaverbuješ.';
    if (p.queue.length >= C.QUEUE_MAX) return 'Víc oddílů najednou se cvičit nedá.';
    const missing = [];
    if (p.people < k.people) missing.push(`${Math.ceil(k.people - p.people)} lidí`);
    if (p.wood < k.wood) missing.push(`${Math.ceil(k.wood - p.wood)} dřeva`);
    if (p.iron < k.iron) missing.push(`${Math.ceil(k.iron - p.iron)} železa`);
    return missing.length ? `Chybí ${missing.join(' a ')}.` : null;
}

/** Zařadí oddíl do výcviku. town = osada, u které se má objevit, bez ní platí shromaždiště. */
export function recruit(player, kind, town = null) {
    const refusal = recruitRefusal(player, kind);
    if (refusal) return refusal;
    const p = S.players[player], price = priceOf(player, kind);
    for (const k of Object.keys(price)) p[k] -= price[k];
    p.queue.push({ kind, left: C.KINDS[kind].time, price, at: town?.id ?? null });
    return null;
}

/** Vrátí poslední oddíl z fronty i s tím, co stál. */
export function cancelRecruit(player, index) {
    const p = S.players[player], [item] = p.queue.splice(index, 1);
    if (!item) return;
    for (const k of Object.keys(item.price)) p[k] += item.price[k];
}

/** Kde se nový oddíl objeví: kde ho hráč objednal, jinak ve zvolené osadě, pak ve cvičišti a nakonec u hradu. Napadená ani odříznutá osada se nepočítá. */
export function rallyOf(player, at = null) {
    const isFine = (t) => t && t.owner === player && t.linked && !(t.siegeBy >= 0);
    return [byId(S.towns, at), byId(S.towns, S.players[player].rally), ...craftsOf(player, 'barracks')].find(isFine) || castleOf(player);
}

const isPressed = (t) => t.siegeBy >= 0 || t.isHungry; // do obléhané osady se nikdo nedostane, takže se posádka nedoplní
export function updatePeople(dt) {
    for (const p of S.players) {
        if (p.out) continue;
        const income = p.income = incomeOf(p);
        p.people = Math.max(0, p.people + income.people / 60 * dt);
        p.wood += income.wood / 60 * dt;
        p.iron += income.iron / 60 * dt;
        const first = p.queue[0];
        if (first) {
            first.left -= dt;
            const home = first.left <= 0 && rallyOf(p.id, first.at);
            if (home) {
                p.queue.shift();
                const angle = Math.atan2((N - 1) / 2 - home.y, (N - 1) / 2 - home.x) + ((p.trained = (p.trained || 0) + 1) % 5 - 2) * 0.55;
                const q = createSquad(p.id, first.kind, home.x + Math.cos(angle) * 8, home.y + Math.sin(angle) * 8);
                if (first.kind === 'scout') q.order = { type: 'explore' };
                else q.isTrained = home.craft === 'barracks';
                p.made = { ...p.made, [first.kind]: (p.made?.[first.kind] || 0) + 1 };
                say('trained', p.id, q.x, q.y, `${C.KINDS[first.kind].name}: nový oddíl`, { squad: q });
            }
        }
        const starving = p.people <= 0 && income.people < 0, pace = C.REFILL * (S.winter ? 0.6 : 1) * (holds(p.id, 'spring') ? C.SPRING_REFILL : 1);
        for (const q of S.squads) {
            if (q.owner !== p.id) continue;
            const i = at(q.x, q.y), isHome = land[i] === p.id + 1 && linked[i] === 1;
            q.home = isHome;
            if (isHome && q.quiet > 3 && q.units < fullSize(q) && p.people > C.REFILL_KEEP && !(q.inTown && isPressed(byId(S.towns, q.inTown)))) {
                // Jezdci potřebují k doplnění i železo a lučištníci dřevo
                const cost = Object.entries(C.REFILL_COST[q.kind] || {}), add = Math.min(pace * dt, fullSize(q) - q.units, p.people - C.REFILL_KEEP, ...cost.map(([k, v]) => p[k] / v));
                q.units += add; p.people -= add;
                for (const [k, v] of cost) p[k] = Math.max(0, p[k] - add * v);
            } else if (!isHome && isSoldier(q) && land[i] !== p.id + 1 && !isFed(p.id, q)) {
                const share = S.winter ? C.COLD : land[i] > 0 ? C.ABROAD : 0;
                q.units -= q.units * share * dt;
            }
            if (starving && isSoldier(q)) q.units -= q.units * 0.004 * dt;
        }
    }
}
