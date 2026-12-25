const { breakeven } = await import('../harness/sim.mjs');
const base = (x={}) => ({ forestBoth: 1, solid: true, pool: true, capAdv: 2, flank: { type: 'pincer', k: 0.5, weight: 'mass', q: 0.33 }, ent: { max: 0.25, time: 8.33, rule: 'order', frontOnly: true }, forestArmy: 0.4, forestHoldOnly: 'pre', ...x });
const H = { units: 200, order: 'hold', ent: 1, held: true };
const ms = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return m.toFixed(2) + '±' + Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)).toFixed(2); };
const be = (spec, n = 8) => { const r = []; for (let s = 0; s < n; s++) r.push(breakeven({ maxT: 5000, B: {}, ...spec, seed: s }, 0.4, 6)); return ms(r); };
const belt = off => ({ type: 'belt', t: 3, w: 16, off });
for (const x of [0.25, 0.5]) { const m = base({ swampArmy: x, swampSpeed: 0.5 });
  console.log(`bazina x${1 + x}: S zakopane na druhem brehu, B celne`, be({ S: H, D: 55, terrain: belt(0), axis: true, mech: m }));
  console.log(`bazina x${1 + x}: totez, B ze dvou stran`, be({ S: H, B: { mode: 'pincer', k: 2 }, D: 55, terrain: belt(0), axis: true, mech: m }));
}
const AMB = { units: 200, mode: 'ambush', k: 2, share1: 0.5, ent: 1, held: true, order1: 'ambush' };
const LE = { ...AMB, order1: 'hold' };
for (const rs of [1, 0.7]) for (const [n, o] of [['jde po celni', 'attackMain'], ['uhne', 'evade']]) console.log(`lecka, ustup x${rs}, B ${n}`, be({ S: LE, B: { order: o }, D: 45, mech: base({ retreatSpeed: rs }) }));
for (const d of [0.35, 0.25, 0.2]) for (const DD of [30, 45, 70]) console.log(`obchazeni za pochodu, start ${DD}, poskozeni ${d}`, be({ S: { units: 200, mode: 'maneuver', k: 2, order1: 'hold', ent: 1, held: true }, B: { order: 'attackMain' }, D: DD, mech: base({ dmg: d }) }));
