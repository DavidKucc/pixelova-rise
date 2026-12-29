// Obory osad: větší osada se může stát pevností, tržištěm, sýpkou, nebo cvičištěm. Každá jen jedním a nic není povinné.
import * as C from './config.js';
import { S, far, levelOf } from './state.js';
import { holds } from './places.js';

/** Kolik obor stojí. Kdo drží lom, platí polovinu. */
export function craftPrice(player, kind) {
    const { wood, iron } = C.CRAFTS[kind], cut = holds(player, 'quarry') ? C.QUARRY_PRICE : 1;
    return { wood: Math.round(wood * cut), iron: Math.round(iron * cut) };
}
/** Proč osada obor dostat nemůže, nebo null. */
export function craftRefusal(t, player, kind) {
    const p = S.players[player];
    if (!t || t.owner !== player || t.isCastle) return 'Obor jde dát jen vlastní osadě.';
    if (t.craft) return `Tahle osada už je ${C.CRAFTS[t.craft].name.toLowerCase()}.`;
    if (t.work) return 'Tady se už staví.';
    if (!t.linked) return 'Osada není spojená s hradem.';
    if (levelOf(t) < 1) return 'Nejdřív musí vyrůst na vesnici.';
    const { wood, iron } = craftPrice(player, kind);
    if (p.wood < wood || p.iron < iron) return `Stojí ${wood} dřeva${iron ? ` a ${iron} železa` : ''}.`;
    return null;
}
export function startCraft(t, player, kind) {
    const refusal = craftRefusal(t, player, kind);
    if (refusal) return refusal;
    const p = S.players[player], { wood, iron } = craftPrice(player, kind);
    p.wood -= wood; p.iron -= iron;
    t.work = { kind, left: C.CRAFT_TIME };
    p.crafts = { ...p.crafts, [kind]: (p.crafts?.[kind] || 0) + 1 };
    return null;
}

export const craftsOf = (player, kind) => S.towns.filter(t => t.owner === player && t.craft === kind && t.linked);
/** Je poblíž vlastní sýpka? Osady kolem ní déle vydrží bez spojení a vojáci nemrznou. */
export const isFed = (player, spot) => S.towns.some(t => t.craft === 'granary' && t.owner === player && far(t, spot) < C.GRANARY_REACH);
/** Kolik vteřin osada ještě vydrží bez spojení, u sýpky déle. */
export const lastsFor = (t) => Math.ceil(Math.max(0, t.supplies) * (isFed(t.owner, t) ? C.GRANARY_SUPPLIES : 1));

export function setTrade(t, player, n) { if (t?.owner === player && t.craft === 'market' && C.TRADES[n]) t.trade = n; }
/** Tržiště po celou dobu pomalu mění jednu surovinu za druhou, ale poslední zásoby nechá být. */
export function updateMarkets(dt) {
    for (const t of S.towns) {
        if (t.craft !== 'market' || !t.linked || t.siegeBy >= 0) continue;
        const p = S.players[t.owner], { give, get, much, more } = C.TRADES[t.trade || 0];
        t.isTrading = p[give] > C.TRADE_KEEP;
        if (!t.isTrading) continue;
        p[give] -= much / 60 * dt; p[get] += more / 60 * dt;
    }
}
/** O kolik tržiště za minutu mění příjem hráče. */
export function tradeFlow(player) {
    const flow = { people: 0, wood: 0, iron: 0 };
    for (const t of craftsOf(player, 'market')) if (t.isTrading) { const { give, get, much, more } = C.TRADES[t.trade || 0]; flow[give] -= much; flow[get] += more; }
    return flow;
}
